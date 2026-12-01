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
import { Activity, Gauge, Timer, Waypoints } from 'lucide-react'
import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Skeleton } from '@/components/ui/skeleton'
import type { SuccessRatePoint } from '@/features/performance-metrics/types'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber, formatCompactNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import { replaceModelInPath } from '../lib/model-helpers'
import {
  formatRatePct,
  getAvailabilityRate,
  normalizeSuccessSeries,
  summarizeAvailability,
} from '../lib/model-perf'
import type { ModelSquareUsage, PricingModel } from '../types'

const STATUS_SAMPLE_LIMIT = 24

export interface ModelDetailsStatusProps {
  model: PricingModel
  /** Hourly success samples of the last 7 days from the summary endpoint. */
  series: SuccessRatePoint[]
  avgLatencyMs: number | null
  avgTps: number | null
  successRate: number | null
  /** Site usage for this model (`/api/models/square_usage?days=N`). */
  usage: ModelSquareUsage | undefined
  usageDays: number
  usageLoading: boolean
  usageHidden: boolean
  /** Endpoint metadata map from `/api/pricing`. */
  endpointMap: Record<string, { path?: string; method?: string }>
  loading: boolean
}

function formatTpsText(value: number | null): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return '—'
  return `${value.toFixed(1)} t/s`
}

function formatLatencyText(value: number | null): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return '—'
  if (value >= 1000) return `${(value / 1000).toFixed(2)}s`
  return `${Math.round(value)}ms`
}

function formatPercent(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return `${value.toFixed(2)}%`
}

/**
 * Compact inline curve of the reported hourly success samples.
 *
 * Drawn with `currentColor` so it follows the active flavor's primary token
 * instead of carrying its own gradient; a muted grid keeps the baseline
 * readable in both day and night flavors.
 */
function AvailabilityCurve(props: { values: number[]; className?: string }) {
  const geometry = useMemo(() => {
    const values = props.values
    if (values.length === 0) return null
    const width = 320
    const height = 56
    const pad = 4
    const min = Math.max(0, Math.min(...values) - 2)
    const max = Math.min(100, Math.max(...values) + 2)
    const span = max - min || 1
    const step = values.length === 1 ? 0 : width / (values.length - 1)

    const points = values.map((value, index) => {
      const x = values.length === 1 ? width / 2 : index * step
      const y = pad + (1 - (value - min) / span) * (height - pad * 2)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })

    return {
      width,
      height,
      line: points.join(' '),
      // Close the path along the baseline so the same points can be filled.
      area: `0,${height} ${points.join(' ')} ${width},${height}`,
    }
  }, [props.values])

  if (!geometry) {
    return (
      <div
        className={cn(
          'text-muted-foreground flex h-14 items-center justify-center text-xs',
          props.className
        )}
      >
        —
      </div>
    )
  }

  return (
    <svg
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      preserveAspectRatio='none'
      className={cn('text-primary h-14 w-full', props.className)}
      role='img'
      aria-hidden='true'
    >
      <polygon points={geometry.area} fill='currentColor' opacity='0.12' />
      <polyline
        points={geometry.line}
        fill='none'
        stroke='currentColor'
        strokeWidth='1.6'
        strokeLinecap='round'
        strokeLinejoin='round'
        vectorEffect='non-scaling-stroke'
      />
    </svg>
  )
}

/**
 * Status band of the model detail drawer (PRD ac-12 / handoff §6).
 *
 * Availability, latency, throughput and success rate come from
 * `/api/perf-metrics/summary`; the curve is the same payload's hourly samples
 * over the last 7 days; usage comes from `/api/models/square_usage`. Every
 * value that the server does not report renders `—`.
 */
