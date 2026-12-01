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
 * PRD ac-1 / design §A: the public shell owns exactly one ambient backdrop,
 * and the landing rendition hands that backdrop's canvas pair to the page
 * through `AmbientCanvasProvider` instead of letting the page mount its own.
 *
 * These cases protect the layout half of the contract: one sky per render, the
 * provider pointing at the real canvases, the content column stacked above the
 * fixed backdrop, and no second engine for the landing rendition.
 */
import { render } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { getAmbientMountCount, resetAmbientMounts } from '@/components/ambient'
import {
  useAmbientCanvasRefs,
  type AmbientCanvasRefs,
} from '@/components/ambient-canvas-context'
import { installCanvasStubHooks } from '@/components/ambient/__tests__/test-support'
import { PublicLayout } from '@/components/layout/components/public-layout'

// The public header pulls in router state, notifications and site config; the
// layout contract under test only needs it to be a sibling of the content.
vi.mock('@/components/layout/components/public-header', () => ({
  PublicHeader: () => <header data-testid='public-header' />,
}))

installCanvasStubHooks()

let capturedRefs: AmbientCanvasRefs | null = null

function CanvasRefProbe() {
  capturedRefs = useAmbientCanvasRefs()
  return null
}

afterEach(() => {
  capturedRefs = null
  resetAmbientMounts()
})

describe('landing rendition', () => {
  it('renders one landing sky and publishes its canvas pair through context', () => {
    const { container } = render(
      <PublicLayout ambientVariant='landing' showMainContainer={false}>
        <CanvasRefProbe />
        <div data-testid='page-body'>Landing</div>
      </PublicLayout>
    )

    const skies = container.querySelectorAll('[data-ambient-sky]')
    expect(skies).toHaveLength(1)
    expect(skies[0]).toHaveAttribute('data-ambient-variant', 'landing')
    expect(container.querySelectorAll('canvas')).toHaveLength(2)

    // The legacy `data-landing-*` attributes keep the hero styles and existing
    // selectors working while the backdrop is layout-owned.
    expect(container.querySelector('[data-landing-sky]')).toBe(skies[0])
    expect(container.querySelector('[data-landing-dust]')).not.toBeNull()
    expect(container.querySelector('[data-landing-ink]')).not.toBeNull()
    expect(container.querySelector('[data-landing-paper]')).not.toBeNull()

    expect(capturedRefs?.dustCanvasRef.current).toBe(
      container.querySelector('[data-ambient-dust]')
    )
    expect(capturedRefs?.inkCanvasRef.current).toBe(
      container.querySelector('[data-ambient-ink]')
    )
  })

  it('keeps page content in a stacking layer above the fixed backdrop', () => {
    const { container } = render(
      <PublicLayout ambientVariant='landing' showMainContainer={false}>
        <div data-testid='page-body' />
      </PublicLayout>
    )

    const pageBody = container.querySelector('[data-testid="page-body"]')
    const contentLayer = pageBody?.parentElement
    expect(contentLayer).toHaveClass('relative', 'z-10')
    expect(contentLayer).not.toContainElement(
      container.querySelector('[data-ambient-sky]')
    )
  })

  it('does not start its own engine for the landing rendition', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')

    render(
      <PublicLayout ambientVariant='landing' showMainContainer={false}>
        <div />
      </PublicLayout>
    )

    // The hero owns the loop for landing pages; the layout must not race it.
    expect(getAmbientMountCount()).toBe(0)
    expect(rafSpy).not.toHaveBeenCalled()
  })

  it('keeps the same canvas element across a content re-render', () => {
    const { container, rerender } = render(
      <PublicLayout ambientVariant='landing' showMainContainer={false}>
        <div data-testid='page-a' />
      </PublicLayout>
    )
    const dust = container.querySelector('[data-ambient-dust]')

    rerender(
      <PublicLayout ambientVariant='landing' showMainContainer={false}>
        <div data-testid='page-b' />
      </PublicLayout>
    )

    expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    expect(container.querySelector('[data-ambient-dust]')).toBe(dust)
  })
})

describe('app rendition', () => {
  it('mounts its own in-app backdrop by default', () => {
    const { container } = render(
      <PublicLayout showMainContainer={false}>
        <div data-testid='page-body' />
      </PublicLayout>
    )

    const sky = container.querySelector('[data-ambient-sky]')
    expect(sky).toHaveAttribute('data-ambient-variant', 'app')
    expect(container.querySelectorAll('canvas')).toHaveLength(2)
    expect(container.querySelector('[data-ambient-glow]')).not.toBeNull()
    // No landing-only aura and no legacy landing attributes on app pages.
    expect(container.querySelector('.pl-sky-aura')).toBeNull()
    expect(container.querySelector('[data-landing-sky]')).toBeNull()
    expect(getAmbientMountCount()).toBe(1)
  })

  it('keeps page content in a stacking layer above the fixed backdrop', () => {
    const { container } = render(
      <PublicLayout showMainContainer={false}>
        <div data-testid='page-body' />
      </PublicLayout>
    )

    const contentLayer = container.querySelector(
      '[data-testid="page-body"]'
    )?.parentElement
    expect(contentLayer).toHaveClass('relative', 'z-10')
    expect(contentLayer).not.toContainElement(
      container.querySelector('[data-ambient-sky]')
    )
  })
})

