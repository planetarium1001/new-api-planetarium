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
 * PRD ac-11: the card's 2×2 performance row reports real measurements and
 * degrades to `—` per metric. These cases pin the derivation, the formatting
 * and the "never invent a number" rule.
 */
import { describe, expect, it } from 'vitest'

import {
  AVAILABILITY_HEALTHY_RATE,
  PERF_MISSING,
  formatLatencySeconds,
  formatRatePct,
  formatTps,
  getAvailabilityRate,
  getModelPerfTiles,
  getSuccessRateInkBarClass,
  hasModelPerfData,
  normalizeSuccessSeries,
  summarizeAvailability,
} from '../lib/model-perf'

describe('availability derivation', () => {
  it('returns null when the series is absent so the tile can render a dash', () => {
    expect(getAvailabilityRate(undefined)).toBeNull()
    expect(getAvailabilityRate(null)).toBeNull()
    expect(getAvailabilityRate([])).toBeNull()
  })

  it('counts the share of reported hours at or above the healthy target', () => {
    const series = [
      { ts: 3600, success_rate: 100 },
      { ts: 7200, success_rate: AVAILABILITY_HEALTHY_RATE },
      { ts: 10800, success_rate: AVAILABILITY_HEALTHY_RATE - 0.01 },
      { ts: 14400, success_rate: 0 },
    ]
    expect(getAvailabilityRate(series)).toBe(50)
  })

  it('ignores non-finite samples instead of treating them as outages', () => {
    const series = [
      { ts: 3600, success_rate: 100 },
      { ts: 7200, success_rate: Number.NaN },
      { ts: 10800, success_rate: 100 },
    ]
    expect(getAvailabilityRate(series)).toBe(100)
  })

  it('returns null when every sample is unusable', () => {
    expect(
      getAvailabilityRate([
        { ts: 3600, success_rate: Number.POSITIVE_INFINITY },
      ])
    ).toBeNull()
  })
})

describe('metric formatting', () => {
  it('formats rates with two decimals and dashes unknown values', () => {
    expect(formatRatePct(99.8)).toBe('99.80%')
    expect(formatRatePct(0)).toBe('0.00%')
    expect(formatRatePct(null)).toBe(PERF_MISSING)
    expect(formatRatePct(Number.NaN)).toBe(PERF_MISSING)
  })

  it('formats latency in seconds and dashes zero or unknown values', () => {
    expect(formatLatencySeconds(1200)).toBe('1.20s')
    expect(formatLatencySeconds(0)).toBe(PERF_MISSING)
    expect(formatLatencySeconds(null)).toBe(PERF_MISSING)
  })

  it('formats throughput and dashes zero or unknown values', () => {
    expect(formatTps(42)).toBe('42.0t/s')
    expect(formatTps(0)).toBe(PERF_MISSING)
    expect(formatTps(undefined)).toBe(PERF_MISSING)
  })
})

describe('2x2 tile row', () => {
  it('keeps a stable tile order regardless of which metrics are present', () => {
    const tiles = getModelPerfTiles({
      avg_latency_ms: 800,
      avg_tps: 12,
      success_rate: 100,
      recent_success_series: [{ ts: 3600, success_rate: 100 }],
    })
    expect(tiles.map((tile) => tile.key)).toEqual([
      'availability',
      'success',
      'latency',
      'tps',
    ])
    expect(tiles.map((tile) => tile.value)).toEqual([
      '100.00%',
      '100.00%',
      '0.80s',
      '12.0t/s',
    ])
    expect(tiles.every((tile) => tile.hasData)).toBe(true)
  })

  it('marks each missing metric as unknown instead of substituting zero', () => {
    const tiles = getModelPerfTiles(undefined)
    expect(tiles).toHaveLength(4)
    expect(tiles.every((tile) => tile.value === PERF_MISSING)).toBe(true)
    expect(tiles.every((tile) => tile.hasData)).toBe(false)
    expect(hasModelPerfData(undefined)).toBe(false)
  })

  it('reports data when only one metric is known', () => {
    const sample = { success_rate: 99.9 }
    expect(hasModelPerfData(sample)).toBe(true)
    const tiles = getModelPerfTiles(sample)
    expect(tiles.find((tile) => tile.key === 'success')?.value).toBe('99.90%')
    expect(tiles.find((tile) => tile.key === 'latency')?.value).toBe(
      PERF_MISSING
    )
  })
})

describe('hourly series normalization', () => {
  it('sorts oldest-first and keeps the newest samples up to the limit', () => {
    const series = [
      { ts: 3 * 3600, success_rate: 3 },
      { ts: 3600, success_rate: 1 },
      { ts: 2 * 3600, success_rate: 2 },
    ]
    expect(normalizeSuccessSeries(series, 2)).toEqual([
      { ts: 2 * 3600, success_rate: 2 },
      { ts: 3 * 3600, success_rate: 3 },
    ])
  })

  it('drops unusable timestamps and rates without mutating the input', () => {
    const series = [
      { ts: Number.NaN, success_rate: 100 },
      { ts: 3600, success_rate: Number.NaN },
      { ts: 7200, success_rate: 90 },
    ]
    const copy = series.map((point) => ({ ...point }))
    expect(normalizeSuccessSeries(series)).toEqual([
      { ts: 7200, success_rate: 90 },
    ])
    expect(series).toEqual(copy)
  })
})

describe('availability summary', () => {
  it('reports the derived availability, mean success rate and degraded hours', () => {
    const summary = summarizeAvailability([
      { ts: 3600, success_rate: 100 },
      { ts: 7200, success_rate: 80 },
      { ts: 10800, success_rate: 100 },
    ])
    expect(summary.availability).toBeCloseTo(66.6667, 3)
    expect(summary.averageSuccessRate).toBeCloseTo(93.3333, 3)
    expect(summary.degradedSamples).toBe(1)
    expect(summary.hours).toBe(3)
    expect(summary.window).toEqual({ start: 3600, end: 10800 })
  })

  it('reports an empty summary when nothing was reported', () => {
    const summary = summarizeAvailability([])
    expect(summary).toEqual({
      availability: null,
      averageSuccessRate: null,
      degradedSamples: 0,
      hours: 0,
      window: null,
    })
  })
})

describe('status bar tones', () => {
  it.each([
    { rate: 100, bar: 'bg-success' },
    { rate: 95, bar: 'bg-success' },
    { rate: 80, bar: 'bg-warning' },
    { rate: 40, bar: 'bg-destructive' },
    { rate: Number.NaN, bar: 'bg-transparent' },
    { rate: null, bar: 'bg-transparent' },
  ])('grades a $rate% status bar with $bar', ({ rate, bar }) => {
    expect(getSuccessRateInkBarClass(rate)).toBe(bar)
  })

  it('never paints the status bar with the brand rose', () => {
    for (const rate of [100, 95, 80, 40, Number.NaN]) {
      expect(getSuccessRateInkBarClass(rate)).not.toMatch(/bg-primary/)
    }
  })
})
