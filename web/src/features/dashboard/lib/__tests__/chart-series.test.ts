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
 * The dashboard legend helpers (U07 / ac-5).
 *
 * Every chart card draws the shared `ChartLegend` and feeds it a spec-derived
 * series list; the canvas then receives the same spec with the hidden series
 * dropped. These tests pin the three rules that make that safe: series names
 * follow the data order, legend dots reuse the spec's own colour mapping, and
 * filtering never mutates the input nor empties a chart.
 */
import { describe, expect, test } from 'vitest'

import { CHART_PALETTE_FALLBACK } from '@/lib/colors'

import {
  chartLegendItems,
  chartSeriesNames,
  filterChartSpec,
} from '../chart-series'

const MODEL_FIELD = 'Model'

function modelSpec(values: unknown[], color?: Record<string, unknown>) {
  return {
    type: 'area',
    data: [{ id: 'areaData', values }],
    xField: 'Time',
    yField: 'Usage',
    seriesField: 'Model',
    ...(color ? { color } : {}),
  }
}

describe('chartSeriesNames', () => {
  test('lists each series once, in the order the data declares them', () => {
    const spec = modelSpec([
      { Model: 'model-c', value: 3 },
      { Model: 'model-a', value: 2 },
      { Model: 'model-c', value: 1 },
    ])

    expect(chartSeriesNames(spec, MODEL_FIELD)).toEqual(['model-c', 'model-a'])
  })

  test('skips rows without a series name instead of inventing one', () => {
    const spec = modelSpec([
      { Model: 'model-a' },
      { value: 2 },
      { Model: '' },
      { Model: null },
    ])

    expect(chartSeriesNames(spec, MODEL_FIELD)).toEqual(['model-a'])
  })

  test('returns nothing for a spec without data blocks or values', () => {
    expect(chartSeriesNames({ type: 'pie' }, MODEL_FIELD)).toEqual([])
    expect(
      chartSeriesNames({ data: [{ id: 'x', values: [] }] }, 'User')
    ).toEqual([])
  })
})

describe('chartLegendItems', () => {
  test('takes each dot colour from the ordinal scale of the spec', () => {
    const spec = modelSpec([{ Model: 'model-c' }, { Model: 'model-a' }], {
      type: 'ordinal',
      domain: ['model-a', 'model-b', 'model-c'],
      range: ['#c00001', '#c00002', '#c00003'],
    })

    // The domain decides both the colour and the order: the legend reads in
    // palette order and keeps it when a chart re-sorts its rows.
    expect(chartLegendItems(spec, MODEL_FIELD)).toEqual([
      { name: 'model-a', color: '#c00001' },
      { name: 'model-c', color: '#c00003' },
    ])
  })

  test('reads the explicit colour map the user charts emit, in ranking order', () => {
    const spec = modelSpec([{ User: 'bob' }, { User: 'alice' }], {
      type: 'ordinal',
      specified: { bob: '#b00001', alice: '#b00002' },
    })

    // No domain, so the data order (the ranking the reader sees) is kept.
    expect(chartLegendItems(spec, 'User')).toEqual([
      { name: 'bob', color: '#b00001' },
      { name: 'alice', color: '#b00002' },
    ])
  })

  test('falls back to the data position when the scale has no domain', () => {
    const spec = modelSpec([{ Model: 'first' }, { Model: 'second' }], {
      type: 'ordinal',
      range: ['#d00001', '#d00002'],
    })

    expect(chartLegendItems(spec, MODEL_FIELD)).toEqual([
      { name: 'first', color: '#d00001' },
      { name: 'second', color: '#d00002' },
    ])
  })

  test('falls back to the flavor palette when the spec declares no colour', () => {
    const spec = modelSpec([{ Model: 'model-a' }, { Model: 'model-b' }])

    expect(chartLegendItems(spec, MODEL_FIELD)).toEqual([
      { name: 'model-a', color: CHART_PALETTE_FALLBACK[0] },
      { name: 'model-b', color: CHART_PALETTE_FALLBACK[1] },
    ])
  })

  test('cycles the scale for a series that is outside its domain', () => {
    const spec = modelSpec([{ Model: 'model-a' }, { Model: 'model-b' }], {
      type: 'ordinal',
      domain: ['model-a'],
      range: ['#e00001', '#e00002'],
    })

    // The domain does not cover every series, so the data order is kept.
    expect(chartLegendItems(spec, MODEL_FIELD)).toEqual([
      { name: 'model-a', color: '#e00001' },
      // Slot 1 of the scale: the ordinal scale would have given it that colour.
      { name: 'model-b', color: '#e00002' },
    ])
  })
})

