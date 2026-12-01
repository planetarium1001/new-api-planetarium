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
 * PRD ac-1: the public top bar renders the brand and the theme entry, and
 * nothing else.
 *
 * The bar used to carry a sign-in button, the signed-in account dropdown, a
 * notification bell, a desktop link row, a mobile hamburger with a full-screen
 * focus-trapped panel and a second-confirmation sign-in prompt with a countdown.
 * All of it is gone: the console sidebar owns navigation, and identity plus
 * sign-out live in the sidebar footer card (PRD ac-4).
 *
 * Two kinds of assertions protect that, because the risk this unit carries is a
 * *silent* resurrection rather than a visual regression:
 *
 *   1. rendered behavior — exactly two slots, no navigation landmark, no
 *      account/login/notification affordance, for anonymous and signed-in
 *      visitors alike;
 *   2. the source whitelist — the retired modules cannot be imported again, and
 *      the deleted files stay deleted (PRD risk 2: a backend navigation-module
 *      option must not be able to bring the link row back).
 *
 * The router, the system-config hook and the theme entry are replaced at their
 * module boundaries; the header itself is the production code.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/stores/auth-store'

import { PublicHeader, type PublicHeaderProps } from '../public-header'

const SRC_DIR = path.resolve(process.cwd(), 'src')

function readSource(relativePath: string): string {
  return readFileSync(path.join(SRC_DIR, relativePath), 'utf8')
}

const headerSource = readSource(
  'components/layout/components/public-header.tsx'
)

vi.mock('@/hooks/use-system-config', () => ({
  useSystemConfig: () => ({
    systemName: 'Planetarium',
    logo: '/logo.png',
    loading: false,
    logoLoaded: true,
  }),
}))

// The theme entry is a separate module with its own suite; the header only has
// to place it.
vi.mock('@/components/theme-switch', () => ({
  ThemeSwitch: () => <button type='button' aria-label='Open theme settings' />,
}))

beforeEach(() => {
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    writable: true,
    value: 0,
  })
})

afterEach(() => {
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    writable: true,
    value: 0,
  })
})

async function renderHeader(props: PublicHeaderProps = {}) {
  const rootRoute = createRootRoute({
    component: () => <PublicHeader {...props} />,
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  return render(<RouterProvider router={router} />)
}

function headerElement(): HTMLElement {
  const header = document.querySelector('[data-slot="public-header"]')
  if (!(header instanceof HTMLElement)) {
    throw new Error('public header element is missing')
  }
  return header
}

/** The bar row that holds the two slots (brand, actions). */
function barRow(): HTMLElement {
  const row = headerElement().firstElementChild?.firstElementChild
  if (!(row instanceof HTMLElement)) {
    throw new Error('public header row is missing')
  }
  return row
}

function brandSlot(): HTMLElement {
  const brand = document.querySelector('[data-slot="public-header-brand"]')
  if (!(brand instanceof HTMLElement)) {
    throw new Error('public header brand slot is missing')
  }
  return brand
}

function actionsSlot(): HTMLElement {
  const actions = document.querySelector('[data-slot="public-header-actions"]')
  if (!(actions instanceof HTMLElement)) {
    throw new Error('public header actions slot is missing')
  }
  return actions
}

describe('the two-slot whitelist', () => {
  it('renders the brand and the theme entry as the only two slots of the bar', async () => {
    await renderHeader()

    const children = [...barRow().children]
    expect(children).toHaveLength(2)
    expect(children[0]).toBe(brandSlot())
    expect(children[1]).toBe(actionsSlot())

    // Brand: one link with the site name as its accessible name.
    const brandLink = within(brandSlot()).getByRole('link')
    expect(brandLink).toHaveAccessibleName('Planetarium')
    expect(brandLink).toHaveAttribute('href', '/')

    // Actions: exactly the theme entry.
    expect(within(actionsSlot()).getAllByRole('button')).toHaveLength(1)
    expect(
      within(actionsSlot()).getByRole('button', { name: 'Open theme settings' })
    ).toBeInTheDocument()
  })

  it('renders no sign-in, console, docs or dashboard destination', async () => {
    await renderHeader()

    for (const name of ['Sign in', 'Console', 'Docs', 'Dashboard', 'About']) {
      expect(screen.queryByRole('link', { name })).toBeNull()
    }
    // The whole link set is the brand: no second entry survives anywhere.
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it('renders no navigation landmark, notification bell or account entry', async () => {
    await renderHeader()

    expect(screen.queryAllByRole('navigation')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /notifications/i })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull()
    // No avatar fallback glyph either: the account is not in this bar at all.
    expect(headerElement().querySelector('[data-slot="avatar"]')).toBeNull()
  })

  it('renders no hamburger trigger and no modal panel, closed or opened', async () => {
    await renderHeader()

    expect(screen.queryByRole('button', { name: /menu/i })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelector('#public-header-mobile-menu')).toBeNull()
    // The page must not be left inside a scroll lock the bar used to own.
    expect(document.body.style.overflow).toBe('')
  })
})

describe('identity independence', () => {
  it('renders the same two slots for a signed-in super administrator', async () => {
    useAuthStore.getState().auth.setUser({
      id: 7,
      username: 'planetarium',
      display_name: 'Planetarium',
      role: 100,
      quota: 2_500_000,
      used_quota: 1_000_000,
    })

    await renderHeader()

    const children = [...barRow().children]
    expect(children).toHaveLength(2)
    expect(children[0]).toBe(brandSlot())
    expect(children[1]).toBe(actionsSlot())
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull()
    expect(headerElement().querySelector('[data-slot="avatar"]')).toBeNull()
  })
})

describe('brand slot', () => {
  it('links the brand to the configured home url', async () => {
    await renderHeader({ homeUrl: '/about' })

    expect(within(brandSlot()).getByRole('link')).toHaveAttribute(
      'href',
      '/about'
    )
  })

  it('prefers the siteName prop over the configured name', async () => {
    await renderHeader({ siteName: 'Planetarium' })

    expect(within(brandSlot()).getByRole('link')).toHaveAccessibleName(
      'Planetarium'
    )
  })

  it('renders the brand wordmark with the shared theme-wordmark utility', async () => {
    await renderHeader()

    const wordmark = within(brandSlot()).getByTitle('Planetarium')
    // 0.0.8: the public bar matches the footer copyright typing (UI sans via
    // `.theme-wordmark`) instead of its own serif stack with wide tracking.
    expect(wordmark).toHaveClass(
      'theme-wordmark',
      'text-[1.0625rem]',
      'leading-none',
      'font-semibold'
    )
    expect(wordmark).not.toHaveClass('font-serif')
    expect(wordmark).not.toHaveClass('tracking-[0.1em]')
  })

  it('renders nothing beside the brand and the theme entry', async () => {
    await renderHeader()

    // ac-1: two slots, one action. The admin update chip now lives in
    // Settings -> Maintenance, so not even an update signal may reappear here.
    expect(within(actionsSlot()).getAllByRole('button')).toHaveLength(1)
    expect(screen.queryByTestId('system-update')).not.toBeInTheDocument()
    expect(headerSource).not.toContain('SystemUpdateAction')
  })

  it('survives a long site name by truncating the wordmark instead of the bar', async () => {
    await renderHeader({ siteName: 'A very long product name that cannot fit' })

    const wordmark = within(brandSlot()).getByTitle(
      'A very long product name that cannot fit'
    )
    expect(wordmark).toHaveClass('truncate', 'max-w-48')
    // The flexible column may shrink; the action slot never does.
    expect(brandSlot()).toHaveClass('min-w-0', 'flex-1')
    expect(actionsSlot()).toHaveClass('shrink-0')
  })
})

describe('scrolled capsule', () => {
  it('collapses into the compact capsule and keeps both slots visible', async () => {
    await renderHeader()
    expect(barRow()).toHaveClass('h-16')

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      writable: true,
      value: 400,
    })
    fireEvent.scroll(window)

    // Two items only: the capsule must not collapse into nothing, so the row
    // keeps its fixed height and both slots stay rendered side by side.
    expect(barRow()).toHaveClass('h-12', 'rounded-2xl')
    expect(barRow()).not.toHaveClass('h-16')
    expect(within(brandSlot()).getByRole('link')).toBeVisible()
    expect(
      within(actionsSlot()).getByRole('button', { name: 'Open theme settings' })
    ).toBeVisible()
  })

  it('returns to the full-width bar once the page is back at the top', async () => {
    await renderHeader()

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      writable: true,
      value: 400,
    })
    fireEvent.scroll(window)
    expect(barRow()).toHaveClass('h-12')

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      writable: true,
      value: 0,
    })
    fireEvent.scroll(window)

    expect(barRow()).toHaveClass('h-16')
    expect(barRow()).not.toHaveClass('h-12')
  })
})

