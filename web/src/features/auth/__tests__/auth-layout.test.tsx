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
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { AuthLayout } from '../auth-layout'

const SYSTEM_NAME = '星枢'
const MOTTO = 'Scattered stars become streams; gathered, they become the pivot.'
const BRAND_FOOTNOTE = '© {{year}} Planetarium · 星枢'
const ENDPOINT_LABEL = 'Planetarium service endpoint'

// index.html is copied verbatim into every published snapshot, so the document
// head is part of the brand-surface contract asserted here.
const indexHtml = readFileSync(
  resolve(import.meta.dirname, '../../../../index.html'),
  'utf8'
)

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', {
    'auth.brand.kicker': 'Planetarium',
    'auth.brand.endpoint': ENDPOINT_LABEL,
    'footer.planetarium.brand': BRAND_FOOTNOTE,
    'footer.planetarium.motto': MOTTO,
  })
})

beforeEach(() => {
  // jsdom has no 2d canvas; the decoration engine treats that as "CSS backdrop
  // only", which is enough for the layout contract asserted here.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  useSystemConfigStore.setState({
    loading: false,
    config: {
      systemName: SYSTEM_NAME,
      logo: '/planetarium-logo.png',
      currency: { ...DEFAULT_CURRENCY_CONFIG },
    },
  })
})

/**
 * Minimal stand-in for the sign-in fields: the split layout must not change how
 * the page components own their labels, inputs and submit button.
 */
function ProbeForm() {
  return (
    <form aria-label='auth layout probe'>
      <label htmlFor='probe-email'>Email</label>
      <input id='probe-email' name='email' type='email' />
      <label htmlFor='probe-password'>Password</label>
      <input id='probe-password' name='password' type='password' />
      <button type='submit'>Continue</button>
    </form>
  )
}

