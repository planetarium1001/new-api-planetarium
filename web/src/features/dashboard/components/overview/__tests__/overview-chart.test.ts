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
 * Spec contract of the usage trend (PRD ac-4 / ac-11).
 *
 * Four things used to break here and are locked now:
 * 1. every series is painted by the flavor palette through the ordinal colour
 *    scale — the old spec baked `colors[0]` into a fixed gradient on
 *    `area.style.fill`, which made every band (and every legend swatch) the same
 *    colour;
 * 2. VChart's own legend is off in both readings, because the shared
 *    `ChartLegend` is the only legend the reader sees;
 * 3. the bar reading is a stacked bar spec with animation disabled whose corner
 *    radius is a per-datum function: only the visible top segment of each bucket
 *    keeps the two top corners (`[r, r, 0, 0]`), and the 6px fallback already
 *    covers the first frame, so the bars never jump from square to rounded
 *    (rounding every segment was the detached-capsules defect in the 0.0.7
 *    trend-chart screenshot);
 * 4. the area/line reading uses the same `monotone` curve as the model/user
 *    analytics cards instead of VChart's straight default.
 */
import { describe, expect, it } from 'vitest'

import {
  buildTrendChartSpec,
  buildTrendChartValues,
  buildTrendSeriesColors,
} from '../lib/overview-chart'
import type { TrendSeries } from '../lib/overview-data'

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

function asSpec(spec: unknown): Record<string, unknown> {
  return spec as Record<string, unknown>
}

/**
 * VChart calls a function-valued mark style with
 * `(datum, context, { mark }, dataView)`; the last argument is the rows it is
 * painting, which is what lets the callback follow a legend filter.
 */
type CornerRadiusFn = (
  datum: Record<string, unknown>,
  context?: unknown,
  params?: unknown,
  markDataView?: { latestData: readonly object[] }
) => number | number[]

/**
 * The bar corner radius callback. It has to be a function (the top segment is
 * decided per datum); returning a scalar for every bar is exactly the defect.
 */
function barCornerRadius(spec: Record<string, unknown>): CornerRadiusFn {
  const bar = spec.bar as { style?: { cornerRadius?: unknown } }
  const cornerRadius = bar.style?.cornerRadius

  if (typeof cornerRadius !== 'function') {
    throw new TypeError('bar.style.cornerRadius must be a per-datum function')
  }
  return cornerRadius as CornerRadiusFn
}

describe('overview trend chart values', () => {
  it('flattens the bucket × series matrix into chart datum rows', () => {
    expect(buildTrendChartValues(trend)).toEqual([
      { Bucket: '11-28 09:00', Series: 'gpt-5-mini', Value: 100 },
      { Bucket: '11-28 10:00', Series: 'gpt-5-mini', Value: 200 },
      { Bucket: '11-28 09:00', Series: 'Other', Value: 10 },
      { Bucket: '11-28 10:00', Series: 'Other', Value: 20 },
    ])
  })
})

describe('trend series colours', () => {
  it('hands the palette out in declaration order and cycles past its last slot', () => {
    expect(
      buildTrendSeriesColors(['a', 'b', 'c'], ['#111111', '#222222'])
    ).toEqual({ a: '#111111', b: '#222222', c: '#111111' })
  })

  it('covers every series it is given so the colour scale is never partial', () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']

    const colors = buildTrendSeriesColors(names, ['#111111', '#222222'])

    expect(Object.keys(colors)).toEqual(names)
    // Two slots, nine series: the palette cycles instead of leaving a series
    // unpainted.
    expect(colors.i).toBe('#111111')
  })
})

