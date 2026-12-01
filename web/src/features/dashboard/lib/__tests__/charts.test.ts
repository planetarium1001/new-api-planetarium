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
import { describe, expect, test } from 'vitest'

import type { QuotaDataItem } from '@/features/dashboard/types'
import { CHART_PALETTE_FALLBACK } from '@/lib/colors'
import type { TimeGranularity } from '@/lib/time'

import { DASHBOARD_MODEL_SERIES_FIELD, filterChartSpec } from '../chart-series'
import { processChartData, processUserChartData } from '../charts'

/** Datum of the stacked model-quota bar, as the spec and VChart carry it. */
interface StackRow {
  Time: string
  Model: string
  Usage: number
}

/**
 * What VChart calls a `bar.style.cornerRadius` callback with (its base mark
 * passes `datum, context, { mark }, dataView`). The 4th argument is the mark's
 * data view, i.e. the rows the chart is painting after the legend filter.
 */
interface StackMarkDataView {
  latestData: StackRow[]
}

type ModelBarCornerRadius = (
  row: StackRow,
  context?: unknown,
  params?: unknown,
  markDataView?: StackMarkDataView
) => number | number[]

function modelBarCornerRadius(
  chart: ReturnType<typeof processChartData>
): ModelBarCornerRadius {
  return chart.spec_line.bar.style.cornerRadius as ModelBarCornerRadius
}

const cases: Array<{
  granularity: TimeGranularity
  start: string
  interval: number
  labels: string[]
}> = [
  {
    granularity: 'hour',
    start: '2025-12-31T20:00:00',
    interval: 3600,
    labels: [
      '12-31 20:00',
      '12-31 21:00',
      '12-31 22:00',
      '12-31 23:00',
      '01-01 00:00',
      '01-01 01:00',
      '01-01 02:00',
      '01-01 03:00',
    ],
  },
  {
    granularity: 'day',
    start: '2025-12-27T12:00:00',
    interval: 86400,
    labels: [
      '12-27',
      '12-28',
      '12-29',
      '12-30',
      '12-31',
      '01-01',
      '01-02',
      '01-03',
    ],
  },
  {
    granularity: 'week',
    start: '2025-11-29T12:00:00',
    interval: 604800,
    labels: [
      '11-29 - 12-05',
      '12-06 - 12-12',
      '12-13 - 12-19',
      '12-20 - 12-26',
      '12-27 - 01-02',
      '01-03 - 01-09',
      '01-10 - 01-16',
      '01-17 - 01-23',
    ],
  },
]

function unorderedUsage(start: string, interval: number): QuotaDataItem[] {
  const first = new Date(start).getTime() / 1000
  const rows = Array.from({ length: 8 }, (_, i) => ({
    created_at: first + i * interval,
    model_name: 'model-a',
    username: 'alice',
    quota: (i + 1) * 500000,
    count: i + 1,
  }))
  // Same hour, or a second hourly record within the same day/week label.
  const duplicate = {
    ...rows[0],
    created_at: first + (interval === 3600 ? 0 : 3600),
    quota: 5000000,
    count: 10,
  }
  return [
    rows[7],
    rows[2],
    duplicate,
    rows[5],
    rows[0],
    rows[6],
    rows[1],
    rows[4],
    rows[3],
  ]
}

describe.each(cases)('dashboard $granularity chart chronology', (scenario) => {
  test('orders model buckets across New Year while aggregating repeated labels', () => {
    const data = unorderedUsage(scenario.start, scenario.interval)
    const original = structuredClone(data)
    const result = processChartData(data, scenario.granularity)

    for (const key of ['spec_line', 'spec_area', 'spec_model_line'] as const) {
      const values: Array<{ Time: string; rawQuota: number; Count: number }> =
        result[key].data[0].values
      expect(values.map((row) => row.Time)).toEqual(scenario.labels)
      expect(
        values.map((row) =>
          key === 'spec_model_line' ? row.Count : row.rawQuota / 500000
        )
      ).toEqual([11, 2, 3, 4, 5, 6, 7, 8])
    }
    expect(data).toEqual(original)
  })

  test('orders user buckets across New Year while aggregating repeated labels', () => {
    const data = unorderedUsage(scenario.start, scenario.interval)
    const original = structuredClone(data)
    const result = processUserChartData(data, scenario.granularity)
    const values: Array<{ Time: string; rawQuota: number }> =
      result.spec_user_trend.data[0].values

    expect(values.map((row) => row.Time)).toEqual(scenario.labels)
    expect(values.map((row) => row.rawQuota / 500000)).toEqual([
      11, 2, 3, 4, 5, 6, 7, 8,
    ])
    expect(data).toEqual(original)
  })

  test('keeps the existing seven padded model buckets in chronological order', () => {
    const data = [unorderedUsage(scenario.start, scenario.interval)[0]]
    const result = processChartData(data, scenario.granularity)

    for (const key of ['spec_line', 'spec_area', 'spec_model_line'] as const) {
      const values: Array<{ Time: string; rawQuota: number; Count: number }> =
        result[key].data[0].values
      expect(values.map((row) => row.Time)).toEqual(scenario.labels.slice(1))
      expect(
        values.map((row) =>
          key === 'spec_model_line' ? row.Count : row.rawQuota / 500000
        )
      ).toEqual([0, 0, 0, 0, 0, 0, 8])
    }
  })
})

