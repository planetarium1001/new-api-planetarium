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
 * Home branch ↔ ambient rendition contract (code audit P1-1).
 *
 * - The default hero branch renders `PublicLayout ambientVariant='landing'`: the
 *   layout owns the canvas pair and the hero drives the single loop on it, so
 *   the layout must not mount a second engine.
 * - Every other branch (loading, iframe URL, HTML/Markdown override) has no hero
 *   to drive the canvases, so it must use the layout-driven `app` rendition;
 *   otherwise both canvases stay permanently blank.
 *
 * The data hook is replaced so the cases can drive the five branches directly;
 * the real hook (request + localStorage) is covered by `home.test.tsx`.
 */
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { getAmbientMountCount, resetAmbientMounts } from '@/components/ambient'
import { installCanvasStubHooks } from '@/components/ambient/__tests__/test-support'
import { DPR_MAX } from '@/components/ambient/lib/sky-dust-layer'
import { INK_SCALE } from '@/components/ambient/lib/sky-ink-layer'

import { Home } from '..'

type HomePageContentState = {
  content: string
  isLoaded: boolean
  isUrl: boolean
}

const homeContent = vi.hoisted<{ current: HomePageContentState }>(() => ({
  current: { content: '', isLoaded: true, isUrl: false },
}))

vi.mock('@/features/home/hooks', () => ({
  useHomePageContent: () => homeContent.current,
}))

// The home route only needs the public layout; the barrel otherwise pulls in the
// whole authenticated shell.
vi.mock('@/components/layout', async () => {
  const { PublicLayout } =
    await import('@/components/layout/components/public-layout')
  return { PublicLayout }
})

vi.mock('@/components/layout/components/public-header', () => ({
  PublicHeader: () => null,
}))

vi.mock('@/components/layout/components/footer', () => ({
  Footer: () => <footer data-testid='home-footer' />,
}))

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: (props: { to?: string; children?: React.ReactNode }) => (
    <a href={props.to}>{props.children}</a>
  ),
}))

installCanvasStubHooks()

/** Canvas backing-store width the ambient engine writes on init/resize. */
const DUST_WIDTH = Math.round(
  window.innerWidth * Math.min(window.devicePixelRatio || 1, DPR_MAX)
)
const INK_WIDTH = Math.max(1, Math.round(window.innerWidth * INK_SCALE))

function setHomeContent(state: HomePageContentState): void {
  homeContent.current = state
}

afterEach(() => {
  setHomeContent({ content: '', isLoaded: true, isUrl: false })
  resetAmbientMounts()
})

function getSingleSky(
  container: HTMLElement,
  variant: 'app' | 'landing',
  canvases: number
): Element {
  const skies = container.querySelectorAll('[data-ambient-sky]')
  expect(skies).toHaveLength(1)
  expect(skies[0]).toHaveAttribute('data-ambient-variant', variant)
  expect(container.querySelectorAll('canvas')).toHaveLength(canvases)
  return skies[0]
}

/**
 * No hero on the branch: the layout itself must run the engine, and the canvases
 * must already carry the viewport-sized backing store it writes on init. These
 * branches keep the plain starfield: the deep-space scene belongs to the landing
 * page only (PRD ac-10).
 */
function expectLayoutDrivenBackdrop(container: HTMLElement): void {
  const sky = getSingleSky(container, 'app', 2)
  expect(sky).toContainElement(container.querySelector('[data-ambient-glow]'))
  // App pages must not expose the landing-only legacy attributes.
  expect(container.querySelector('[data-landing-sky]')).toBeNull()
  expect(container.querySelector('[data-landing-dust]')).toBeNull()
  expect(container.querySelector('[data-deep-space]')).toBeNull()

  const dust = container.querySelector<HTMLCanvasElement>('[data-ambient-dust]')
  const ink = container.querySelector<HTMLCanvasElement>('[data-ambient-ink]')
  expect(dust?.width).toBe(DUST_WIDTH)
  expect(ink?.width).toBe(INK_WIDTH)
  expect(getAmbientMountCount()).toBe(1)
}

/**
 * Hero branch: one sky, one canvas pair, plus the deep-space scene as a *sibling*
 * (never a child) of that sky — three canvases in total, all decorative.
 */
