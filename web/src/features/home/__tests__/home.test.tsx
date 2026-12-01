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
import { act, render, screen, waitFor, within } from '@testing-library/react'
import i18next from 'i18next'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'
import { useAuthStore } from '@/stores/auth-store'

import { Home } from '..'

// The layout barrel pulls in the whole authenticated shell; the home page only
// needs the public layout, whose header is stubbed below.
vi.mock('@/components/layout', async () => {
  const { PublicLayout } =
    await import('@/components/layout/components/public-layout')
  return { PublicLayout }
})

vi.mock('@/components/layout/components/public-header', () => ({
  PublicHeader: () => null,
}))

// Network boundary of the admin-provided home page override.
vi.mock('@/features/home/api', () => ({
  getHomePageContent: vi.fn(async () => ({ success: true, data: '' })),
}))

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => ({ status: null, loading: false, error: null }),
}))

vi.mock('@/hooks/use-system-config', () => ({
  useSystemConfig: () => ({
    footerHtml: '',
    systemName: 'Planetarium',
    logo: '/planetarium-logo.png',
    loading: false,
  }),
}))

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: (props: {
    to?: string
    search?: Record<string, unknown>
    children?: React.ReactNode
  }) => (
    <a href={props.to} data-search={JSON.stringify(props.search ?? {})}>
      {props.children}
    </a>
  ),
}))

const EN_MOTTO = en.translation['footer.planetarium.motto']
const ZH_MOTTO = zh.translation['footer.planetarium.motto']
const EN_DESCRIPTION = en.translation['home.landing.description']
const ORIGINAL_GET_CONTEXT = HTMLCanvasElement.prototype.getContext

/** Minimal 2d context: jsdom has no canvas backend, the engine only paints. */
function stubCanvasContext() {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    fillRect: () => undefined,
    clearRect: () => undefined,
    drawImage: () => undefined,
    setTransform: () => undefined,
    beginPath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    stroke: () => undefined,
    arc: () => undefined,
    fill: () => undefined,
  }
}

/** Replace the global reduced-motion preference reported by matchMedia. */
function stubReducedMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }))
}

async function renderHome() {
  const view = render(<Home />)
  await screen.findByRole('heading', { level: 1 })
  // The heading appears on commit; let the mount effects (motion engine) flush
  // before asserting on them.
  await act(async () => undefined)
  return view
}

beforeAll(() => {
  i18next.addResourceBundle('en', 'translation', en.translation, true, true)
  i18next.addResourceBundle('zh', 'translation', zh.translation, true, true)
})

beforeEach(() => {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: () => stubCanvasContext(),
  })
  localStorage.clear()
  useAuthStore.setState((state) => ({ auth: { ...state.auth, user: null } }))
})

afterEach(() => {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: ORIGINAL_GET_CONTEXT,
  })
  vi.unstubAllGlobals()
  useAuthStore.setState((state) => ({ auth: { ...state.auth, user: null } }))
})

