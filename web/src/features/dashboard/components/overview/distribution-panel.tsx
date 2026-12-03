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
import { PieChart } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import type { QuotaDataItem } from '@/features/dashboard/types'
import { useNumberUnits } from '@/hooks/use-number-units'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber, formatQuota } from '@/lib/format'
import { useChartPalette } from '@/lib/use-chart-theme'
import { cn } from '@/lib/utils'

import { buildModelDistribution } from './lib/overview-data'
import {
  OverviewPanel,
  OverviewPanelEmpty,
  OverviewPanelError,
  OverviewPanelSkeleton,
} from './overview-panel'

interface DistributionPanelProps {
  items: QuotaDataItem[]
  loading: boolean
  error: boolean
  onRetry: () => void
}

const DONUT_RADIUS = 54
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS

/** Model share of the selected range: top 3 + the rest as a single "Other". */
export function DistributionPanel(props: DistributionPanelProps) {
  const { t, i18n } = useTranslation()
  // The token total is a quantity and follows the workbench unit scope; the
  // model shares below are percentages and keep their own locale formatter.
  const { formatQuantity } = useNumberUnits('workbench')
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  // The ring, the legend dots and the trend chart share one palette: the eight
  // `--chart-N` slots of the active flavor. `useChartPalette` always resolves all
  // eight (with the static fallback list behind it), so there is no second
  // hard-coded colour list to fall back to here.
  const palette = useChartPalette()
  const distribution = useMemo(
    () => buildModelDistribution(props.items, 3),
    [props.items]
  )

  const rows = [
    ...distribution.items,
    ...(distribution.other == null ? [] : [distribution.other]),
  ].filter((row) => row.value > 0)

  const totalDisplay =
    distribution.measure === 'tokens'
      ? formatQuantity(distribution.total)
      : formatQuota(distribution.total)
  const measureLabel =
    distribution.measure === 'tokens' ? t('Total tokens') : t('Total quota')

  // Total beside the title, plus the same figure in the donut hole: the ring
  // answers "how is it split", the header answers "how much in total".
  const description =
    distribution.measure === 'tokens'
      ? t('Share of consumed tokens by model')
      : t('Share of quota by model')

  let content: React.ReactNode
  if (props.loading) {
    content = <OverviewPanelSkeleton rows={4} />
  } else if (props.error) {
    content = <OverviewPanelError onRetry={props.onRetry} />
  } else if (rows.length === 0) {
    content = (
      <OverviewPanelEmpty
        title={t('No usage data yet')}
        description={t('Usage appears after the first request.')}
      />
    )
  } else {
    let offset = 0
    const arcs = rows.map((row, index) => {
      const share = Math.max(0, Math.min(100, row.share)) / 100
      const length = share * DONUT_CIRCUMFERENCE
      const arc = {
        color: palette[index % palette.length],
        dashArray: `${length} ${DONUT_CIRCUMFERENCE - length}`,
        dashOffset: -offset,
        key: row.model,
      }
      offset += length
      return arc
    })

    content = (
      <div className='flex flex-col gap-4'>
        <div className='flex items-center gap-4 sm:gap-5'>
          {/* 132px ring = v5; its 76px inner hole fits the 13px, max-w-[76px]
           * headline plus the measure caption. The svg is decorative: the
           * wrapper carries the accessible name. */}
          <div
            role='img'
            aria-label={`${t('Model distribution')} — ${measureLabel}: ${totalDisplay}`}
            className='relative size-[132px] shrink-0'
          >
            <svg
              viewBox='0 0 160 160'
              className='size-full -rotate-90'
              aria-hidden='true'
            >
              <circle
                cx='80'
                cy='80'
                r={DONUT_RADIUS}
                fill='none'
                strokeWidth='16'
                className='stroke-surface-3'
              />
              {arcs.map((arc) => (
                <circle
                  key={arc.key}
                  cx='80'
                  cy='80'
                  r={DONUT_RADIUS}
                  fill='none'
                  strokeWidth='16'
                  stroke={arc.color}
                  strokeDasharray={arc.dashArray}
                  strokeDashoffset={arc.dashOffset}
                />
              ))}
            </svg>
            <div className='absolute inset-0 flex flex-col items-center justify-center gap-0.5'>
              <strong
                title={totalDisplay}
                className='max-w-[76px] text-center font-sans text-[13px] leading-tight font-semibold tabular-nums'
              >
                {totalDisplay}
              </strong>
              <span className='text-muted-foreground text-[10px]'>
                {measureLabel}
              </span>
            </div>
          </div>
          <ul className='flex min-w-0 flex-1 flex-col gap-2.5'>
            {rows.map((row, index) => (
              <li
                key={row.model}
                className='grid min-w-0 grid-cols-[8px_minmax(0,1fr)_auto] items-center gap-2 text-xs'
              >
                <span
                  className='size-1.5 rounded-full'
                  style={{ backgroundColor: palette[index % palette.length] }}
                  aria-hidden='true'
                />
                <span className='truncate' title={row.model}>
                  {row.model === 'Other' ? t('Other') : row.model}
                </span>
                <span className='text-muted-foreground shrink-0 font-mono tabular-nums'>
                  {formatNumber(row.share, locale)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className='border-hairline text-muted-foreground border-t pt-2.5 text-[11px]'>
          {distribution.modelCount > 3
            ? t('Showing top 3 of {{count}} models', {
                count: distribution.modelCount,
              })
            : t('{{count}} models called', { count: distribution.modelCount })}
        </p>
      </div>
    )
  }

  return (
    <OverviewPanel
      title={t('Model distribution')}
      description={description}
      icon={PieChart}
      iconTone='chart-1'
      actions={
        // The range total is the card's second headline, so it sits in the
        // header action slot (reference console `CardAction` metric) while the ring keeps
        // the same figure in its hole.
        rows.length > 0 ? (
          <span className='flex flex-col items-end gap-0.5 text-right'>
            <span className='text-foreground font-[family-name:var(--stat-figure-family,var(--font-sans))] text-sm leading-none font-semibold tabular-nums'>
              {totalDisplay}
            </span>
            <span className='text-muted-foreground text-[10px] leading-none'>
              {measureLabel}
            </span>
          </span>
        ) : undefined
      }
    >
      <div className={cn('min-h-[168px]')}>{content}</div>
    </OverviewPanel>
  )
}