function expectHeroDrivenBackdrop(container: HTMLElement): void {
  const sky = getSingleSky(container, 'landing', 3)
  expect(sky).toContainElement(container.querySelector('[data-ambient-dust]'))
  expect(sky).toContainElement(container.querySelector('[data-ambient-ink]'))
  expect(container.querySelector('[data-ambient-glow]')).toBeNull()

  // The hero's `LandingMotion` initialized the shared pair; the layout did not
  // claim a second self-driving engine.
  const dust = container.querySelector<HTMLCanvasElement>('[data-ambient-dust]')
  const ink = container.querySelector<HTMLCanvasElement>('[data-ambient-ink]')
  expect(dust?.width).toBe(DUST_WIDTH)
  expect(ink?.width).toBe(INK_WIDTH)
  expect(getAmbientMountCount()).toBe(0)

  const scene = container.querySelector('[data-deep-space]')
  expect(scene).toHaveAttribute('data-deep-space-intensity', 'full')
  expect(scene).toHaveAttribute('data-deep-space-scope', 'viewport')
  expect(scene).toHaveAttribute('aria-hidden', 'true')
  expect(sky?.contains(scene)).toBe(false)
  expect(container.querySelectorAll('[data-deep-space-canvas]')).toHaveLength(1)
}

describe('home branches without a hero use the layout-driven backdrop', () => {
  it('uses the app rendition while the home page content is loading', () => {
    setHomeContent({ content: '', isLoaded: false, isUrl: false })
    const { container } = render(<Home />)

    expectLayoutDrivenBackdrop(container)
    expect(screen.getByText('Loading...')).toBeInTheDocument()
    expect(container.querySelector('[data-testid="home-footer"]')).toBeNull()
  })

  it('uses the app rendition for an iframe home page URL', () => {
    setHomeContent({
      content: 'https://example.com/embed',
      isLoaded: true,
      isUrl: true,
    })
    const { container } = render(<Home />)

    expectLayoutDrivenBackdrop(container)
    expect(screen.getByTitle('Custom Home Page')).toHaveAttribute(
      'src',
      'https://example.com/embed'
    )
  })

  it('uses the app rendition for an HTML home page override', () => {
    setHomeContent({
      content: '<p>HTML home</p>',
      isLoaded: true,
      isUrl: false,
    })
    const { container } = render(<Home />)

    expectLayoutDrivenBackdrop(container)
    const customContent = container.querySelector('.custom-home-content')
    expect(customContent).not.toBeNull()
    expect(customContent?.shadowRoot?.textContent).toContain('HTML home')
  })

  it('uses the app rendition for a Markdown home page override', () => {
    setHomeContent({
      content: '# Markdown home',
      isLoaded: true,
      isUrl: false,
    })
    const { container } = render(<Home />)

    expectLayoutDrivenBackdrop(container)
    expect(container.querySelector('.custom-home-content')).toHaveTextContent(
      'Markdown home'
    )
  })
})

describe('the default hero branch keeps the hero-driven backdrop', () => {
  it('renders the landing rendition and lets the hero drive the only loop', () => {
    const { container } = render(<Home />)

    expectHeroDrivenBackdrop(container)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.getByTestId('home-footer')).toBeInTheDocument()
    // One hero section only: the backdrop must not add a second page section.
    expect(container.querySelectorAll('section')).toHaveLength(1)
  })
})

describe('home backdrop lifetime', () => {
  it('keeps the app rendition and canvas pair when loading resolves into a custom page', () => {
    setHomeContent({ content: '', isLoaded: false, isUrl: false })
    const view = render(<Home />)
    const dust = view.container.querySelector('[data-ambient-dust]')
    expect(dust).toBeInstanceOf(HTMLCanvasElement)
    expectLayoutDrivenBackdrop(view.container)

    setHomeContent({
      content: '# Markdown home',
      isLoaded: true,
      isUrl: false,
    })
    view.rerender(<Home />)

    // Same branch rendition: the layout-owned backdrop is never rebuilt.
    expect(view.container.querySelector('[data-ambient-dust]')).toBe(dust)
    expectLayoutDrivenBackdrop(view.container)
  })

  it('hands the same canvas pair and the single loop over when loading resolves into the hero', () => {
    setHomeContent({ content: '', isLoaded: false, isUrl: false })
    const view = render(<Home />)
    const dust = view.container.querySelector('[data-ambient-dust]')
    expect(dust).toBeInstanceOf(HTMLCanvasElement)
    expectLayoutDrivenBackdrop(view.container)

    setHomeContent({ content: '', isLoaded: true, isUrl: false })
    view.rerender(<Home />)

    // The canvas DOM survives the rendition switch; only the engine owner
    // changes (layout → hero), so the document still has one sky and one pair.
    expect(view.container.querySelector('[data-ambient-dust]')).toBe(dust)
    expectHeroDrivenBackdrop(view.container)
  })
})
