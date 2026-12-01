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
 * PRD ac-9: the console background has three renditions and the scene only
 * exists on the deep-space one.
 *
 * - `solid` (default) keeps the "zero runtime" contract: no `<canvas>`, no
 *   ambient mount and no deep-space painter at all.
 * - `ambient` mounts the shared sky only — the scene never appears there.
 * - `nebula` mounts the softened scene (`intensity='soft'`) *beside* the shared
 *   sky, so the document has one ambient pair plus one scene canvas.
 *
 * The shell is the real `AuthenticatedLayout` inside the real theme providers;
 * only the header widgets that would drag in their own data are stubbed, exactly
 * like `components/layout/__tests__/console-background.test.tsx` does for the
 * solid/ambient swap.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { installCanvasStubHooks } from '@/components/ambient/__tests__/test-support'
import {
  getAmbientMountCount,
  resetAmbientMounts,
} from '@/components/ambient/lib/ambient-mount-registry'
import { AuthenticatedLayout } from '@/components/layout/components/authenticated-layout'
import {
  ThemeCustomizationProvider,
  useThemeCustomization,
} from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import type { ConsoleBackground } from '@/lib/theme-customization'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { DeepSpacePainter } from '../deep-space-painter'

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

installCanvasStubHooks()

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

/**
 * Stands in for the theme sheet: the real sheet only calls the same
 * `setConsoleBackground` setter, so this suite stays focused on the mount.
 */
function BackgroundControls() {
  const { customization, setConsoleBackground } = useThemeCustomization()

  return (
    <div>
      <span data-testid='console-background'>
        {customization.consoleBackground}
      </span>
      <button type='button' onClick={() => setConsoleBackground('nebula')}>
        Use deep space
      </button>
      <button type='button' onClick={() => setConsoleBackground('solid')}>
        Use solid color
      </button>
    </div>
  )
}

async function renderShell(
  options: {
    children?: React.ReactNode
    /** Pre-seed the stored preference; omit for the solid default. */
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
    component: () => (
      <ThemeProvider>
        <ThemeCustomizationProvider>{shell}</ThemeCustomizationProvider>
      </ThemeProvider>
    ),
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ['/dashboard/overview'] }),
  })

  await router.load()
  const result = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )

  // The shell only renders once the auth store has a user; wait for the inset so
  // every assertion below runs against a mounted layout instead of an empty body.
  await waitFor(() =>
    expect(
      result.container.querySelector('[data-slot="sidebar-inset"]')
    ).not.toBeNull()
  )
  return result
}

describe('console deep-space rendition', () => {
  it('mounts the softened scene when the stored preference is nebula', async () => {
    const { container } = await renderShell({ consoleBackground: 'nebula' })

    expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    const scene = container.querySelector('[data-deep-space]')
    expect(scene).toHaveAttribute('data-deep-space-intensity', 'soft')
    expect(scene).toHaveAttribute('data-deep-space-scope', 'viewport')
    expect(scene).toHaveAttribute('aria-hidden', 'true')
    expect(scene).toHaveClass('pl-deep-space')
    expect(container.querySelectorAll('[data-deep-space-canvas]')).toHaveLength(
      1
    )
    // One ambient pair plus one scene canvas; the solid canvas is gone.
    expect(container.querySelectorAll('canvas')).toHaveLength(3)
    expect(container.querySelectorAll('[data-console-canvas]')).toHaveLength(0)
    expect(getAmbientMountCount()).toBe(1)
  })

  it('keeps the solid console at zero canvas and zero scene runtime', async () => {
    const paintSpy = vi.spyOn(DeepSpacePainter.prototype, 'paint')

    const { container } = await renderShell()

    expect(container.querySelectorAll('[data-console-canvas]')).toHaveLength(1)
    expect(container.querySelector('[data-deep-space]')).toBeNull()
    expect(container.querySelectorAll('canvas')).toHaveLength(0)
    expect(getAmbientMountCount()).toBe(0)
    // No painter instance means no frame chain, no listeners and no observers.
    expect(paintSpy).not.toHaveBeenCalled()
  })

  it('never mounts the scene on the ambient rendition', async () => {
    const { container } = await renderShell({ consoleBackground: 'ambient' })

    expect(container.querySelectorAll('[data-ambient-sky]')).toHaveLength(1)
    expect(container.querySelector('[data-deep-space]')).toBeNull()
    expect(container.querySelectorAll('canvas')).toHaveLength(2)
    expect(getAmbientMountCount()).toBe(1)
  })

  it('adds the scene on a live switch and removes it again', async () => {
    const user = userEvent.setup()
    const { container } = await renderShell({
      children: <BackgroundControls />,
    })

    expect(screen.getByTestId('console-background')).toHaveTextContent('solid')
    expect(container.querySelector('[data-deep-space]')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Use deep space' }))

    expect(document.body).toHaveAttribute('data-console-background', 'nebula')
    await waitFor(() =>
      expect(container.querySelector('[data-deep-space]')).toHaveAttribute(
        'data-deep-space-intensity',
        'soft'
      )
    )
    expect(container.querySelectorAll('canvas')).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: 'Use solid color' }))

    await waitFor(() =>
      expect(container.querySelector('[data-deep-space]')).toBeNull()
    )
    expect(container.querySelectorAll('canvas')).toHaveLength(0)
    expect(getAmbientMountCount()).toBe(0)
  })
})
