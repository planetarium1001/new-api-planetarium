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
 * PRD ac-4 / design R1: the sidebar footer card is the console's single
 * identity entry.
 *
 * 星枢 0.0.7 deleted the header avatar dropdown, so this card is the only place
 * an account menu can be reached — which also makes it the only place a session
 * can be ended. The tests below protect that: the trigger is the whole card
 * (expanded) or the avatar (collapsed rail), the item set is exactly the retired
 * dropdown's, visibility follows the sidebar module switches, and Sign out opens
 * the `SignOutDialog`.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SidebarProvider } from '@/components/ui/sidebar'
import { ROLE } from '@/lib/roles'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { SidebarAccountCard } from '../components/sidebar-account-card'

const { navigateMock } = vi.hoisted(() => ({ navigateMock: vi.fn() }))

// The card navigates instead of rendering links, so the router's imperative API
// is replaced at its module boundary. Nothing else from the router is used here.
vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return { ...actual, useNavigate: () => navigateMock }
})

const USER = {
  id: 7,
  username: 'ada',
  display_name: 'Ada Lovelace',
  role: ROLE.USER,
  quota: 2_500_000,
  used_quota: 500_000,
}

beforeEach(() => {
  document.cookie = 'sidebar_state=; path=/; max-age=0'
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useAuthStore.getState().auth.setUser({ ...USER })
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
})

afterEach(() => {
  navigateMock.mockClear()
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  document.cookie = 'sidebar_state=; path=/; max-age=0'
})

function createQueryClient(status: Record<string, unknown> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, {
    system_name: 'Planetarium',
    version: 'v1.0.0',
    SidebarModulesAdmin: '',
    ...status,
  })
  return client
}

function renderCard(
  options: { expanded?: boolean; status?: Record<string, unknown> } = {}
) {
  const client = createQueryClient(options.status)
  render(
    <QueryClientProvider client={client}>
      <SidebarProvider defaultOpen={options.expanded ?? true}>
        <SidebarAccountCard />
      </SidebarProvider>
    </QueryClientProvider>
  )
}

function accountCard(): HTMLElement {
  const card = document.querySelector('[data-slot="sidebar-account"]')
  if (!(card instanceof HTMLElement)) {
    throw new Error('sidebar account card is missing')
  }
  return card
}

function accountTrigger(): HTMLElement {
  return screen.getByRole('button', { name: 'Account menu' })
}

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(accountTrigger())
  return await screen.findByRole('menu')
}

function menuItemTexts(): (string | null)[] {
  return screen.getAllByRole('menuitem').map((item) => item.textContent)
}