describe('overview trend chart spec', () => {
  it('builds a stacked area spec coloured by the series palette', () => {
    const spec = asSpec(
      buildTrendChartSpec({
        trend,
        colors,
        formatValue: (value) => `${value} tok`,
        theme: 'dark',
      })
    )

    expect(spec.type).toBe('area')
    expect(spec.stack).toBe(true)
    expect(spec.theme).toBe('dark')
    expect(spec.background).toBe('transparent')
    expect(spec.seriesField).toBe('Series')
    expect(spec.color).toEqual({
      type: 'ordinal',
      domain: ['gpt-5-mini', 'Other'],
      range: ['#111111', '#222222'],
    })
  })

  it('never lets VChart draw its own legend next to the shared one', () => {
    for (const chartType of ['area', 'bar'] as const) {
      const spec = asSpec(
        buildTrendChartSpec({
          trend,
          colors,
          formatValue: (value) => String(value),
          chartType,
        })
      )

      expect(spec.legends).toEqual({ visible: false })
    }
  })

  it('paints every band with its series colour instead of one fixed gradient', () => {
    const spec = asSpec(
      buildTrendChartSpec({
        trend,
        colors,
        formatValue: (value) => String(value),
      })
    ) as unknown as {
      area: { style: Record<string, unknown> }
      line: { style: Record<string, unknown> }
      point: {
        visible: boolean
        style: { size: number; lineWidth: number }
        state: { hover: { size: number }; selected: { size: number } }
      }
    }

    // The fill is not overridden: VChart takes it from the ordinal scale above,
    // which is what makes the legend swatch and the band agree. The wash and
    // the curve are set on separate keys, so asserting them one by one keeps
    // this suite from breaking when another mark style is added.
    expect(spec.area.style.fill).toBeUndefined()
    expect(spec.area.style.fillOpacity).toBe(0.3)
    expect(spec.area.style.curveType).toBe('monotone')
    expect(spec.line.style.lineWidth).toBe(2)
    expect(spec.line.style.curveType).toBe('monotone')
    expect(spec.point.visible).toBe(true)
    expect(spec.point.style.size).toBe(4)
    expect(spec.point.style.lineWidth).toBe(0)
    expect(spec.point.state.hover.size).toBe(4)
    expect(spec.point.state.selected.size).toBe(4)
  })

  it('builds the bar reading as a stacked bar spec with a per-datum corner radius', () => {
    const spec = asSpec(
      buildTrendChartSpec({
        trend,
        colors,
        chartType: 'bar',
        barRadius: 16,
        formatValue: (value) => `${value} tok`,
      })
    )

    expect(spec.type).toBe('bar')
    expect(spec.stack).toBe(true)
    expect(spec.animation).toBe(false)
    expect(spec.seriesField).toBe('Series')
    expect(typeof barCornerRadius(spec)).toBe('function')
    expect(spec.color).toEqual({
      type: 'ordinal',
      domain: ['gpt-5-mini', 'Other'],
      range: ['#111111', '#222222'],
    })
    // Bar marks have no line/point/area branch: leaving the area keys in would
    // render the empty marks of the other reading.
    expect(spec.area).toBeUndefined()
    expect(spec.line).toBeUndefined()
    expect(spec.point).toBeUndefined()
  })

  it('rounds only the top segment of each stack group', () => {
    const spec = asSpec(
      buildTrendChartSpec({
        trend,
        colors,
        chartType: 'bar',
        barRadius: 16,
        formatValue: (value) => String(value),
      })
    )
    const cornerRadius = barCornerRadius(spec)
    const rows = buildTrendChartValues(trend)

    // Series-major rows: [b1/deepseek, b2/deepseek, b1/Other, b2/Other]. Other
    // is the last non-zero series of every bucket, so only those two rows carry
    // the top corners; the rest stay square and meet the segment above/below.
    expect(rows.map(cornerRadius)).toEqual([0, 0, [8, 8, 0, 0], [8, 8, 0, 0]])
  })

  it('moves the top corners down a segment when the trailing series is zero', () => {
    const zeroTail: TrendSeries = {
      measure: 'tokens',
      buckets: ['11-28 09:00', '11-28 10:00'],
      series: [
        { name: 'deepseek-chat', values: [5, 5] },
        { name: 'Other', values: [0, 1] },
      ],
      total: 11,
    }
    const cornerRadius = barCornerRadius(
      asSpec(
        buildTrendChartSpec({
          trend: zeroTail,
          colors: { 'deepseek-chat': '#111111', Other: '#222222' },
          chartType: 'bar',
          barRadius: 16,
          formatValue: (value) => String(value),
        })
      )
    )

    // A zero-value row paints no segment, so the first bucket's corners belong
    // to the series below it while the second bucket keeps them on Other.
    expect(buildTrendChartValues(zeroTail).map(cornerRadius)).toEqual([
      [8, 8, 0, 0],
      0,
      0,
      [8, 8, 0, 0],
    ])
  })

  it('falls back to the 6px top radius before the theme token is measured', () => {
    const cornerRadius = barCornerRadius(
      asSpec(
        buildTrendChartSpec({
          trend,
          colors,
          chartType: 'bar',
          formatValue: (value) => String(value),
        })
      )
    )
    const rows = buildTrendChartValues(trend)

    // The fallback equals what the default theme resolves to, so the first
    // frame already has its final corners instead of jumping from square.
    expect(rows.map(cornerRadius)).toEqual([0, 0, [6, 6, 0, 0], [6, 6, 0, 0]])
  })

  it('recomputes the top segment from the rows the chart is painting', () => {
    const spec = asSpec(
      buildTrendChartSpec({
        trend,
        colors,
        chartType: 'bar',
        barRadius: 16,
        formatValue: (value) => String(value),
      })
    )
    const cornerRadius = barCornerRadius(spec)
    const rows = buildTrendChartValues(trend)
    // The legend hid "Other", the last (top) series of both buckets. VChart then
    // paints only the remaining rows; the callback must round the segment that
    // becomes the new top instead of leaving the stack square. This is the same
    // helper/semantics the model analytics cards use.
    const visibleRows = rows.filter((row) => row.Series !== 'Other')

    expect(
      visibleRows.map((row) =>
        cornerRadius(row, undefined, undefined, { latestData: visibleRows })
      )
    ).toEqual([
      [8, 8, 0, 0],
      [8, 8, 0, 0],
    ])
  })

  it('halves and clamps the measured theme token instead of using it raw', () => {
    const topRadiusFor = (barRadius: number) =>
      barCornerRadius(
        asSpec(
          buildTrendChartSpec({
            trend,
            colors,
            chartType: 'bar',
            barRadius,
            formatValue: (value) => String(value),
          })
        )
      )(buildTrendChartValues(trend)[2])

    // 12.8px is the default `--radius-md`; the raw token made the segments
    // capsules, so the builder maps it to 6px and clamps large themes at 8px.
    expect(topRadiusFor(12.8)).toEqual([6, 6, 0, 0])
    expect(topRadiusFor(40)).toEqual([8, 8, 0, 0])
  })

  it('draws only the legend selection and keeps the remaining colours', () => {
    const spec = asSpec(
      buildTrendChartSpec({
        // The panel filters `trend.series` by the legend selection before it
        // builds the spec; only the surviving series reach the colour scale.
        trend: { ...trend, series: [trend.series[1]] },
        colors,
        formatValue: (value) => String(value),
      })
    )

    expect(spec.color).toEqual({
      type: 'ordinal',
      domain: ['Other'],
      range: ['#222222'],
    })
    expect(
      buildTrendChartValues({ ...trend, series: [trend.series[1]] })
    ).toEqual([
      { Bucket: '11-28 09:00', Series: 'Other', Value: 10 },
      { Bucket: '11-28 10:00', Series: 'Other', Value: 20 },
    ])
  })

  it('keeps the combined view on one series and no legend', () => {
    const spec = asSpec(
      buildTrendChartSpec({
        trend: {
          measure: 'tokens',
          buckets: ['11-28'],
          series: [{ name: 'Total', values: [10] }],
          total: 10,
        },
        colors: { Total: '#111111' },
        formatValue: (value) => String(value),
      })
    )

    expect(spec.color).toEqual({
      type: 'ordinal',
      domain: ['Total'],
      range: ['#111111'],
    })
    expect(spec.legends).toEqual({ visible: false })
  })
})
