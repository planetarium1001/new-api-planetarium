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
 * PRD ac-6: the auth shell paints one page-level scene, measured against the
 * viewport.
 *
 * The login page used to mount the shared sky and the deep-space scene inside
 * the brand column (`scoped`/`containerRef`), where `overflow-hidden` clipped
 * them: the form half had no backdrop at all and had to be separated by a 1px
 * border. 0.0.7 hoists both mounts to `auth-layout.tsx` and measures the window,
 * so all six `AuthLayout` pages share one scene and a collapsed `<lg` brand bar
 * can no longer shrink the scene (or drop its horizon) with a 56px box.
 *
 * This suite proves the viewport wiring without a browser: the canvases carry
 * the window size, not the 45 % column size.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getAmbientMountCount, resetAmbientMounts } from '@/components/ambient'
import { installCanvasStubHooks } from '@/components/ambient/__tests__/test-support'
import { DPR_MAX } from '@/components/ambient/lib/sky-dust-layer'
import { INK_SCALE } from '@/components/ambient/lib/sky-ink-layer'
import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { AuthLayout } from '../auth-layout'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: (props: { to?: string; children?: React.ReactNode }) => (
    <a href={props.to}>{props.children}</a>
  ),
}))

installCanvasStubHooks()

/** Viewport the suite renders the scene against (a 1440px desktop window). */
const VIEWPORT_WIDTH = 1440
const VIEWPORT_HEIGHT = 900
/** Width of the 45 % brand column — the box the scene must *not* use. */
const BRAND_COLUMN_WIDTH = Math.round(VIEWPORT_WIDTH * 0.45)

const originalInnerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth')
const originalInnerHeight = Object.getOwnPropertyDescriptor(
  window,
  'innerHeight'
)

function setViewportSize(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: width,
  })
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: height,
  })
}

beforeEach(() => {
  setViewportSize(VIEWPORT_WIDTH, VIEWPORT_HEIGHT)
  useSystemConfigStore.setState({
    loading: false,
    config: {
      systemName: '星枢',
      logo: '/planetarium-logo.png',
      currency: { ...DEFAULT_CURRENCY_CONFIG },
    },
  })
})

afterEach(() => {
  resetAmbientMounts()
  vi.restoreAllMocks()
  if (originalInnerWidth) {
    Object.defineProperty(window, 'innerWidth', originalInnerWidth)
  }
  if (originalInnerHeight) {
    Object.defineProperty(window, 'innerHeight', originalInnerHeight)
  }
})

function renderAuthLayout() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <AuthLayout>
        <form aria-label='auth probe' />
      </AuthLayout>
    </QueryClientProvider>
  )
}