describe('retired header pipeline (source whitelist)', () => {
  it('imports neither the top-navigation hook nor the nav-module parser', () => {
    // PRD risk 2: the backend module option may only ever be a guard now, so the
    // header must not be able to read it and rebuild the link row.
    expect(headerSource).not.toContain('useTopNavLinks')
    expect(headerSource).not.toContain('use-top-nav-links')
    expect(headerSource).not.toContain('HeaderNavModules')
    expect(headerSource).not.toContain('parseHeaderNavModules')
    expect(headerSource).not.toContain('nav-modules')
    expect(headerSource).not.toContain('top-nav.config')
    expect(headerSource).not.toContain('filterPublicTopNavLinks')
  })

  it('imports none of the retired account, notification or prompt modules', () => {
    expect(headerSource).not.toContain('profile-dropdown')
    expect(headerSource).not.toContain('ProfileDropdown')
    expect(headerSource).not.toContain('notification-popover')
    expect(headerSource).not.toContain('NotificationPopover')
    expect(headerSource).not.toContain('useNotifications')
    expect(headerSource).not.toContain('@/components/dialog')
    expect(headerSource).not.toContain('authPromptTarget')
    expect(headerSource).not.toContain('Sign in required')
  })

  it('keeps no dead switches for the removed regions', () => {
    // Deleted, not hidden: a prop that only toggles dead output is exactly the
    // regression this unit exists to prevent.
    for (const deadSwitch of [
      'showAuthButtons',
      'showThemeSwitch',
      'showNotifications',
      'showNavigation',
      'navLinks',
      'mobileLinks',
      'navContent',
      'leftContent',
      'rightContent',
    ]) {
      expect(headerSource).not.toContain(deadSwitch)
    }
  })

  it('leaves no mobile-dialog machinery behind', () => {
    expect(headerSource).not.toContain('aria-modal')
    expect(headerSource).not.toContain('MOBILE_MENU_ID')
    expect(headerSource).not.toContain('getFocusableElements')
    expect(headerSource).not.toContain('useMediaQuery')
  })

  it('keeps the deleted modules deleted on disk', () => {
    for (const retired of [
      'components/layout/components/public-navigation.tsx',
      'components/layout/config/top-nav.config.ts',
      'hooks/use-top-nav-links.ts',
      'components/profile-dropdown.tsx',
    ]) {
      expect(existsSync(path.join(SRC_DIR, retired)), retired).toBe(false)
    }
  })
})
