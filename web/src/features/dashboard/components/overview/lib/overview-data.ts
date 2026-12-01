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
import type { QuotaDataItem } from '@/features/dashboard/types'
/**
 * Pure aggregation for the dashboard overview.
 *
 * The overview only consumes the existing `/api/data` (admin) and
 * `/api/data/self` (user) endpoints. Those rows are already grouped by
 * `model_name` and `created_at` (hourly buckets), so every figure here is
 * derived from the same response instead of adding a backend aggregation.
 * Nothing in this module invents data: a missing field aggregates as zero and
 * callers render `—` when a rate cannot be computed.
 */
import { formatChartTime, toStartOfDay } from '@/lib/time'

export type OverviewRange = 'today' | '7d' | '30d'
export type OverviewGranularity = 'hour' | 'day'
export type OverviewBreakdown = 'model' | 'total'
/** How the usage trend draws its series; the area reading is the default. */
export type TrendChartType = 'area' | 'bar'
export type OverviewMeasure = 'tokens' | 'quota'

export const OVERVIEW_RANGES = ['today', '7d', '30d'] as const

export const OVERVIEW_RANGE_DAYS: Record<OverviewRange, number> = {
  today: 1,
  '7d': 7,
  '30d': 30,
}

/** i18n keys for the range switch; values are English source strings. */
export const OVERVIEW_RANGE_LABEL_KEYS: Record<OverviewRange, string> = {
  today: 'Today',
  '7d': '7 Days',
  '30d': '30 Days',
}

export function getOverviewRangeDays(range: OverviewRange): number {
  return OVERVIEW_RANGE_DAYS[range]
}

/** Today shows hourly buckets; week/month ranges are easier to read per day. */
export function getDefaultGranularity(
  range: OverviewRange
): OverviewGranularity {
  return range === 'today' ? 'hour' : 'day'
}

/** Local midnight in Unix seconds, used by the "today" KPI cards. */
export function getTodayStartTimestamp(now: Date = new Date()): number {
  return toStartOfDay(Math.floor(now.getTime() / 1000))
}

export interface UsageTotals {
  quota: number
  requests: number
  tokens: number
  cacheReadTokens: number
  cacheCreationTokens: number
}

export function summarizeUsage(
  items: QuotaDataItem[],
  sinceTimestamp = 0
): UsageTotals {
  let totals: UsageTotals = {
    quota: 0,
    requests: 0,
    tokens: 0,
    cacheReadTokens: 0,
    cacheCreationTokens: 0,
  }

  for (const item of items) {
    if ((Number(item.created_at) || 0) < sinceTimestamp) continue
    totals = {
      quota: totals.quota + (Number(item.quota) || 0),
      requests: totals.requests + (Number(item.count) || 0),
      tokens: totals.tokens + (Number(item.token_used) || 0),
      cacheReadTokens:
        totals.cacheReadTokens +
        Math.max(0, Number(item.cache_read_tokens) || 0),
      cacheCreationTokens:
        totals.cacheCreationTokens +
        Math.max(0, Number(item.cache_creation_tokens) || 0),
    }
  }

  return totals
}

/**
 * Share of consumed tokens that were served from the cache.
 *
 * `token_used` is the prompt + completion total reported by the relay and
 * already includes cache-read tokens, so this is the cached share of the whole
 * consumption. It stays `null` when the endpoint returned no token counters,
 * and the caller renders `—` instead of a fabricated ratio.
 */
export function getCacheHitRate(totals: UsageTotals): number | null {
  if (totals.tokens <= 0) return null
  return Math.min(100, (totals.cacheReadTokens / totals.tokens) * 100)
}

/**
 * Highest per-minute request/token rate within the hourly buckets.
 *
 * The backend aggregates counter rows per hour, so the peak is the busiest
 * hour's counter divided by 60. It is a range peak, not a one-minute sample.
 */
