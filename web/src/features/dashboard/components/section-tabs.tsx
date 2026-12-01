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
import { useTranslation } from 'react-i18next'

import {
  SEGMENTED_PILL_CLASS,
  SEGMENTED_TRACK_CLASS,
  segmentedActiveAttribute,
} from '@/components/ui/segmented-control'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

import {
  DASHBOARD_DEFAULT_SECTION,
  getDashboardSectionNavItems,
  type DashboardSectionId,
} from '../section-registry'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

export interface SegmentedTabsProps<T extends string> {
  value: T
  options: readonly SegmentedOption<T>[]
  onChange: (value: T) => void
  ariaLabel: string
  className?: string
}

/**
 * Page-head segmented control shared by every dashboard view.
 *
 * Container-style segmented control: a raised track holding one raised capsule.
 * The capsule is the only selected indicator — no underline is drawn on top of
 * it (ac-10). Because this is the one segmented member built on `ui/tabs.tsx`,
 * its `TabsTrigger` has to zero the primitive's own two selected layers (the
 * `data-active:bg-background` plate and the `after:` underline): the capsule
 * would otherwise read as a grey plate with a rule under a raised pill.
 * `ui/tabs.tsx` keeps both for the non-segmented `variant='line'` tabs. `Tabs`
 * supplies the tablist/tab semantics and arrow-key navigation; the switch
 * changes the URL, never local page state.
 *
 * Reuse this instead of a second switch implementation: the track and the
 * selected capsule come from `@/components/ui/segmented-control`, which the
 * overview time range (`OverviewSegmented`) and the model-square pricing
 * switches also use, so all three controls stay visually identical while each
 * keeps its own semantics.
 */
export function SegmentedTabs<T extends string>(props: SegmentedTabsProps<T>) {
  return (
    <Tabs
      value={props.value}
      onValueChange={(value) => props.onChange(value as T)}
      className='max-w-full min-w-0'
    >
      <TabsList
        aria-label={props.ariaLabel}
        className={cn(
          SEGMENTED_TRACK_CLASS,
          'justify-start [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          props.className
        )}
      >
        {props.options.map((option) => (
          <TabsTrigger
            key={option.value}
            value={option.value}
            data-segmented-active={segmentedActiveAttribute(
              option.value === props.value
            )}
            className={cn(
              SEGMENTED_PILL_CLASS,
              // Zero `ui/tabs.tsx`'s own selected layers so the capsule above is
              // the only indicator: no grey plate, no 2px rule underneath.
              'flex-none border-0 data-active:bg-transparent dark:data-active:bg-transparent after:hidden'
            )}
          >
            {option.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

export interface DashboardSectionTabsProps {
  activeSection: DashboardSectionId
  isAdmin: boolean
  onSectionChange: (section: DashboardSectionId) => void
}

/**
 * The data-dashboard view switch: 模型 / 分流 (plus 用户分析 for administrators).
 *
 * The workbench (`/dashboard/overview`) is its own sidebar entry, not a view of
 * the dashboard, so it is not offered here and renders no switch at all. The
 * selected value comes from the route param, so a reload keeps the same view.
 */
export function DashboardSectionTabs(props: DashboardSectionTabsProps) {
  const { t } = useTranslation()
  const sections = getDashboardSectionNavItems(t, {
    isAdmin: props.isAdmin,
  })
    .map((item) => ({
      value: (item.url.split('/').pop() ??
        DASHBOARD_DEFAULT_SECTION) as DashboardSectionId,
      label: item.title,
    }))
    .filter((section) => section.value !== 'overview')

  return (
    <SegmentedTabs
      value={props.activeSection}
      options={sections}
      onChange={props.onSectionChange}
      ariaLabel={t('Data dashboard views')}
    />
  )
}
