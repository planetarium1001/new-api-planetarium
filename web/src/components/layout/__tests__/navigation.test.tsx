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
 * PRD ac-8: navigation is understandable and role-safe — the header is page
 * context plus global actions (no duplicated top nav), the three root zones
 * show only what the role may see, the breadcrumb is route-derived, keyboard
 * order is skip-link → sidebar → content, and the sidebar account card comes
 * from the signed-in user.
 *
 * PRD ac-7 (星枢 0.0.6): the header search entry and its ⌘K command palette are
 * retired, so the header row is exactly page context plus the action cluster
 * and the shortcut must stay inert instead of reopening a palette.
 *
 * PRD ac-4 (星枢 0.0.7): the header cluster lost its avatar trigger, so the
 * console keeps exactly one identity entry — the sidebar footer account card.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { SidebarProvider } from '@/components/ui/sidebar'
import { formatQuota } from '@/lib/format'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { AuthenticatedLayout } from '../components/authenticated-layout'
import { SidebarAccountCard } from '../components/sidebar-account-card'

vi.mock('@/components/ambient', () => ({
  AmbientBackground: () => <div data-testid='ambient-background' />,
}))
vi.mock('@/components/config-drawer', () => ({
  ConfigDrawer: () => <span data-testid='header-theme'>Theme</span>,
}))
vi.mock('@/components/notification-popover', () => ({
  NotificationPopover: () => (
    <span data-testid='header-notifications'>Notifications</span>
  ),
}))
vi.mock('@/hooks/use-notifications', () => ({
  useNotifications: () => ({
    popoverOpen: false,
    setPopoverOpen: vi.fn(),
    unreadCount: 0,
    activeTab: 'notice' as const,
    setActiveTab: vi.fn(),
    notice: null,
    announcements: [],
    loading: false,
  }),
}))

const originalScrollTo = window.scrollTo

const USER = {
  id: 7,
  username: 'ada',
  display_name: 'Ada Lovelace',
  role: 1,
  quota: 2_500_000,
  used_quota: 500_000,
}

beforeEach(() => {
  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    value: () => undefined,
  })
  document.cookie = 'sidebar_state=; path=/; max-age=0'
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  useAuthStore.getState().auth.setUser({ ...USER })
})

afterEach(() => {
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
})

afterAll(() => {
  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    value: originalScrollTo,
  })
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
  client.setQueryData(['model-pricing-config', { issues: true }], [])
  return client
}

async function renderShell(
  initialPath = '/dashboard/overview',
  options: { status?: Record<string, unknown> } = {}
) {
  const client = createQueryClient(options.status)
  const rootRoute = createRootRoute({
    component: () => (
      <AuthenticatedLayout>
        <div data-testid='page-content'>Page</div>
      </AuthenticatedLayout>
    ),
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })
  await router.load()

  const result = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )

  return { ...result, router }
}

function header() {
  return document.querySelector('[data-slot="app-header"]') as HTMLElement
}

function sidebarNav() {
  return screen.getByRole('navigation', { name: 'Sidebar' })
}

function modelSquareLink() {
  return within(sidebarNav()).getByRole('link', { name: 'Model Square' })
}

describe('role-based zones', () => {
  it('hides the admin zone from a normal account', async () => {
    await renderShell()

    const nav = sidebarNav()
    expect(within(nav).getByText('Build & Use')).toBeInTheDocument()
    expect(within(nav).getByText('Account & Security')).toBeInTheDocument()
    expect(within(nav).queryByText('Administration')).not.toBeInTheDocument()
    expect(within(nav).queryByText('Channels')).not.toBeInTheDocument()
  })

  it('renders the three workspace zones in the reference order', async () => {
    await renderShell()

    const labels = [
      ...sidebarNav().querySelectorAll('[data-sidebar="group-label"]'),
    ].map((label) => label.textContent)

    // The reference IA: build & use → finance → account & security; the retired
    // chat zone (playground + chat presets) is gone and the administration zone
    // only exists for operators.
    expect(labels).toEqual(['Build & Use', 'Finance', 'Account & Security'])
  })

  it('shows the admin zone once the account has the admin role', async () => {
    await renderShell()

    act(() => {
      useAuthStore.getState().auth.setUser({ ...USER, role: 10 })
    })

    const nav = sidebarNav()
    await waitFor(() =>
      expect(within(nav).getByText('Administration')).toBeInTheDocument()
    )
    expect(within(nav).getByText('Channels')).toBeInTheDocument()
  })
})