export function getPeakRates(items: QuotaDataItem[]): {
  peakRpm: number
  peakTpm: number
} {
  const requestsByHour = new Map<number, number>()
  const tokensByHour = new Map<number, number>()

  for (const item of items) {
    const hour = Math.floor((Number(item.created_at) || 0) / 3600) * 3600
    requestsByHour.set(
      hour,
      (requestsByHour.get(hour) ?? 0) + (Number(item.count) || 0)
    )
    tokensByHour.set(
      hour,
      (tokensByHour.get(hour) ?? 0) + (Number(item.token_used) || 0)
    )
  }

  const peakHourRequests = Math.max(0, ...requestsByHour.values())
  const peakHourTokens = Math.max(0, ...tokensByHour.values())

  return { peakRpm: peakHourRequests / 60, peakTpm: peakHourTokens / 60 }
}

/** Tokens are the primary usage measure; fall back to quota for call-only rows. */
export function pickUsageMeasure(items: QuotaDataItem[]): OverviewMeasure {
  return items.some((item) => (Number(item.token_used) || 0) > 0)
    ? 'tokens'
    : 'quota'
}

function getUsageValue(item: QuotaDataItem, measure: OverviewMeasure): number {
  return measure === 'tokens'
    ? Number(item.token_used) || 0
    : Number(item.quota) || 0
}

export interface ModelUsageShare {
  model: string
  value: number
  quota: number
  tokens: number
  requests: number
  share: number
}

export interface ModelDistribution {
  measure: OverviewMeasure
  total: number
  modelCount: number
  items: ModelUsageShare[]
  other: ModelUsageShare | null
}

export function buildModelDistribution(
  items: QuotaDataItem[],
  limit = 3
): ModelDistribution {
  const measure = pickUsageMeasure(items)
  const buckets = new Map<string, Omit<ModelUsageShare, 'share'>>()

  for (const item of items) {
    const model = item.model_name?.trim() || '—'
    const bucket = buckets.get(model) ?? {
      model,
      value: 0,
      quota: 0,
      tokens: 0,
      requests: 0,
    }
    bucket.value += getUsageValue(item, measure)
    bucket.quota += Number(item.quota) || 0
    bucket.tokens += Number(item.token_used) || 0
    bucket.requests += Number(item.count) || 0
    buckets.set(model, bucket)
  }

  const total = [...buckets.values()].reduce(
    (sum, bucket) => sum + bucket.value,
    0
  )
  const ranked = [...buckets.values()].sort((a, b) => b.value - a.value)
  const toShare = (
    bucket: Omit<ModelUsageShare, 'share'>
  ): ModelUsageShare => ({
    ...bucket,
    share: total > 0 ? (bucket.value / total) * 100 : 0,
  })
  const top = ranked.slice(0, limit).map(toShare)
  const rest = ranked.slice(limit)

  if (rest.length === 0) {
    return {
      measure,
      total,
      modelCount: ranked.length,
      items: top,
      other: null,
    }
  }

  const other = rest.reduce<Omit<ModelUsageShare, 'share'>>(
    (bucket, entry) => ({
      model: 'Other',
      value: bucket.value + entry.value,
      quota: bucket.quota + entry.quota,
      tokens: bucket.tokens + entry.tokens,
      requests: bucket.requests + entry.requests,
    }),
    { model: 'Other', value: 0, quota: 0, tokens: 0, requests: 0 }
  )

  return {
    measure,
    total,
    modelCount: ranked.length,
    items: top,
    other: toShare(other),
  }
}

export interface TrendSeries {
  measure: OverviewMeasure
  buckets: string[]
  series: { name: string; values: number[] }[]
  total: number
}

/**
 * Build the stacked usage series for the main chart.
 *
 * `breakdown='total'` merges every model into one series; `'model'` keeps the
 * top models and folds the long tail into `otherLabel`. Buckets are ordered by
 * timestamp and empty buckets stay zero so the trend line keeps its shape.
 */