describe('dashboard line/area chart markers', () => {
  const pointSpecs = () => {
    const data = unorderedUsage('2025-12-31T20:00:00', 3600)
    return {
      chart: processChartData(data, 'hour'),
      user: processUserChartData(data, 'hour'),
    }
  }

  test('pins every area data point to a 4px marker that does not grow on hover', () => {
    const { chart, user } = pointSpecs()
    const specs = [chart.spec_area, chart.spec_model_line, user.spec_user_trend]

    for (const spec of specs) {
      // The dense analytics charts keep their markers hidden; the explicit
      // size still applies if a chart state ever reveals them.
      expect(spec.point.visible).toBe(false)
      expect(spec.point.style.size).toBe(4)
      expect(spec.point.state.hover.size).toBe(4)
      expect(spec.point.state.selected.size).toBe(4)
      expect(spec.line.style.lineWidth).toBe(2)
    }
  })

  test('pins the loading and empty area specs to the same marker size', () => {
    const emptyChart = processChartData([])
    const emptyUser = processUserChartData([])
    const specs = [
      emptyChart.spec_area,
      emptyChart.spec_model_line,
      emptyUser.spec_user_trend,
    ]

    for (const spec of specs) {
      expect(spec.point.visible).toBe(false)
      expect(spec.point.style.size).toBe(4)
      expect(spec.point.state.hover.size).toBe(4)
    }
  })
})

/**
 * An eight-colour palette whose hexes encode their slot, so a spec that cycles
 * the palette (or forgets to) is visible straight in the assertion. It stands in
 * for the flavor's `--chart-1…8` without depending on the theme tokens.
 */
const INJECTED_PALETTE = [
  '#a10001',
  '#a10002',
  '#a10003',
  '#a10004',
  '#a10005',
  '#a10006',
  '#a10007',
  '#a10008',
]

/** Three models across eight hours, with model-c ranked above model-b above model-a. */
function multiModelUsage(): QuotaDataItem[] {
  const first = new Date('2025-12-31T20:00:00').getTime() / 1000
  const rows: QuotaDataItem[] = []
  const models = ['model-a', 'model-b', 'model-c']
  models.forEach((model, modelIndex) => {
    for (let hour = 0; hour < 8; hour += 1) {
      rows.push({
        created_at: first + hour * 3600,
        model_name: model,
        // Two users over two different model sets: bob owns model-b + model-c
        // (twice alice's quota), so the ranking and the trend see more than one
        // series and the ranking order is deterministic.
        username: modelIndex === 0 ? 'alice' : 'bob',
        quota: (hour + 1) * 100_000 * (modelIndex + 1),
        count: (hour + 1) * (modelIndex + 1),
      })
    }
  })
  return rows
}

/** The colour scale of a spec, whatever shape the builder chose. */
function chartColorScale(spec: Record<string, unknown>) {
  return spec.color as {
    domain?: unknown[]
    range: string[]
    specified?: Record<string, string>
  }
}