describe('model square entry', () => {
  it('links a normal account to the public pricing catalogue', async () => {
    await renderShell()

    const link = modelSquareLink()
    expect(link).toHaveAttribute('href', '/market')
    expect(within(sidebarNav()).getByText('Build & Use')).toBeInTheDocument()
  })

  it('keeps the entry for an administrator', async () => {
    await renderShell()

    act(() => {
      useAuthStore.getState().auth.setUser({ ...USER, role: 10 })
    })

    await waitFor(() =>
      expect(modelSquareLink()).toHaveAttribute('href', '/market')
    )
  })

  it('fills in the pricing module when the stored console config predates it', async () => {
    // A backend config written before the entry existed only lists the older
    // console modules; the default `pricing: true` must fill the gap so the
    // catalogue does not silently disappear from the sidebar.
    await renderShell('/dashboard/overview', {
      status: {
        SidebarModulesAdmin:
          '{"console":{"enabled":true,"detail":true,"token":true,"log":true}}',
      },
    })

    expect(modelSquareLink()).toHaveAttribute('href', '/market')
  })

  it('honours an explicit pricing disable in the stored console config', async () => {
    await renderShell('/dashboard/overview', {
      status: {
        SidebarModulesAdmin:
          '{"console":{"enabled":true,"detail":true,"pricing":false,"token":true,"log":true}}',
      },
    })

    expect(
      within(sidebarNav()).queryByRole('link', { name: 'Model Square' })
    ).not.toBeInTheDocument()
  })
})

describe('header page context', () => {
  it('moves the system brand into the sidebar header, not the app header', async () => {
    await renderShell()

    const sidebarHeader = document.querySelector(
      '[data-slot="sidebar-header"]'
    ) as HTMLElement
    expect(sidebarHeader).toBeInstanceOf(HTMLElement)
    expect(within(sidebarHeader).getByText('Planetarium')).toBeInTheDocument()
    expect(within(header()).queryByText('Planetarium')).toBeNull()
  })

  it('renders the route breadcrumb instead of the duplicated top navigation', async () => {
    await renderShell('/dashboard/overview')

    const shellHeader = header()
    expect(shellHeader).toBeInstanceOf(HTMLElement)

    const breadcrumb = within(shellHeader).getByRole('navigation', {
      name: 'breadcrumb',
    })
    expect(within(breadcrumb).getByText('Build & Use')).toBeInTheDocument()
    expect(within(breadcrumb).getByText('Workbench')).toBeInTheDocument()

    // Models/Docs/Console moved to the sidebar; the header must not rebuild
    // the old top navigation.
    expect(within(shellHeader).queryByRole('link', { name: 'Docs' })).toBeNull()
    expect(
      within(shellHeader).queryByRole('link', { name: 'Models' })
    ).toBeNull()
    expect(
      within(shellHeader).queryByRole('link', { name: 'Console' })
    ).toBeNull()
  })

  it('keeps balance, notifications and preferences as global actions', async () => {
    await renderShell()

    const shellHeader = header()
    expect(within(shellHeader).getByTestId('header-theme')).toBeInTheDocument()
    expect(
      within(shellHeader).getByTestId('header-notifications')
    ).toBeInTheDocument()
    // The wallet belongs to the header cluster in this console; it links to the
    // wallet page and reads the signed-in balance.
    expect(
      within(shellHeader).getByRole('link', { name: /Balance/ })
    ).toHaveAttribute('href', '/wallet')
  })

  it('keeps identity out of the header and puts the only account entry in the sidebar footer', async () => {
    await renderShell()

    const shellHeader = header()
    // 星枢 0.0.7 (ac-4): the avatar trigger was deleted from this cluster. A
    // second account entry would immediately break the "one identity entry"
    // contract the sidebar card exists to own.
    expect(shellHeader.querySelector('[data-slot="avatar"]')).toBeNull()
    expect(
      within(shellHeader).queryByRole('button', { name: 'Account menu' })
    ).toBeNull()

    const accountTriggers = screen.getAllByRole('button', {
      name: 'Account menu',
    })
    expect(accountTriggers).toHaveLength(1)
    expect(
      accountTriggers[0].closest('[data-slot="sidebar-footer"]')
    ).toBeInstanceOf(HTMLElement)
  })

  it('labels a nested workspace with its three-level trail', async () => {
    await renderShell('/system-settings/site/system-info')

    const breadcrumb = within(header()).getByRole('navigation', {
      name: 'breadcrumb',
    })
    expect(
      within(breadcrumb).getByText('System Administration')
    ).toBeInTheDocument()
    expect(within(breadcrumb).getByText('Site & Branding')).toBeInTheDocument()
    expect(
      within(breadcrumb).getByText('System Information')
    ).toBeInTheDocument()
  })

  it('labels a route whose sidebar entry is hidden by configuration', async () => {
    await renderShell('/usage-logs/task')

    const breadcrumb = within(header()).getByRole('navigation', {
      name: 'breadcrumb',
    })
    // Task logs are hidden from the default sidebar, but the page still needs a
    // title when reached directly.
    expect(within(breadcrumb).getByText('Task Logs')).toBeInTheDocument()
  })

  it('labels the in-console model square from the sidebar registry', async () => {
    await renderShell('/market')

    const breadcrumb = within(header()).getByRole('navigation', {
      name: 'breadcrumb',
    })
    expect(within(breadcrumb).getByText('Build & Use')).toBeInTheDocument()
    expect(within(breadcrumb).getByText('Model Square')).toBeInTheDocument()
  })
})