async function renderLayout() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const root = createRootRoute({ component: Outlet })
  const indexRoute = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: () => (
      <AuthLayout>
        <ProbeForm />
      </AuthLayout>
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren([indexRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()

  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )

  await screen.findByRole('link', { name: SYSTEM_NAME })
}

function authSlot(slot: string): HTMLElement | null {
  return document.querySelector(`[data-slot="${slot}"]`)
}

describe('auth split layout', () => {
  it('puts the brand panel beside the 480px form column from the lg breakpoint', async () => {
    await renderLayout()

    const shell = authSlot('auth-shell')
    const content = authSlot('auth-content')
    const panel = authSlot('auth-brand-panel')
    const glass = authSlot('auth-glass-panel')
    const column = authSlot('auth-form-column')

    // Layout contract from design §2: the shell is the positioning root that
    // carries the page-level scene, the content layer is the two-column grid
    // from `lg` (one column below it), and the 480px width moved from the form
    // column up to the glass panel that now wraps it.
    expect(shell).toHaveClass('relative')
    expect(content).toHaveClass(
      'relative',
      'z-10',
      'lg:grid',
      'lg:grid-cols-[45%_minmax(0,1fr)]'
    )
    expect(panel).toHaveClass('lg:flex-col')
    expect(glass).toHaveClass(
      'my-auto',
      'w-full',
      'max-w-[480px]',
      'sm:w-[480px]'
    )
    expect(column).not.toHaveClass('max-w-[480px]', 'my-auto')
    expect(
      within(column as HTMLElement).getByRole('form', {
        name: 'auth layout probe',
      })
    ).toBeInTheDocument()
  })

  it('drops the form onto a single translucent glass panel inside the form region', async () => {
    await renderLayout()

    const region = authSlot('auth-form-region')
    const glass = authSlot('auth-glass-panel')
    const column = authSlot('auth-form-column')

    expect(region).toContainElement(glass)
    expect(glass).toContainElement(column)
    // The panel is the surface that separates the form from the scene: flavor
    // card fill (α ≥ 0.66), hairline border, token-driven blur and shadow, so
    // every flavor and both modes follow the palette without a per-flavor rule.
    expect(glass).toHaveClass(
      'rounded-2xl',
      'border',
      'border-[var(--auth-glass-border)]',
      'bg-[var(--auth-glass-fill)]',
      'backdrop-blur-(--auth-glass-blur)',
      'shadow-[var(--auth-glass-shadow)]'
    )
    // One panel per page: the glass is a page-level surface, not a card that
    // each of the six auth screens re-creates.
    expect(
      document.querySelectorAll('[data-slot="auth-glass-panel"]')
    ).toHaveLength(1)
  })

  it('collapses the brand panel to the wordmark below lg', async () => {
    await renderLayout()

    const wordmark = screen.getByRole('link', { name: SYSTEM_NAME })
    expect(wordmark).not.toHaveClass('hidden')

    const story = authSlot('auth-brand-story')
    expect(story).toHaveClass('hidden', 'lg:flex')

    const footnote = authSlot('auth-brand-footnote')
    expect(footnote).toHaveClass('hidden', 'lg:block')
  })

  it('renders the wordmark with the shared theme-wordmark utility', async () => {
    await renderLayout()

    // 星枢 0.0.8 (U03): the brand wordmark uses the Lora-first token and the
    // 500/neutral-tracking utility instead of the Songti serif stack at 600, so
    // the login page and the hero glyphs read as one brand. The global
    // `--font-serif` is untouched.
    const heading = screen.getByRole('heading', { level: 1, name: SYSTEM_NAME })
    expect(heading).toHaveClass('theme-wordmark')
    expect(heading).not.toHaveClass('font-serif', 'font-semibold')
  })

  it('renders the motto, runtime service host and brand footnote in the brand column', async () => {
    await renderLayout()

    const story = authSlot('auth-brand-story') as HTMLElement
    const motto = authSlot('auth-brand-motto') as HTMLElement
    const footnote = authSlot('auth-brand-footnote') as HTMLElement

    expect(motto).toHaveTextContent(MOTTO)
    expect(within(story).getByText(ENDPOINT_LABEL)).toBeInTheDocument()
    // The endpoint is the host the visitor is on, not a compiled-in domain: a
    // deployment's own domain decides what the login page prints.
    expect(within(story).getByText(window.location.host)).toBeInTheDocument()
    expect(footnote).toHaveTextContent(
      `© ${new Date().getFullYear()} Planetarium · 星枢`
    )
    expect(footnote).toHaveTextContent(MOTTO)
  })

  it('paints one viewport-level scene for the whole page', async () => {
    await renderLayout()

    const backdrop = authSlot('auth-backdrop') as HTMLElement
    const sky = backdrop.querySelector('[data-ambient-sky]')

    // Same backdrop component, engine and canvas pair as the home hero and the
    // in-app shell, now measured against the window for the whole page: no
    // `containerRef`, so the form half is backed by the same scene instead of a
    // plain surface cut off by a border.
    expect(sky).toHaveAttribute('data-ambient-variant', 'app')
    expect(sky).toHaveAttribute('data-ambient-scope', 'viewport')
    expect(backdrop.querySelectorAll('canvas')).toHaveLength(2)
    expect(backdrop.querySelector('[data-ambient-dust]')).not.toBeNull()
    expect(backdrop.querySelector('[data-ambient-ink]')).not.toBeNull()
    // One scene per page, mounted by the shell only.
    expect(document.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    // The brand column no longer carries a backdrop of its own.
    expect(authSlot('auth-brand-backdrop')).toBeNull()
    expect(
      (authSlot('auth-brand-panel') as HTMLElement).querySelector(
        '[data-ambient-sky]'
      )
    ).toBeNull()
    // The deep-space scene probes for a 2d context and removes itself when the
    // browser has none (jsdom here), so a visitor without canvas support gets the
    // CSS backdrop instead of an empty rectangle (PRD ac-6).
    expect(backdrop.querySelector('[data-deep-space]')).toBeNull()
    // The bespoke auth-only star canvas and pointer glow are gone.
    expect(authSlot('auth-star-dust')).toBeNull()
    expect(authSlot('auth-brand-glow')).toBeNull()
  })

  it('removes every divider because both halves share one scene', async () => {
    await renderLayout()

    const panel = authSlot('auth-brand-panel') as HTMLElement

    // ac-6: no rule between the brand story and the form. The vertical one went
    // with the split layout, and the collapsed `<lg` bar lost its bottom hairline
    // too: a full-width line across a page whose point is one continuous scene
    // read as a leftover, while the glass panel already separates the form with
    // its own border, fill and shadow.
    expect(panel).not.toHaveClass('lg:border-r')
    expect(panel).not.toHaveClass('border-r')
    expect(panel).not.toHaveClass('border-b')
    expect(panel).not.toHaveClass('border-border/60')
  })

  it('hides the decorative backdrop from assistive tech and the tab order', async () => {
    await renderLayout()

    const backdrop = authSlot('auth-backdrop') as HTMLElement
    expect(backdrop).toHaveAttribute('aria-hidden', 'true')
    expect(backdrop).toHaveClass('pointer-events-none')
    // The cursor-following glow is decoration: it lives inside the backdrop and
    // never receives pointer events, so it cannot cover the form.
    expect(backdrop).toContainElement(
      backdrop.querySelector('[data-ambient-glow]')
    )
    expect(
      backdrop.querySelectorAll(
        'a, button, input, select, textarea, [tabindex]'
      )
    ).toHaveLength(0)
  })

  it('exposes the brand panel as a complementary landmark and the form as main', async () => {
    await renderLayout()

    const panel = screen.getByRole('complementary')
    expect(panel).toBe(authSlot('auth-brand-panel'))

    const main = screen.getByRole('main')
    expect(
      within(main).getByRole('form', { name: 'auth layout probe' })
    ).toBeInTheDocument()
  })

  it('tabs from the brand wordmark into the first form field', async () => {
    const user = userEvent.setup()
    await renderLayout()

    await user.tab()
    expect(screen.getByRole('link', { name: SYSTEM_NAME })).toHaveFocus()

    await user.tab()
    expect(screen.getByLabelText('Email')).toHaveFocus()
  })

  it('keeps a visible focus ring on the brand wordmark link', async () => {
    await renderLayout()

    expect(screen.getByRole('link', { name: SYSTEM_NAME })).toHaveClass(
      'focus-visible:ring-2'
    )
  })
})

describe('site identity neutrality', () => {
  it('ships no deployment domain or preview-image meta tags in index.html', () => {
    // ac-13: the document head travels with every source snapshot; a social
    // preview image or a hardcoded service host would leak the operator's
    // domain into the repository.
    // Assert the absence of *any* absolute URL rather than one known domain:
    // it is the stronger guarantee, and it keeps this guard from having to
    // spell the operator's domain in a file that ships in the public snapshot.
    expect(indexHtml).not.toMatch(/\bhttps?:\/\/[^\s"'<>]+/i)
    expect(indexHtml).not.toMatch(/og:image/)
    expect(indexHtml).not.toMatch(/twitter:image/)
  })
})
