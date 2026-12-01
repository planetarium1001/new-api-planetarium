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

import { ModelDetails } from '@/features/pricing/components/model-details'
import { marketSearchSchema } from '@/features/pricing/lib/search-schema'
import { getModuleAccessForGuard } from '@/lib/nav-modules'

/**
 * One model of the square, inside the console shell.
 *
 * The square's drawer covers the same content in place; this route exists so a
 * shared `/market/<model>` link (and the legacy `/pricing/<model>` one) opens
 * the full page with the sidebar and breadcrumb around it.
 */
export const Route = createFileRoute('/_authenticated/market/$modelId/')({
  validateSearch: marketSearchSchema,
  beforeLoad: async ({ context }) => {
    const access = await getModuleAccessForGuard(context.queryClient, 'pricing')
    if (!access.enabled) {
      throw redirect({ to: '/dashboard' })
    }
  },
  component: MarketModelPage,
})

function MarketModelPage() {
  const { modelId } = Route.useParams()
  const search = Route.useSearch()
  return <ModelDetails modelId={modelId} search={search} />
}
