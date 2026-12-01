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
 * Console-background mount contract (PRD ac-6).
 *
 * The console has exactly one backdrop mount point (`AuthenticatedLayout`) and
 * the preference picks one of two mutually exclusive renditions:
 * - `solid` (default) → one static `.pl-canvas` layer: no `<canvas>`, no rAF, no
 *   pointer glow, no ambient mount in the registry;
 * - `ambient` → the shared `AmbientBackground` starfield, exactly as before.
 *
 * These tests protect the swap itself (default, preference, live toggle, route
 * change) and the structural boundary that keeps the home, pricing and sign-in
 * pages on their own starfield.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor } from '@testing-library/react'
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

import { installCanvasStubHooks } from '@/components/ambient/__tests__/test-support'
import {
  getAmbientMountCount,
  resetAmbientMounts,
} from '@/components/ambient/lib/ambient-mount-registry'
import { PublicLayout } from '@/components/layout/components/public-layout'
import {
  ThemeCustomizationProvider,
  useThemeCustomization,
} from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { AuthLayout } from '@/features/auth/auth-layout'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { AuthenticatedLayout } from '../components/authenticated-layout'

vi.mock('@/components/config-drawer', () => ({
  ConfigDrawer: () => <span data-testid='header-theme'>Theme</span>,
}))
vi.mock('@/components/notification-popover', () => ({
  NotificationPopover: () => <span>Notifications</span>,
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
// The public shell only needs its header to exist as a sibling of the content.
vi.mock('@/components/layout/components/public-header', () => ({
  PublicHeader: () => <header data-testid='public-header' />,
}))

installCanvasStubHooks()

const originalScrollTo = window.scrollTo

beforeAll(() => {
  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    value: () => undefined,
  })
})

afterAll(() => {
  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    value: originalScrollTo,
  })
})

beforeEach(() => {
  resetAmbientMounts()
  localStorage.clear()
  document.body.removeAttribute('data-console-background')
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
  localStorage.clear()
  document.body.removeAttribute('data-console-background')
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
})

function createQueryClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, {
    system_name: 'Planetarium',
    version: 'v1.0.0',
    SidebarModulesAdmin: '',
  })
  client.setQueryData(['model-pricing-config', { issues: true }], [])
  return client
}

type ConsoleBackground = 'solid' | 'ambient'

/**
 * Controls that stand in for the theme sheet: the real sheet only calls the
 * same `setConsoleBackground` setter, which keeps this suite focused on the
 * mount swap instead of re-testing the sheet.
 */
function BackgroundControls() {
  const { customization, setConsoleBackground } = useThemeCustomization()

  return (
    <div>
      <span data-testid='console-background'>
        {customization.consoleBackground}
      </span>
      <button type='button' onClick={() => setConsoleBackground('ambient')}>
        Use starfield
      </button>
      <button type='button' onClick={() => setConsoleBackground('solid')}>
        Use solid color
      </button>
    </div>
  )
}

