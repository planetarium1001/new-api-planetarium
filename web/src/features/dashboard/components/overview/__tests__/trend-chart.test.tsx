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
 * Theme wiring of the usage trend chart (PRD ac-4 / ac-11).
 *
 * The spec builder is pure and tested on its own (`overview-chart.test.ts`); what
 * this file locks is the half a pure builder cannot express: the bar corner
 * radius comes from the live `--radius-md` token of the active theme preset, so
 * switching the radius in the theme sheet rounds the bars with the rest of the
 * console instead of leaving them square (or hard-coding a value). The component
 * hands the raw token over and the builder maps it, which is also what covers
 * the first frame: before the token resolves the chart already paints the 6px
 * fallback, so it never jumps from square to rounded.
 */
import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { TrendSeries } from '../lib/overview-data'
import { TrendChart } from '../trend-chart'

const chart = vi.hoisted(() =>
  vi.fn((_props: { spec: Record<string, unknown> }) => null)
)
vi.mock('@visactor/react-vchart', () => ({ VChart: chart }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))
const useThemeRadiusPx = vi.hoisted(() => vi.fn((): number | undefined => 12.8))
vi.mock('@/lib/theme-radius', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/theme-radius')>()
  // The builder still needs the real `chartBarCornerRadiusPx`; only the token
  // measurement is replaced so the test can pin the resolved value.
  return { ...actual, useThemeRadiusPx }
})

const trend: TrendSeries = {
  measure: 'tokens',
  buckets: ['11-28 09:00', '11-28 10:00'],
  series: [
    { name: 'gpt-5-mini', values: [100, 200] },
    { name: 'Other', values: [10, 20] },
  ],
  total: 330,
}

const colors = { 'gpt-5-mini': '#111111', Other: '#222222' }

const topDatum = { Bucket: '11-28 09:00', Series: 'Other', Value: 10 }
const belowTopDatum = {
  Bucket: '11-28 09:00',
  Series: 'gpt-5-mini',
  Value: 100,
}

type CornerRadiusFn = (datum: Record<string, unknown>) => number | number[]

function lastSpec(): Record<string, unknown> {
  return chart.mock.calls.at(-1)?.[0].spec as Record<string, unknown>
}

function barCornerRadius(): CornerRadiusFn {
  const bar = lastSpec().bar as { style?: { cornerRadius?: unknown } }
  const cornerRadius = bar.style?.cornerRadius

  if (typeof cornerRadius !== 'function') {
    throw new TypeError('bar.style.cornerRadius must be a per-datum function')
  }
  return cornerRadius as CornerRadiusFn
}

function renderTrend(chartType?: 'area' | 'bar') {
  render(
    <TrendChart
      trend={trend}
      colors={colors}
      chartType={chartType}
      formatValue={(value) => String(value)}
    />
  )
}

beforeEach(() => {
  chart.mockClear()
  useThemeRadiusPx.mockClear()
})

describe('usage trend chart theme wiring', () => {
  it('maps the resolved --radius-md token onto the stacked bar top corners', () => {
    renderTrend('bar')

    expect(useThemeRadiusPx).toHaveBeenCalledWith(
      '--radius-md',
      expect.any(String)
    )
    const cornerRadius = barCornerRadius()
    // 12.8px is the default theme's resolved token; only the bucket's top
    // segment gets the two top corners, every segment below stays square.
    expect(cornerRadius(topDatum)).toEqual([6, 6, 0, 0])
    expect(cornerRadius(belowTopDatum)).toBe(0)
  })

  it('paints the 6px fallback when the token has not resolved yet', () => {
    // First paint: `useThemeRadiusPx` still returns undefined. The bar must
    // already be rounded, otherwise the resolved token would make it jump.
    useThemeRadiusPx.mockReturnValueOnce(undefined)
    renderTrend('bar')

    expect(useThemeRadiusPx).toHaveBeenCalledTimes(1)
    expect(barCornerRadius()(topDatum)).toEqual([6, 6, 0, 0])
  })

  it('leaves the area reading without the bar-only mark', () => {
    renderTrend()

    expect(lastSpec().type).toBe('area')
    expect(lastSpec().bar).toBeUndefined()
    // The area mark keeps its translucent wash and the shared monotone curve;
    // the fill itself comes from the ordinal colour scale, never from a
    // hard-coded gradient.
    const area = lastSpec().area as { style: Record<string, unknown> }
    expect(area.style.fillOpacity).toBe(0.3)
    expect(area.style.curveType).toBe('monotone')
    const line = lastSpec().line as { style: Record<string, unknown> }
    expect(line.style.curveType).toBe('monotone')
  })
})