describe('retired header search', () => {
  it('renders no search control, field or shortcut hint in the header', async () => {
    await renderShell()

    const shellHeader = header()
    expect(
      within(shellHeader).queryByRole('button', { name: /search/i })
    ).toBeNull()
    expect(within(shellHeader).queryByRole('searchbox')).toBeNull()
    // A reintroduced entry could come back as a real input instead of a button.
    expect(shellHeader.querySelector('input')).toBeNull()
    expect(shellHeader.querySelector('kbd')).toBeNull()
  })

  it('keeps ⌘K and Ctrl+K inert instead of reopening the retired palette', async () => {
    const user = userEvent.setup()
    await renderShell()

    await user.keyboard('{Meta>}k{/Meta}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelector('[data-slot="command"]')).toBeNull()

    // Windows/Linux use the same chord, so it must stay inert there too.
    await user.keyboard('{Control>}k{/Control}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelector('[data-slot="command"]')).toBeNull()
  })

  it('lays the header out as page context then actions, with no third zone', async () => {
    await renderShell()

    const row = header().lastElementChild as HTMLElement
    const zones = [...row.children]

    // Retiring the centred search field leaves exactly two zones: the left
    // page context and the right action cluster.
    expect(zones).toHaveLength(2)
    expect(zones[0]).toContainElement(
      within(header()).getByRole('navigation', { name: 'breadcrumb' })
    )
    expect(zones[1]).toContainElement(
      within(header()).getByTestId('header-theme')
    )
  })
})

describe('keyboard order', () => {
  it('orders skip link → sidebar → content in the DOM', async () => {
    await renderShell()

    const skipLink = screen.getByRole('link', { name: 'Skip to Main' })
    const content = document.querySelector('#content')
    const firstSidebarLink = sidebarNav().querySelector('a[href]')

    expect(skipLink).toHaveAttribute('href', '#content')
    expect(content).toBeInstanceOf(HTMLElement)
    expect(firstSidebarLink).toBeInstanceOf(HTMLElement)

    expect(
      skipLink.compareDocumentPosition(firstSidebarLink as HTMLElement) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeGreaterThan(0)
    expect(
      (firstSidebarLink as HTMLElement).compareDocumentPosition(
        content as HTMLElement
      ) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeGreaterThan(0)

    await userEvent.tab()
    expect(skipLink).toHaveFocus()
  })
})

/**
 * Render the sidebar account card on its own.
 *
 * The card is interactive since 0.0.7 (a menu trigger), so it needs the router
 * (navigation targets) and the status query (module visibility) that the shell
 * normally provides.
 */
async function renderAccountCard(options: { defaultOpen?: boolean } = {}) {
  const client = createQueryClient()
  const rootRoute = createRootRoute({
    component: () => (
      <SidebarProvider defaultOpen={options.defaultOpen ?? true}>
        <SidebarAccountCard />
      </SidebarProvider>
    ),
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ['/dashboard/overview'] }),
  })
  await router.load()

  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

describe('sidebar account card', () => {
  it('shows the signed-in name, role, balance and used/total', async () => {
    await renderAccountCard()

    const card = document.querySelector('[data-slot="sidebar-account"]')
    expect(card).toBeInstanceOf(HTMLElement)
    const scope = within(card as HTMLElement)

    expect(scope.getByText('Ada Lovelace')).toBeInTheDocument()
    expect(scope.getByText('User')).toBeInTheDocument()
    expect(scope.getByText(formatQuota(USER.quota))).toBeInTheDocument()
    expect(card).toHaveTextContent(
      `Used ${formatQuota(USER.used_quota)} / Total ${formatQuota(USER.quota + USER.used_quota)}`
    )
  })

  it('keeps only the avatar initial when the rail is collapsed', async () => {
    await renderAccountCard({ defaultOpen: false })

    const card = document.querySelector('[data-slot="sidebar-account"]')
    expect(card).toHaveAttribute('data-collapsed', 'true')
    expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument()
    expect(within(card as HTMLElement).getByText('A')).toBeInTheDocument()
    expect(card).toHaveAttribute('title', 'Ada Lovelace')
  })
})