export function buildTrendSeries(
  items: QuotaDataItem[],
  granularity: OverviewGranularity,
  breakdown: OverviewBreakdown,
  options: { topModels?: number; otherLabel?: string } = {}
): TrendSeries {
  const topModels = options.topModels ?? 6
  const otherLabel = options.otherLabel ?? 'Other'
  const measure = pickUsageMeasure(items)
  const times = new Map<string, number>()
  const byBucket = new Map<string, Map<string, number>>()
  const byModel = new Map<string, number>()

  for (const item of items) {
    const timestamp = Number(item.created_at) || 0
    const timeKey = formatChartTime(timestamp, granularity)
    if (!times.has(timeKey)) times.set(timeKey, timestamp)

    const model = item.model_name?.trim() || '—'
    const value = getUsageValue(item, measure)
    byModel.set(model, (byModel.get(model) ?? 0) + value)

    let bucket = byBucket.get(timeKey)
    if (!bucket) {
      bucket = new Map()
      byBucket.set(timeKey, bucket)
    }
    bucket.set(model, (bucket.get(model) ?? 0) + value)
  }

  const buckets = [...times.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(([timeKey]) => timeKey)

  if (breakdown === 'total') {
    const values = buckets.map((bucket) => {
      let sum = 0
      for (const value of byBucket.get(bucket)?.values() ?? []) sum += value
      return sum
    })

    return {
      measure,
      buckets,
      series: [{ name: 'Total', values }],
      total: values.reduce((sum, value) => sum + value, 0),
    }
  }

  const rankedModels = [...byModel.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([model]) => model)
  const keptModels = new Set(rankedModels.slice(0, topModels))
  const kept = rankedModels.slice(0, topModels)
  const hasOther = rankedModels.length > keptModels.size

  const series = kept.map((model) => ({
    name: model,
    values: buckets.map((bucket) => byBucket.get(bucket)?.get(model) ?? 0),
  }))

  if (hasOther) {
    series.push({
      name: otherLabel,
      values: buckets.map((bucket) => {
        let sum = 0
        for (const [model, value] of byBucket.get(bucket) ?? []) {
          if (!keptModels.has(model)) sum += value
        }
        return sum
      }),
    })
  }

  return {
    measure,
    buckets,
    series,
    total: [...byModel.values()].reduce((sum, value) => sum + value, 0),
  }
}

function readSparklineMetric(
  item: QuotaDataItem,
  metric: 'tokens' | 'requests' | 'quota'
): number {
  if (metric === 'requests') return Number(item.count) || 0
  if (metric === 'quota') return Number(item.quota) || 0
  return Number(item.token_used) || 0
}

/**
 * Bucket today's usage into a compact sparkline for the KPI cards.
 * Values are bucket sums, not a smoothed line, so the caller can render any
 * shape without re-deriving the source data.
 */
export function buildUsageSparkline(
  items: QuotaDataItem[],
  options: {
    sinceTimestamp?: number
    nowTimestamp?: number
    bucketCount?: number
    metric?: 'tokens' | 'requests' | 'quota'
  } = {}
): number[] {
  const bucketCount = options.bucketCount ?? 12
  const metric = options.metric ?? 'tokens'
  const now = options.nowTimestamp ?? Math.floor(Date.now() / 1000)
  const since = options.sinceTimestamp ?? getTodayStartTimestamp()
  const span = Math.max(1, now - since)
  const buckets = Array.from({ length: bucketCount }, () => 0)

  for (const item of items) {
    const timestamp = Number(item.created_at) || 0
    if (timestamp < since) continue
    const ratio = Math.min(0.9999, Math.max(0, (timestamp - since) / span))
    const index = Math.floor(ratio * bucketCount)
    buckets[index] += readSparklineMetric(item, metric)
  }

  return buckets
}

/**
 * Headline compact number for a fixed-size slot (the distribution donut centre).
 *
 * `formatCompactNumber` keeps one decimal of the compact mantissa, which for
 * Chinese yields five significant digits ("8612.9万") and overflows the 76px
 * inner hole. Three significant digits cap every locale at six glyphs
 * ("8610万", "86.1M", "1.23亿") while keeping the magnitude faithful.
 */
export function formatCompactHeadline(
  value: number,
  locale?: Intl.LocalesArgument
): string {
  if (!Number.isFinite(value)) return '—'
  return Intl.NumberFormat(locale, {
    notation: 'compact',
    maximumSignificantDigits: 3,
  }).format(value)
}
