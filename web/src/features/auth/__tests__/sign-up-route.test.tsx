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
 * 星枢 0.0.8 (ac-6): the registration page is gated by the same switches the
 * sign-in page already honours.
 *
 * Before this change `/sign-up` rendered the form unconditionally: an operator
 * who turned registration off (or enabled self-use mode) still exposed a live
 * form and the OAuth/WeChat register entries — a dead end that only failed on
 * submit. These cases drive the route's `beforeLoad` guard directly, mirroring
 * `features/pricing/__tests__/market-routes.test.ts`: the guard is the whole
 * user-visible contract of where a direct hit lands.
 */
import { QueryClient } from '@tanstack/react-query'
import { isRedirect } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ensureStatus } from '@/lib/status-query'
import { Route as SignUpRoute } from '@/routes/(auth)/sign-up'
import { useAuthStore } from '@/stores/auth-store'

vi.mock('@/features/auth/sign-up', () => ({ SignUp: () => null }))
vi.mock('@/lib/status-query', () => ({ ensureStatus: vi.fn() }))

const queryClient = new QueryClient()

type RedirectOptions = { to?: string; search?: unknown; replace?: boolean }

function redirectOptions(thrown: unknown): RedirectOptions {
  if (!isRedirect(thrown)) {
    throw new Error(`Expected a redirect, received: ${String(thrown)}`)
  }
  return thrown.options as RedirectOptions
}

/** Run the guard and return what it threw (a redirect, or nothing). */
async function runGuard(
  search: Record<string, unknown>,
  status: Record<string, unknown> | null
): Promise<unknown> {
  vi.mocked(ensureStatus).mockResolvedValue(status)
  const beforeLoad = SignUpRoute.options.beforeLoad as unknown as (args: {
    context: { queryClient: QueryClient }
    search: Record<string, unknown>
  }) => Promise<void>

  try {
    await beforeLoad({ context: { queryClient }, search })
  } catch (error) {
    return error
  }
  return null
}

beforeEach(() => {
  // `complete` keeps an anonymous resolution offline: the guard must not need a
  // refresh request to know there is no session.
  useAuthStore.getState().auth.reset('complete')
  vi.mocked(ensureStatus).mockReset()
})

afterEach(() => {
  useAuthStore.getState().auth.reset('complete')
})

describe('sign-up route gate', () => {
  it('awaits the shared status query before deciding', async () => {
    await runGuard({}, { register_enabled: true })

    // A direct hit may arrive with no cached status; the guard must not decide
    // from an empty store (that is the "register off still opens the form" bug).
    expect(ensureStatus).toHaveBeenCalledWith(queryClient)
  })

  it('keeps the form when registration is open', async () => {
    const thrown = await runGuard(
      { redirect: '/keys' },
      { register_enabled: true }
    )

    expect(thrown).toBeNull()
  })

  it('redirects to sign-in when registration is disabled, keeping redirect', async () => {
    const thrown = await runGuard(
      { redirect: '/keys' },
      { register_enabled: false }
    )

    const options = redirectOptions(thrown)
    expect(options.to).toBe('/sign-in')
    expect(options.search).toEqual({ redirect: '/keys' })
    expect(options.replace).toBe(true)
  })

  it('redirects to sign-in in self-use mode, keeping redirect', async () => {
    const thrown = await runGuard(
      { redirect: '/keys' },
      { self_use_mode_enabled: true, register_enabled: true }
    )

    const options = redirectOptions(thrown)
    expect(options.to).toBe('/sign-in')
    expect(options.search).toEqual({ redirect: '/keys' })
  })

  it('still sends a signed-in visitor to the console, even with registration closed', async () => {
    useAuthStore.getState().auth.setUser({
      id: 1,
      username: 'planetarium',
      role: 1,
    } as never)

    const thrown = await runGuard(
      { redirect: '/keys' },
      { register_enabled: false }
    )

    const options = redirectOptions(thrown)
    // The original signed-in branch stays first: registration gates must not
    // shadow it and bounce a logged-in user through sign-in.
    expect(options.to).toBe('/dashboard')
  })
})