describe('deep space rendition', () => {
  it('mounts the interactive scene as a sibling of the shared sky', () => {
    const { container } = render(
      <PublicLayout
        ambientVariant='landing'
        showMainContainer={false}
        deepSpace
      >
        <div data-testid='page-body' />
      </PublicLayout>
    )

    const sky = container.querySelector('[data-ambient-sky]')
    const scene = container.querySelector('[data-deep-space]')
    expect(sky).not.toBeNull()
    expect(scene).not.toBeNull()
    // A sibling, never a child: the ambient "one sky per layout" budget and its
    // two canvases stay intact (PRD ac-9/ac-10).
    expect(sky?.contains(scene)).toBe(false)
    expect(container.querySelectorAll('canvas')).toHaveLength(3)
    expect(container.querySelectorAll('[data-deep-space-canvas]')).toHaveLength(
      1
    )
    expect(scene).toHaveAttribute('data-deep-space-intensity', 'full')
    expect(scene).toHaveAttribute('data-deep-space-scope', 'viewport')
    expect(scene).toHaveAttribute('aria-hidden', 'true')
  })

  it('marks the host so the static aura steps aside for the scene', () => {
    const { container } = render(
      <PublicLayout
        ambientVariant='landing'
        showMainContainer={false}
        deepSpace
      >
        <div data-testid='page-body' />
      </PublicLayout>
    )

    expect(container.firstElementChild).toHaveAttribute(
      'data-deep-space-host',
      'true'
    )
    // The landing rendition keeps rendering the aura layer; the stylesheet is
    // what hides it on a deep-space host (`[data-deep-space-host] .pl-sky-aura`).
    expect(container.querySelector('.pl-sky-aura')).not.toBeNull()
  })

  it('keeps the scene out of the content column', () => {
    const { container } = render(
      <PublicLayout
        ambientVariant='landing'
        showMainContainer={false}
        deepSpace
      >
        <div data-testid='page-body' />
      </PublicLayout>
    )

    const contentLayer = container.querySelector(
      '[data-testid="page-body"]'
    )?.parentElement
    expect(contentLayer).toHaveClass('relative', 'z-10')
    expect(contentLayer).not.toContainElement(
      container.querySelector('[data-deep-space]')
    )
  })

  it('schedules no frame while the visitor prefers reduced motion', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')

    render(
      <PublicLayout
        ambientVariant='landing'
        showMainContainer={false}
        deepSpace
      >
        <div data-testid='page-body' />
      </PublicLayout>
    )

    expect(rafSpy).not.toHaveBeenCalled()
  })

  it('leaves every other public page on the plain starfield', () => {
    const { container } = render(
      <PublicLayout showMainContainer={false}>
        <div data-testid='page-body'>Pricing</div>
      </PublicLayout>
    )

    expect(container.querySelector('[data-deep-space]')).toBeNull()
    expect(container.querySelectorAll('canvas')).toHaveLength(2)
    expect(container.firstElementChild).not.toHaveAttribute(
      'data-deep-space-host'
    )
  })
})

describe('rendition switch', () => {
  /**
   * The home page resolves from the layout-driven `app` rendition (loading /
   * custom content) to the hero-driven `landing` one. The page subtree must stay
   * mounted across that switch — only the backdrop engine ownership changes.
   */
  it('keeps the page subtree and canvas pair when the rendition changes', () => {
    const mountSpy = vi.fn()
    function StatefulPageBody() {
      useEffect(() => {
        mountSpy()
      }, [])
      return <div data-testid='page-body' />
    }

    const { container, rerender } = render(
      <PublicLayout ambientVariant='app' showMainContainer={false}>
        <StatefulPageBody />
      </PublicLayout>
    )
    const pageBody = container.querySelector('[data-testid="page-body"]')
    const dust = container.querySelector('[data-ambient-dust]')
    expect(getAmbientMountCount()).toBe(1)

    rerender(
      <PublicLayout ambientVariant='landing' showMainContainer={false}>
        <StatefulPageBody />
      </PublicLayout>
    )

    expect(container.querySelector('[data-testid="page-body"]')).toBe(pageBody)
    expect(container.querySelector('[data-ambient-dust]')).toBe(dust)
    expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    expect(container.querySelector('[data-ambient-sky]')).toHaveAttribute(
      'data-ambient-variant',
      'landing'
    )
    expect(mountSpy).toHaveBeenCalledTimes(1)
    // The layout must not keep its app engine while the page drives the pair.
    expect(getAmbientMountCount()).toBe(0)
  })
})
