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
import { createFileRoute, redirect } from '@tanstack/react-router'

import { marketSearchSchema } from '@/features/pricing/lib/search-schema'
import { resolveAuthentication } from '@/lib/auth-session'
import { useAuthStore } from '@/stores/auth-store'

/**
 * Legacy public square: every old link moves into the console.
 *
 * `/pricing` no longer has a page of its own. Signed-in visitors land on
 * `/market` with their filters intact; anonymous visitors are sent to the
 * sign-in page with a `redirect` back to the console URL, so a bookmarked
 * filter combination still works after logging in.
 */
export const Route = createFileRoute('/pricing/')({
  validateSearch: marketSearchSchema,
  beforeLoad: async ({ location }) => {
    // The root guard skips its refresh on public paths; this redirect decides
    // signed-in vs signed-out, so resolve the session against the server first.
    await resolveAuthentication()

    const { auth } = useAuthStore.getState()
    const target = `/market${location.searchStr}`

    if (!auth.user) {
      throw redirect({ to: '/sign-in', search: { redirect: target } })
    }

    throw redirect({ to: '/market', search: location.search })
  },
})
