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

import {
  CONSUMPTION_DISTRIBUTION_CHART_OPTIONS,
  CONSUMPTION_DISTRIBUTION_METRIC_OPTIONS,
  CONSUMPTION_DISTRIBUTION_SUBJECT_OPTIONS,
} from '@/features/dashboard/constants'
import type {
  ChartNumberUnits,
  ConsumptionDistributionChartType,
  QuotaDataItem,
} from '@/features/dashboard/types'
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

describe('dashboard trend window coverage', () => {
  // Two real hours ten hours apart: the data spans more buckets than the
  // seven-point trend window, so padding must never replace the real buckets.
  const firstHour = new Date('2025-12-31T20:00:00').getTime() / 1000
  const sparseUsage: QuotaDataItem[] = [
    {
      created_at: firstHour,
      model_name: 'model-a',
      username: 'alice',
      quota: 500_000,
      count: 2,
      token_used: 20_000_000,
    },
    {
      created_at: firstHour + 10 * 3600,
      model_name: 'model-a',
      username: 'alice',
      quota: 500_000,
      count: 3,
      token_used: 1_000_000,
    },
  ]

  test('keeps every real bucket when the data spans more than the trend window', () => {
    const chart = processChartData(sparseUsage, 'hour')

    for (const key of ['spec_line', 'spec_area', 'spec_model_line'] as const) {
      const values: Array<{ Time: string }> = chart[key].data[0].values
      expect(values.map((row) => row.Time)).toEqual([
        '12-31 20:00',
        '01-01 06:00',
      ])
    }
  })

  test('reports totals over every row instead of a truncated window', () => {
    const chart = processChartData(sparseUsage, 'hour')
    const tokenRows: Array<{ Tokens: number }> =
      chart.spec_line_tokens.data[0].values

    // 1,000,000 raw quota units = $2 with the default 500,000 units per USD.
    expect(chart.totalQuotaDisplay).toBe('$2.00')
    expect(chart.totalCountDisplay).toBe('5')
    // 20M in the older bucket + 1M in the later one: a window that dropped the
    // older bucket would report 1,000,000 here.
    expect(chart.totalTokensDisplay).toBe('21,000,000')
    expect(tokenRows.reduce((sum, row) => sum + row.Tokens, 0)).toBe(21_000_000)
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
    const specs = [
      chart.spec_area,
      chart.spec_area_tokens,
      chart.spec_model_line,
      user.spec_user_trend,
    ]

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

/**
 * Token usage for the model cards (PRD ac-10).
 *
 * Three models across eight hours, one quota tier and one token tier each, so
 * the amount series and the Token series never share a magnitude: a formatter
 * applied to the wrong field is visible straight in the assertion.
 */
const TOKENS_BY_MODEL: Record<string, number> = {
  'model-a': 1_000_000,
  'model-b': 2_000_000,
  'model-c': 3_000_000,
}

function tokenUsage(): QuotaDataItem[] {
  const first = new Date('2025-12-31T20:00:00').getTime() / 1000
  const rows: QuotaDataItem[] = []
  const models = ['model-a', 'model-b', 'model-c']
  models.forEach((model, modelIndex) => {
    for (let hour = 0; hour < 8; hour += 1) {
      rows.push({
        created_at: first + hour * 3600,
        model_name: model,
        username: 'alice',
        quota: (hour + 1) * 100_000 * (modelIndex + 1),
        count: (hour + 1) * (modelIndex + 1),
        token_used: TOKENS_BY_MODEL[model],
      })
    }
  })
  return rows
}

/** Sixteen models in one hour, so the area chart folds the smallest into "Other". */
function sixteenModelUsage(): QuotaDataItem[] {
  const createdAt = new Date('2025-12-31T20:00:00').getTime() / 1000
  return Array.from({ length: 16 }, (_, index) => ({
    created_at: createdAt,
    model_name: `model-${String(index).padStart(2, '0')}`,
    username: 'alice',
    quota: (index + 1) * 100_000,
    count: 1,
    token_used: (index + 1) * 1_000,
  }))
}

const NUMBER_UNITS_EN = { enabled: true, system: 'en', locale: 'en' } as const
const NUMBER_UNITS_ZH = {
  enabled: true,
  system: 'zh',
  locale: 'zh-CN',
} as const
const NUMBER_UNITS_OFF = { enabled: false, system: 'en', locale: 'en' } as const

/** Value-axis label formatter of a spec, whatever the chart shape. */
function axisFormatMethod(
  spec: Record<string, unknown>,
  orient: 'left' | 'right' = 'left'
) {
  const axes = spec.axes as Array<{
    orient: string
    label?: { formatMethod?: (value: number) => string }
  }>
  return axes.find((axis) => axis.orient === orient)?.label?.formatMethod
}

/** One row of a VChart tooltip, as the spec declares it. */
interface TooltipRow {
  key: () => string | undefined
  value: (datum: Record<string, unknown>) => string
}

/** One series of the dual consumption spec. */
interface DualSeries {
  type: string
  id?: string
  dataId?: string
  xField?: string | string[]
  yField?: string
  seriesField?: string
  stack?: boolean
  barMaxWidth?: number | string
  barMinWidth?: number | string
  barGapInGroup?: number | string | Array<number | string>
  area?: {
    style: { fill?: string; fillOpacity?: number; curveType?: string }
  }
  line?: { style: { stroke?: string; curveType?: string } }
  bar?: {
    style?: { fill?: string; fillOpacity?: number; cornerRadius?: unknown }
    state?: { hover?: { stroke?: string; lineWidth?: number } }
  }
  tooltip?: {
    mark?: { content: TooltipRow[] }
    dimension?: {
      title?: { value: (datum: Record<string, unknown>) => string | undefined }
      content: TooltipRow[]
    }
  }
}

describe('dashboard token consumption specs', () => {
  test('adds the aggregated Tokens column to the shared model rows', () => {
    const chart = processChartData(tokenUsage(), 'hour')
    const amountRows: Array<{ Time: string; Model: string }> =
      chart.spec_line.data[0].values
    const tokenRows: Array<{ Time: string; Model: string; Tokens: number }> =
      chart.spec_line_tokens.data[0].values

    expect(tokenRows).toHaveLength(amountRows.length)
    expect(tokenRows.map((row) => [row.Time, row.Model, row.Tokens])).toEqual(
      amountRows.map((row) => [row.Time, row.Model, TOKENS_BY_MODEL[row.Model]])
    )
  })

  test('keys the Token bar and area on Tokens with the model colour domain', () => {
    const chart = processChartData(
      tokenUsage(),
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )

    for (const spec of [chart.spec_line_tokens, chart.spec_area_tokens]) {
      expect(spec.yField).toBe('Tokens')
      expect(spec.xField).toBe('Time')
      expect(spec.seriesField).toBe('Model')
      expect(spec.legends).toEqual({ visible: false })
      // Same ordinal scale as the amount specs: bar/area and quota/tokens stay
      // colour-consistent, and the legend keeps working on the model field.
      expect(chartColorScale(spec)).toEqual(chartColorScale(chart.spec_line))
    }
    expect(chart.spec_line_tokens.type).toBe('bar')
    expect(chart.spec_area_tokens.type).toBe('area')
  })

  test('aggregates the Other bucket tokens in the area spec', () => {
    const chart = processChartData(sixteenModelUsage(), 'hour')
    const otherTokens: Array<{ Model: string; Tokens: number }> =
      chart.spec_area_tokens.data[0].values.filter(
        (row: { Model: string }) => row.Model === 'Other'
      )
    const otherQuota: Array<{ Model: string; rawQuota: number }> =
      chart.spec_area.data[0].values.filter(
        (row: { Model: string }) => row.Model === 'Other'
      )

    // model-00 has the smallest quota, so it is the one folded into "Other";
    // both subject charts describe the same bucket.
    expect(otherTokens.reduce((sum, row) => sum + row.Tokens, 0)).toBe(1_000)
    expect(otherQuota.reduce((sum, row) => sum + row.rawQuota, 0)).toBe(100_000)
  })

  test('formats the token axis and tooltip with the page unit system', () => {
    const charts = {
      en: processChartData(
        tokenUsage(),
        'hour',
        undefined,
        undefined,
        undefined,
        NUMBER_UNITS_EN
      ),
      zh: processChartData(
        tokenUsage(),
        'hour',
        undefined,
        undefined,
        undefined,
        NUMBER_UNITS_ZH
      ),
      off: processChartData(
        tokenUsage(),
        'hour',
        undefined,
        undefined,
        undefined,
        NUMBER_UNITS_OFF
      ),
      legacy: processChartData(tokenUsage(), 'hour'),
    }
    const tokenTooltipValue = (chart: ReturnType<typeof processChartData>) =>
      chart.spec_area_tokens.tooltip.mark.content[0].value

    expect(tokenTooltipValue(charts.en)({ Tokens: 1_234_567 })).toBe('1.23M')
    expect(tokenTooltipValue(charts.zh)({ Tokens: 1_234_567 })).toBe('123.46万')
    expect(tokenTooltipValue(charts.off)({ Tokens: 1_234_567 })).toBe(
      '1,234,567'
    )
    // No injected preferences keeps today's plain grouped number.
    expect(tokenTooltipValue(charts.legacy)({ Tokens: 1_234_567 })).toBe(
      '1,234,567'
    )

    expect(axisFormatMethod(charts.en.spec_area_tokens)?.(48_000_000)).toBe(
      '48M'
    )
    expect(axisFormatMethod(charts.zh.spec_area_tokens)?.(48_000_000)).toBe(
      '4,800万'
    )
    expect(axisFormatMethod(charts.off.spec_area_tokens)?.(48_000_000)).toBe(
      '48,000,000'
    )

    expect(charts.en.totalTokensDisplay).toBe('48M')
    expect(charts.zh.totalTokensDisplay).toBe('4,800万')
    expect(charts.off.totalTokensDisplay).toBe('48,000,000')
    expect(charts.legacy.totalTokensDisplay).toBe('48,000,000')
  })

  test('formats call counts with the same unit system as the tokens', () => {
    const chart = processChartData(
      tokenUsage(),
      'hour',
      undefined,
      undefined,
      undefined,
      NUMBER_UNITS_EN
    )

    expect(
      chart.spec_model_line.tooltip.mark.content[0].value({ Count: 1_234_567 })
    ).toBe('1.23M')
    expect(
      chart.spec_pie.tooltip.mark.content[0].value({ value: 1_234_567 })
    ).toBe('1.23M')
  })

  test('leaves the amount specs on the currency formatter', () => {
    for (const numberUnits of [
      NUMBER_UNITS_EN,
      NUMBER_UNITS_ZH,
      NUMBER_UNITS_OFF,
      undefined,
    ]) {
      const chart = processChartData(
        tokenUsage(),
        'hour',
        undefined,
        undefined,
        undefined,
        numberUnits
      )

      // Money is never written in units, whatever the page preference is.
      expect(
        chart.spec_area.tooltip.mark.content[0].value({ rawQuota: 2_500_000 })
      ).toBe('$5.0000')
      expect(
        chart.spec_line.tooltip.mark.content[0].value({ rawQuota: 2_500_000 })
      ).toBe('$5.0000')
      expect(chart.totalQuotaDisplay).toBe('$43.20')
    }
  })

  test('reports the empty token specs with the palette and the legend hidden', () => {
    const empty = processChartData(
      [],
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )

    for (const spec of [empty.spec_line_tokens, empty.spec_area_tokens]) {
      expect(spec.data[0].values).toEqual([])
      expect(chartColorScale(spec)).toEqual({
        type: 'ordinal',
        domain: [],
        range: INJECTED_PALETTE,
      })
      expect(spec.legends).toEqual({ visible: false })
    }
    expect(empty.totalTokensDisplay).toBe('0')
  })
})

describe('dashboard overlay and stack semantics', () => {
  test('keeps the bars stacked and both area subjects overlaying', () => {
    for (const data of [tokenUsage(), []]) {
      const chart = processChartData(data, 'hour')

      expect(chart.spec_line.stack).toBe(true)
      expect(chart.spec_line_tokens.stack).toBe(true)
      expect(chart.spec_area.stack).toBe(false)
      expect(chart.spec_area_tokens.stack).toBe(false)
      // Overlay only reads as two subjects when every fill is translucent.
      expect(chart.spec_area.area.style.fillOpacity).toBe(0.08)
      expect(chart.spec_area_tokens.area.style.fillOpacity).toBe(0.08)
      expect(chart.spec_area_tokens.area.style.curveType).toBe('monotone')
    }
  })

  test('paints the bar and the area of one metric from the same scale', () => {
    const chart = processChartData(
      tokenUsage(),
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )

    expect(chartColorScale(chart.spec_area)).toEqual(
      chartColorScale(chart.spec_line)
    )
    expect(chartColorScale(chart.spec_area_tokens)).toEqual(
      chartColorScale(chart.spec_line_tokens)
    )
    expect(chartColorScale(chart.spec_line_tokens).domain).toEqual([
      'model-a',
      'model-b',
      'model-c',
      'Other',
    ])
  })
})

describe('dashboard dual consumption spec', () => {
  const dual = () => {
    const chart = processChartData(
      tokenUsage(),
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )
    return { chart, spec: chart.spec_consumption_dual }
  }

  /**
   * The dual spec with an explicit shape: the 7th argument is appended after
   * `numberUnits`, so the five existing arguments keep their order.
   */
  const dualChart = (
    dualChartType?: ConsumptionDistributionChartType,
    numberUnits?: ChartNumberUnits
  ) =>
    processChartData(
      tokenUsage(),
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE,
      numberUnits,
      dualChartType
    )

  test('draws one common chart with an amount block and a token block', () => {
    const { chart, spec } = dual()
    const blocks: Array<{ id: string; values: Array<Record<string, number>> }> =
      spec.data
    const amountTimes = [
      ...new Set(
        (chart.spec_line.data[0].values as Array<{ Time: string }>).map(
          (row) => row.Time
        )
      ),
    ]

    expect(spec.type).toBe('common')
    expect(blocks.map((block) => block.id)).toEqual([
      'consumptionAmountData',
      'consumptionTokenData',
    ])
    expect(blocks[0].values.map((row) => row.Time)).toEqual(amountTimes)
    expect(blocks[0].values.map((row) => row.Amount)).toEqual([
      600_000, 1_200_000, 1_800_000, 2_400_000, 3_000_000, 3_600_000, 4_200_000,
      4_800_000,
    ])
    expect(blocks[1].values.map((row) => row.Tokens)).toEqual(
      Array.from({ length: 8 }, () => 6_000_000)
    )
    // Two subjects only: no per-model rows and no model legend to filter.
    expect(JSON.stringify(blocks)).not.toContain('"Model"')
    expect(spec.legends).toEqual({ visible: false })
  })

  test('overlays the two subject areas with palette colours, not model colours', () => {
    const { spec } = dual()
    const series: DualSeries[] = spec.series

    expect(series).toHaveLength(2)
    expect(series.map((entry) => entry.type)).toEqual(['area', 'area'])
    expect(series.map((entry) => entry.dataId)).toEqual([
      'consumptionAmountData',
      'consumptionTokenData',
    ])
    expect(series.map((entry) => entry.yField)).toEqual(['Amount', 'Tokens'])
    expect(series.map((entry) => entry.stack)).toEqual([false, false])

    for (const [index, entry] of series.entries()) {
      expect(entry.xField).toBe('Time')
      // `seriesField` is what would turn this into an ordinal model domain.
      expect(entry.seriesField).toBeUndefined()
      expect(entry.area?.style.fillOpacity).toBe(0.08)
      expect(entry.area?.style.curveType).toBe('monotone')
      expect(entry.area?.style.fill).toBe(INJECTED_PALETTE[index])
      expect(entry.line?.style.stroke).toBe(INJECTED_PALETTE[index])
    }
    // The subject colours are the first two palette slots, not `modelColor`.
    expect(spec.color).toEqual(INJECTED_PALETTE.slice(0, 2))
  })

  test('binds a money axis to the amount series and a count axis to the tokens', () => {
    const { spec } = dual()
    const axes: Array<{
      orient: string
      type?: string
      seriesId?: string[]
      grid?: { visible: boolean }
      label?: { formatMethod?: (value: number) => string }
    }> = spec.axes
    const left = axes.find((axis) => axis.orient === 'left')
    const right = axes.find((axis) => axis.orient === 'right')
    const bottom = axes.find((axis) => axis.orient === 'bottom')

    expect(left?.seriesId).toEqual(['consumption-amount'])
    // $9.60 is the range top, so the axis keeps three digits instead of cents.
    expect(left?.label?.formatMethod?.(2_500_000)).toBe('$5.000')
    expect(right?.seriesId).toEqual(['consumption-tokens'])
    // The right axis reuses the left grid, so the plot keeps one grid.
    expect(right?.grid).toEqual({ visible: false })
    expect(right?.label?.formatMethod?.(1_234_567)).toBe('1,234,567')
    expect(bottom?.type).toBe('band')
  })

  test('keeps cent-level axis labels distinct on a small-range money axis', () => {
    const tiny = processChartData(
      [
        {
          model_name: 'model-a',
          quota: 2_000,
          count: 1,
          token_used: 10_000,
          created_at: 1_700_000_000,
        },
        {
          model_name: 'model-a',
          quota: 3_000,
          count: 1,
          token_used: 10_000,
          created_at: 1_700_003_600,
        },
      ],
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )
    const axes = tiny.spec_consumption_dual.axes as Array<{
      orient: string
      label?: { formatMethod?: (value: number) => string }
    }>
    const left = axes.find((axis) => axis.orient === 'left')

    // Range top is $0.006, so labels need four digits to stay distinguishable.
    expect(left?.label?.formatMethod?.(1_000)).toBe('$0.0020')
    expect(left?.label?.formatMethod?.(2_000)).toBe('$0.0040')
  })

  test('formats the token axis of the dual spec with the page unit system', () => {
    const chart = processChartData(
      tokenUsage(),
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE,
      NUMBER_UNITS_EN
    )

    expect(
      axisFormatMethod(chart.spec_consumption_dual, 'right')?.(1_234_567)
    ).toBe('1.23M')
    const tokenTooltip: DualSeries = chart.spec_consumption_dual.series[1]
    expect(
      tokenTooltip.tooltip?.mark?.content[0].value({ Tokens: 1_234_567 })
    ).toBe('1.23M')
    const amountTooltip: DualSeries = chart.spec_consumption_dual.series[0]
    expect(
      amountTooltip.tooltip?.mark?.content[0].value({ Amount: 2_500_000 })
    ).toBe('$5.0000')
  })

  test('keeps the dual shape in the empty/loading branch', () => {
    const empty = processChartData(
      [],
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE
    )
    const spec = empty.spec_consumption_dual
    const series: DualSeries[] = spec.series
    const axes: Array<{ orient: string }> = spec.axes

    expect(spec.type).toBe('common')
    expect(
      spec.data.map((block: { values: unknown[] }) => block.values)
    ).toEqual([[], []])
    expect(series).toHaveLength(2)
    expect(series.map((entry) => entry.stack)).toEqual([false, false])
    expect(spec.color).toEqual(INJECTED_PALETTE.slice(0, 2))
    expect(axes.map((axis) => axis.orient).sort()).toEqual([
      'bottom',
      'left',
      'right',
    ])
    expect(spec.legends).toEqual({ visible: false })
  })

  test('draws both subjects as overlaying areas when the area shape is chosen', () => {
    for (const chart of [dualChart(), dualChart('area')]) {
      const series: DualSeries[] = chart.spec_consumption_dual.series

      expect(series.map((entry) => entry.type)).toEqual(['area', 'area'])
      expect(series.map((entry) => entry.id)).toEqual([
        'consumption-amount',
        'consumption-tokens',
      ])
      expect(series.map((entry) => entry.stack)).toEqual([false, false])
      for (const entry of series) {
        expect(entry.bar).toBeUndefined()
        expect(entry.barGapInGroup).toBeUndefined()
        expect(entry.area?.style.fillOpacity).toBe(0.08)
      }
    }
  })

  test('draws both subjects as side-by-side bars when the bar shape is chosen', () => {
    const spec = dualChart('bar').spec_consumption_dual
    const series: DualSeries[] = spec.series

    // Same paint order as the areas: amount first, then tokens.
    expect(series.map((entry) => [entry.id, entry.type])).toEqual([
      ['consumption-amount', 'bar'],
      ['consumption-tokens', 'bar'],
    ])
    for (const [index, entry] of series.entries()) {
      expect(entry.dataId).toBe(
        index === 0 ? 'consumptionAmountData' : 'consumptionTokenData'
      )
      expect(entry.yField).toBe(index === 0 ? 'Amount' : 'Tokens')
      // The subject field is what makes VChart split one time band into two
      // adjacent bar slots; without it both series would paint in the same
      // centre and one bar would hide the other.
      expect(entry.xField).toEqual(['Time', 'Subject'])
      // Two bars are never stacked, and each keeps its own palette colour.
      expect(entry.stack).toBe(false)
      expect(entry.bar?.style?.fill).toBe(INJECTED_PALETTE[index])
      expect(entry.bar?.style?.fillOpacity).toBe(1)
      // The two subjects sit side by side, so the bars are solid and carry the
      // same rounded top as the card's stacked bars (chart-marks 6px radius).
      expect(entry.bar?.style?.cornerRadius).toEqual([6, 6, 0, 0])
      expect(entry.bar?.state?.hover?.stroke).toMatch(/^rgba\(/)
      expect(entry.barMaxWidth).toBe(18)
      expect(entry.barMinWidth).toBe(4)
      expect(entry.barGapInGroup).toBe(2)
      expect(entry.area).toBeUndefined()
      expect(entry.line).toBeUndefined()
    }
    // The subject colours stay the first two palette slots.
    expect(spec.color).toEqual(INJECTED_PALETTE.slice(0, 2))
  })

  test('splits each time bucket by subject for the grouped bars', () => {
    const spec = dualChart('bar').spec_consumption_dual
    const blocks = spec.data as Array<{
      id: string
      values: Array<Record<string, unknown>>
    }>

    expect(blocks.map((block) => block.id)).toEqual([
      'consumptionAmountData',
      'consumptionTokenData',
    ])
    expect(blocks[0].values.map((row) => row.Subject)).toEqual(
      Array.from({ length: 8 }, () => 'Amount')
    )
    expect(blocks[1].values.map((row) => row.Subject)).toEqual(
      Array.from({ length: 8 }, () => 'Tokens')
    )
    // Grouping is by subject, never by the model dimension.
    expect(JSON.stringify(blocks)).not.toContain('"Model"')
  })

  test('keeps both axes and the subject colours whatever the shape is', () => {
    for (const dualChartType of ['area', 'bar'] as const) {
      const spec = dualChart(dualChartType).spec_consumption_dual
      const axes: Array<{
        orient: string
        type?: string
        seriesId?: string[]
        grid?: { visible: boolean }
        label?: { formatMethod?: (value: number) => string }
      }> = spec.axes
      const left = axes.find((axis) => axis.orient === 'left')
      const right = axes.find((axis) => axis.orient === 'right')
      const bottom = axes.find((axis) => axis.orient === 'bottom')

      expect(spec.type).toBe('common')
      expect(left?.seriesId).toEqual(['consumption-amount'])
      expect(left?.label?.formatMethod?.(2_500_000)).toBe('$5.000')
      expect(right?.seriesId).toEqual(['consumption-tokens'])
      expect(right?.grid).toEqual({ visible: false })
      expect(right?.label?.formatMethod?.(1_234_567)).toBe('1,234,567')
      expect(bottom?.type).toBe('band')
      // The two subject colours do not move with the shape.
      expect(spec.color).toEqual(INJECTED_PALETTE.slice(0, 2))
      expect(spec.legends).toEqual({ visible: false })
    }
  })

  test('keeps one fill opacity per shape for both subjects', () => {
    for (const dualChartType of ['area', 'bar'] as const) {
      const series: DualSeries[] =
        dualChart(dualChartType).spec_consumption_dual.series

      expect(series).toHaveLength(2)
      for (const entry of series) {
        expect(entry.type).toBe(dualChartType)
        if (dualChartType === 'bar') {
          // Fully opaque: the two subjects are side by side, not overlaid.
          expect(entry.bar?.style?.fillOpacity).toBe(1)
          expect(entry.bar?.style?.cornerRadius).toEqual([6, 6, 0, 0])
          expect(entry.area).toBeUndefined()
        } else {
          // Overlays read as layers, never as blocks.
          expect(entry.area?.style.fillOpacity).toBe(0.08)
          expect(entry.bar).toBeUndefined()
        }
      }
    }
  })

  test('keeps the chosen bar shape in the empty/loading branch', () => {
    const empty = processChartData(
      [],
      'hour',
      undefined,
      undefined,
      INJECTED_PALETTE,
      undefined,
      'bar'
    )
    const series: DualSeries[] = empty.spec_consumption_dual.series

    expect(series.map((entry) => [entry.id, entry.type])).toEqual([
      ['consumption-amount', 'bar'],
      ['consumption-tokens', 'bar'],
    ])
    expect(series.map((entry) => entry.bar?.style?.fillOpacity)).toEqual([1, 1])
    // The empty branch carries the same rounded bars, so the first data frame
    // does not swap the mark style.
    for (const entry of series) {
      expect(entry.bar?.style?.cornerRadius).toEqual([6, 6, 0, 0])
    }
    expect(empty.spec_consumption_dual.color).toEqual(
      INJECTED_PALETTE.slice(0, 2)
    )
  })

  test('labels the dual dimension tooltip with the bucket time and one row per subject', () => {
    const translate = (key: string) => `t:${key}`
    const bucket = {
      Time: '11-23 - 11-29',
      Amount: 2_500_000,
      Tokens: 1_234_567,
    }
    const withUnits = processChartData(
      tokenUsage(),
      'hour',
      translate,
      undefined,
      INJECTED_PALETTE,
      NUMBER_UNITS_EN
    )
    const unitsOff = processChartData(
      tokenUsage(),
      'hour',
      translate,
      undefined,
      INJECTED_PALETTE,
      NUMBER_UNITS_OFF
    )
    // VChart concatenates the series' dimension lines into one tooltip, so the
    // amount series contributes the Amount row and the token series the Tokens
    // row — hovering either curve lists the bucket's two values.
    const dimensionRows = (chart: ReturnType<typeof processChartData>) => {
      const series: DualSeries[] = chart.spec_consumption_dual.series
      return series.flatMap((entry) => entry.tooltip?.dimension?.content ?? [])
    }

    const rows = dimensionRows(withUnits)
    // Keys come from the i18n catalogue, not from the repeated bucket label.
    expect(rows.map((row) => row.key())).toEqual(['t:Amount', 't:Tokens'])
    expect(rows[0].value(bucket)).toBe('$5.0000')
    expect(rows[1].value(bucket)).toBe('1.23M')
    expect(dimensionRows(unitsOff).map((row) => row.value(bucket))).toEqual([
      '$5.0000',
      '1,234,567',
    ])

    for (const entry of withUnits.spec_consumption_dual
      .series as DualSeries[]) {
      expect(entry.tooltip?.dimension?.title?.value(bucket)).toBe(
        '11-23 - 11-29'
      )
    }
    // The mark tooltip keeps its single-subject key.
    const [amount, tokens] = withUnits.spec_consumption_dual
      .series as DualSeries[]
    expect(amount.tooltip?.mark?.content[0].key()).toBe('t:Amount')
    expect(tokens.tooltip?.mark?.content[0].key()).toBe('t:Tokens')
  })
})

describe('consumption distribution pill options', () => {
  test('keeps one bar/area list for the single and the dual subject', () => {
    // The shape pills are the original bar/area switch, shown in every subject:
    // they are not replaced by a per-subject shape list.
    expect(
      CONSUMPTION_DISTRIBUTION_CHART_OPTIONS.map((option) => option.value)
    ).toEqual(['bar', 'area'])
    expect(
      CONSUMPTION_DISTRIBUTION_CHART_OPTIONS.map((option) => option.labelKey)
    ).toEqual(['Bar Chart', 'Area Chart'])

    // The two subject pills are the multi-select surface; the stored metric
    // keeps the derived third state, so both lists stay consistent.
    expect(
      CONSUMPTION_DISTRIBUTION_SUBJECT_OPTIONS.map((option) => option.value)
    ).toEqual(['quota', 'tokens'])
    expect(
      CONSUMPTION_DISTRIBUTION_SUBJECT_OPTIONS.map((option) => option.labelKey)
    ).toEqual(['Amount', 'Tokens'])
    expect(
      CONSUMPTION_DISTRIBUTION_METRIC_OPTIONS.map((option) => option.value)
    ).toEqual(['quota', 'tokens', 'both'])
  })
})