async function renderShell(
  options: {
    initialPath?: string
    children?: React.ReactNode
    /** Pre-seed the stored preference; the theme providers are mounted for it. */
    consoleBackground?: ConsoleBackground
  } = {}
) {
  if (options.consoleBackground) {
    localStorage.setItem(
      THEME_STORAGE_KEYS.consoleBackground,
      options.consoleBackground
    )
  }
  const client = createQueryClient()
  const shell = (
    <AuthenticatedLayout>
      {options.children ?? <div data-testid='page-content'>Page</div>}
    </AuthenticatedLayout>
  )
  const rootRoute = createRootRoute({
    // The theme providers are always mounted here: the suite needs the real
    // preference setter to drive the live swap, exactly like the theme sheet.
    component: () => (
      <ThemeProvider>
        <ThemeCustomizationProvider>{shell}</ThemeCustomizationProvider>
      </ThemeProvider>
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

/**
 * Render the auth shell inside a throwaway router.
 *
 * The sign-in page owns a viewport-level scene (PRD ac-6), so it is the
 * contrast case the console boundary needs: neither console rendition may leak
 * in. It needs a router only for the brand wordmark's `Link`.
 */
async function renderAuthShell() {
  const client = createQueryClient()
  const rootRoute = createRootRoute({
    component: () => (
      <AuthLayout>
        <form aria-label='sign-in probe' />
      </AuthLayout>
    ),
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ['/sign-in'] }),
  })

  await router.load()
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

describe('console background mount', () => {
  it('renders the solid canvas and mounts no ambient engine by default', async () => {
    const { container } = await renderShell()

    expect(container.querySelectorAll('[data-console-canvas]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(0)
    expect(container.querySelectorAll('canvas')).toHaveLength(0)
    expect(getAmbientMountCount()).toBe(0)

    const canvas = container.querySelector('[data-console-canvas]')
    expect(canvas).toHaveAttribute('aria-hidden', 'true')
    expect(canvas).toHaveClass('pl-canvas')
  })

  it('swaps to the starfield when the stored preference is ambient', async () => {
    const { container } = await renderShell({ consoleBackground: 'ambient' })

    expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    expect(container.querySelectorAll('canvas')).toHaveLength(2)
    expect(getAmbientMountCount()).toBe(1)
    expect(container.querySelectorAll('[data-console-canvas]')).toHaveLength(0)
  })

  it('keeps the same solid canvas node across an in-shell route change', async () => {
    const { container, router } = await renderShell()
    const canvas = container.querySelector('[data-console-canvas]')

    await act(async () => {
      await router.navigate({ to: '/keys' })
    })

    await waitFor(() =>
      expect(screen.getByTestId('page-content')).toBeVisible()
    )
    expect(container.querySelector('[data-console-canvas]')).toBe(canvas)
    expect(getAmbientMountCount()).toBe(0)
  })

  it('destroys and restores the ambient engine when the preference changes', async () => {
    const user = userEvent.setup()
    const { container } = await renderShell({
      children: <BackgroundControls />,
    })

    expect(screen.getByTestId('console-background')).toHaveTextContent('solid')
    expect(getAmbientMountCount()).toBe(0)

    await user.click(screen.getByRole('button', { name: 'Use starfield' }))

    expect(document.body).toHaveAttribute('data-console-background', 'ambient')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.consoleBackground)).toBe(
      'ambient'
    )
    await waitFor(() =>
      expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    )
    expect(getAmbientMountCount()).toBe(1)
    expect(container.querySelectorAll('[data-console-canvas]')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Use solid color' }))

    expect(document.body).toHaveAttribute('data-console-background', 'solid')
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.consoleBackground)
    ).toBeNull()
    await waitFor(() =>
      expect(container.querySelectorAll('[data-console-canvas]')).toHaveLength(
        1
      )
    )
    expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(0)
    expect(container.querySelectorAll('canvas')).toHaveLength(0)
    expect(getAmbientMountCount()).toBe(0)
  })
})

describe('background boundary outside the console', () => {
  it('keeps the public layout on its own starfield with no console canvas', () => {
    const { container } = render(
      <PublicLayout showMainContainer={false}>
        <div data-testid='page-body'>Pricing</div>
      </PublicLayout>
    )

    expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    expect(container.querySelectorAll('canvas')).toHaveLength(2)
    expect(container.querySelectorAll('[data-console-canvas]')).toHaveLength(0)
    expect(getAmbientMountCount()).toBe(1)
  })

  it('keeps the sign-in page on its own viewport-level scene', async () => {
    const { container } = await renderAuthShell()

    const sky = container.querySelector('[data-ambient-sky]')
    // The auth page is viewport-measured since 0.0.7 (ac-6): the scene backs
    // both halves of the page, so it is neither console rendition.
    expect(sky).toHaveAttribute('data-ambient-scope', 'viewport')
    expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-console-canvas]')).toHaveLength(0)
  })
})
