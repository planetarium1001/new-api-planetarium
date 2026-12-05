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
  DASHBOARD_CHART_PREFERENCES_STORAGE_KEY,
  DEFAULT_DASHBOARD_CHART_PREFERENCES,
  DEFAULT_TIME_GRANULARITY,
  EMPTY_DASHBOARD_FILTERS,
  TIME_GRANULARITY_STORAGE_KEY,
  TIME_RANGE_PRESETS,
  TIME_RANGE_BY_GRANULARITY,
} from '@/features/dashboard/constants'
import type {
  ConsumptionDistributionChartType,
  ConsumptionDistributionMetric,
  DashboardChartPreferences,
  DashboardFilters,
  ModelAnalyticsChartTab,
} from '@/features/dashboard/types'
import { getRollingDateRange, type TimeGranularity } from '@/lib/time'

import { clampRangeDays } from './range-clamp'

function isTimeGranularity(value: unknown): value is TimeGranularity {
  return value === 'hour' || value === 'day' || value === 'week'
}

function getLegacySavedGranularity(): TimeGranularity {
  if (typeof window === 'undefined') return DEFAULT_TIME_GRANULARITY
  const saved = localStorage.getItem(TIME_GRANULARITY_STORAGE_KEY)
  return isTimeGranularity(saved) ? saved : DEFAULT_TIME_GRANULARITY
}

function isConsumptionDistributionChartType(
  value: unknown
): value is ConsumptionDistributionChartType {
  return value === 'bar' || value === 'area'
}

function isConsumptionDistributionMetric(
  value: unknown
): value is ConsumptionDistributionMetric {
  return value === 'quota' || value === 'tokens' || value === 'both'
}

function isModelAnalyticsChartTab(
  value: unknown
): value is ModelAnalyticsChartTab {
  return value === 'trend' || value === 'proportion' || value === 'top'
}

function isTimeRangePresetDays(value: unknown): value is number {
  return TIME_RANGE_PRESETS.some((preset) => preset.days === value)
}

export function cleanFilters<T extends Record<string, unknown>>(
  filters: T
): Partial<T> {
  const cleaned: Partial<T> = {}
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null) continue
    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (trimmed) cleaned[key as keyof T] = trimmed as T[keyof T]
      continue
    }
    cleaned[key as keyof T] = value as T[keyof T]
  }
  return cleaned
}

export function getSavedGranularity(
  override?: TimeGranularity
): TimeGranularity {
  if (override) return override
  return getSavedChartPreferences().defaultTimeGranularity
}

export function saveGranularity(granularity: TimeGranularity): void {
  if (typeof window === 'undefined') return
  saveChartPreferences({
    ...getSavedChartPreferences(),
    defaultTimeGranularity: granularity,
  })
  localStorage.setItem(TIME_GRANULARITY_STORAGE_KEY, granularity)
}

export function getSavedChartPreferences(): DashboardChartPreferences {
  if (typeof window === 'undefined') return DEFAULT_DASHBOARD_CHART_PREFERENCES

  const fallbackPreferences = {
    ...DEFAULT_DASHBOARD_CHART_PREFERENCES,
    defaultTimeGranularity: getLegacySavedGranularity(),
  }

  try {
    const raw = localStorage.getItem(DASHBOARD_CHART_PREFERENCES_STORAGE_KEY)
    if (!raw) return fallbackPreferences

    const parsed = JSON.parse(raw) as Partial<DashboardChartPreferences>
    return {
      consumptionDistributionChart: isConsumptionDistributionChartType(
        parsed.consumptionDistributionChart
      )
        ? parsed.consumptionDistributionChart
        : fallbackPreferences.consumptionDistributionChart,
      consumptionDistributionMetric: isConsumptionDistributionMetric(
        parsed.consumptionDistributionMetric
      )
        ? parsed.consumptionDistributionMetric
        : fallbackPreferences.consumptionDistributionMetric,
      modelAnalyticsChart: isModelAnalyticsChartTab(parsed.modelAnalyticsChart)
        ? parsed.modelAnalyticsChart
        : fallbackPreferences.modelAnalyticsChart,
      defaultTimeRangeDays: isTimeRangePresetDays(parsed.defaultTimeRangeDays)
        ? parsed.defaultTimeRangeDays
        : fallbackPreferences.defaultTimeRangeDays,
      defaultTimeGranularity: isTimeGranularity(parsed.defaultTimeGranularity)
        ? parsed.defaultTimeGranularity
        : fallbackPreferences.defaultTimeGranularity,
    }
  } catch {
    return fallbackPreferences
  }
}

export function saveChartPreferences(
  preferences: DashboardChartPreferences
): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(
    DASHBOARD_CHART_PREFERENCES_STORAGE_KEY,
    JSON.stringify(preferences)
  )
}

/**
 * Default day span for a picker, clamped to the site's log cap.
 *
 * Without a `granularity` the saved default span is used; with one the app's
 * range<->granularity pairing decides. Either way the span is clamped, because
 * the backend answers a longer `start_timestamp` with a 400 (ac-5).
 */
export function getDefaultDays(
  granularity?: TimeGranularity,
  maxRangeDays?: number | null
): number {
  if (!granularity) {
    return clampRangeDays(
      getSavedChartPreferences().defaultTimeRangeDays,
      maxRangeDays
    )
  }
  return clampRangeDays(
    TIME_RANGE_BY_GRANULARITY[getSavedGranularity(granularity)],
    maxRangeDays
  )
}

/**
 * The dashboard's opening range: the saved default, clamped to the log cap.
 *
 * Passing no cap keeps the previous behaviour (a 365-day ceiling), so every
 * caller that has not read `/api/status` still asks for at most what the
 * backend accepts.
 */
export function buildDefaultDashboardFilters(
  preferences: DashboardChartPreferences = getSavedChartPreferences(),
  maxRangeDays?: number | null
): DashboardFilters {
  const days = clampRangeDays(preferences.defaultTimeRangeDays, maxRangeDays)
  const { start, end } = getRollingDateRange(days)
  return {
    ...EMPTY_DASHBOARD_FILTERS,
    start_timestamp: start,
    end_timestamp: end,
    time_granularity: preferences.defaultTimeGranularity,
  }
}

/**
 * Re-clamp an already-built range to the site's log cap.
 *
 * `/api/status` resolves after the first render, so the opening filters can
 * still span the 365-day fallback when the cap turns out to be smaller. The
 * clamped range keeps its end — the reader keeps looking at "now" — and the
 * function returns the same object when the range already fits, so a caller
 * can hand the result straight to `setState` without an extra render.
 */
export function clampFiltersToMaxRange(
  filters: DashboardFilters,
  maxRangeDays?: number | null
): DashboardFilters {
  const start = filters.start_timestamp
  const end = filters.end_timestamp
  if (!start || !end) return filters

  const days = (end.getTime() - start.getTime()) / 86_400_000
  const clampedDays = clampRangeDays(days, maxRangeDays)
  if (clampedDays >= days) return filters

  const clampedRange = getRollingDateRange(clampedDays, end)
  return {
    ...filters,
    start_timestamp: clampedRange.start,
    end_timestamp: clampedRange.end,
  }
}

export function buildQueryParams(
  timeRange: { start_timestamp: number; end_timestamp: number },
  filters?: { time_granularity?: TimeGranularity; username?: string }
): {
  start_timestamp: number
  end_timestamp: number
  default_time: string
  username?: string
} {
  return {
    ...timeRange,
    default_time: getSavedGranularity(filters?.time_granularity),
    ...(filters?.username && { username: filters.username }),
  }
}
