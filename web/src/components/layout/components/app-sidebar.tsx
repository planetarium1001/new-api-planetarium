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
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { useSidebarView } from '@/hooks/use-sidebar-view'
import { MOTION_TRANSITION, MOTION_VARIANTS } from '@/lib/motion'

import { NavGroup } from './nav-group'
import { SidebarAccountCard } from './sidebar-account-card'
import { SidebarViewHeader } from './sidebar-view-header'
import { SystemBrand } from './system-brand'

/**
 * Application sidebar: brand row → navigation zones → account card.
 *
 * Adopts the Vercel / Cloudflare "drill-in" pattern: the URL drives
 * which sidebar *view* is rendered. Clicking a top-level entry like
 * `System Settings` swaps the sidebar to a contextual workspace —
 * with a `← Back to Dashboard` affordance — instead of stacking the
 * sub-navigation inside the root tree.
 *
 * The shell locks the edge-to-edge `sidebar` variant and `collapsible='icon'`
 * (PRD ac-7): expanded shows icons plus labels, collapsed keeps a 56px icon
 * rail, short group dividers and tooltips. Open/closed state still comes from
 * `SidebarProvider` (`sidebar_state` cookie, ⌘/Ctrl+B, rail and trigger); no
 * second state is introduced here.
 *
 * Architecture:
 *   - View resolution + filtering: {@link useSidebarView}
 *   - View registry: `layout/lib/sidebar-view-registry.ts`
 *   - Per-view header: {@link SidebarViewHeader}
 *
 * Adding a new nested view only requires registering a {@link SidebarView}
 * in the registry; this component requires no changes.
 */
export function AppSidebar() {
  const { t } = useTranslation()
  const { isMobile } = useSidebar()
  const { key, view, navGroups } = useSidebarView()
  const shouldReduce = useReducedMotion()

  return (
    <Sidebar
      collapsible='icon'
      variant='sidebar'
      // 星枢 0.0.8: the top chrome is one continuous strip — no vertical rule
      // between the rail's brand row and the app header. The rounded content
      // panel (see `AuthenticatedLayout`) carries the boundary instead. The
      // plain `border-r-0` covers the base layer; the `group-data` variant is
      // what actually outranks `sidebar.tsx`'s `group-data-[side=left]:border-r`.
      className='border-r-0 group-data-[side=left]:border-r-0'
    >
      <SidebarHeader
        className={[
          // Same fixed height and bottom rule as the app header, so the shared
          // top row lines up in both the expanded rail and the 56px icon rail.
          'flex h-[var(--app-header-height,3rem)] flex-row items-center gap-0 py-0',
          'border-border/60 border-b px-2 max-md:pr-9',
        ].join(' ')}
      >
        {/*
          No collapse trigger here: the app header owns the single global
          trigger (left of the breadcrumb), so the brand block can use the full
          180px rail width. Collapsed, the brand logo centres itself.
        */}
        <SystemBrand variant='sidebar' className='min-w-0' />
      </SidebarHeader>

      {view && <SidebarViewHeader view={view} />}

      <SidebarContent className='py-2 group-data-[collapsible=icon]:py-1'>
        <nav aria-label={t('Sidebar')} className='flex min-h-0 flex-col'>
          <AnimatePresence mode='wait' initial={false}>
            <motion.div
              key={key}
              initial={
                shouldReduce ? false : MOTION_VARIANTS.sidebarSlide.initial
              }
              animate={MOTION_VARIANTS.sidebarSlide.animate}
              exit={
                shouldReduce ? undefined : MOTION_VARIANTS.sidebarSlide.exit
              }
              transition={MOTION_TRANSITION.fast}
              className='flex flex-col'
            >
              {navGroups.map((props, index) => (
                <NavGroup
                  key={props.id || props.title}
                  {...props}
                  // Divider between zones only; the rail opens and closes
                  // without a stray rule at either end.
                  showDivider={index > 0}
                />
              ))}
            </motion.div>
          </AnimatePresence>
        </nav>
      </SidebarContent>

      {/* No top rule: the footer card and the inset panel close the column
          together, so a full-width border here would cut across the rounded
          panel edge. Separation comes from spacing, not another line. */}
      <SidebarFooter className='p-2'>
        <SidebarAccountCard />
      </SidebarFooter>

      {/* The rail is a desktop resize/collapse affordance; the phone drawer
          never collapses. */}
      {!isMobile && <SidebarRail />}
    </Sidebar>
  )
}
