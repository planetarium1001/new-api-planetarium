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
 * PRD ac-9 / ac-10: the deep-space scene's lifecycle.
 *
 * The scene must mount as pure decoration (one `aria-hidden` canvas, no focusable
 * node), paint exactly one resting frame and schedule nothing for
 * reduced-motion/high-contrast visitors, pause on `visibilitychange`, cap the
 * device pixel ratio at 2, re-read the palette on a flavor change, and release
 * every listener, observer and frame on unmount. jsdom has no canvas backend, so
 * only the browser boundary (2d context, frame clock, media queries) is stubbed.
 */
import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createFrameDriver,
  installCanvasStubHooks,
  resetDocumentHidden,
  setDocumentHidden,
  stubMatchMedia,
} from '@/components/ambient/__tests__/test-support'

import { DEEP_SPACE_DPR_MAX, placeBlackHole } from '../deep-space-field'
import { DeepSpacePainter } from '../deep-space-painter'
import { DeepSpaceScene } from '../deep-space-scene'

installCanvasStubHooks()

afterEach(() => {
  resetDocumentHidden()
  document.body.removeAttribute('data-theme-flavor')
  vi.unstubAllGlobals()
})

/** Replace the 2d context of every canvas with "unsupported". */
function withoutCanvas2d(): void {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: () => null,
  })
}

describe('scene markup', () => {
  it('renders one decorative canvas and no focusable node', () => {
    const { container } = render(<DeepSpaceScene />)

    const scene = container.querySelector('[data-deep-space]')
    expect(scene).toBeInstanceOf(HTMLDivElement)
    expect(scene).toHaveAttribute('aria-hidden', 'true')
    expect(scene).toHaveAttribute('data-deep-space-intensity', 'full')
    expect(scene).toHaveAttribute('data-deep-space-scope', 'viewport')
    expect(scene).toHaveAttribute('data-deep-space-tier', 'wide')
    expect(scene).toHaveAttribute('data-deep-space-placement', 'hero')
    expect(scene).toHaveClass('pl-deep-space')

    const canvas = container.querySelector(
      '[data-deep-space-canvas]'
    ) as HTMLCanvasElement
    expect(canvas).toBeInstanceOf(HTMLCanvasElement)
    expect(canvas).toHaveClass('pl-deep-space__canvas')
    expect(container.querySelectorAll('canvas')).toHaveLength(1)
    // Decoration only: nothing inside may take focus or receive the pointer.
    expect(
      scene?.querySelectorAll('a, button, input, select, textarea, [tabindex]')
    ).toHaveLength(0)
  })

  it('marks the softened console rendition', () => {
    const { container } = render(<DeepSpaceScene intensity='soft' />)

    expect(container.querySelector('[data-deep-space]')).toHaveAttribute(
      'data-deep-space-intensity',
      'soft'
    )
    expect(container.querySelectorAll('canvas')).toHaveLength(1)
  })

  it('fills the container for the scoped rendition', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 420,
      bottom: 640,
      width: 420,
      height: 640,
      toJSON: () => ({}),
    } as DOMRect)
    const dpr = Math.min(window.devicePixelRatio || 1, DEEP_SPACE_DPR_MAX)

    const { container } = render(<DeepSpaceScene scoped />)

    const scene = container.querySelector('[data-deep-space]')
    const canvas = container.querySelector(
      '[data-deep-space-canvas]'
    ) as HTMLCanvasElement
    expect(scene).toHaveAttribute('data-deep-space-scope', 'container')
    expect(scene).toHaveClass('pl-deep-space--scoped')
    // The loop measured the panel, not the window.
    expect(canvas.width).toBe(Math.round(420 * dpr))
    expect(canvas.height).toBe(Math.round(640 * dpr))
  })

  it('removes itself when the browser has no 2d context', () => {
    withoutCanvas2d()

    const { container } = render(<DeepSpaceScene />)

    // An empty rectangle would be worse than nothing: no canvas, no engine.
    expect(container.querySelector('[data-deep-space]')).toBeNull()
    expect(container.querySelectorAll('canvas')).toHaveLength(0)
  })

  it('caps the backing store at two device pixels per css pixel', () => {
    vi.stubGlobal('devicePixelRatio', 3)

    const { container } = render(<DeepSpaceScene />)

    const canvas = container.querySelector(
      '[data-deep-space-canvas]'
    ) as HTMLCanvasElement
    expect(DEEP_SPACE_DPR_MAX).toBe(2)
    expect(canvas.width).toBe(Math.round(window.innerWidth * 2))
    expect(canvas.height).toBe(Math.round(window.innerHeight * 2))
  })
})

