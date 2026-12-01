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
import { describe, expect, it } from 'vitest'

import type { QuotaDataItem } from '@/features/dashboard/types'

import {
  buildModelDistribution,
  buildTrendSeries,
  buildUsageSparkline,
  formatCompactHeadline,
  getCacheHitRate,
  getDefaultGranularity,
  getOverviewRangeDays,
  getPeakRates,
  getTodayStartTimestamp,
  summarizeUsage,
} from '../lib/overview-data'

const HOUR = 3600
const DAY = 24 * HOUR

function row(overrides: Partial<QuotaDataItem> = {}): QuotaDataItem {
  return {
    created_at: 1_700_000_000,
    model_name: 'model-a',
    count: 10,
    quota: 100,
    token_used: 1000,
    cache_read_tokens: 100,
    cache_creation_tokens: 10,
    ...overrides,
  }
}

describe('overview range helpers', () => {
  it('maps the three ranges to their day spans and default granularity', () => {
    expect(getOverviewRangeDays('today')).toBe(1)
    expect(getOverviewRangeDays('7d')).toBe(7)
    expect(getOverviewRangeDays('30d')).toBe(30)
    expect(getDefaultGranularity('today')).toBe('hour')
    expect(getDefaultGranularity('7d')).toBe('day')
    expect(getDefaultGranularity('30d')).toBe('day')
  })

  it('returns local midnight for the today start', () => {
    const now = new Date(2026, 10, 28, 15, 30, 0)
    const start = new Date(getTodayStartTimestamp(now) * 1000)
    expect(start.getHours()).toBe(0)
    expect(start.getMinutes()).toBe(0)
    expect(start.getDate()).toBe(28)
  })
})

describe('usage aggregation', () => {
  it('sums quota, requests, tokens and cache counters', () => {
    const totals = summarizeUsage([
      row(),
      row({
        model_name: 'model-b',
        count: 5,
        quota: 50,
        token_used: 500,
        cache_read_tokens: 300,
        cache_creation_tokens: 20,
      }),
    ])

    expect(totals).toEqual({
      quota: 150,
      requests: 15,
      tokens: 1500,
      cacheReadTokens: 400,
      cacheCreationTokens: 30,
    })
  })

  it('ignores rows before the since timestamp for today KPIs', () => {
    const now = 1_700_000_000 + 2 * DAY
    const totals = summarizeUsage(
      [
        row({ created_at: now - DAY }),
        row({ created_at: 1_700_000_000, quota: 999, count: 99 }),
      ],
      now - DAY
    )

    expect(totals.quota).toBe(100)
    expect(totals.requests).toBe(10)
  })

  it('computes the cached share of consumed tokens and returns null without tokens', () => {
    expect(
      getCacheHitRate({
        quota: 0,
        requests: 0,
        tokens: 1000,
        cacheReadTokens: 250,
        cacheCreationTokens: 0,
      })
    ).toBe(25)
    expect(
      getCacheHitRate({
        quota: 0,
        requests: 0,
        tokens: 0,
        cacheReadTokens: 0,
        cacheCreationTokens: 0,
      })
    ).toBeNull()
  })

  it('derives peak per-minute rates from the hourly buckets', () => {
    const base = 1_700_000_000
    const rates = getPeakRates([
      row({ created_at: base, count: 60, token_used: 6000 }),
      row({ created_at: base + 100, count: 60, token_used: 6000 }),
      row({ created_at: base + HOUR, count: 120, token_used: 12000 }),
    ])

    expect(rates.peakRpm).toBe(2)
    expect(rates.peakTpm).toBe(200)
  })
})

describe('model distribution', () => {
  it('keeps the top three models and folds the rest into one other bucket', () => {
    const items = ['a', 'b', 'c', 'd', 'e'].map((model, index) =>
      row({
        model_name: model,
        token_used: (5 - index) * 100,
      })
    )

    const distribution = buildModelDistribution(items, 3)
    expect(distribution.measure).toBe('tokens')
    expect(distribution.modelCount).toBe(5)
    expect(distribution.items.map((item) => item.model)).toEqual([
      'a',
      'b',
      'c',
    ])
    expect(distribution.other?.model).toBe('Other')
    expect(distribution.other?.value).toBe(300)
    expect(distribution.items[0]?.share).toBeCloseTo(33.33, 1)
    const shareSum = [...distribution.items, distribution.other]
      .filter((item) => item != null)
      .reduce((sum, item) => sum + item.share, 0)
    expect(shareSum).toBeCloseTo(100, 4)
  })

  it('falls back to quota when the endpoint reports no token counters', () => {
    const distribution = buildModelDistribution(
      [
        row({ model_name: 'per-call', token_used: 0, quota: 300 }),
        row({ model_name: 'other-call', token_used: 0, quota: 100 }),
      ],
      3
    )

    expect(distribution.measure).toBe('quota')
    expect(distribution.total).toBe(400)
  })

  it('returns an empty distribution for empty data', () => {
    expect(buildModelDistribution([])).toEqual({
      measure: 'quota',
      total: 0,
      modelCount: 0,
      items: [],
      other: null,
    })
  })
})

