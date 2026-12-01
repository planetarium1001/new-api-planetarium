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
 * Data wiring for the model square.
 *
 * Both reads go through endpoints that already exist and are shared across the
 * page:
 *
 * - `/api/perf-metrics/summary?recent_model=…` is fetched **once per page of
 *   cards** with every visible model name batched into `recent_model`; the card
 *   never issues a request of its own. `MaxRecentModels` on the backend bounds
 *   the list at 50, and the square page size is 20.
 * - `/api/models/square_usage?days=N` is admin-only, so the query is enabled by
 *   role and simply stays empty for other visitors (the UI then renders `—`).
 */
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { getPerfMetricsSummary } from '@/features/performance-metrics/api'
import type {
  PerfModelSummary,
  SuccessRatePoint,
} from '@/features/performance-metrics/types'
import { useIsAdmin } from '@/hooks/use-admin'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getModelSquareUsage } from '../api'
import type { ModelPerfSample } from '../lib/model-perf'
import type { ModelSquareUsage } from '../types'

/** Usage window of the model square, matching the backend's default. */
export const SQUARE_USAGE_DAYS = 7

/** Summary window the square reads performance over. */
export const SQUARE_PERF_HOURS = 24

/** Per-model performance row, including the hourly status samples. */
export type SquarePerfMap = Map<string, ModelPerfSample>

export const squareQueryKeys = {
  perf: (models: string[]) =>
    ['perf-metrics-summary', SQUARE_PERF_HOURS, models] as const,
  usage: (days: number) => ['models', 'square-usage', days] as const,
  modelUsage: (modelName: string, days: number) =>
    ['models', 'square-usage', days, modelName] as const,
}

/**
 * Merge the summary's `models[]` with its `recent_success_series` map.
 *
 * The endpoint reports a model in either place: a model with traffic in the
 * window appears in `models[]`, while an idle model only appears in the series
 * map (its last 7 days of hourly samples). Both must reach the card, so the
 * series is attached by name and missing summary fields stay `undefined` — the
 * grid then renders `—` per metric rather than inventing zeros.
 */
export function buildSquarePerfMap(
  models: PerfModelSummary[] | undefined,
  series: Record<string, SuccessRatePoint[]> | undefined
): SquarePerfMap {
  const map: SquarePerfMap = new Map()

  for (const model of models ?? []) {
    map.set(model.model_name, {
      avg_latency_ms: model.avg_latency_ms,
      success_rate: model.success_rate,
      avg_tps: model.avg_tps,
      recent_success_series: model.recent_success_series,
    })
  }

  for (const [name, points] of Object.entries(series ?? {})) {
    const existing = map.get(name)
    map.set(name, { ...existing, recent_success_series: points })
  }

  return map
}

/**
 * Batched performance for the models currently on screen.
 *
 * Empty input disables the query so an empty page issues no request at all.
 */
export function useSquarePerf(models: string[]) {
  const query = useQuery({
    queryKey: squareQueryKeys.perf(models),
    queryFn: async () =>
      requireServerSuccess(
        await getPerfMetricsSummary(SQUARE_PERF_HOURS, models)
      ),
    enabled: models.length > 0,
    staleTime: 60 * 1000,
    retry: false,
    meta: { errorToast: false },
  })

  const perfMap = useMemo(
    () =>
      buildSquarePerfMap(
        query.data?.data.models,
        query.data?.data.recent_success_series
      ),
    [query.data]
  )

  return {
    perfMap,
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

function toUsageMap(
  rows: ModelSquareUsage[] | undefined
): Map<string, ModelSquareUsage> {
  const map = new Map<string, ModelSquareUsage>()
  for (const row of rows ?? []) {
    map.set(row.model_name, row)
  }
  return map
}

/** Site usage per model; only admins may read the endpoint. */
export function useSquareUsage(days = SQUARE_USAGE_DAYS) {
  const isAdmin = useIsAdmin()
  const query = useQuery({
    queryKey: squareQueryKeys.usage(days),
    queryFn: async () => requireServerSuccess(await getModelSquareUsage(days)),
    enabled: isAdmin,
    staleTime: 5 * 60 * 1000,
    retry: false,
    meta: { errorToast: false },
  })

  const usageMap = useMemo(() => toUsageMap(query.data?.data), [query.data])

  return {
    usageMap,
    days,
    isAdmin,
    isLoading: isAdmin && query.isLoading,
    isError: isAdmin && query.isError,
  }
}