describe('filterChartSpec', () => {
  const values = [
    { Model: 'model-c', value: 3 },
    { Model: 'model-a', value: 2 },
    { Model: 'model-c', value: 1 },
  ]

  test('drops the hidden series and keeps the data order', () => {
    const spec = modelSpec(values)
    const filtered = filterChartSpec(spec, MODEL_FIELD, ['model-a'])

    expect(filtered.data[0].values).toEqual([{ Model: 'model-a', value: 2 }])
  })

  test('keeps rows that carry no series name', () => {
    const spec = modelSpec([{ value: 1 }, { Model: 'model-a', value: 2 }])
    const filtered = filterChartSpec(spec, MODEL_FIELD, ['model-a'])

    expect(filtered.data[0].values).toEqual([
      { value: 1 },
      { Model: 'model-a', value: 2 },
    ])
  })

  test('returns the same spec object when nothing would be filtered out', () => {
    const spec = modelSpec(values)

    expect(filterChartSpec(spec, MODEL_FIELD, [])).toBe(spec)
    expect(filterChartSpec(spec, MODEL_FIELD, ['model-a', 'model-c'])).toBe(
      spec
    )
    // A selection the data does not know about is a no-op, not an empty chart.
    expect(filterChartSpec(spec, MODEL_FIELD, ['model-z'])).toBe(spec)
  })

  test('never mutates the spec it was given', () => {
    const spec = modelSpec(values)
    const snapshot = structuredClone(spec)

    filterChartSpec(spec, MODEL_FIELD, ['model-c'])

    expect(spec).toEqual(snapshot)
  })

  test('filters every data block of a multi-block spec', () => {
    const spec = {
      data: [
        { id: 'a', values: [{ Model: 'model-a' }, { Model: 'model-b' }] },
        { id: 'b', values: [{ Model: 'model-b' }] },
      ],
    }
    const filtered = filterChartSpec(spec, MODEL_FIELD, ['model-a'])
    const blocks: Array<{ id: string; values: unknown[] }> = filtered.data

    expect(blocks.map((block) => block.id)).toEqual(['a', 'b'])
    expect(blocks[0].values).toEqual([{ Model: 'model-a' }])
    // The second block would end up empty, so it is left untouched.
    expect(blocks[1].values).toEqual([{ Model: 'model-b' }])
  })

  test('leaves a spec without a usable data array untouched', () => {
    const spec = { type: 'pie' }

    expect(filterChartSpec(spec, MODEL_FIELD, ['model-a'])).toBe(spec)
  })
})

describe('dual consumption spec', () => {
  /**
   * The shape `spec_consumption_dual` builds: two subject blocks keyed by
   * `Amount` / `Tokens` and two area series, with no `Model` column at all.
   */
  const dualSpec = {
    type: 'common',
    data: [
      {
        id: 'consumptionAmountData',
        values: [{ Time: '12-31 20:00', Amount: 600_000 }],
      },
      {
        id: 'consumptionTokenData',
        values: [{ Time: '12-31 20:00', Tokens: 6_000_000 }],
      },
    ],
    series: [
      {
        type: 'area',
        id: 'consumption-amount',
        dataId: 'consumptionAmountData',
      },
      {
        type: 'area',
        id: 'consumption-tokens',
        dataId: 'consumptionTokenData',
      },
    ],
  }

  test('offers no model series, so the card cannot render a model legend', () => {
    expect(chartSeriesNames(dualSpec, MODEL_FIELD)).toEqual([])
    expect(chartLegendItems(dualSpec, MODEL_FIELD)).toEqual([])
  })

  test('is left untouched by a stale model selection', () => {
    // Filtering on `Model` would empty both subject blocks; keeping the spec
    // as-is is what makes "both" mode independent of the legend state.
    expect(filterChartSpec(dualSpec, MODEL_FIELD, ['model-a'])).toBe(dualSpec)
  })
})