describe('dashboard chart corner radii', () => {
  const data = multiModelUsage()

  test('rounds only the top segment of every stacked model bar', () => {
    const chart = processChartData(data, 'hour')
    const rows: StackRow[] = chart.spec_line.data[0].values
    const cornerRadius = modelBarCornerRadius(chart)

    expect(typeof cornerRadius).toBe('function')
    // model-a carries the smallest quota in every hour, so it is the segment
    // VChart stacks last (visually on top): only it keeps the top corners.
    for (const row of rows) {
      expect(cornerRadius(row)).toEqual(
        row.Model === 'model-a' ? [6, 6, 0, 0] : 0
      )
    }
  })

  test('keeps all-zero buckets square and rounds the last painted model', () => {
    // One hour of data: the builder pads the trend to seven buckets, so the
    // padded buckets are all zero and only the real one has a top segment.
    const createdAt = new Date('2025-12-31T20:00:00').getTime() / 1000
    const chart = processChartData(
      [
        {
          created_at: createdAt,
          model_name: 'model-a',
          username: 'alice',
          quota: 0,
          count: 0,
        },
        {
          created_at: createdAt,
          model_name: 'model-b',
          username: 'alice',
          quota: 5_000_000,
          count: 2,
        },
      ],
      'hour'
    )
    const rows: StackRow[] = chart.spec_line.data[0].values
    const cornerRadius = modelBarCornerRadius(chart)

    for (const row of rows) {
      // A zero-value row paints no segment, so it must not carry corners
      // either; the all-zero padded buckets stay entirely square.
      expect(cornerRadius(row)).toEqual(row.Usage === 0 ? 0 : [6, 6, 0, 0])
    }
    // model-a has no quota, so model-b owns the one painted top segment.
    expect(
      rows
        .filter((row) => Array.isArray(cornerRadius(row)))
        .map((row) => row.Model)
    ).toEqual(['model-b'])
  })

  test('keeps the top corners after the legend hides the bucket-top series', () => {
    const chart = processChartData(data, 'hour')
    const cornerRadius = modelBarCornerRadius(chart)
    const rows: StackRow[] = chart.spec_line.data[0].values

    // Baseline: with every row painted, model-a is the last (top) segment of
    // every bucket, so only it carries the two top corners.
    const paintedAll: StackMarkDataView = { latestData: rows }
    expect(
      rows.map((row) => cornerRadius(row, undefined, undefined, paintedAll))
    ).toEqual(rows.map((row) => (row.Model === 'model-a' ? [6, 6, 0, 0] : 0)))

    // The reader hides model-a from the legend. `useDashboardChartLegend` runs
    // `filterChartSpec` over the finished spec, so the rows VChart paints no
    // longer contain the series the corners were precomputed for: the top of
    // every bucket is now model-b, and the callback has to follow the rows.
    const filtered = filterChartSpec(
      chart.spec_line,
      DASHBOARD_MODEL_SERIES_FIELD,
      ['model-b', 'model-c']
    )
    const visibleRows: StackRow[] = filtered.data[0].values
    const paintedVisible: StackMarkDataView = { latestData: visibleRows }

    expect(visibleRows.some((row) => row.Model === 'model-a')).toBe(false)
    expect(
      visibleRows.map((row) =>
        cornerRadius(row, undefined, undefined, paintedVisible)
      )
    ).toEqual(
      visibleRows.map((row) => (row.Model === 'model-b' ? [6, 6, 0, 0] : 0))
    )
  })

  test('clamps the pie sector radius to the pad-angle budget', () => {
    const cases: Array<[number | undefined, number]> = [
      // `undefined` is the first frame / a caller without a theme probe.
      [undefined, 6],
      [0, 2],
      [6.4, 3],
      [12.8, 6],
      [40, 6],
    ]

    for (const [resolved, expected] of cases) {
      const chart = processChartData(data, 'hour', undefined, resolved)
      expect(chart.spec_pie.pie.style.cornerRadius).toBe(expected)
    }
  })

  test('keeps every area and line mark on the shared monotone curve', () => {
    const chart = processChartData(data, 'hour')
    const user = processUserChartData(data, 'hour')
    const specs = [chart.spec_area, chart.spec_model_line, user.spec_user_trend]

    for (const spec of specs) {
      expect(spec.area.style.curveType).toBe('monotone')
      expect(spec.line.style.curveType).toBe('monotone')
    }
  })
})

