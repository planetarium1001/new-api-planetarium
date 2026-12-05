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
 * Range clamp (PRD ac-3 / ac-4 / ac-5): every dashboard picker — including the
 * saved default range a reader opens the page with — may ask for at most
 * `log_max_range_days`; an absent or unusable cap must fall back to the
 * backend default instead of disabling the clamp.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  DASHBOARD_CHART_PREFERENCES_STORAGE_KEY,
  DEFAULT_DASHBOARD_CHART_PREFERENCES,
} from '@/features/dashboard/constants'
import type {
  DashboardChartPreferences,
  DashboardFilters,
} from '@/features/dashboard/types'
import { getRollingDateRange } from '@/lib/time'

import {
  buildDefaultDashboardFilters,
  clampFiltersToMaxRange,
  getDefaultDays,
} from '../filters'
import {
  DEFAULT_MAX_RANGE_DAYS,
  clampRangeDays,
  resolveMaxRangeDays,
} from '../range-clamp'

/** A returning reader whose saved default is the one-year range. */
const ONE_YEAR_PREFERENCES: DashboardChartPreferences = {
  ...DEFAULT_DASHBOARD_CHART_PREFERENCES,
  defaultTimeRangeDays: 365,
  defaultTimeGranularity: 'week',
}

/** Day span a filter pair asks the log endpoints for. */
function spanDays(filters: DashboardFilters): number {
  const start = filters.start_timestamp?.getTime() ?? 0
  const end = filters.end_timestamp?.getTime() ?? 0
  return Math.round((end - start) / 86_400_000)
}

/** Persist a saved default span the way `saveChartPreferences` would. */
function seedSavedRangeDays(defaultTimeRangeDays: number): void {
  window.localStorage.setItem(
    DASHBOARD_CHART_PREFERENCES_STORAGE_KEY,
    JSON.stringify({
      ...DEFAULT_DASHBOARD_CHART_PREFERENCES,
      defaultTimeRangeDays,
    })
  )
}

describe('dashboard range clamp', () => {
  it('caps a longer range at the reported site maximum', () => {
    expect(clampRangeDays(365, 30)).toBe(30)
    expect(clampRangeDays(365, 7)).toBe(7)
  })

  it('keeps a range that is shorter than the cap unchanged', () => {
    expect(clampRangeDays(1, 365)).toBe(1)
    expect(clampRangeDays(7, 30)).toBe(7)
    expect(clampRangeDays(30, 30)).toBe(30)
  })

  it('falls back to the 365-day default when the cap is absent', () => {
    expect(clampRangeDays(365)).toBe(DEFAULT_MAX_RANGE_DAYS)
    expect(clampRangeDays(365, null)).toBe(DEFAULT_MAX_RANGE_DAYS)
    expect(clampRangeDays(400, null)).toBe(DEFAULT_MAX_RANGE_DAYS)
  })

  it('falls back to the 365-day default for an unusable cap', () => {
    for (const maxDays of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(resolveMaxRangeDays(maxDays)).toBe(DEFAULT_MAX_RANGE_DAYS)
      expect(clampRangeDays(365, maxDays)).toBe(DEFAULT_MAX_RANGE_DAYS)
    }
  })

  it('uses a positive finite cap as-is', () => {
    expect(resolveMaxRangeDays(30)).toBe(30)
    expect(resolveMaxRangeDays(DEFAULT_MAX_RANGE_DAYS)).toBe(
      DEFAULT_MAX_RANGE_DAYS
    )
  })
})

describe('dashboard default range clamp', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    window.localStorage.clear()
  })

  it('clamps the saved one-year default to the site cap', () => {
    const clamped = buildDefaultDashboardFilters(ONE_YEAR_PREFERENCES, 30)

    expect(spanDays(clamped)).toBe(30)
  })

  it('keeps the saved default when no cap is reported', () => {
    const noCap = buildDefaultDashboardFilters(ONE_YEAR_PREFERENCES)
    const nullCap = buildDefaultDashboardFilters(ONE_YEAR_PREFERENCES, null)

    expect(spanDays(noCap)).toBe(365)
    expect(spanDays(nullCap)).toBe(365)
  })

  it('clamps the default span a picker falls back to', () => {
    seedSavedRangeDays(365)

    expect(getDefaultDays(undefined, 30)).toBe(30)
    // The granularity pairing decides the span, then the cap applies.
    expect(getDefaultDays('week', 7)).toBe(7)
    expect(getDefaultDays(undefined)).toBe(365)
  })

  it('clamps an applied range while keeping its end', () => {
    const { start, end } = getRollingDateRange(365)

    const clamped = clampFiltersToMaxRange(
      {
        start_timestamp: start,
        end_timestamp: end,
        time_granularity: 'week',
        username: 'alice',
      },
      30
    )

    expect(spanDays(clamped)).toBe(30)
    expect(clamped.end_timestamp?.getTime()).toBe(end.getTime())
    expect(clamped.time_granularity).toBe('week')
    expect(clamped.username).toBe('alice')
  })

  it('leaves a range inside the cap untouched', () => {
    const { start, end } = getRollingDateRange(7)
    const applied: DashboardFilters = {
      start_timestamp: start,
      end_timestamp: end,
    }

    expect(clampFiltersToMaxRange(applied, 30)).toBe(applied)
    expect(clampFiltersToMaxRange({ time_granularity: 'day' }, 30)).toEqual({
      time_granularity: 'day',
    })
  })
})
