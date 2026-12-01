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
 * PRD ac-4: the model square lives at `/market` inside the console shell and
 * every old `/pricing` link keeps working.
 *
 * These cases drive the routes' `beforeLoad` guards directly: that function is
 * the whole user-visible contract of the move (where a link lands, and where an
 * anonymous visitor is sent), so it is worth pinning without booting a router.
 */
import { QueryClient } from '@tanstack/react-query'
import { isRedirect, type ParsedLocation } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getModuleAccessForGuard } from '@/lib/nav-modules'
import { Route as MarketModelRoute } from '@/routes/_authenticated/market/$modelId/index'
import { Route as MarketRoute } from '@/routes/_authenticated/market/index'
import { Route as LegacyPricingModelRoute } from '@/routes/pricing/$modelId/index'
import { Route as LegacyPricingRoute } from '@/routes/pricing/index'
import { useAuthStore } from '@/stores/auth-store'

vi.mock('@/lib/nav-modules', () => ({
  getModuleAccessForGuard: vi.fn(),
}))

// Importing the page route pulls in the details drawer, whose chart engine is
// browser-only; these cases only assert where the guards redirect.
vi.mock('@visactor/react-vchart', () => ({
  VChart: () => null,
}))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

const SIGNED_IN_USER = {
  id: 1,
  username: 'market-user',
  role: 10,
  status: 1,
  group: 'default',
}

function location(
  pathname: string,
  searchStr = '',
  search: Record<string, unknown> = {}
): ParsedLocation {
  return {
    pathname,
    searchStr,
    search,
    href: `${pathname}${searchStr}`,
    hash: '',
    state: { key: 'test' },
    publicHref: `${pathname}${searchStr}`,
  } as unknown as ParsedLocation
}

/** Run one route guard and return what it threw (a redirect, or nothing). */
async function runGuard(
  beforeLoad: unknown,
  args: Record<string, unknown>
): Promise<unknown> {
  if (typeof beforeLoad !== 'function') {
    throw new Error('Expected the route to declare a beforeLoad guard')
  }
  try {
    await (beforeLoad as (options: unknown) => Promise<void>)(args)
  } catch (error) {
    return error
  }
  return null
}

type RedirectOptions = {
  to?: string
  search?: unknown
  params?: unknown
}

function redirectOptions(thrown: unknown): RedirectOptions {
  if (!isRedirect(thrown)) {
    throw new Error(`Expected a redirect, received: ${String(thrown)}`)
  }
  return thrown.options as RedirectOptions
}

function signIn() {
  useAuthStore.getState().auth.setBundle({
    access_token: 'token',
    token_type: 'Bearer',
    access_expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: SIGNED_IN_USER,
    session: {
      id: 1,
      user_id: SIGNED_IN_USER.id,
      created_at: Math.floor(Date.now() / 1000),
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    },
  } as never)
}

beforeEach(() => {
  // `complete` keeps an anonymous resolution offline: the guard must not need a
  // refresh request to know there is no session.
  useAuthStore.getState().auth.reset('complete')
})

afterEach(() => {
  useAuthStore.getState().auth.reset('complete')
  vi.mocked(getModuleAccessForGuard).mockReset()
})

describe('/pricing redirect', () => {
  it('sends a signed-in visitor to /market with the filter query intact', async () => {
    signIn()

    const thrown = await runGuard(LegacyPricingRoute.options.beforeLoad, {
      location: location('/pricing', '?view=table&tokenUnit=K', {
        view: 'table',
        tokenUnit: 'K',
      }),
    })

    const options = redirectOptions(thrown)
    expect(options.to).toBe('/market')
    expect(options.search).toEqual({ view: 'table', tokenUnit: 'K' })
  })

  it('sends an anonymous visitor to sign-in with a redirect back to /market', async () => {
    const thrown = await runGuard(LegacyPricingRoute.options.beforeLoad, {
      location: location('/pricing', '?vendor=OpenAI', { vendor: 'OpenAI' }),
    })

    const options = redirectOptions(thrown)
    expect(options.to).toBe('/sign-in')
    expect(options.search).toEqual({ redirect: '/market?vendor=OpenAI' })
  })

  it('keeps a legacy model link working by moving it to /market/<model>', async () => {
    signIn()

    const thrown = await runGuard(LegacyPricingModelRoute.options.beforeLoad, {
      location: location('/pricing/claude-sonnet-4.6', '?tokenUnit=K', {
        tokenUnit: 'K',
      }),
      params: { modelId: 'claude-sonnet-4.6' },
    })

    const options = redirectOptions(thrown)
    expect(options.to).toBe('/market/$modelId')
    expect(options.params).toEqual({ modelId: 'claude-sonnet-4.6' })
    expect(options.search).toEqual({ tokenUnit: 'K' })
  })

  it('sends an anonymous legacy model link to sign-in pointing at the console page', async () => {
    const thrown = await runGuard(LegacyPricingModelRoute.options.beforeLoad, {
      location: location('/pricing/claude-sonnet-4.6'),
      params: { modelId: 'claude-sonnet-4.6' },
    })

    const options = redirectOptions(thrown)
    expect(options.to).toBe('/sign-in')
    expect(options.search).toEqual({
      redirect: '/market/claude-sonnet-4.6',
    })
  })
})

describe('/market module guard', () => {
  it('renders the square when the pricing module is enabled', async () => {
    vi.mocked(getModuleAccessForGuard).mockResolvedValue({
      enabled: true,
      requireAuth: false,
    })

    const thrown = await runGuard(MarketRoute.options.beforeLoad, {
      context: { queryClient: new QueryClient() },
    })

    expect(thrown).toBeNull()
    expect(getModuleAccessForGuard).toHaveBeenCalledWith(
      expect.any(QueryClient),
      'pricing'
    )
  })

  it('sends the visitor back to the workbench when an admin disabled the module', async () => {
    vi.mocked(getModuleAccessForGuard).mockResolvedValue({
      enabled: false,
      requireAuth: false,
    })

    const thrown = await runGuard(MarketRoute.options.beforeLoad, {
      context: { queryClient: new QueryClient() },
    })

    expect(redirectOptions(thrown).to).toBe('/dashboard')
  })

  it('guards the model page with the same module switch', async () => {
    vi.mocked(getModuleAccessForGuard).mockResolvedValue({
      enabled: false,
      requireAuth: false,
    })

    const thrown = await runGuard(MarketModelRoute.options.beforeLoad, {
      context: { queryClient: new QueryClient() },
    })

    expect(redirectOptions(thrown).to).toBe('/dashboard')
  })
})
