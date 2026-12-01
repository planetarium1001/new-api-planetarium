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
import { useMemo } from 'react'

import {
  useChartLegendSelection,
  type ChartLegendItem,
} from '@/components/chart-legend'
import type { VChartSpec } from '@/features/dashboard/types'

import {
  chartLegendItems,
  chartSeriesNames,
  filterChartSpec,
} from './chart-series'

/** Everything a dashboard chart card needs to render its legend and its marks. */
export interface DashboardChartLegend {
  /** Legend entries (series name + the colour the spec paints). */
  items: ChartLegendItem[]
  /** Visible series names — feed to `ChartLegend`. */
  selected: string[]
  /** True while every series is drawn. */
  isAllSelected: boolean
  /** Apply one legend click. */
  toggle: (name: string) => void
  /** The spec restricted to the visible series; `undefined` while there is none. */
  spec: VChartSpec | undefined
}

/**
 * Bind the shared legend state machine to one chart spec.
 *
 * The dashboard draws four families of charts (model quota, model analytics,
 * user ranking, user trend) and every one of them needs the same three things:
 * the series list for the legend, the filtered spec for the canvas, and the
 * click handler that keeps the two in sync. Doing it here — instead of four
 * times in the components — keeps the "empty selection falls back to all
 * series" rule in exactly one place.
 *
 * `spec` is expected to be memoised by the caller: it comes from a `useMemo`
 * over the processed chart data, so the derived names/items/selection stay
 * referentially stable and the canvas is not rebuilt on unrelated renders.
 */
export function useDashboardChartLegend(
  spec: VChartSpec | undefined,
  field: string
): DashboardChartLegend {
  const names = useMemo(
    () => (spec ? chartSeriesNames(spec, field) : []),
    [spec, field]
  )
  const { selected, isAllSelected, toggle } = useChartLegendSelection(names)

  const items = useMemo(
    () => (spec ? chartLegendItems(spec, field) : []),
    [spec, field]
  )
  const visibleSpec = useMemo(
    () => (spec ? filterChartSpec(spec, field, selected) : undefined),
    [spec, field, selected]
  )

  return { items, selected, isAllSelected, toggle, spec: visibleSpec }
}