describe('scene device tier', () => {
  it('reports the wide tier when neither breakpoint matches', () => {
    stubMatchMedia(['prefers-reduced-motion'])

    const { container } = render(<DeepSpaceScene />)

    expect(container.querySelector('[data-deep-space]')).toHaveAttribute(
      'data-deep-space-tier',
      'wide'
    )
  })

  it('reports the medium tier inside the tablet band', () => {
    stubMatchMedia(['prefers-reduced-motion', '(max-width: 1199px)'])

    const { container } = render(<DeepSpaceScene />)

    expect(container.querySelector('[data-deep-space]')).toHaveAttribute(
      'data-deep-space-tier',
      'medium'
    )
  })

  it('reports the compact tier on a phone', () => {
    stubMatchMedia(['prefers-reduced-motion', '(max-width: 767px)'])

    const { container } = render(<DeepSpaceScene />)

    expect(container.querySelector('[data-deep-space]')).toHaveAttribute(
      'data-deep-space-tier',
      'compact'
    )
  })
})

describe('scene placement', () => {
  it('defaults to the hero placement', () => {
    const { container } = render(<DeepSpaceScene />)

    expect(container.querySelector('[data-deep-space]')).toHaveAttribute(
      'data-deep-space-placement',
      'hero'
    )
  })

  it('marks the auth placement', () => {
    const { container } = render(
      <DeepSpaceScene intensity='full' placement='brand' />
    )

    expect(container.querySelector('[data-deep-space]')).toHaveAttribute(
      'data-deep-space-placement',
      'brand'
    )
  })

  it('publishes the resting horizon for the delivery screenshots', () => {
    const { container } = render(<DeepSpaceScene />)

    const scene = container.querySelector('[data-deep-space]')
    const published = (scene?.getAttribute('data-deep-space-hole') ?? '')
      .split(',')
      .map((part) => Number(part))
    // jsdom has no layout, so the engine measures the window (1024 × 768).
    const hole = placeBlackHole({
      width: window.innerWidth,
      height: window.innerHeight,
      intensity: 'full',
    })

    expect(published).toHaveLength(3)
    expect(published[0]).toBe(Math.round(hole.x))
    expect(published[1]).toBe(Math.round(hole.y))
    expect(published[2]).toBe(Math.round(hole.radius))
  })
})

describe('scene lifecycle', () => {
  it('paints one resting frame and schedules nothing under reduced motion', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')
    const paintSpy = vi.spyOn(DeepSpacePainter.prototype, 'paint')

    const { unmount } = render(<DeepSpaceScene />)

    expect(rafSpy).not.toHaveBeenCalled()
    expect(paintSpy).toHaveBeenCalledTimes(1)

    unmount()
    // Tearing down the engine paints nothing on the way out.
    expect(paintSpy).toHaveBeenCalledTimes(1)
  })

  it('runs a single frame chain and pauses it while the tab is hidden', () => {
    stubMatchMedia([])
    const driver = createFrameDriver()

    render(<DeepSpaceScene />)

    expect(driver.pending()).toBe(1)
    driver.run(3)
    // One chain: every tick re-arms exactly one callback.
    expect(driver.pending()).toBe(1)

    act(() => {
      setDocumentHidden(true)
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(driver.pending()).toBe(0)

    act(() => {
      setDocumentHidden(false)
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(driver.pending()).toBe(1)
  })

  it('tears the chain and its listeners down on unmount', () => {
    stubMatchMedia(['hover: hover'])
    const driver = createFrameDriver()
    const removeSpy = vi.spyOn(window, 'removeEventListener')

    const { unmount } = render(<DeepSpaceScene />)
    expect(driver.pending()).toBe(1)

    unmount()

    expect(driver.pending()).toBe(0)
    const removed = removeSpy.mock.calls.map((call) => call[0])
    expect(removed).toEqual(expect.arrayContaining(['resize', 'pointermove']))
  })

  it('repaints the resting frame when the flavor changes while paused', async () => {
    const refreshSpy = vi.spyOn(DeepSpacePainter.prototype, 'refreshPalette')

    render(<DeepSpaceScene />)
    expect(refreshSpy).not.toHaveBeenCalled()

    act(() => {
      document.body.setAttribute('data-theme-flavor', 'latte')
    })

    await vi.waitFor(() => expect(refreshSpy).toHaveBeenCalled())
  })
})

describe('scene interaction', () => {
  it('binds a passive pointer listener on the interactive rendition', () => {
    stubMatchMedia(['hover: hover'])
    createFrameDriver()
    const addSpy = vi.spyOn(window, 'addEventListener')

    render(<DeepSpaceScene />)

    const pointerCall = addSpy.mock.calls.find(
      (call) => call[0] === 'pointermove'
    )
    expect(pointerCall).toBeDefined()
    expect(pointerCall?.[2]).toMatchObject({ passive: true })
  })

  it('keeps the softened console rendition non-interactive', () => {
    stubMatchMedia(['hover: hover'])
    createFrameDriver()
    const addSpy = vi.spyOn(window, 'addEventListener')

    render(<DeepSpaceScene intensity='soft' />)

    const types = addSpy.mock.calls.map((call) => call[0])
    expect(types).not.toContain('pointermove')
  })
})
