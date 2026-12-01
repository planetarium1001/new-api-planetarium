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
import { ArrowUpDown, Check } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTableViewModeToggle } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

import {
  getSortLabels,
  MODEL_ORDER_SORTS,
  type SortOption,
  type ViewMode,
} from '../constants'
import type { TokenUnit } from '../types'
import { PricingSegmented } from './pricing-segmented'

export interface PricingToolbarProps {
  filteredCount: number
  totalCount?: number
  sortBy: string
  onSortChange: (value: string) => void
  tokenUnit: TokenUnit
  onTokenUnitChange: (value: TokenUnit) => void
  showRechargePrice: boolean
  onRechargePriceChange: (value: boolean) => void
  viewMode: ViewMode
  onViewModeChange: (value: ViewMode) => void
}

/**
 * Result count plus the square's display switches.
 *
 * Every control is 32px high and lives on one row (spec §3.3 P2): price basis
 * (standard / recharge), token unit (`/1M` `/1K`), sort, and the card/table
 * switch. Filters themselves belong to the page header and the left sidebar, so
 * the toolbar never grows a second filter entry.
 */
export function PricingToolbar(props: PricingToolbarProps) {
  const { t } = useTranslation()
  const sortLabels = getSortLabels(t)
  const sortEntries = Object.entries(sortLabels)
  const sortGroups = [
    {
      id: 'order',
      entries: sortEntries.filter(([value]) => MODEL_ORDER_SORTS.has(value)),
    },
    {
      id: 'other',
      entries: sortEntries.filter(([value]) => !MODEL_ORDER_SORTS.has(value)),
    },
  ]

  return (
    <div className='bg-surface-1 border-hairline rounded-card flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border px-3 py-2'>
      <div className='text-muted-foreground flex items-baseline gap-1 text-xs'>
        <span className='text-foreground text-sm font-semibold tabular-nums'>
          {props.filteredCount.toLocaleString()}
        </span>
        <span>{props.filteredCount === 1 ? t('model') : t('models')}</span>
        {props.totalCount != null &&
          props.filteredCount !== props.totalCount && (
            <span className='text-muted-foreground tabular-nums'>
              / {props.totalCount.toLocaleString()}
            </span>
          )}
      </div>

      <div className='flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2'>
        <PricingSegmented
          label={t('Price display mode')}
          value={props.showRechargePrice ? 'recharge' : 'standard'}
          onChange={(value) =>
            props.onRechargePriceChange(value === 'recharge')
          }
          options={[
            { value: 'standard', label: t('Standard') },
            { value: 'recharge', label: t('Recharge') },
          ]}
        />
        <PricingSegmented
          label={t('Token unit')}
          value={props.tokenUnit}
          onChange={props.onTokenUnitChange}
          options={[
            { value: 'M', label: '/1M' },
            { value: 'K', label: '/1K' },
          ]}
        />

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger
            render={
              <Button
                type='button'
                variant='outline'
                size='sm'
                className='h-8 gap-1.5 px-3 text-xs'
              />
            }
          >
            <ArrowUpDown className='size-3.5' />
            <span>{sortLabels[props.sortBy as SortOption] || t('Sort')}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='w-44'>
            {sortGroups.map((group, index) => (
              <Fragment key={group.id}>
                {index > 0 && <DropdownMenuSeparator />}
                <DropdownMenuGroup>
                  {group.entries.map(([value, label]) => (
                    <DropdownMenuItem
                      key={value}
                      onClick={() => props.onSortChange(value)}
                      className='gap-2'
                    >
                      <Check
                        className={cn(
                          'size-4 shrink-0',
                          props.sortBy === value ? 'opacity-100' : 'opacity-0'
                        )}
                      />
                      {label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <DataTableViewModeToggle
          value={props.viewMode}
          onChange={props.onViewModeChange}
          className='border-hairline bg-surface-2 p-[3px]'
        />
      </div>
    </div>
  )
}
