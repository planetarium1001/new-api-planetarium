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
 * PRD ac-7: the authenticated shell is a full-height 180px sidebar that
 * collapses to a 56px icon rail, persists through the `sidebar_state` cookie,
 * toggles with ⌘/Ctrl+B, and opens a fixed 232px drawer on phones.
 *
 * The tests below protect those user-visible contracts (not class snapshots):
 * rendered width tokens, collapse state + cookie, keyboard toggle, mobile
 * drawer, focus containment/return, the single ambient mount, and the
 * header-inside-inset scroll structure.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  getAmbientMountCount,
  resetAmbientMounts,
} from '@/components/ambient/lib/ambient-mount-registry'
import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { AuthenticatedLayout } from '../components/authenticated-layout'
import { SectionPageLayout } from '../components/section-page-layout'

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

const originalCanvasGetContext = HTMLCanvasElement.prototype.getContext
const originalScrollTo = window.scrollTo

beforeAll(() => {
  // jsdom has no scrolling; the router calls this during navigation.
  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    value: () => undefined,
  })
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: () => ({
      fillStyle: '',
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      createRadialGradient: () => ({ addColorStop: () => undefined }),
      createLinearGradient: () => ({ addColorStop: () => undefined }),
      fillRect: () => undefined,
      clearRect: () => undefined,
      drawImage: () => undefined,
      setTransform: () => undefined,
      beginPath: () => undefined,
      arc: () => undefined,
      fill: () => undefined,
    }),
  })
})

afterAll(() => {
  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    value: originalScrollTo,
  })
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: originalCanvasGetContext,
  })
})

beforeEach(() => {
  setViewportWidth(1024)
  resetAmbientMounts()
  localStorage.removeItem(THEME_STORAGE_KEYS.consoleBackground)
  document.body.removeAttribute('data-console-background')
  document.cookie = 'sidebar_state=; path=/; max-age=0'
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useAuthStore.getState().auth.setUser({
    id: 7,
    username: 'planetarium',
    display_name: 'Planetarium',
    role: 100,
    quota: 2_500_000,
    used_quota: 1_000_000,
  })
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
})

afterEach(() => {
  resetAmbientMounts()
  localStorage.removeItem(THEME_STORAGE_KEYS.consoleBackground)
  document.body.removeAttribute('data-console-background')
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  document.cookie = 'sidebar_state=; path=/; max-age=0'
})

/** `/api/status` fixture every shell test starts from. */
const DEFAULT_STATUS = {
  system_name: 'Planetarium',
  version: 'v1.0.0',
  SidebarModulesAdmin: '',
}

function createQueryClient(status?: Record<string, unknown>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, { ...DEFAULT_STATUS, ...status })
  client.setQueryData(['model-pricing-config', { issues: true }], [])
  return client
}

async function renderShell(
  options: {
    initialPath?: string
    children?: React.ReactNode
    /**
     * Pre-seed the console-background preference. The theme providers only mount
     * for this case: the default shell test runs against the provider fallback,
     * which is the solid default anyway.
     */
    consoleBackground?: 'solid' | 'ambient'
    /**
     * Override one `/api/status` field; `undefined` keeps the field absent, so
     * the version-line tests can render the shell without a usable version.
     */
    status?: Record<string, unknown>
  } = {}
) {
  if (options.consoleBackground) {
    localStorage.setItem(
      THEME_STORAGE_KEYS.consoleBackground,
      options.consoleBackground
    )
  }
  const client = createQueryClient(options.status)
  const shell = (
    <AuthenticatedLayout>
      {options.children ?? <div data-testid='page-content'>Page</div>}
    </AuthenticatedLayout>
  )
  const rootRoute = createRootRoute({
    component: () =>
      options.consoleBackground ? (
        <ThemeProvider>
          <ThemeCustomizationProvider>{shell}</ThemeCustomizationProvider>
        </ThemeProvider>
      ) : (
        shell
      ),
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({
      initialEntries: [options.initialPath ?? '/dashboard/overview'],
    }),
  })

  await router.load()
  const result = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )

  return { ...result, router, client }
}

function sidebar() {
  return document.querySelector('[data-slot="sidebar"][data-state]')
}

