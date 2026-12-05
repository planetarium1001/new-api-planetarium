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
 * React Query wiring for the dashboard overview.
 *
 * Every read goes through an endpoint that already exists; the query keys are
 * the contract from the design (`design.md` §E) so a panel can be invalidated
 * or asserted on its own. A failing query is isolated: it carries
 * `meta.errorToast: false` and the panel renders its own state, so one broken
 * endpoint never blanks the dashboard.
 */
import { useQuery } from '@tanstack/react-query'

import { getUserQuotaDates, getUptimeStatus } from '@/features/dashboard/api'
import { clampRangeDays } from '@/features/dashboard/lib'
import { getApiKeys } from '@/features/keys/api'
import {
  getDashboardPerfMetricsSummary,
  getPerfMetricsSummary,
} from '@/features/performance-metrics/api'
import {
  getAllLogs,
  getUserLogs,
  getLogStats,
  getUserLogStats,
} from '@/features/usage-logs/api'
import type { UsageLog } from '@/features/usage-logs/data/schema'
import { useStatus } from '@/hooks/use-status'
import { requireServerSuccess } from '@/lib/server-error-message'
import { computeTimeRange } from '@/lib/time'

import {
  getOverviewRangeDays,
  type OverviewGranularity,
  type OverviewRange,
} from '../lib/overview-data'

const OVERVIEW_KEY = 'dashboard'
const OVERVIEW_SCOPE = 'overview'

function roleScope(isAdmin: boolean): 'admin' | 'user' {
  return isAdmin ? 'admin' : 'user'
}

/**
 * Query keys from design §E; exported so tests can assert the contract.
 *
 * The clamped day span is part of every range-scoped key: `/api/status` may
 * report a smaller `log_max_range_days` after the first render, and the key has
 * to change with it so the panel refetches the range the backend accepts
 * instead of keeping the 365-day fallback that would be rejected with a 400.
 * The default is the range's own span, which is what a call without a cap uses.
 */
export const overviewQueryKeys = {
  usage: (
    range: OverviewRange,
    granularity: OverviewGranularity,
    rangeDays: number = getOverviewRangeDays(range)
  ) =>
    [
      OVERVIEW_KEY,
      OVERVIEW_SCOPE,
      'usage',
      range,
      granularity,
      rangeDays,
    ] as const,
  perf: (isAdmin: boolean) =>
    [OVERVIEW_KEY, OVERVIEW_SCOPE, 'perf', roleScope(isAdmin), 24] as const,
  logStats: (
    isAdmin: boolean,
    range: OverviewRange,
    rangeDays: number = getOverviewRangeDays(range)
  ) =>
    [
      OVERVIEW_KEY,
      OVERVIEW_SCOPE,
      'log-stats',
      roleScope(isAdmin),
      range,
      rangeDays,
    ] as const,
  recentLogs: (
    isAdmin: boolean,
    range: OverviewRange,
    rangeDays: number = getOverviewRangeDays(range)
  ) =>
    [
      OVERVIEW_KEY,
      OVERVIEW_SCOPE,
      'recent-logs',
      roleScope(isAdmin),
      range,
      rangeDays,
    ] as const,
  keys: () => [OVERVIEW_KEY, OVERVIEW_SCOPE, 'keys'] as const,
  uptime: () => [OVERVIEW_KEY, OVERVIEW_SCOPE, 'uptime'] as const,
}

/**
 * `log_max_range_days` from the shared `/api/status` query.
 *
 * `null` means "no usable cap reported yet"; `clampRangeDays` then falls back
 * to the 365-day backend default instead of sending an unclamped range.
 */
function useLogMaxRangeDays(): number | null {
  const { status } = useStatus()
  return status?.log_max_range_days ?? null
}

/** Day span the backend accepts for `range`; see `clampRangeDays`. */
function getRangeDays(range: OverviewRange, maxDays?: number | null): number {
  return clampRangeDays(getOverviewRangeDays(range), maxDays)
}

function getRangeParams(range: OverviewRange, maxDays?: number | null) {
  return computeTimeRange(getRangeDays(range, maxDays))
}

export interface OverviewDataArgs {
  range: OverviewRange
  granularity: OverviewGranularity
  isAdmin: boolean
}

