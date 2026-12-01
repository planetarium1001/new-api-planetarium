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
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { useIsSidebarModuleVisible } from '@/hooks/use-sidebar-config'
import { formatQuota } from '@/lib/format'
import { useAuthStore } from '@/stores/auth-store'

/**
 * Balance chip in the app header.
 *
 * This is a billing console, so the wallet belongs to the first-class actions
 * rather than hidden in the sidebar footer: one pill, the live balance from
 * `useAuthStore`, and a link to `/wallet`. The surface is the inner-plate token
 * plus a hairline — no fill of its own — so it reads correctly on the warm
 * paper flavors as well as the dark ones.
 */
export function BalanceChip() {
  const { t } = useTranslation()
  const user = useAuthStore((store) => store.auth.user)
  // The chip points at the wallet, so it follows the same visibility toggle the
  // sidebar and the profile menu honour.
  const walletVisible = useIsSidebarModuleVisible('/wallet')

  if (!user || !walletVisible) return null

  const balance = formatQuota(user.quota ?? 0)

  // A navigation target, so it stays a real link (the pill styling is shared
  // with the header's outline controls): Enter and ⌘-click both behave.
  return (
    <Link
      to='/wallet'
      aria-label={t('Balance: {{amount}}', { amount: balance })}
      title={t('Balance')}
      className='bg-surface-2 border-hairline text-foreground hover:bg-surface-3 focus-visible:border-ring focus-visible:ring-ring hidden h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium tabular-nums transition-colors outline-none focus-visible:ring-3 sm:inline-flex'
    >
      {balance}
    </Link>
  )
}
