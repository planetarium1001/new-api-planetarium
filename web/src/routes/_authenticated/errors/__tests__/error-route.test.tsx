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
 * PRD ac-5: the authenticated error page keeps its own header but loses the
 * account entry.
 *
 * This route renders a *second* header inside the shell, so it was the one place
 * where an avatar trigger could survive the top-bar cleanup. The console keeps
 * exactly one identity entry — the sidebar footer card — so this header now
 * carries the theme entry alone, and the error illustrations are unrelated to
 * identity.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SidebarProvider } from '@/components/ui/sidebar'
import { useAuthStore } from '@/stores/auth-store'

import { ErrorPage } from '../$error'

const ROUTE_SOURCE = readFileSync(
  path.resolve(process.cwd(), 'src/routes/_authenticated/errors/$error.tsx'),
  'utf8'
)

// Both header actions pull theme providers the error page does not mount; the
// contract under test is that they are placed and that no account entry joins
// them.
vi.mock('@/components/theme-switch', () => ({
  ThemeSwitch: () => <button type='button' data-testid='theme-switch' />,
}))
vi.mock('@/components/config-drawer', () => ({
  ConfigDrawer: () => <span data-testid='config-drawer' />,
}))

beforeEach(() => {
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useAuthStore.getState().auth.setUser({
    id: 7,
    username: 'planetarium',
    display_name: 'Ada Lovelace',
    role: 100,
    quota: 2_500_000,
    used_quota: 1_000_000,
  })
})

afterEach(() => {
  useAuthStore.setState(useAuthStore.getInitialState(), true)
})

async function renderErrorPage(error: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <SidebarProvider>
        <ErrorPage error={error} />
      </SidebarProvider>
    ),
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({
      initialEntries: [`/errors/${error}`],
    }),
  })
  await router.load()

  render(<RouterProvider router={router} />)
}

function pageHeader(): HTMLElement {
  const header = screen.getByRole('banner')
  expect(header).toBeInstanceOf(HTMLElement)
  return header
}

describe('error page header (ac-5)', () => {
  it('renders the header without any account entry', async () => {
    await renderErrorPage('forbidden')

    const header = pageHeader()
    expect(
      within(header).queryByRole('button', { name: 'Account menu' })
    ).toBeNull()
    // No avatar glyph and no openable menu either — a second identity entry is
    // exactly what this route used to reintroduce.
    expect(header.querySelector('[data-slot="avatar"]')).toBeNull()
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
  })

  it('keeps the theme and preferences entries in the header', async () => {
    await renderErrorPage('forbidden')

    const header = pageHeader()
    expect(within(header).getByTestId('theme-switch')).toBeInTheDocument()
    expect(within(header).getByTestId('config-drawer')).toBeInTheDocument()
    // The collapse trigger still comes from the shared header.
    expect(
      within(header).getByRole('button', { name: 'Toggle sidebar' })
    ).toBeInTheDocument()
  })

  it('keeps the sidebar navigation available for leaving the page', async () => {
    await renderErrorPage('forbidden')

    // The error page lives inside the authenticated shell; the sidebar stays the
    // navigation landmark even though this header shows nothing but actions.
    expect(
      screen.getByRole('button', { name: 'Toggle sidebar' })
    ).toBeInTheDocument()
  })
})

describe('error slug mapping', () => {
  it('renders the unauthorized illustration', async () => {
    await renderErrorPage('unauthorized')

    expect(screen.getByRole('heading', { name: '401' })).toBeInTheDocument()
  })

  it('renders the forbidden illustration', async () => {
    await renderErrorPage('forbidden')

    expect(screen.getByRole('heading', { name: '403' })).toBeInTheDocument()
  })

  it('renders the not-found illustration', async () => {
    await renderErrorPage('not-found')

    expect(screen.getByRole('heading', { name: '404' })).toBeInTheDocument()
  })

  it('renders the general error illustration', async () => {
    await renderErrorPage('internal-server-error')

    expect(
      screen.getByText(/We apologize for the inconvenience\./)
    ).toBeInTheDocument()
  })

  it('renders the maintenance illustration', async () => {
    await renderErrorPage('maintenance-error')

    expect(screen.getByRole('heading', { name: '503' })).toBeInTheDocument()
  })

  it('falls back to the not-found illustration for an unknown slug', async () => {
    await renderErrorPage('something-else')

    expect(screen.getByRole('heading', { name: '404' })).toBeInTheDocument()
  })
})

describe('error page source contract', () => {
  it('imports neither the retired account dropdown nor its module', () => {
    expect(ROUTE_SOURCE).not.toContain('profile-dropdown')
    expect(ROUTE_SOURCE).not.toContain('ProfileDropdown')
  })

  it('keeps the theme entry and the preferences drawer as the header actions', () => {
    expect(ROUTE_SOURCE).toContain('ThemeSwitch')
    expect(ROUTE_SOURCE).toContain('ConfigDrawer')
  })
})