describe('trend series', () => {
  const base = 1_700_000_000

  it('orders buckets by time and merges the long tail into the other series', () => {
    const items = [
      row({ created_at: base + 2 * HOUR, model_name: 'a', token_used: 100 }),
      row({ created_at: base, model_name: 'a', token_used: 50 }),
      row({ created_at: base, model_name: 'b', token_used: 40 }),
      row({ created_at: base, model_name: 'c', token_used: 30 }),
    ]

    const trend = buildTrendSeries(items, 'hour', 'model', { topModels: 2 })
    expect(trend.buckets).toHaveLength(2)
    expect(trend.series.map((entry) => entry.name)).toEqual(['a', 'b', 'Other'])
    expect(trend.series[2]?.values).toEqual([30, 0])
    expect(trend.total).toBe(220)
  })

  it('merges every model into one series for the combined breakdown', () => {
    const trend = buildTrendSeries(
      [
        row({ created_at: base, model_name: 'a', token_used: 100 }),
        row({ created_at: base, model_name: 'b', token_used: 200 }),
      ],
      'day',
      'total'
    )

    expect(trend.series).toHaveLength(1)
    expect(trend.series[0]?.name).toBe('Total')
    expect(trend.series[0]?.values).toEqual([300])
  })

  it('returns no buckets for empty data', () => {
    const trend = buildTrendSeries([], 'hour', 'model')
    expect(trend.buckets).toEqual([])
    expect(trend.series).toEqual([])
  })
})

describe('usage sparkline', () => {
  it('buckets today usage into fixed slots', () => {
    const since = 1_700_000_000
    const now = since + 12 * HOUR
    const values = buildUsageSparkline(
      [
        row({ created_at: since + 1 * HOUR, token_used: 10 }),
        row({ created_at: since + 11 * HOUR, token_used: 30 }),
      ],
      { sinceTimestamp: since, nowTimestamp: now, bucketCount: 12 }
    )

    expect(values).toHaveLength(12)
    expect(values[1]).toBe(10)
    expect(values[11]).toBe(30)
  })
})

describe('compact headline formatting', () => {
  it('caps a token total at three significant digits for the donut centre', () => {
    // `formatCompactNumber` would render the Chinese form as "8612.9万" (six
    // glyphs) and overflow the 76px hole; the headline form keeps three
    // significant digits while preserving the magnitude.
    expect(formatCompactHeadline(86_129_000, 'zh-CN')).toBe('8610万')
    expect(formatCompactHeadline(86_129_000, 'en-US')).toBe('86.1M')
    expect(formatCompactHeadline(128_400, 'en-US')).toBe('128K')
    expect(formatCompactHeadline(123_456_789, 'zh-TW')).toBe('1.23億')
  })

  it('keeps small totals readable instead of compressing them away', () => {
    expect(formatCompactHeadline(42, 'en-US')).toBe('42')
    expect(formatCompactHeadline(7_000, 'en-US')).toBe('7K')
    expect(formatCompactHeadline(0, 'en-US')).toBe('0')
  })

  it('falls back to a dash for a non-finite total', () => {
    expect(formatCompactHeadline(Number.NaN, 'en-US')).toBe('—')
    expect(formatCompactHeadline(Number.POSITIVE_INFINITY, 'en-US')).toBe('—')
  })

  it('never grows past six glyphs for the magnitudes the centre can show', () => {
    const values = [1, 999, 1_000, 9_999, 128_400, 7_000_000, 86_129_000]
    for (const locale of ['en-US', 'zh-CN', 'zh-TW', 'ja-JP']) {
      for (const value of values) {
        const headline = formatCompactHeadline(value, locale)
        // Six code points is the widest localised compact form the 76px hole
        // can hold at 13px ("8610万", "1.23億", "86.1M").
        expect(
          headline.length,
          `${locale} ${value} → ${headline}`
        ).toBeLessThanOrEqual(6)
      }
    }
  })
})