describe('account menu trigger', () => {
  it('makes the whole expanded card the menu trigger', async () => {
    renderCard()

    expect(accountTrigger()).toBe(accountCard())
    expect(accountCard()).toHaveAttribute('data-collapsed', 'false')
    expect(accountTrigger()).toHaveAttribute('aria-haspopup', 'menu')
    expect(accountTrigger()).toHaveAttribute('aria-expanded', 'false')
  })

  it('keeps the avatar as the trigger when the rail is collapsed', async () => {
    renderCard({ expanded: false })

    const trigger = accountTrigger()
    expect(trigger).toBe(accountCard())
    expect(trigger).toHaveAttribute('data-collapsed', 'true')
    // Collapsed keeps only the avatar glyph; the name is the native tooltip.
    expect(within(trigger).getByText('A')).toBeInTheDocument()
    expect(trigger).toHaveAttribute('title', 'Ada Lovelace')
    expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument()
  })

  it('shrinks the collapsed trigger to a circular 40px hotspot', () => {
    renderCard({ expanded: false })

    // The 56px rail holds a 40px content box; the hover/open background has to
    // be a circle centred on the 32px avatar instead of a full-width card.
    expect(accountTrigger()).toHaveClass(
      'mx-auto',
      'size-10',
      'rounded-full',
      'items-center',
      'justify-center',
      'p-0'
    )
    expect(accountTrigger()).not.toHaveClass('w-full')
  })

  it('keeps the expanded trigger a full-width card', () => {
    renderCard()

    expect(accountTrigger()).toHaveClass('w-full', 'rounded-lg')
    expect(accountTrigger()).not.toHaveClass('size-10')
    expect(accountTrigger()).not.toHaveClass('justify-center')
  })

  it('centres the collapsed avatar row inside the circular hotspot', () => {
    renderCard({ expanded: false })

    // The avatar row is full-width by default; centring it keeps the 32px
    // avatar on the same x axis as the 32px nav icons (rail centre).
    expect(accountTrigger().querySelector('span')).toHaveClass('justify-center')
  })

  it('keeps the expanded avatar row left aligned with its text', () => {
    renderCard()

    expect(accountTrigger().querySelector('span')).not.toHaveClass(
      'justify-center'
    )
  })

  it('keeps the circular hotspot while the menu is open', async () => {
    const user = userEvent.setup()
    renderCard({ expanded: false })

    await openMenu(user)

    // Opening the menu changes the background colour, not the trigger box.
    expect(accountTrigger()).toHaveClass('size-10', 'rounded-full', 'p-0')
    expect(accountTrigger()).toHaveAttribute('aria-expanded', 'true')
  })

  it('reports the open state on the trigger once the menu is open', async () => {
    const user = userEvent.setup()
    renderCard()

    await openMenu(user)

    expect(accountTrigger()).toHaveAttribute('aria-expanded', 'true')
  })

  it('opens from the collapsed rail too', async () => {
    const user = userEvent.setup()
    renderCard({ expanded: false })

    await openMenu(user)

    expect(
      screen.getByRole('menuitem', { name: 'Profile' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('menuitem', { name: 'Sign out' })
    ).toBeInTheDocument()
  })
})

describe('menu item set', () => {
  it('offers Profile, Security & Access and Wallet for a normal account by default', async () => {
    const user = userEvent.setup()
    renderCard()

    await openMenu(user)

    // 星枢 0.0.8 (PRD ac-8): `personal.security` is on by default now that the
    // security page carries the real login email binding and 2FA, and System
    // Settings still needs super admin.
    expect(menuItemTexts()).toEqual([
      'Profile',
      'Security & Access',
      'Wallet',
      'Sign out',
    ])
  })

  it('hides Security & Access when the sidebar module is explicitly disabled', async () => {
    const user = userEvent.setup()
    renderCard({
      status: { SidebarModulesAdmin: '{"personal":{"security":false}}' },
    })

    await openMenu(user)

    expect(menuItemTexts()).toEqual(['Profile', 'Wallet', 'Sign out'])
  })

  it('adds System Settings for a super administrator, in the retired dropdown order', async () => {
    const user = userEvent.setup()
    useAuthStore.getState().auth.setUser({ ...USER, role: ROLE.SUPER_ADMIN })
    renderCard({
      status: { SidebarModulesAdmin: '{"personal":{"security":true}}' },
    })

    await openMenu(user)

    expect(menuItemTexts()).toEqual([
      'Profile',
      'Security & Access',
      'Wallet',
      'System Settings',
      'Sign out',
    ])
  })

  it('drops the wallet entry when the wallet module is disabled but never sign out', async () => {
    const user = userEvent.setup()
    renderCard({
      status: { SidebarModulesAdmin: '{"personal":{"topup":false}}' },
    })

    await openMenu(user)

    // Security & Access stays because `personal.security` defaults on.
    expect(menuItemTexts()).toEqual([
      'Profile',
      'Security & Access',
      'Sign out',
    ])
  })
})

describe('menu destinations', () => {
  it('navigates to the profile page from the Profile item', async () => {
    const user = userEvent.setup()
    renderCard()

    await openMenu(user)
    await user.click(screen.getByRole('menuitem', { name: 'Profile' }))

    expect(navigateMock).toHaveBeenCalledWith({ to: '/profile' })
  })

  it('navigates to the wallet page from the Wallet item', async () => {
    const user = userEvent.setup()
    renderCard()

    await openMenu(user)
    await user.click(screen.getByRole('menuitem', { name: 'Wallet' }))

    expect(navigateMock).toHaveBeenCalledWith({ to: '/wallet' })
  })

  it('navigates to the security page from the Security item', async () => {
    const user = userEvent.setup()
    renderCard({
      status: { SidebarModulesAdmin: '{"personal":{"security":true}}' },
    })

    await openMenu(user)
    await user.click(
      screen.getByRole('menuitem', { name: 'Security & Access' })
    )

    expect(navigateMock).toHaveBeenCalledWith({ to: '/security' })
  })

  it('opens the site section of system settings for a super administrator', async () => {
    const user = userEvent.setup()
    useAuthStore.getState().auth.setUser({ ...USER, role: ROLE.SUPER_ADMIN })
    renderCard()

    await openMenu(user)
    await user.click(screen.getByRole('menuitem', { name: 'System Settings' }))

    expect(navigateMock).toHaveBeenCalledWith({
      to: '/system-settings/site/$section',
      params: { section: 'system-info' },
    })
  })
})

describe('sign out (design R1: the only session exit)', () => {
  it('opens the sign-out confirmation from the Sign out item', async () => {
    const user = userEvent.setup()
    renderCard()

    await openMenu(user)
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))

    // Deleting the header avatar removed the old exit; this dialog is now the
    // one and only way to sign out, so it has to open from here.
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveAccessibleName('Sign out')
    expect(
      within(dialog).getByRole('button', { name: 'Sign out' })
    ).toBeInTheDocument()
  })

  it('dismisses the confirmation without signing out when cancelled', async () => {
    const user = userEvent.setup()
    renderCard()

    await openMenu(user)
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('can be reopened after the confirmation was dismissed', async () => {
    const user = userEvent.setup()
    renderCard()

    await openMenu(user)
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await openMenu(user)
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))

    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
  })
})
