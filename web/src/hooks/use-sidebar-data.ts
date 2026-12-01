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
import {
  Activity,
  Box,
  Boxes,
  ClipboardList,
  CreditCard,
  FileText,
  Key,
  LayoutDashboard,
  ListTodo,
  PlugZap,
  Radio,
  ServerCog,
  Settings,
  ShieldCheck,
  Ticket,
  User,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SidebarBadges, SidebarData } from '@/components/layout/types'
import { ROLE } from '@/lib/roles'

/**
 * Root navigation groups for the application sidebar.
 *
 * Three workspace zones plus a separate administration zone (reference-site
 * information architecture, design §2.3):
 *
 *   build    构建与使用  workbench, data dashboard, model square, keys, logs
 *   finance  财务        wallet, subscriptions, redemption codes
 *   account  账户与安全  profile, security, system info
 *   admin    管理        operator entries (admins only, rendered last)
 *
 * Playground and chat presets were retired in 星枢 0.0.3: the `chat` group is
 * gone from this registry (the sidebar and the header breadcrumb derive from
 * it, so both drop it at once) and `lib/nav-modules.ts` hard
 * blocks their routes. Do not re-add the group without re-enabling the retired
 * modules there — the route guard would still redirect.
 *
 * Only titles, order and group membership changed — every `url` is untouched,
 * so deep links, page titles and the sidebar_modules visibility map keep
 * working. Entries that the reference site has no equivalent for (task logs,
 * subscriptions, redemption codes, system info) are kept and regrouped rather
 * than dropped.
 *
 * These are shown when the URL does not match any nested sidebar view
 * registered in `layout/lib/sidebar-view-registry.ts`.
 */
export function useSidebarData(badges: SidebarBadges = {}): SidebarData {
  const { t } = useTranslation()

  return {
    navGroups: [
      {
        id: 'build',
        // Build & use zone: the console workspace itself. The model square now
        // lives inside the shell (`/market`) instead of the public catalogue.
        title: t('Build & Use'),
        items: [
          {
            title: t('Workbench'),
            url: '/dashboard/overview',
            icon: Activity,
          },
          {
            // One "data dashboard" entry owns all three dashboard views: the
            // page head switches between them with the segmented control, so
            // the sidebar item stays selected on every view.
            title: t('Dashboard'),
            url: '/dashboard/models',
            activeUrls: ['/dashboard/flow', '/dashboard/users'],
            configUrls: [
              '/dashboard/models',
              '/dashboard/flow',
              '/dashboard/users',
            ],
            icon: LayoutDashboard,
          },
          {
            title: t('Model Square'),
            url: '/market',
            icon: Boxes,
          },
          {
            title: t('API Keys'),
            url: '/keys',
            icon: Key,
          },
          {
            title: t('Usage Logs'),
            url: '/usage-logs/common',
            icon: FileText,
          },
          {
            title: t('Audit Logs'),
            url: '/usage-logs/audit',
            icon: ClipboardList,
          },
          {
            title: t('Task Logs'),
            url: '/usage-logs/task',
            activeUrls: ['/usage-logs/drawing'],
            configUrls: ['/usage-logs/drawing', '/usage-logs/task'],
            icon: ListTodo,
          },
        ],
      },
      {
        id: 'finance',
        // Money zone: wallet is public to every account, the operator pages
        // behind it keep their existing admin requirement.
        title: t('Finance'),
        items: [
          {
            title: t('Wallet'),
            url: '/wallet',
            icon: Wallet,
          },
          {
            title: t('Subscriptions'),
            url: '/subscriptions',
            icon: CreditCard,
            requiredRole: ROLE.ADMIN,
          },
          {
            title: t('Redemption Codes'),
            url: '/redemption-codes',
            icon: Ticket,
            requiredRole: ROLE.ADMIN,
          },
        ],
      },
      {
        id: 'account',
        // Account-level zone: profile, security and system information.
        title: t('Account & Security'),
        items: [
          {
            title: t('Profile'),
            url: '/profile',
            icon: User,
          },
          {
            title: t('Security & Access'),
            url: '/security',
            icon: ShieldCheck,
          },
          {
            title: t('System Info'),
            url: '/system-info',
            icon: ServerCog,
            requiredRole: ROLE.SUPER_ADMIN,
          },
        ],
      },
      {
        id: 'admin',
        // Administration zone: only rendered for admin roles (see useSidebarView).
        title: t('Administration'),
        items: [
          {
            title: t('Channels'),
            url: '/channels',
            icon: Radio,
          },
          {
            title: t('Models'),
            url: '/models/metadata',
            icon: Box,
          },
          {
            title: t('Users'),
            url: '/users',
            icon: Users,
          },
          {
            title: t('Plugins'),
            url: '/task-plugins',
            icon: PlugZap,
            requiredRole: ROLE.SUPER_ADMIN,
          },
          {
            title: t('Request processing'),
            url: '/request-processing',
            icon: Workflow,
            requiredRole: ROLE.SUPER_ADMIN,
          },
          {
            title: t('System Settings'),
            url: '/system-settings/site',
            activeUrls: ['/system-settings'],
            icon: Settings,
            requiredRole: ROLE.SUPER_ADMIN,
            // Model pricing lives in System Settings.
            badge: badges.modelPricing,
          },
        ],
      },
    ],
  }
}