/**
 * Usage rows for the selected range.
 *
 * `default_time` mirrors the trend granularity (the backend keeps hourly
 * counters); the range/granularity pair is part of the key so switching the
 * range swaps the cache entry instead of re-reading a stale one.
 */
export function useOverviewUsage(args: OverviewDataArgs) {
  const maxDays = useLogMaxRangeDays()
  const rangeDays = getRangeDays(args.range, maxDays)

  return useQuery({
    queryKey: overviewQueryKeys.usage(args.range, args.granularity, rangeDays),
    queryFn: async () =>
      requireServerSuccess(
        await getUserQuotaDates(
          {
            ...getRangeParams(args.range, maxDays),
            default_time: args.granularity,
          },
          args.isAdmin
        )
      ),
    staleTime: 60 * 1000,
    retry: false,
    meta: { errorToast: false },
  })
}

/** Site-wide performance summary, 24h window. */
export function useOverviewPerformance(isAdmin: boolean) {
  return useQuery({
    queryKey: overviewQueryKeys.perf(isAdmin),
    queryFn: async () =>
      requireServerSuccess(
        isAdmin
          ? await getDashboardPerfMetricsSummary(24)
          : await getPerfMetricsSummary(24)
      ),
    staleTime: 60 * 1000,
    retry: false,
    meta: { errorToast: false },
  })
}

/**
 * Range-scoped log aggregates for the performance rail.
 *
 * The backend reports the request/token rate over its most recent minute for
 * `rpm`/`tpm`; the panel labels that value as the live rate and takes the
 * range peak from the usage buckets instead.
 */
export function useOverviewLogStats(args: OverviewDataArgs) {
  const maxDays = useLogMaxRangeDays()
  const rangeDays = getRangeDays(args.range, maxDays)

  return useQuery({
    queryKey: overviewQueryKeys.logStats(args.isAdmin, args.range, rangeDays),
    queryFn: async () => {
      const params = { ...getRangeParams(args.range, maxDays), type: 2 }
      const response = args.isAdmin
        ? await getLogStats(params)
        : await getUserLogStats(params)
      return requireServerSuccess(response).data ?? null
    },
    staleTime: 30 * 1000,
    retry: false,
    meta: { errorToast: false },
  })
}

/**
 * Latest five request rows for the selected range.
 *
 * Consume (`type=2`) and error (`type=5`) rows are fetched separately and
 * merged by time, because one log query can only filter a single type.
 */
export function useOverviewRecentLogs(args: OverviewDataArgs) {
  const maxDays = useLogMaxRangeDays()
  const rangeDays = getRangeDays(args.range, maxDays)

  return useQuery({
    queryKey: overviewQueryKeys.recentLogs(args.isAdmin, args.range, rangeDays),
    queryFn: async () => {
      const params = {
        ...getRangeParams(args.range, maxDays),
        p: 1,
        page_size: 5,
      }
      const [consumed, failed] = await Promise.all([
        args.isAdmin
          ? getAllLogs({ ...params, type: 2 })
          : getUserLogs({ ...params, type: 2 }),
        args.isAdmin
          ? getAllLogs({ ...params, type: 5 })
          : getUserLogs({ ...params, type: 5 }),
      ])
      const items = [
        ...(requireServerSuccess(consumed).data?.items ?? []),
        ...(requireServerSuccess(failed).data?.items ?? []),
      ] as UsageLog[]

      return items.sort((a, b) => b.created_at - a.created_at).slice(0, 5)
    },
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000,
    retry: false,
    meta: { errorToast: false },
  })
}

/** Key list used only to decide whether the onboarding block may appear. */
export function useOverviewApiKeys() {
  return useQuery({
    queryKey: overviewQueryKeys.keys(),
    queryFn: async () =>
      requireServerSuccess(await getApiKeys({ p: 1, size: 10 })).data?.items ??
      [],
    staleTime: 60 * 1000,
    retry: false,
    meta: { errorToast: false },
  })
}

/** Uptime Kuma monitors, only requested when the status page enables them. */
export function useOverviewUptime(enabled: boolean) {
  return useQuery({
    queryKey: overviewQueryKeys.uptime(),
    queryFn: async () =>
      requireServerSuccess(await getUptimeStatus()).data ?? [],
    enabled,
    staleTime: 60 * 1000,
    retry: false,
    meta: { errorToast: false },
  })
}