describe('auth page-level ambient scene', () => {
  it('renders one shared sky with a canvas pair for the whole page', () => {
    const { container } = renderAuthLayout()

    const sky = container.querySelector('[data-ambient-sky]')
    expect(sky).toHaveAttribute('data-ambient-variant', 'app')
    expect(sky).toHaveAttribute('data-ambient-scope', 'viewport')
    expect(container.querySelector('[data-ambient-glow]')).not.toBeNull()
    // Two ambient canvases plus the deep-space scene canvas, which is a
    // *sibling* of the sky so the ambient pair keeps its own budget.
    expect(container.querySelectorAll('canvas')).toHaveLength(3)
    expect(sky).not.toContainElement(
      container.querySelector('[data-deep-space]')
    )
    expect(getAmbientMountCount()).toBe(1)
  })

  it('sizes the ambient canvases to the window instead of the brand column', () => {
    const { container } = renderAuthLayout()

    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX)
    const dust = container.querySelector<HTMLCanvasElement>(
      '[data-ambient-dust]'
    )
    const ink = container.querySelector<HTMLCanvasElement>('[data-ambient-ink]')

    expect(dust?.width).toBe(Math.round(VIEWPORT_WIDTH * dpr))
    expect(dust?.height).toBe(Math.round(VIEWPORT_HEIGHT * dpr))
    // Half-resolution ink layer, exactly like the app shell and the hero.
    expect(ink?.width).toBe(Math.max(1, Math.round(VIEWPORT_WIDTH * INK_SCALE)))
    expect(ink?.height).toBe(
      Math.max(1, Math.round(VIEWPORT_HEIGHT * INK_SCALE))
    )
    // The old contract sized these against the 45 % column.
    expect(dust?.width).not.toBe(Math.round(BRAND_COLUMN_WIDTH * dpr))
  })

  it('mounts the deep-space scene against the viewport as well', () => {
    const { container } = renderAuthLayout()

    const scene = container.querySelector('[data-deep-space]')
    const sceneCanvas = container.querySelector<HTMLCanvasElement>(
      '[data-deep-space-canvas]'
    )
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX)

    // No `scoped`: the scene fills the window, so the `<lg` brand bar (≈56px
    // tall) can no longer starve it of a horizon.
    expect(scene).toHaveAttribute('data-deep-space-scope', 'viewport')
    expect(scene).toHaveAttribute('data-deep-space-intensity', 'full')
    expect(scene).toHaveAttribute('aria-hidden', 'true')
    expect(sceneCanvas?.width).toBe(Math.round(VIEWPORT_WIDTH * dpr))
    expect(sceneCanvas?.height).toBe(Math.round(VIEWPORT_HEIGHT * dpr))
  })

  it('composes the horizon for the auth page instead of the hero', () => {
    const { container } = renderAuthLayout()

    const scene = container.querySelector('[data-deep-space]')
    // `placement='brand'` moves the horizon out from under the glass panel; it
    // is a layout choice of this page, not a container scope: still viewport.
    expect(scene).toHaveAttribute('data-deep-space-placement', 'brand')
    expect(scene).toHaveAttribute('data-deep-space-scope', 'viewport')
  })

  it('keeps the whole horizon inside the 45% brand column at desktop width', () => {
    const { container } = renderAuthLayout()

    const published = (
      container
        .querySelector('[data-deep-space]')
        ?.getAttribute('data-deep-space-hole') ?? ''
    )
      .split(',')
      .map((part) => Number(part))
    const [holeX, holeY, radius] = published

    // jsdom has no layout: the engine measures the window, which this suite pins
    // to 1440×900, so the published resting horizon is the brand placement's
    // 0.28W / 0.32H / 0.082·min(W, H).
    expect(published).toHaveLength(3)
    expect(holeX).toBe(403)
    expect(holeY).toBe(288)
    expect(radius).toBe(74)
    // The point of the placement: horizon (and its disk) stay on the brand side
    // of the 45% seam, so the glass panel's backdrop is sky + nebula only.
    expect(holeX + radius).toBeLessThanOrEqual(VIEWPORT_WIDTH * 0.45)
  })

  it('paints the resting frame under reduced motion and releases the engine on unmount', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')
    const { unmount } = renderAuthLayout()

    expect(rafSpy).not.toHaveBeenCalled()

    unmount()
    expect(getAmbientMountCount()).toBe(0)
  })

  it('keeps the bespoke auth-only decoration out of the page', () => {
    const { container } = renderAuthLayout()

    expect(container.querySelector('[data-slot="auth-star-dust"]')).toBeNull()
    expect(container.querySelector('[data-slot="auth-brand-glow"]')).toBeNull()
    // The scene lives on the shell's backdrop layer, not inside the brand
    // column: no per-column backdrop is left behind.
    const backdrop = container.querySelector('[data-slot="auth-backdrop"]')
    expect(backdrop).toHaveAttribute('aria-hidden', 'true')
    expect(backdrop).toHaveClass('pointer-events-none')
    expect(
      container.querySelector('[data-slot="auth-brand-backdrop"]')
    ).toBeNull()
    expect(
      backdrop?.querySelectorAll(
        'a, button, input, select, textarea, [tabindex]'
      )
    ).toHaveLength(0)
  })
})
