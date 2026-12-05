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
 * One statistic, one anatomy (reference console KPI recipe, design §3).
 *
 * The workbench shows two metric groups (the daily KPI row and the performance
 * band) that used to be two different cards. They now share this tile so a
 * reader never has to relearn the hierarchy:
 *
 *   [icon plate] label                        [action slot]
 *   big figure
 *   [badge] footnote · sparkline
 *
 * The figure is the only protagonist: 30–34px, `tabular-nums`, and set in
 * `--stat-figure-family` (sans everywhere, mono under the Terracotta family) so the
 * page keeps its serif/sans axis while a flavor can opt into reference console's mono
 * numerals. Every box is a token read (`--card-pad-x`, `--stat-pad-y`,
 * `--card-gap`) whose `:root` default equals the old fixed value, so the ten
 * existing flavors keep their geometry and only a flavor that overrides the
 * tokens changes rhythm.
 *
 * Surface contract (design §B): one opaque card face plus one hairline, the
 * shared card radius, and no hover or opacity utility that could swap the fill.
 */
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useCardTilt } from '@/components/card-tilt'
import { IconBadge, type IconBadgeTone } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

function StatSparkline(props: { values: number[] }) {
  const values = props.values
  if (values.length === 0) return null

  const max = Math.max(...values)
  const min = Math.min(...values)
  const span = max - min || 1
  const points = values
    .map((value, index) => {
      const x = values.length === 1 ? 32 : (index / (values.length - 1)) * 64
      const y = 18 - ((value - min) / span) * 16
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <svg
      viewBox='0 0 64 20'
      preserveAspectRatio='none'
      className='text-primary h-5 w-16 shrink-0'
      aria-hidden='true'
    >
      <polyline
        points={points}
        fill='none'
        stroke='currentColor'
        strokeWidth='1.8'
        strokeLinecap='round'
        strokeLinejoin='round'
        vectorEffect='non-scaling-stroke'
      />
    </svg>
  )
}

export interface StatTileProps {
  label: string
  value: string
  note?: string
  /** Supporting metric chip (reference console's `+44%` slot): one short figure. */
  badge?: ReactNode
  icon: LucideIcon
  tone?: IconBadgeTone
  loading: boolean
  error: boolean
  /** Header-right slot shared with the card anatomy (a link or a control). */
  action?: ReactNode
  /** Only the page's primary metric keeps a trend line (reference-spec §3.5). */
  sparkline?: number[]
  /** The KPI row marks each tile as a labelled group so a metric stays addressable. */
  asGroup?: boolean
}

export function StatTile(props: StatTileProps) {
  const { t } = useTranslation()
  const tiltRef = useCardTilt()
  const Icon = props.icon
  // A missing metric used to paint a 32px em dash; a dash that large reads as a
  // broken figure. Keep the figure's line box (baseline stays put) but swap in
  // a quiet, caption-sized "No data" placeholder instead.
  const empty = props.error || props.value === '—'

  return (
    <article
      ref={tiltRef}
      data-slot='stat-tile'
      role={props.asGroup ? 'group' : undefined}
      aria-label={props.asGroup ? props.label : undefined}
      aria-busy={props.loading}
      className='bg-surface-1 border-hairline rounded-card flex min-h-[132px] min-w-0 flex-col justify-between gap-[var(--card-gap,0.75rem)] overflow-hidden border px-[var(--card-pad-x,1rem)] py-[var(--stat-pad-y,0.875rem)]'
    >
      <div className='flex min-w-0 items-center gap-2 text-xs font-medium'>
        <IconBadge tone={props.tone ?? 'primary'} size='md'>
          <Icon />
        </IconBadge>
        <span className='text-muted-foreground truncate'>{props.label}</span>
        {props.action != null && (
          <div className='ms-auto flex shrink-0 items-center gap-1'>
            {props.action}
          </div>
        )}
      </div>
      {props.loading ? (
        <Skeleton className='h-8 w-24' />
      ) : (
        <div
          className={cn(
            'text-foreground font-[family-name:var(--stat-figure-family,var(--font-sans))] text-[30px] leading-none font-semibold tracking-tight tabular-nums sm:text-[34px]',
            empty && 'text-muted-foreground'
          )}
          title={empty ? undefined : props.value}
        >
          {empty ? (
            <span className='text-sm leading-none font-medium'>
              {t('No data')}
            </span>
          ) : (
            props.value
          )}
        </div>
      )}
      <div className='flex flex-wrap items-end justify-between gap-x-2 gap-y-1'>
        <div className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
          {props.badge != null && !props.loading && (
            <span className='bg-primary/10 border-primary/20 text-primary inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] leading-4 font-medium tabular-nums'>
              {props.badge}
            </span>
          )}
          {/* No footnote, no node: an always-rendered empty span still occupies a
           * flex slot, so its `gap-x-2` and a wrapped `gap-y-1` row leave dead
           * space beside the chip on tiles that have no footnote. */}
          {props.note != null && (
            <span className='text-muted-foreground line-clamp-1 min-w-0 text-[11px]'>
              {props.note}
            </span>
          )}
        </div>
        {props.sparkline != null && !props.loading && !props.error && (
          <StatSparkline values={props.sparkline} />
        )}
      </div>
    </article>
  )
}