describe('dashboard chart palette injection', () => {
  const data = multiModelUsage()

  test('paints every model spec from the injected flavor palette in slot order', () => {
    const chart = processChartData(
      data,
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )
    const specs = [
      chart.spec_pie,
      chart.spec_line,
      chart.spec_area,
      chart.spec_model_line,
      chart.spec_rank_bar,
    ]

    for (const spec of specs) {
      const color = chartColorScale(spec)
      // The domain is the model list plus the "Other" bucket, so four colours.
      expect(color.domain).toEqual(['model-a', 'model-b', 'model-c', 'Other'])
      expect(color.range).toEqual(INJECTED_PALETTE.slice(0, 4))
      expect(spec.legends).toEqual({ visible: false })
    }
  })

  test('keys the proportion pie on the same series field as the other model charts', () => {
    const chart = processChartData(
      data,
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )
    const values: Array<{ Model: string; value: number }> =
      chart.spec_pie.data[0].values

    expect(chart.spec_pie.categoryField).toBe('Model')
    expect(values.map((row) => row.Model)).toEqual([
      'model-c',
      'model-b',
      'model-a',
    ])
  })

  test('falls back to the flavor tokens when the caller passes no palette', () => {
    const chart = processChartData(data, 'hour')

    expect(chart.spec_line.color.range).toEqual(
      CHART_PALETTE_FALLBACK.slice(0, 4)
    )
  })

  test('keeps the empty/loading specs on the palette with the legend hidden', () => {
    const empty = processChartData(
      [],
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )
    const specs = [
      empty.spec_pie,
      empty.spec_line,
      empty.spec_area,
      empty.spec_model_line,
      empty.spec_rank_bar,
    ]

    for (const spec of specs) {
      expect(chartColorScale(spec).range).toEqual(INJECTED_PALETTE)
      expect(spec.legends).toEqual({ visible: false })
    }
  })

  test('draws hover and selected outlines with a translucent card-face token, not black', () => {
    const chart = processChartData(
      data,
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )
    const pieStates = [
      chart.spec_pie.pie.state.hover,
      chart.spec_pie.pie.state.selected,
    ]

    for (const state of pieStates) {
      // jsdom cannot resolve `--card-face`, so the documented `:root` fallback
      // (#ffffff at 60%) is what a token-less document paints.
      expect(state.stroke).toBe('rgba(255, 255, 255, 0.60)')
      expect(state.stroke).not.toContain('black')
      expect(state.stroke).not.toContain('#000')
    }

    // The bars reuse the same ring instead of their own hard-coded black.
    expect(chart.spec_line.bar.state.hover.stroke).toBe(pieStates[0].stroke)
    expect(chart.spec_rank_bar.bar.state.hover.stroke).toBe(pieStates[0].stroke)
  })

  test('leaves no VChart built-in scheme or hard-coded dashboard colour anywhere', () => {
    const chart = processChartData(
      data,
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )
    const userChart = processUserChartData(
      data,
      'hour',
      undefined,
      10,
      INJECTED_PALETTE
    )
    const serialized = JSON.stringify({ chart, userChart }).toUpperCase()

    // VChart's default data scheme, the old fixed flow colour, the "Other"
    // fallback and the black strokes are all gone from the specs.
    for (const legacy of [
      '#5B8FF9',
      '#5AD8A6',
      '#F6BD16',
      '#E8684A',
      '#6DC8EC',
      '#9270CA',
      '#FF9D4D',
      '#269A99',
      '#FF99C3',
      '#5D7092',
      '#1664FF',
      '#FF8A00',
      '#000000',
    ]) {
      expect(serialized).not.toContain(legacy)
    }
    expect(serialized).not.toContain('SELECTMODE')
  })
})

describe('dashboard user chart palette injection', () => {
  test('paints every ranked user from the palette and shares the map across both charts', () => {
    const chart = processUserChartData(
      multiModelUsage(),
      'hour',
      undefined,
      10,
      INJECTED_PALETTE
    )
    const specified = chartColorScale(chart.spec_user_rank).specified as Record<
      string,
      string
    >

    // bob outranks alice, so the colours follow the ranking order.
    expect(Object.keys(specified)).toEqual(['bob', 'alice'])
    expect(Object.values(specified)).toEqual(INJECTED_PALETTE.slice(0, 2))
    expect(chart.spec_user_trend.color.specified).toEqual(specified)
    expect(chart.spec_user_rank.legends).toEqual({ visible: false })
    expect(chart.spec_user_trend.legends).toEqual({ visible: false })
    expect(chart.spec_user_rank.bar.state.hover.stroke).toMatch(/^rgba\(/)
  })

  test('paints the empty user specs from the palette instead of a private list', () => {
    const empty = processUserChartData(
      [],
      'hour',
      undefined,
      3,
      INJECTED_PALETTE
    )

    for (const spec of [empty.spec_user_rank, empty.spec_user_trend]) {
      expect(chartColorScale(spec)).toEqual({
        type: 'ordinal',
        domain: [],
        range: INJECTED_PALETTE.slice(0, 3),
      })
      expect(spec.legends).toEqual({ visible: false })
    }
  })
})