describe('single-screen home page', () => {
  it('renders one hero section and the shared footer, and nothing else', async () => {
    const { container } = await renderHome()

    expect(screen.getAllByRole('heading')).toHaveLength(1)
    expect(container.querySelectorAll('section')).toHaveLength(1)
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Planetarium')
  })

  it('renders the hero lede without the removed capability list', async () => {
    const { container } = await renderHome()

    const hero = container.querySelector('#main section') as HTMLElement
    expect(hero).not.toBeNull()
    expect(within(hero).getByText(EN_DESCRIPTION)).toBeInTheDocument()
    expect(within(hero).queryByRole('list')).not.toBeInTheDocument()
  })

  it('reads the slogan once while rendering per-character glyphs', async () => {
    await renderHome()

    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveAccessibleName(EN_MOTTO)
    expect(
      heading.querySelectorAll('[data-landing-char]').length
    ).toBeGreaterThan(0)
    expect(heading.querySelector('[data-landing-line]')).toHaveAttribute(
      'aria-hidden',
      'true'
    )
    // The Latin slogan keeps normal wrapping instead of the two fixed CJK lines.
    expect(heading).toHaveClass('is-long-form')
    expect(heading).not.toHaveClass('is-split')
  })

  it('gives anonymous visitors sign-in as the only call to action', async () => {
    const { container } = await renderHome()

    const cta = screen.getByRole('link', { name: 'Open console' })
    expect(cta).toHaveAttribute('href', '/sign-in')
    // The landing hands sign-in the console as `redirect`: the button promised
    // the console, so authentication must continue there instead of stopping at
    // the default dashboard-less fallback.
    expect(JSON.parse(cta.getAttribute('data-search') ?? '{}')).toEqual({
      redirect: '/dashboard',
    })

    // 星枢 0.0.3: the hero carries exactly one button and the page exposes no
    // pricing destination at all.
    const hero = container.querySelector('#main section') as HTMLElement
    expect(within(hero).getAllByRole('link')).toHaveLength(1)
    expect(screen.queryByRole('link', { name: 'View Pricing' })).toBeNull()
    expect(container.querySelectorAll('a[href="/pricing"]')).toHaveLength(0)
  })

  it('gives signed-in visitors the console as the primary target', async () => {
    useAuthStore.setState((state) => ({
      auth: {
        ...state.auth,
        user: { id: 1, username: 'planetarium', role: 1 },
      },
    }))
    await renderHome()

    const cta = screen.getByRole('link', { name: 'Open console' })
    expect(cta).toHaveAttribute('href', '/dashboard')
    // A signed-in visitor goes straight to the console; no redirect parameter.
    expect(JSON.parse(cta.getAttribute('data-search') ?? '{}')).toEqual({})
  })

  it('hides every decorative backdrop layer from assistive technology', async () => {
    const { container } = await renderHome()

    const sky = container.querySelector('[data-landing-sky]')
    const paper = container.querySelector('[data-landing-paper]')

    expect(sky).toHaveAttribute('aria-hidden', 'true')
    expect(paper).toHaveAttribute('aria-hidden', 'true')
    expect(sky).toContainElement(container.querySelector('[data-landing-dust]'))
    expect(sky).toContainElement(container.querySelector('[data-landing-ink]'))
    // The decorative logo watermark is not exposed as an image either.
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('mounts the deep-space scene behind the hero, hidden from assistive tech', async () => {
    const { container } = await renderHome()

    const scene = container.querySelector('[data-deep-space]')
    expect(scene).toHaveAttribute('data-deep-space-intensity', 'full')
    expect(scene).toHaveAttribute('data-deep-space-scope', 'viewport')
    expect(scene).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelectorAll('[data-deep-space-canvas]')).toHaveLength(
      1
    )
    // Decoration only: it adds no section, no heading and no focusable node.
    expect(container.querySelectorAll('section')).toHaveLength(1)
    expect(
      scene?.querySelectorAll('a, button, input, select, textarea, [tabindex]')
    ).toHaveLength(0)
  })

  it('does not start the animation loop when the visitor prefers reduced motion', async () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')
    await renderHome()

    expect(rafSpy).not.toHaveBeenCalled()
  })

  it('starts the animation loop when motion is allowed', async () => {
    stubReducedMotion(false)
    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(() => 1)
    await renderHome()

    await waitFor(() => expect(rafSpy).toHaveBeenCalled())
  })

  it('switches the hero copy and splits the CJK slogan when the language changes', async () => {
    await renderHome()

    await act(async () => {
      await i18next.changeLanguage('zh')
    })

    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveAccessibleName(ZH_MOTTO)
    expect(heading).toHaveClass('is-split')
    expect(heading.querySelectorAll('[data-landing-line]')).toHaveLength(2)

    await act(async () => {
      await i18next.changeLanguage('en')
    })
  })
})