export const ModelDetailsStatus = memo(function ModelDetailsStatus(
  props: ModelDetailsStatusProps
) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const series = normalizeSuccessSeries(props.series, STATUS_SAMPLE_LIMIT)
  const summary = useMemo(() => summarizeAvailability(series), [series])
  const availability = getAvailabilityRate(series)

  const endpointRows = useMemo(() => {
    const types = props.model.supported_endpoint_types || []
    return types
      .map((type) => {
        const info = props.endpointMap[type] || {}
        let path = info.path || ''
        if (path && path.includes('{model}')) {
          path = replaceModelInPath(path, props.model.model_name || '')
        }
        return { type, path }
      })
      .filter((endpoint) => Boolean(endpoint.path))
  }, [props.model, props.endpointMap])

  const cells = [
    {
      key: 'availability',
      icon: Activity,
      label: t('Availability'),
      value: formatRatePct(availability),
    },
    {
      key: 'latency',
      icon: Timer,
      label: t('Average latency'),
      value: formatLatencyText(props.avgLatencyMs),
    },
    {
      key: 'tps',
      icon: Gauge,
      label: t('Throughput'),
      value: formatTpsText(props.avgTps),
    },
    {
      key: 'success',
      icon: Waypoints,
      label: t('Success rate'),
      value: formatPercent(props.successRate),
    },
  ]

  let usageValue = '—'
  if (props.usage) {
    usageValue = formatNumber(props.usage.requests, locale)
  }
  let tokensValue = '—'
  if (props.usage) {
    tokensValue = formatCompactNumber(props.usage.tokens, locale)
  }
  let usageBody: React.ReactNode
  if (props.usageHidden) {
    usageBody = (
      <p className='text-muted-foreground text-xs'>{t('Not available')}</p>
    )
  } else if (props.usageLoading) {
    usageBody = <Skeleton className='h-10 w-full' />
  } else {
    usageBody = (
      <dl className='grid grid-cols-2 gap-3'>
        <div className='flex min-w-0 flex-col gap-0.5'>
          <dt className='text-muted-foreground text-[11px]'>{t('Requests')}</dt>
          <dd className='font-mono text-sm font-semibold tabular-nums'>
            {usageValue}
          </dd>
        </div>
        <div className='flex min-w-0 flex-col gap-0.5'>
          <dt className='text-muted-foreground text-[11px]'>{t('Tokens')}</dt>
          <dd className='font-mono text-sm font-semibold tabular-nums'>
            {tokensValue}
          </dd>
        </div>
      </dl>
    )
  }

  return (
    <section
      aria-label={t('Performance')}
      data-slot='model-details-status'
      className='flex flex-col gap-3'
    >
      <div className='bg-surface-2 border-hairline grid grid-cols-2 gap-px overflow-hidden rounded-xl border @md/details:grid-cols-4'>
        {cells.map((cell) => {
          const Icon = cell.icon
          return (
            <div
              key={cell.key}
              className='flex min-w-0 flex-col gap-1 px-3 py-2.5'
            >
              <span className='text-muted-foreground flex min-w-0 items-center gap-1.5 text-[10px] font-medium tracking-[0.1em] uppercase'>
                <Icon className='text-primary size-3 shrink-0' aria-hidden />
                <span className='truncate'>{cell.label}</span>
              </span>
              {props.loading ? (
                <Skeleton className='h-5 w-16' />
              ) : (
                <span className='font-mono text-base leading-tight font-semibold tabular-nums'>
                  {cell.value}
                </span>
              )}
            </div>
          )
        })}
      </div>

      <div className='bg-surface-2 border-hairline rounded-xl border px-3 py-2.5'>
        <div className='flex items-baseline justify-between gap-2'>
          <span className='text-muted-foreground text-[11px] font-medium tracking-[0.1em] uppercase'>
            {t('Availability (last 7 days)')}
          </span>
          <span className='font-mono text-sm font-semibold tabular-nums'>
            {props.loading ? '—' : formatRatePct(availability)}
          </span>
        </div>
        {props.loading ? (
          <Skeleton className='mt-1 h-14 w-full' />
        ) : (
          <AvailabilityCurve
            values={series.map((point) => point.success_rate)}
          />
        )}
        <p className='text-muted-foreground mt-1 text-[10.5px]'>
          {t('{{hours}} hourly samples · {{degraded}} below target', {
            hours: summary.hours,
            degraded: summary.degradedSamples,
          })}
        </p>
      </div>

      <div className='bg-surface-2 border-hairline rounded-xl border px-3 py-2.5'>
        <div className='flex items-baseline justify-between gap-2'>
          <span className='text-muted-foreground text-[11px] font-medium tracking-[0.1em] uppercase'>
            {t('Usage in the last {{days}} days', { days: props.usageDays })}
          </span>
        </div>
        <div className='mt-1.5'>{usageBody}</div>
      </div>

      {endpointRows.length > 0 && (
        <div className='bg-surface-2 border-hairline rounded-xl border px-3 py-2.5'>
          <span className='text-muted-foreground text-[11px] font-medium tracking-[0.1em] uppercase'>
            {t('Endpoints')}
          </span>
          <ul className='mt-1.5 flex flex-col gap-1'>
            {endpointRows.map((endpoint) => (
              <li
                key={endpoint.type}
                className='flex min-w-0 items-baseline justify-between gap-2 text-xs'
              >
                <code className='truncate font-mono'>{endpoint.path}</code>
                <span className='text-muted-foreground shrink-0'>
                  {endpoint.type}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
})