function sidebarWrapper() {
  return document.querySelector('[data-slot="sidebar-wrapper"]')
}

function sidebarHeader() {
  return document.querySelector('[data-slot="sidebar-header"]') as HTMLElement
}

function appHeader() {
  return document.querySelector('[data-slot="app-header"]') as HTMLElement
}

function setViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })
  window.dispatchEvent(new Event('resize'))
}

describe('desktop sidebar dimensions', () => {
  it('renders a 180px expanded rail that collapses to a 56px icon rail', async () => {
    await renderShell()
    const wrapper = sidebarWrapper()
    expect(wrapper).toBeInstanceOf(HTMLElement)
    expect(
      (wrapper as HTMLElement).style.getPropertyValue('--sidebar-width')
    ).toBe('11.25rem')
    expect(
      (wrapper as HTMLElement).style.getPropertyValue('--sidebar-width-icon')
    ).toBe('2.75rem')
    expect(
      (wrapper as HTMLElement).style.getPropertyValue(
        '--sidebar-width-icon-rail'
      )
    ).toBe('3.5rem')

    expect(sidebar()).toHaveAttribute('data-state', 'expanded')

    await userEvent.keyboard('{Meta>}b{/Meta}')

    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')
    expect(sidebar()).toHaveAttribute('data-collapsible', 'icon')
  })

  it('persists the collapsed state in the sidebar_state cookie', async () => {
    await renderShell()
    await userEvent.keyboard('{Control>}b{/Control}')

    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')
    expect(document.cookie).toContain('sidebar_state=false')
  })

  it('opens collapsed when the sidebar_state cookie is false', async () => {
    document.cookie = 'sidebar_state=false; path=/'
    await renderShell()

    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')
  })

  it('expands a collapsed rail with Ctrl+B and writes the open cookie', async () => {
    document.cookie = 'sidebar_state=false; path=/'
    await renderShell()
    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')

    await userEvent.keyboard('{Control>}b{/Control}')

    expect(sidebar()).toHaveAttribute('data-state', 'expanded')
    expect(document.cookie).toContain('sidebar_state=true')
  })
})

