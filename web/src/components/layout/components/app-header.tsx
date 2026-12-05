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
import { ConfigDrawer } from '@/components/config-drawer'
import { NotificationPopover } from '@/components/notification-popover'
import { useNotifications } from '@/hooks/use-notifications'

import { BalanceChip } from './balance-chip'
import { Header } from './header'
import { PageContextBreadcrumb } from './page-context'

type AppHeaderProps = {
  /** Extra content after the breadcrumb, before the global actions. */
  leftContent?: React.ReactNode
  /** Replace the whole right-hand action cluster. */
  rightContent?: React.ReactNode
  /** @default true */
  showBalance?: boolean
  /** @default true */
  showNotifications?: boolean
  /** @default true */
  showConfigDrawer?: boolean
}

/**
 * In-shell header: page context, then the global actions.
 *
 * The brand and primary navigation live in the sidebar, so the header no longer
 * renders a second top navigation (models/docs/console). See design §D.
 *
 * 星枢 0.0.6 (ac-7): the header search field and its ⌘K command palette were
 * removed, so this row is exactly two zones — the left page context and the
 * right-hand action cluster. Nothing sits between them; the cluster is ordered
 * balance → notifications → preferences and owns the right edge with `ms-auto`,
 * so the wallet is not buried in the sidebar.
 *
 * 星枢 0.1.0-rc.7: this cluster carries no version element. The running version
 * lives on the second line of the sidebar brand block (`SystemBrand`), which
 * links to the About page, so the header keeps the same three actions in every
 * state — no gap is reserved for a badge that may not render.
 *
 * 星枢 0.0.7 (ac-4): the avatar trigger and `ProfileDropdown` are gone from this
 * cluster. Identity and sign-out are single-sourced in the sidebar footer card
 * (`SidebarAccountCard`), which keeps exactly one account entry in the console —
 * this row must not grow a second one.
 */
export function AppHeader(props: AppHeaderProps) {
  const notifications = useNotifications()

  return (
    <Header data-slot='app-header'>
      <PageContextBreadcrumb />

      {props.leftContent ? (
        <div className='ms-2 flex min-w-0 items-center'>
          {props.leftContent}
        </div>
      ) : null}

      {props.rightContent ?? (
        <div className='ms-auto flex shrink-0 items-center gap-1 sm:gap-2'>
          {props.showBalance !== false && <BalanceChip />}
          {props.showNotifications !== false && (
            <NotificationPopover
              open={notifications.popoverOpen}
              onOpenChange={notifications.setPopoverOpen}
              unreadCount={notifications.unreadCount}
              activeTab={notifications.activeTab}
              onTabChange={notifications.setActiveTab}
              notice={notifications.notice}
              announcements={notifications.announcements}
              loading={notifications.loading}
            />
          )}
          {props.showConfigDrawer !== false && <ConfigDrawer />}
        </div>
      )}
    </Header>
  )
}
