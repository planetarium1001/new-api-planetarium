/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
/**
 * PRD ac-1: the backdrop is a single, layout-owned instance with one canvas
 * pair and one loop; route re-renders never rebuild the canvases, and a second
 * mount suspends the first loop instead of doubling it.
 */
import { render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AmbientBackground } from '../ambient-background'
import { ambientFrameBus } from '../ambient-context'
import {
  getAmbientMountCount,
  resetAmbientMounts,
} from '../lib/ambient-mount-registry'
import {
  createFrameDriver,
  installCanvasStubHooks,
  stubMatchMedia,
} from './test-support'

installCanvasStubHooks()

afterEach(() => {
  resetAmbientMounts()
  ambientFrameBus.clear()
  vi.unstubAllGlobals()
})

describe('ambient backdrop markup', () => {
  it('renders one sky, one canvas pair and the paper layer for the app shell', () => {
    const { container } = render(<AmbientBackground />)

    const sky = container.querySelector('[data-ambient-sky]')
    expect(sky).toHaveAttribute('aria-hidden', 'true')
    expect(sky).toHaveAttribute('data-ambient-variant', 'app')
    expect(container.querySelectorAll('canvas')).toHaveLength(2)
    expect(container.querySelector('[data-ambient-dust]')).toBeInstanceOf(
      HTMLCanvasElement
    )
    expect(container.querySelector('[data-ambient-ink]')).toBeInstanceOf(
      HTMLCanvasElement
    )
    expect(container.querySelector('[data-ambient-paper]')).toHaveAttribute(
      'aria-hidden',
      'true'
    )
    // The in-app rendition keeps the pointer glow but never the logo aura.
    expect(container.querySelector('[data-ambient-glow]')).not.toBeNull()
    expect(container.querySelector('.pl-sky-aura')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
  })

  it('keeps the landing layers and legacy attributes for the landing rendition', () => {
    const dustRef = { current: null as HTMLCanvasElement | null }
    const inkRef = { current: null as HTMLCanvasElement | null }
    const { container } = render(
      <AmbientBackground
        variant='landing'
        dustCanvasRef={dustRef}
        inkCanvasRef={inkRef}
      />
    )

    const sky = container.querySelector('[data-landing-sky]')
    expect(sky).toHaveAttribute('data-ambient-variant', 'landing')
    expect(sky).toContainElement(container.querySelector('[data-landing-dust]'))
    expect(sky).toContainElement(container.querySelector('[data-landing-ink]'))
    expect(container.querySelector('[data-landing-paper]')).not.toBeNull()
    // The deep-space scene is a sibling of this sky, never a child: the ambient
    // canvas pair stays exactly two on every rendition (PRD ac-9/ac-10).
    expect(container.querySelectorAll('canvas')).toHaveLength(2)
    expect(container.querySelector('[data-deep-space]')).toBeNull()
    expect(container.querySelector('[data-ambient-glow]')).toBeNull()
    expect(dustRef.current).toBeInstanceOf(HTMLCanvasElement)
    expect(inkRef.current).toBeInstanceOf(HTMLCanvasElement)
  })

  it('paints the landing aura as a gradient layer instead of the removed logo', () => {
    const dustRef = { current: null as HTMLCanvasElement | null }
    const inkRef = { current: null as HTMLCanvasElement | null }
    const { container } = render(
      <AmbientBackground
        variant='landing'
        dustCanvasRef={dustRef}
        inkCanvasRef={inkRef}
      />
    )

    const aura = container.querySelector('.pl-sky-aura')
    expect(aura).toBeInstanceOf(HTMLDivElement)
    expect(container.querySelector('[data-ambient-sky]')).toContainElement(
      aura as HTMLElement
    )
    // 星枢 0.0.6 (PRD ac-11): the private logo raster left the repository, so no
    // rendition of the shared backdrop exposes an image any more.
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('single ambient instance', () => {
  it('keeps the same canvas element across a route-style re-render', () => {
    const { container, rerender } = render(<AmbientBackground />)
    const dust = container.querySelector('[data-ambient-dust]')

    rerender(<AmbientBackground variant='app' />)

    expect(container.querySelector('[data-ambient-dust]')).toBe(dust)
    expect(getAmbientMountCount()).toBe(1)
  })

  it('registers exactly one mount and releases it on unmount', () => {
    const { unmount } = render(<AmbientBackground />)
    expect(getAmbientMountCount()).toBe(1)

    unmount()

    expect(getAmbientMountCount()).toBe(0)
  })

  it('does not claim a mount when an outer engine drives the canvases', () => {
    function ExternallyDriven() {
      const dustRef = useRef<HTMLCanvasElement>(null)
      const inkRef = useRef<HTMLCanvasElement>(null)
      return (
        <AmbientBackground
          variant='landing'
          dustCanvasRef={dustRef}
          inkCanvasRef={inkRef}
        />
      )
    }

    const { unmount } = render(<ExternallyDriven />)

    expect(getAmbientMountCount()).toBe(0)
    unmount()
  })
})

describe('ambient lifecycle', () => {
  it('paints the resting frame and schedules no frame under reduced motion', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')
    const { container } = render(<AmbientBackground />)

    const dust = container.querySelector('[data-ambient-dust]')
    // The engine measured the viewport even though it will not animate.
    expect((dust as HTMLCanvasElement).width).toBe(window.innerWidth)
    expect(rafSpy).not.toHaveBeenCalled()
  })

  it('forwards frames onto the shared bus when motion is allowed', () => {
    stubMatchMedia([])
    const driver = createFrameDriver()
    const frames: number[] = []
    const unsubscribe = ambientFrameBus.subscribe((frame) =>
      frames.push(frame.now)
    )
    render(<AmbientBackground />)

    expect(driver.rafSpy).toHaveBeenCalled()
    driver.run(4)

    expect(frames.length).toBeGreaterThan(0)
    expect(ambientFrameBus.lastFrame()).not.toBeNull()

    unsubscribe()
    const received = frames.length
    driver.run(4)
    expect(frames.length).toBe(received)
  })

  it('runs a single loop while two backdrops overlap during a transition', () => {
    stubMatchMedia([])
    const driver = createFrameDriver()
    const first = render(<AmbientBackground />)
    expect(driver.pending()).toBe(1)
    const second = render(<AmbientBackground />)

    // The newer mount takes the loop over; the older engine is suspended, so the
    // document still has exactly one queued frame instead of two.
    expect(getAmbientMountCount()).toBe(2)
    expect(driver.pending()).toBe(1)

    second.unmount()
    expect(getAmbientMountCount()).toBe(1)
    // The surviving backdrop resumes its own loop instead of going dark.
    expect(driver.pending()).toBe(1)
    driver.run(2)
    expect(ambientFrameBus.lastFrame()).not.toBeNull()

    first.unmount()
    expect(getAmbientMountCount()).toBe(0)
    expect(driver.pending()).toBe(0)
  })
})
