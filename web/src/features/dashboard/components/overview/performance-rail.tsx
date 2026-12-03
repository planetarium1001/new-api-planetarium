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
import { Database, Gauge, Timer, Zap, type LucideIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import type { QuotaDataItem } from '@/features/dashboard/types'
import { formatLatency } from '@/features/performance-metrics/lib/format'
import type { PerformanceSummary } from '@/features/performance-metrics/types'
import type { LogStatistics } from '@/features/usage-logs/types'
import { useNumberUnits } from '@/hooks/use-number-units'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import { StatRetryNotice } from '../ui/stat-retry-notice'
import { StatTile } from '../ui/stat-tile'
import {
  getCacheHitRate,
  getPeakRates,
  summarizeUsage,
} from './lib/overview-data'

interface PerformanceRailProps {
  items: QuotaDataItem[]
  usageLoading: boolean
  usageError: boolean
  onUsageRetry: () => void
  summary: PerformanceSummary | null | undefined
  perfLoading: boolean
  perfError: boolean
  onPerfRetry: () => void
  logStats: LogStatistics | null
}

interface RailMetric {
  key: string
  icon: LucideIcon
  label: string
  value: string
  note: string
  loading: boolean
  error: boolean
}

/**
 * The performance band: latency, range peak rates and cache hit.
 *
 * Latency comes from the 24h performance summary (admin endpoint for admins,
 * the user-scoped summary otherwise). The peak rates are range peaks derived
 * from the usage buckets; the log-stat response only contributes the live
 * last-minute rate in the note, matching what that endpoint actually reports.
 * The band reuses `StatTile`, so it reads as a continuation of the KPI row
 * instead of a second card language.
 */
export function PerformanceRail(props: PerformanceRailProps) {
  const { t, i18n } = useTranslation()
  // The two count readings come from the workbench unit scope; the cache share
  // is a percentage and keeps its own locale-aware formatter below.
  const { formatQuantity } = useNumberUnits('workbench')
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  const derived = useMemo(() => {
    const peaks = getPeakRates(props.items)
    const cacheRate = getCacheHitRate(summarizeUsage(props.items))
    // The log-stat endpoint only reports the last minute, and that minute is
    // part of the selected range, so it can never exceed the range peak.
    const liveRpm = Number(props.logStats?.rpm) || 0
    const liveTpm = Number(props.logStats?.tpm) || 0
    return {
      peakRpm: Math.max(peaks.peakRpm, liveRpm),
      peakTpm: Math.max(peaks.peakTpm, liveTpm),
      liveRpm,
      liveTpm,
      cacheRate,
    }
  }, [props.items, props.logStats])

  const usageLoading = props.usageLoading && props.items.length === 0
  const metrics: RailMetric[] = [
    {
      key: 'latency',
      icon: Timer,
      label: t('Average latency'),
      value: formatLatency(props.summary?.avg_latency_ms ?? Number.NaN),
      note: t('Last 24 hours'),
      loading: props.perfLoading && props.summary == null,
      error: props.perfError,
    },
    {
      key: 'rpm',
      icon: Gauge,
      label: t('Peak RPM'),
      value: formatQuantity(derived.peakRpm),
      note:
        props.logStats != null
          ? t('Live: {{value}}/min', {
              value: formatQuantity(derived.liveRpm),
            })
          : t('Peak in range'),
      loading: usageLoading,
      error: props.usageError,
    },
    {
      key: 'tpm',
      icon: Zap,
      label: t('Peak TPM'),
      value: formatQuantity(derived.peakTpm),
      note:
        props.logStats != null
          ? t('Live: {{value}}/min', {
              value: formatQuantity(derived.liveTpm),
            })
          : t('Peak in range'),
      loading: usageLoading,
      error: props.usageError,
    },
    {
      key: 'cache',
      icon: Database,
      label: t('Cache hit rate'),
      value:
        derived.cacheRate == null
          ? '—'
          : `${formatNumber(derived.cacheRate, locale)}%`,
      note: t('Share of consumed tokens'),
      loading: usageLoading,
      error: props.usageError,
    },
  ]

  return (
    <div className='flex flex-col gap-1.5'>
      <section
        data-slot='overview-performance-rail'
        aria-label={t('Performance')}
        className='grid min-w-0 grid-cols-2 gap-2.5 lg:grid-cols-4'
      >
        {metrics.map(({ key, ...metric }) => (
          <StatTile key={key} {...metric} />
        ))}
      </section>
      {(props.usageError || props.perfError) && (
        <StatRetryNotice
          onRetry={props.usageError ? props.onUsageRetry : props.onPerfRetry}
        />
      )}
    </div>
  )
}
