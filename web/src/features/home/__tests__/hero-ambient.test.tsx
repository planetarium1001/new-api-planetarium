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
 * PRD ac-1 / design §A: the landing hero never mounts its own backdrop. It
 * reads the layout-owned canvas pair from `AmbientCanvasProvider` and drives
 * the single landing loop on those canvases, so the document keeps one sky and
 * one engine.
 *
 * The integration case proves the wiring by behaviour: the canvases rendered by
 * `PublicLayout` receive the viewport size that only `LandingMotion` writes
 * when it initializes the renderer on them.
 */
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { getAmbientMountCount, resetAmbientMounts } from '@/components/ambient'
import {
  createFrameDriver,
  installCanvasStubHooks,
  stubMatchMedia,
} from '@/components/ambient/__tests__/test-support'
import { DPR_MAX } from '@/components/ambient/lib/sky-dust-layer'
import { INK_SCALE } from '@/components/ambient/lib/sky-ink-layer'
import { PublicLayout } from '@/components/layout/components/public-layout'

import { Hero } from '../components/sections/hero'

vi.mock('@/components/layout/components/public-header', () => ({
  PublicHeader: () => null,
}))

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: (props: { to?: string; children?: React.ReactNode }) => (
    <a href={props.to}>{props.children}</a>
  ),
}))

installCanvasStubHooks()

afterEach(() => {
  resetAmbientMounts()
  vi.unstubAllGlobals()
})

describe('hero outside a landing layout', () => {
  it('renders the hero content without mounting a backdrop of its own', () => {
    const { container } = render(<Hero isAuthenticated={false} />)

    expect(container.querySelector('[data-ambient-sky]')).toBeNull()
    expect(container.querySelectorAll('canvas')).toHaveLength(0)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(getAmbientMountCount()).toBe(0)
  })
})

describe('hero on a landing page', () => {
  it('runs exactly one backdrop loop on the shared canvas pair', () => {
    stubMatchMedia([])
    const driver = createFrameDriver()

    render(
      <PublicLayout ambientVariant='landing' showMainContainer={false}>
        <Hero isAuthenticated={false} />
      </PublicLayout>
    )

    // The hero's landing engine is the only loop; a second (layout) engine would
    // queue a second frame for the same document.
    expect(getAmbientMountCount()).toBe(0)
    expect(driver.pending()).toBe(1)

    driver.run(2)
    expect(driver.pending()).toBe(1)
  })

  it('drives the layout-owned canvas pair instead of rendering a second sky', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')

    const { container } = render(
      <PublicLayout ambientVariant='landing' showMainContainer={false}>
        <Hero isAuthenticated={false} />
      </PublicLayout>
    )

    expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    expect(container.querySelectorAll('canvas')).toHaveLength(2)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()

    // `LandingMotion` initialized `SkyRenderer` on these exact canvases: the
    // resting frame sizes them, while an unclaimed pair would keep the jsdom
    // default of 300×150.
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX)
    const dust = container.querySelector<HTMLCanvasElement>(
      '[data-ambient-dust]'
    )
    const ink = container.querySelector<HTMLCanvasElement>('[data-ambient-ink]')
    expect(dust?.width).toBe(Math.round(window.innerWidth * dpr))
    expect(ink?.width).toBe(
      Math.max(1, Math.round(window.innerWidth * INK_SCALE))
    )

    // Only the hero's landing loop runs on the layout canvases; the layout did
    // not claim a second (in-app) ambient engine.
    expect(getAmbientMountCount()).toBe(0)
    // Resting frame only: the reduced-motion default schedules no frame.
    expect(rafSpy).not.toHaveBeenCalled()
  })
})
