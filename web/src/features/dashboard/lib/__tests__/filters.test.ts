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
 * Stored dashboard chart preferences (PRD ac-13).
 *
 * The consumption-distribution subject (amount / tokens / both) lives in the
 * same `dashboard_models_chart_preferences` record as the chart type, so these
 * tests pin the two rules the reader relies on: an unknown or stale value
 * degrades to the amount subject instead of blanking the card, and writing one
 * preference never drops the others.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import {
  DASHBOARD_CHART_PREFERENCES_STORAGE_KEY,
  DEFAULT_DASHBOARD_CHART_PREFERENCES,
} from '@/features/dashboard/constants'

import {
  getSavedChartPreferences,
  saveChartPreferences,
  saveGranularity,
} from '../filters'

function seedPreferences(raw: Record<string, unknown>): void {
  localStorage.setItem(
    DASHBOARD_CHART_PREFERENCES_STORAGE_KEY,
    JSON.stringify(raw)
  )
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  localStorage.clear()
})

describe('consumption distribution metric preference', () => {
  test('defaults to the amount subject when nothing is stored', () => {
    expect(
      DEFAULT_DASHBOARD_CHART_PREFERENCES.consumptionDistributionMetric
    ).toBe('quota')
    expect(getSavedChartPreferences().consumptionDistributionMetric).toBe(
      'quota'
    )
  })

  test('reads the stored subject beside the other chart preferences', () => {
    seedPreferences({
      consumptionDistributionChart: 'area',
      consumptionDistributionMetric: 'both',
      modelAnalyticsChart: 'top',
      defaultTimeRangeDays: 7,
      defaultTimeGranularity: 'day',
    })

    const preferences = getSavedChartPreferences()

    expect(preferences.consumptionDistributionMetric).toBe('both')
    expect(preferences.consumptionDistributionChart).toBe('area')
    expect(preferences.modelAnalyticsChart).toBe('top')
    expect(preferences.defaultTimeRangeDays).toBe(7)
    expect(preferences.defaultTimeGranularity).toBe('day')
  })

  test('reads the token subject without borrowing another preference', () => {
    seedPreferences({ consumptionDistributionMetric: 'tokens' })

    expect(getSavedChartPreferences().consumptionDistributionMetric).toBe(
      'tokens'
    )
  })

  test('degrades an unknown subject to the amount subject', () => {
    const unusable: unknown[] = [
      'amount',
      'token',
      '',
      null,
      42,
      { metric: 'tokens' },
      ['tokens'],
    ]

    for (const value of unusable) {
      seedPreferences({ consumptionDistributionMetric: value })
      expect(
        getSavedChartPreferences().consumptionDistributionMetric,
        String(value)
      ).toBe('quota')
    }
  })

  test('falls back to the defaults when the stored record is not JSON', () => {
    localStorage.setItem(DASHBOARD_CHART_PREFERENCES_STORAGE_KEY, '{not json')

    expect(getSavedChartPreferences().consumptionDistributionMetric).toBe(
      'quota'
    )
  })

  test('round-trips the subject through saveChartPreferences', () => {
    saveChartPreferences({
      ...DEFAULT_DASHBOARD_CHART_PREFERENCES,
      consumptionDistributionChart: 'area',
      consumptionDistributionMetric: 'tokens',
    })

    const preferences = getSavedChartPreferences()

    expect(preferences.consumptionDistributionMetric).toBe('tokens')
    expect(preferences.consumptionDistributionChart).toBe('area')
    // The new preference does not move the record to another storage key.
    expect(
      localStorage.getItem(DASHBOARD_CHART_PREFERENCES_STORAGE_KEY)
    ).toContain('"consumptionDistributionMetric":"tokens"')
  })

  test('keeps the subject when only the granularity is saved', () => {
    seedPreferences({
      consumptionDistributionMetric: 'both',
      consumptionDistributionChart: 'bar',
    })

    saveGranularity('day')

    const preferences = getSavedChartPreferences()
    expect(preferences.consumptionDistributionMetric).toBe('both')
    expect(preferences.defaultTimeGranularity).toBe('day')
  })
})
