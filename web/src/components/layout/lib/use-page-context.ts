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
import { useLocation } from '@tanstack/react-router'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useSidebarData } from '@/hooks/use-sidebar-data'

import { resolvePageContext, type PageContext } from './page-context'
import { resolveSidebarView } from './sidebar-view-registry'

/**
 * Resolve the current page's breadcrumb trail from the navigation registry.
 *
 * Full (unfiltered) root navigation is used so a page stays labelled even when
 * its sidebar entry is hidden by an admin's `sidebar_modules` setting. Nested
 * workspaces (e.g. System Settings) read their own registry entry.
 */
export function usePageContext(): PageContext | null {
  const { t } = useTranslation()
  const pathname = useLocation({ select: (location) => location.pathname })
  const sidebarData = useSidebarData()
  const view = resolveSidebarView(pathname)

  return useMemo(() => {
    const navGroups = view ? view.getNavGroups(t, {}) : sidebarData.navGroups
    return resolvePageContext(pathname, navGroups)
  }, [pathname, sidebarData, t, view])
}