describe('shell layout structure', () => {
  it('keeps the header inside the inset and scrolls only the content area', async () => {
    await renderShell()
    const inset = document.querySelector('[data-slot="sidebar-inset"]')
    const header = document.querySelector('[data-slot="app-header"]')
    const content = document.querySelector('[data-slot="app-content"]')

    expect(inset).toBeInstanceOf(HTMLElement)
    expect(header).toBeInstanceOf(HTMLElement)
    expect(content).toBeInstanceOf(HTMLElement)
    expect(inset).toContainElement(header as HTMLElement)
    expect(inset).toContainElement(content as HTMLElement)
    expect(content).toHaveAttribute('id', 'content')
    // `#content` is the inner scroll column; the rounded panel above it only
    // clips, so the native scrollbar never pokes through the corners.
    expect(content).toHaveClass(
      'h-full',
      'min-h-0',
      'overflow-y-auto',
      'outline-none'
    )
    expect(inset).toHaveClass(
      'h-svh',
      'min-h-0',
      'overflow-hidden',
      'md:overflow-visible'
    )
    // Content sits above the fixed ambient sky/paper layers.
    expect(inset).toHaveClass('relative', 'z-10')
    expect(header).toHaveClass('sticky', 'top-0')
  })

  it('paints the content column as a rounded inset panel', async () => {
    await renderShell()

    const panel = document.querySelector('[data-slot="app-content-panel"]')
    const content = document.querySelector('[data-slot="app-content"]')
    expect(panel).toBeInstanceOf(HTMLElement)
    expect(content).toBeInstanceOf(HTMLElement)
    // 星枢 0.0.8: the shell wraps every console page in one card-like panel.
    // `m-2`/`mt-2` = the 8px gap to the header and the rail, the radius/border
    // come from the theme card tokens, and the translucent face keeps the
    // ambient backdrop visible.
    expect(panel).toHaveClass(
      'm-2',
      'mt-2',
      'rounded-[var(--card-radius)]',
      'border',
      'border-hairline/70',
      'bg-background/70',
      'backdrop-blur-md',
      'shadow-sm',
      'overflow-hidden',
      'min-h-0',
      'flex-1'
    )
    expect(panel).toContainElement(content as HTMLElement)
    // The panel does not scroll; only the inner column does.
    expect(panel?.className).not.toContain('overflow-auto')
    expect(panel?.className).not.toContain('overflow-y-auto')
  })

  it('keeps the top strip one colour and anchors the trigger on the rail edge', async () => {
    await renderShell()

    // Same `--sidebar` face as the rail's brand row + the same bottom rule.
    // `sticky` is itself a positioned element, so it is the trigger's anchor.
    expect(appHeader()).toHaveClass(
      'sticky',
      'top-0',
      'bg-sidebar',
      'border-border/60'
    )
    expect(appHeader()).not.toHaveClass('bg-background/80')

    const trigger = within(appHeader()).getByRole('button', {
      name: 'Toggle sidebar',
    })
    // Desktop: the handle sits just right of the rail edge (never over the
    // brand row), with a deterministic vertical offset — no percentage
    // translate that the button's `active:translate-y-px` could replace.
    expect(trigger).toHaveClass(
      'md:absolute',
      'md:left-1',
      'md:top-[calc((var(--app-header-height)-2rem)/2)]',
      'md:z-40',
      'active:translate-y-0!'
    )
    expect(trigger).not.toHaveClass('md:-translate-x-1/2')
    expect(trigger).not.toHaveClass('md:-translate-y-1/2')

    // The breadcrumb column only reserves the handle's in-panel width now.
    const breadcrumbRow = appHeader().children[1]
    expect(breadcrumbRow).toHaveClass('md:ps-3')
    expect(breadcrumbRow).not.toHaveClass('md:ps-9')
  })

  it('drops the border above the sidebar account card', async () => {
    await renderShell()

    const footer = document.querySelector('[data-slot="sidebar-footer"]')
    expect(footer).toBeInstanceOf(HTMLElement)
    // Both states share the footer: no full-width rule may cut across the
    // rounded content panel edge; spacing separates the card instead.
    expect(footer).not.toHaveClass('border-t')
    expect(footer).toHaveClass('p-2')
  })

  it('aligns the sidebar brand row with the app header row', async () => {
    await renderShell()

    const brandRow = sidebarHeader()
    expect(brandRow).toHaveClass(
      'h-[var(--app-header-height,3rem)]',
      'flex-row',
      'items-center',
      'py-0'
    )
    // One shared bottom rule: same colour token and height on both sides, so
    // the line continues across the rail and the header.
    expect(brandRow).toHaveClass('border-border/60', 'border-b')
    expect(appHeader()).toHaveClass(
      'h-[var(--app-header-height,3rem)]',
      'border-border/60',
      'border-b'
    )
  })

  it('drops the desktop vertical rule between the rail and the inset', async () => {
    await renderShell()

    const container = document.querySelector('[data-slot="sidebar-container"]')
    expect(container).toBeInstanceOf(HTMLElement)
    // The rounded content panel carries the boundary now; the old
    // `group-data-[side=left]:border-r` from `ui/sidebar.tsx` must be gone.
    expect(container).toHaveClass('border-r-0')
    expect(container).toHaveClass('group-data-[side=left]:border-r-0')
    expect(container).not.toHaveClass('group-data-[side=left]:border-r')
  })

  it('keeps a short divider only between zones in the collapsed icon rail', async () => {
    await renderShell()
    await userEvent.keyboard('{Meta>}b{/Meta}')

    const groups = [...document.querySelectorAll('[data-slot="sidebar-group"]')]
    const dividers = [
      ...document.querySelectorAll('[data-slot="sidebar-group-divider"]'),
    ]

    // Super admin renders four zones: N-1 rules, all of them between groups.
    expect(groups.length).toBeGreaterThanOrEqual(4)
    expect(dividers).toHaveLength(groups.length - 1)
    for (const divider of dividers) {
      expect(divider).toHaveAttribute('aria-hidden', 'true')
      // 24x1px rule with the tightened 4px margin.
      expect(divider).toHaveClass('w-6', 'h-px', 'my-1')
    }

    // Every rule sits between two groups, so the rail opens without a bar and
    // the last zone ends on its own menu.
    for (const divider of dividers) {
      expect(
        (divider.previousElementSibling as Element | null)?.getAttribute(
          'data-slot'
        )
      ).toBe('sidebar-group')
      expect(
        (divider.nextElementSibling as Element | null)?.getAttribute(
          'data-slot'
        )
      ).toBe('sidebar-group')
    }
    expect(
      groups[0]?.querySelector('[data-slot="sidebar-group-divider"]')
    ).toBeNull()
    expect(
      groups.at(-1)?.querySelector('[data-slot="sidebar-group-divider"]')
    ).toBeNull()
  })

  it('tightens the collapsed rail groups and content padding', async () => {
    await renderShell()
    await userEvent.keyboard('{Meta>}b{/Meta}')

    const groups = [...document.querySelectorAll('[data-slot="sidebar-group"]')]
    expect(groups.length).toBeGreaterThanOrEqual(4)
    for (const group of groups) {
      // 12px -> 6px vertical padding per group (37px -> 21px between icons).
      expect(group).toHaveClass('group-data-[collapsible=icon]:py-1.5')
    }

    const content = document.querySelector('[data-slot="sidebar-content"]')
    // 8px -> 4px: the rail's first and last icons keep a 10px inset.
    expect(content).toHaveClass('group-data-[collapsible=icon]:py-1')
  })

  it('keeps the sidebar full-height with no header offset', async () => {
    await renderShell()
    const container = document.querySelector('[data-slot="sidebar-container"]')
    expect(container).toBeInstanceOf(HTMLElement)
    expect(container).toHaveClass('inset-y-0', 'h-svh')
    expect((container as HTMLElement).className).not.toContain(
      'top-[var(--app-header-height'
    )
  })

  it('renders the solid console canvas and no ambient backdrop by default', async () => {
    await renderShell()

    expect(document.querySelectorAll('[data-console-canvas]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-ambient-sky]')).toHaveLength(0)
    expect(document.querySelectorAll('canvas')).toHaveLength(0)
    expect(getAmbientMountCount()).toBe(0)
  })

  it('mounts exactly one ambient backdrop when the preference is the starfield', async () => {
    await renderShell({ consoleBackground: 'ambient' })

    expect(document.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    expect(document.querySelectorAll('canvas')).toHaveLength(2)
    expect(getAmbientMountCount()).toBe(1)
    expect(document.querySelectorAll('[data-console-canvas]')).toHaveLength(0)
  })
})

describe('icon rail alignment', () => {
  it('centers every navigation icon inside the 56px rail when collapsed', async () => {
    await renderShell()
    await userEvent.keyboard('{Meta>}b{/Meta}')
    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')

    const nav = screen.getByRole('navigation', { name: 'Sidebar' })
    const links = within(nav).getAllByRole('link')
    expect(links.length).toBeGreaterThanOrEqual(5)
    for (const link of links) {
      // The fixed 32px icon button has to be centered in the 56px rail;
      // without `mx-auto` it sticks to the left edge.
      expect(link.className).toContain('group-data-[collapsible=icon]:mx-auto')
      expect(link.className).toContain('group-data-[collapsible=icon]:size-8!')
    }
  })

  it('keeps one vertical scroll column with no horizontal overflow', async () => {
    await renderShell()
    await userEvent.keyboard('{Meta>}b{/Meta}')
    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')

    const content = document.querySelector(
      '[data-slot="sidebar-content"]'
    ) as HTMLElement
    expect(content).toHaveClass('overflow-y-auto', 'overflow-x-hidden')
    // The collapsed rail used to clip overflow entirely, which dropped items on
    // short viewports instead of scrolling them.
    expect(content.className).not.toContain(
      'group-data-[collapsible=icon]:overflow-hidden'
    )

    const sidebarNodes = (sidebar() as HTMLElement).querySelectorAll('*')
    const scrollContainers = [...sidebarNodes].filter((element) => {
      const className = element.getAttribute('class') ?? ''
      return (
        className.includes('overflow-y-auto') ||
        className.includes('overflow-auto')
      )
    })
    expect(scrollContainers).toEqual([content])
  })
})

describe('brand row', () => {
  it('shows the full site name on one non-truncated 13px line', async () => {
    await renderShell()

    const name = within(sidebarHeader()).getByText('Planetarium')
    expect(name).toHaveClass(
      'whitespace-nowrap',
      'text-[13px]',
      'font-semibold'
    )
    // Neither an ellipsis nor a soft wrap: both used to cut the name (or
    // strand the `·`) inside the old 180px header.
    expect(name).not.toHaveClass('truncate')
    expect(name).not.toHaveClass('break-words')
    expect(name).toHaveAttribute('title', 'Planetarium')
  })

  it('shows the short running version under the site name and links to about', async () => {
    await renderShell()

    // 0.1.0-rc.7: the sidebar brand block, not the top bar, carries the release
    // identity. The visible line is the short form; the full `/api/status`
    // string stays the tooltip and the accessible name.
    const header = sidebarHeader()
    const versionLink = within(header).getByRole('link', { name: 'v1.0.0' })
    expect(versionLink).toHaveAttribute('href', '/about')
    expect(versionLink).toHaveAttribute('title', 'v1.0.0')
    expect(versionLink.textContent).toBe('1.0.0')

    // It is the second line of the brand text column, directly under the name.
    const stack = within(header).getByText('Planetarium')
      .parentElement as HTMLElement
    expect(stack).toHaveClass('flex-col', 'min-w-0', 'flex-1')
    expect(stack.children).toHaveLength(2)
    expect(stack.children[1]).toBe(versionLink)
  })

  it('prints the short form of a machine version string', async () => {
    await renderShell({ status: { version: 'v0.1.0-rc.7+up.080997b' } })

    const versionLink = within(sidebarHeader()).getByRole('link', {
      name: 'v0.1.0-rc.7+up.080997b',
    })
    expect(versionLink.textContent).toBe('0.1.0-rc.7')
  })

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['blank', '   '],
    ['unknown', 'unknown'],
    ['v-prefixed unknown', 'vUnknown'],
  ])(
    'renders no version line when the running version is %s',
    async (_case, version) => {
      await renderShell({ status: { version } })

      const header = sidebarHeader()
      // No line, no link, no empty row and no "Unknown version" placeholder:
      // the text column keeps the site name as its only child.
      expect(
        within(header).queryByText('Unknown version')
      ).not.toBeInTheDocument()
      expect(within(header).queryAllByRole('link')).toHaveLength(0)
      const stack = within(header).getByText('Planetarium')
        .parentElement as HTMLElement
      expect(stack.children).toHaveLength(1)
    }
  )

  it('keeps the app header free of any version element', async () => {
    await renderShell()

    // The top bar owns page context and the actions only; no badge, no gap and
    // no duplicate of the sidebar's version line.
    const header = appHeader()
    expect(
      within(header).queryByRole('link', { name: 'v1.0.0' })
    ).not.toBeInTheDocument()
    expect(within(header).queryByText('1.0.0')).not.toBeInTheDocument()
  })

  it('uses a 24px logo that is not cropped', async () => {
    await renderShell()

    const logo = within(sidebarHeader()).getByRole('img', { name: 'Logo' })
    expect(logo).toHaveClass('object-contain')
    expect(logo).not.toHaveClass('object-cover')
    // 24px = size-6, leaving the name the widest column the 180px rail allows.
    expect(logo.parentElement).toHaveClass('size-6')
  })

  it('keeps the collapse trigger in the app header, not in the sidebar header', async () => {
    await renderShell()

    const headerTrigger = within(appHeader()).getByRole('button', {
      name: 'Toggle sidebar',
    })
    // The trigger is the desktop collapse control now, not a phone-only
    // leftover: a `md:hidden` class here would silently remove the affordance.
    expect(headerTrigger.className).not.toContain('md:hidden')

    expect(
      within(sidebarHeader()).queryByRole('button', { name: 'Toggle sidebar' })
    ).not.toBeInTheDocument()
  })

  it('centres the brand logo in the icon rail without a rail trigger', async () => {
    await renderShell()
    await userEvent.keyboard('{Meta>}b{/Meta}')
    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')

    const header = sidebarHeader()
    expect(
      within(header).queryByRole('button', { name: 'Toggle sidebar' })
    ).not.toBeInTheDocument()

    const brandButton = within(header)
      .getByText('Planetarium')
      .closest('[data-slot="sidebar-menu-button"]')
    expect(brandButton?.className).toContain(
      'group-data-[collapsible=icon]:mx-auto'
    )
  })
})

