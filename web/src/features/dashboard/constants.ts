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
import type {
  ConsumptionDistributionMetric,
  ConsumptionDistributionSelection,
  ConsumptionDistributionSubject,
  DashboardChartPreferences,
  DashboardFilters,
} from './types'

export const TIME_GRANULARITY_STORAGE_KEY = 'data_export_default_time'
export const DASHBOARD_CHART_PREFERENCES_STORAGE_KEY =
  'dashboard_models_chart_preferences'
export const DEFAULT_TIME_GRANULARITY = 'hour' as const
export const MAX_CHART_TREND_POINTS = 7

export const DEFAULT_DASHBOARD_CHART_PREFERENCES: DashboardChartPreferences = {
  consumptionDistributionChart: 'bar',
  consumptionDistributionMetric: 'quota',
  modelAnalyticsChart: 'trend',
  defaultTimeRangeDays: 1,
  defaultTimeGranularity: DEFAULT_TIME_GRANULARITY,
}

export const TIME_RANGE_BY_GRANULARITY = {
  hour: 1,
  day: 7,
  week: 29,
} as const

export const TIME_GRANULARITY_OPTIONS = [
  { label: 'Hour', value: 'hour' },
  { label: 'Day', value: 'day' },
  { label: 'Week', value: 'week' },
] as const

export const TIME_RANGE_PRESETS = [
  { label: '1 Day', days: 1 },
  { label: '7 Days', days: 7 },
  { label: '14 Days', days: 14 },
  { label: '29 Days', days: 29 },
] as const

/**
 * How the consumption-distribution card is drawn (PRD ac-12).
 *
 * One list serves both subjects: the card head always offers these two pills
 * (bar / area), whichever subject pills are pressed. With the dual subject the
 * same choice draws two side-by-side bars or two translucent overlays.
 */
export const CONSUMPTION_DISTRIBUTION_CHART_OPTIONS = [
  { value: 'bar', labelKey: 'Bar Chart' },
  { value: 'area', labelKey: 'Area Chart' },
] as const

/**
 * The two subject pills of the consumption-distribution card (PRD ac-12,
 * 2026-12-03 revision).
 *
 * They are independent toggles, not a single-choice group: one pressed plots
 * that subject alone, both pressed plot the dual chart, and the card keeps at
 * least one pressed. `Amount` replaces the old long "Token consumption" copy so
 * the two pills stay the same width as the shape pills beside them.
 */
export const CONSUMPTION_DISTRIBUTION_SUBJECT_OPTIONS = [
  { value: 'quota', labelKey: 'Amount' },
  { value: 'tokens', labelKey: 'Tokens' },
] as const

/**
 * What the consumption-distribution card plots (PRD ac-10 / ac-12).
 *
 * The card head offers the first two options as the multi-select subject pills
 * and derives `both` when both are pressed; the stored preference keeps all
 * three values, so the defaults dialog can also save the dual subject. The
 * option list describes what the card shows while
 * `CONSUMPTION_DISTRIBUTION_CHART_OPTIONS` keeps describing how it is drawn.
 * Both live in the same stored preference record.
 */
export const CONSUMPTION_DISTRIBUTION_METRIC_OPTIONS = [
  ...CONSUMPTION_DISTRIBUTION_SUBJECT_OPTIONS,
  { value: 'both', labelKey: 'Amount & tokens' },
] as const

/**
 * Read a stored metric as the two subject pills' selection (PRD ac-12).
 *
 * `both` presses both pills, `tokens` only the Token pill, and anything else —
 * including an unknown value from an old record — degrades to the amount pill.
 */
export function consumptionMetricSelection(
  metric: ConsumptionDistributionMetric
): ConsumptionDistributionSelection {
  if (metric === 'tokens') return { quota: false, tokens: true }
  if (metric === 'both') return { quota: true, tokens: true }
  return { quota: true, tokens: false }
}

/**
 * Write the two subject pills' selection back as the stored metric.
 *
 * Pressing the only pressed pill keeps that subject, so the card always has
 * something to plot; two pressed pills are the dual subject.
 */
export function toggleConsumptionMetricSubject(
  metric: ConsumptionDistributionMetric,
  subject: ConsumptionDistributionSubject
): ConsumptionDistributionMetric {
  const selection = consumptionMetricSelection(metric)
  const next = { ...selection, [subject]: !selection[subject] }
  if (next.quota && next.tokens) return 'both'
  if (next.quota || next.tokens) return next.quota ? 'quota' : 'tokens'
  return metric
}

export const MODEL_ANALYTICS_CHART_OPTIONS = [
  { value: 'trend', labelKey: 'Call Trend' },
  { value: 'proportion', labelKey: 'Call Count Distribution' },
  { value: 'top', labelKey: 'Call Count Ranking' },
] as const

export const EMPTY_DASHBOARD_FILTERS: DashboardFilters = {
  start_timestamp: undefined,
  end_timestamp: undefined,
  time_granularity: 'hour',
  username: '',
}