describe('mobile drawer', () => {
  it('keeps the inset content panel on phones', async () => {
    setViewportWidth(390)
    await renderShell()

    // The rail is hidden below `md`, but the panel gap/radius stay: the page
    // keeps the same wrapped look in the phone drawer layout.
    expect(
      document.querySelector('[data-slot="app-content-panel"]')
    ).toHaveClass('m-2', 'rounded-[var(--card-radius)]', 'border')
    expect(document.querySelector('[data-slot="app-content"]')).toHaveClass(
      'overflow-y-auto'
    )
  })

  it('opens a 232px sidebar drawer from the header trigger', async () => {
    setViewportWidth(390)
    await renderShell()

    const trigger = await screen.findByRole('button', {
      name: 'Toggle sidebar',
    })
    await userEvent.click(trigger)

    const drawer = await screen.findByRole('dialog')
    expect(drawer).toHaveAttribute('data-mobile', 'true')
    expect(
      (drawer as HTMLElement).style.getPropertyValue('--sidebar-width')
    ).toBe('14.5rem')
    expect(
      within(drawer).getByRole('navigation', { name: 'Sidebar' })
    ).toBeInTheDocument()

    // The phone drawer is never an icon rail: the account card keeps its text.
    const account = drawer.querySelector('[data-slot="sidebar-account"]')
    expect(account).toHaveAttribute('data-collapsed', 'false')
    expect(
      within(account as HTMLElement).getByText('Planetarium')
    ).toBeInTheDocument()
  })

  it('traps focus while open and returns it to the trigger on close', async () => {
    setViewportWidth(390)
    await renderShell()

    const trigger = await screen.findByRole('button', {
      name: 'Toggle sidebar',
    })
    await userEvent.click(trigger)

    const drawer = await screen.findByRole('dialog')
    await waitFor(() =>
      expect(drawer).toContainElement(document.activeElement as HTMLElement)
    )

    for (let index = 0; index < 6; index += 1) {
      await userEvent.tab()
      expect(drawer).toContainElement(document.activeElement as HTMLElement)
    }

    await userEvent.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('opens the account menu from the card inside the drawer, sign out included', async () => {
    setViewportWidth(390)
    await renderShell()

    const trigger = await screen.findByRole('button', {
      name: 'Toggle sidebar',
    })
    await userEvent.click(trigger)
    const drawer = await screen.findByRole('dialog')

    // The phone drawer renders the expanded card, so the whole card is the
    // trigger there — the account menu has to stay reachable on mobile now that
    // the shell header carries no identity entry (PRD ac-4).
    const account = drawer.querySelector('[data-slot="sidebar-account"]')
    expect(account).toHaveAttribute('data-collapsed', 'false')

    await userEvent.click(account as HTMLElement)

    expect(
      await screen.findByRole('menuitem', { name: 'Profile' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('menuitem', { name: 'Sign out' })
    ).toBeInTheDocument()
  })
})

describe('shell accessibility landmarks', () => {
  it('renders exactly one named main landmark and a plain inset column', async () => {
    await renderShell({
      children: (
        <SectionPageLayout>
          <SectionPageLayout.Title>Console</SectionPageLayout.Title>
          <SectionPageLayout.Content>
            <div data-testid='page-content'>Page</div>
          </SectionPageLayout.Content>
        </SectionPageLayout>
      ),
    })

    const mains = screen.getAllByRole('main')
    expect(mains).toHaveLength(1)
    expect(mains[0]).toHaveAccessibleName('Main content')
    expect(
      document.querySelector('[data-slot="sidebar-inset"]')
    ).toHaveProperty('tagName', 'DIV')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Console' })
    ).toBeInTheDocument()
  })

  it('keeps a name on every collapsed rail link', async () => {
    await renderShell()
    await userEvent.keyboard('{Meta>}b{/Meta}')
    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')

    const nav = screen.getByRole('navigation', { name: 'Sidebar' })
    const links = within(nav).getAllByRole('link')
    expect(links.length).toBeGreaterThanOrEqual(5)
    for (const link of links) {
      const name = link.getAttribute('aria-label')
      expect(name).toBeTruthy()
      expect(link).toHaveAccessibleName(name as string)
    }
  })

  it('keeps collapsed labels in the accessibility tree instead of display none', async () => {
    await renderShell()
    await userEvent.keyboard('{Meta>}b{/Meta}')

    const nav = screen.getByRole('navigation', { name: 'Sidebar' })
    const menuButton = within(nav).getAllByRole('link')[0]
    expect(menuButton.className).toContain('[&>span]:sr-only')
    expect(menuButton.className).not.toContain('[&>span]:hidden')
  })

  it('uses the solid muted-foreground token for sidebar group labels', async () => {
    await renderShell()

    const label = document.querySelector('[data-sidebar="group-label"]')
    expect(label).toBeInstanceOf(HTMLElement)
    expect((label as HTMLElement).className).toContain('text-muted-foreground')
    expect((label as HTMLElement).className).not.toContain(
      'text-muted-foreground/70'
    )
  })
})

describe('sidebar shortcut guards', () => {
  it('does not toggle while Ctrl+B is typed inside an input', async () => {
    await renderShell({
      children: <input aria-label='Filter' defaultValue='' />,
    })

    const input = screen.getByRole('textbox', { name: 'Filter' })
    await userEvent.click(input)
    await userEvent.keyboard('{Control>}b{/Control}')

    expect(sidebar()).toHaveAttribute('data-state', 'expanded')
  })

  it('does not toggle while Ctrl+B is typed inside a contenteditable region', async () => {
    await renderShell({
      children: <div data-testid='editor' contentEditable='true' />,
    })

    const editor = screen.getByTestId('editor')
    editor.focus()
    fireEvent.keyDown(editor, { key: 'b', ctrlKey: true })

    expect(sidebar()).toHaveAttribute('data-state', 'expanded')
  })

  it('ignores repeated events from a held shortcut', async () => {
    await renderShell()

    fireEvent.keyDown(window, { key: 'b', ctrlKey: true, repeat: true })

    expect(sidebar()).toHaveAttribute('data-state', 'expanded')
  })
})

describe('sidebar trigger semantics', () => {
  it('exposes the desktop expanded state and controlled sidebar id', async () => {
    await renderShell()

    // The single desktop trigger now lives in the app header, left of the
    // breadcrumb; the sidebar header must not duplicate it.
    const trigger = within(appHeader()).getByRole('button', {
      name: 'Toggle sidebar',
      expanded: true,
    })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(trigger).toHaveAttribute('aria-controls', 'app-sidebar')
    expect(document.querySelector('#app-sidebar')).toBe(sidebar())
    expect(
      within(sidebarHeader()).queryByRole('button', { name: 'Toggle sidebar' })
    ).not.toBeInTheDocument()

    await userEvent.click(trigger)

    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('exposes the drawer state, controlled id and a visible close button', async () => {
    setViewportWidth(390)
    await renderShell()

    const trigger = await screen.findByRole('button', {
      name: 'Toggle sidebar',
    })
    await waitFor(() =>
      expect(trigger).toHaveAttribute('aria-controls', 'app-sidebar-mobile')
    )
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(trigger)

    const drawer = await screen.findByRole('dialog', { name: 'Sidebar' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(drawer).toHaveAttribute('id', 'app-sidebar-mobile')

    const close = within(drawer).getByRole('button', { name: 'Close menu' })
    expect(close).toBeVisible()
    await userEvent.click(close)

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('ambient single instance', () => {
  it('releases the mount when the shell unmounts', async () => {
    const { unmount } = await renderShell({ consoleBackground: 'ambient' })
    expect(getAmbientMountCount()).toBe(1)

    unmount()

    expect(getAmbientMountCount()).toBe(0)
  })

  it('keeps the same canvas across an in-shell route change', async () => {
    const { router } = await renderShell({ consoleBackground: 'ambient' })
    const dust = document.querySelector('[data-ambient-dust]')

    await act(async () => {
      await router.navigate({ to: '/keys' })
    })

    await waitFor(() =>
      expect(
        document.querySelector('[data-testid="page-content"]')
      ).toBeVisible()
    )
    expect(document.querySelector('[data-ambient-dust]')).toBe(dust)
    expect(getAmbientMountCount()).toBe(1)
  })
})
