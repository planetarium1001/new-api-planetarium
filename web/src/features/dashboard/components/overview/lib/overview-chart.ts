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
 * VChart spec for the overview usage trend.
 *
 * Kept as a pure builder so the panel only owns the query state, the legend
 * selection and the layout. Colours come from the active flavor palette
 * (`useChartPalette`), never from hard-coded theme values, and the caller
 * supplies the value formatter so the axis follows the user's number/currency
 * formatting.
 *
 * The builder draws whatever series it is handed: the legend lives in the panel
 * as shared buttons, so the visible subset is filtered *before* the spec is
 * assembled and VChart's own legend stays off. That split is what makes the
 * "clicking the last visible series returns to showing everything" rule
 * expressible — VChart's built-in legend cannot cancel its last selection.
 */
import type { ISpec } from '@visactor/vchart'

import {
  DASHBOARD_CHART_LINE_WIDTH,
  buildDashboardPointSpec,
  buildStackCornerRadius,
  type StackSegmentFields,
} from '@/features/dashboard/lib/chart-marks'
import { chartBarCornerRadiusPx } from '@/lib/theme-radius'

import type { TrendChartType, TrendSeries } from './overview-data'

/** Series name → the colour its band, line and legend chip share. */
export type TrendSeriesColors = Readonly<Record<string, string>>

/** Fields of the stacked trend bar in the flattened datum rows. */
const TREND_STACK_FIELDS: StackSegmentFields = {
  bucket: 'Bucket',
  series: 'Series',
  value: 'Value',
}

export interface TrendChartInput {
  /** The series to draw — the legend's visible subset, in the data's order. */
  trend: TrendSeries
  /** One colour per `trend.series` entry; see {@link buildTrendSeriesColors}. */
  colors: TrendSeriesColors
  formatValue: (value: number) => string
  theme?: 'light' | 'dark'
  /** Area reading by default; the card-head switch picks the bar reading. */
  chartType?: TrendChartType
  /**
   * Raw resolved `--radius-md` in px (`useThemeRadiusPx`). The builder maps it
   * through `chartBarCornerRadiusPx` (halved, clamped to 3–8px, 6px fallback),
   * so the bar reading is already rounded on the first frame — before the theme
   * probe has measured the token — and never turns into capsules. `undefined`
   * is that first paint / jsdom case.
   */
  barRadius?: number
}

/** Flatten the bucket × series matrix into VChart datum rows. */
export function buildTrendChartValues(trend: TrendSeries) {
  return trend.series.flatMap((entry) =>
    entry.values.map((value, index) => ({
      Bucket: trend.buckets[index] ?? '',
      Series: entry.name,
      Value: value,
    }))
  )
}

/**
 * Assign the flavor palette to a chart's series.
 *
 * The palette is handed out by declaration order and cycles when a chart has
 * more series than the eight slots. Keying by name (instead of by position in
 * the filtered list) keeps a series on its own colour while the reader hides and
 * shows its neighbours from the legend, and lets the legend chips reuse the very
 * same mapping as the chart marks.
 *
 * `palette` is `useChartPalette()`, which always resolves the eight `--chart-N`
 * slots of the active flavor (with the static fallback list behind it), so the
 * map is complete for every series the chart draws.
 */
export function buildTrendSeriesColors(
  names: readonly string[],
  palette: readonly string[]
): TrendSeriesColors {
  const colors: Record<string, string> = {}
  names.forEach((name, index) => {
    colors[name] = palette[index % palette.length]
  })
  return colors
}

export function buildTrendChartSpec(input: TrendChartInput): ISpec {
  const chartType = input.chartType ?? 'area'
  const values = buildTrendChartValues(input.trend)
  const seriesNames = input.trend.series.map((entry) => entry.name)
  // The ordinal scale paints the series colour on the area band, the line and
  // the point alike, which is what keeps the shared legend chips truthful. The
  // previous spec baked `colors[0]` into a fixed gradient on `area.style.fill`,
  // so every band (and therefore every legend swatch) came out the same colour.
  const range = input.trend.series.map((entry) => input.colors[entry.name])

  // VChart's ISpec is a union of every chart type with very narrow callback
  // signatures; the shape below is a regular cartesian spec that both readings
  // share. The cast keeps the builder readable instead of re-declaring the
  // union member.
  const spec: Record<string, unknown> = {
    type: chartType,
    data: [{ id: 'overview-trend', values }],
    xField: 'Bucket',
    yField: 'Value',
    seriesField: 'Series',
    stack: true,
    color: {
      type: 'ordinal',
      domain: seriesNames,
      range,
    },
    axes: [
      {
        orient: 'left',
        label: {
          formatMethod: (value: string | string[]) =>
            input.formatValue(Number(value) || 0),
        },
        // reference console chart recipe (design §5): one horizontal dashed grid only,
        // no vertical lines, so the plot reads as a clean surface.
        grid: {
          visible: true,
          style: {
            lineDash: [3, 3],
            stroke:
              input.theme === 'dark'
                ? 'rgba(255,255,255,0.16)'
                : 'rgba(0,0,0,0.12)',
          },
        },
      },
      {
        orient: 'bottom',
        label: { visible: true },
        grid: { visible: false },
      },
    ],
    // The legend is the shared `ChartLegend` rendered by the panel; a second
    // legend inside the canvas would duplicate it and fight the selection.
    legends: { visible: false },
    tooltip: {
      mark: {
        content: [
          {
            key: (datum?: Record<string, unknown>) =>
              String(datum?.Series ?? ''),
            value: (datum?: Record<string, unknown>) =>
              input.formatValue(Number(datum?.Value) || 0),
          },
        ],
      },
    },
    background: 'transparent',
    animation: false,
    theme: input.theme,
    padding: { top: 8, right: 8, bottom: 0, left: 0 },
  }

  if (chartType === 'bar') {
    // Half of the measured `--radius-md`, clamped to 3–8px, with a 6px fallback
    // while the token is unmeasured: the first frame is already rounded, so the
    // bars do not jump from square to rounded when the theme probe resolves.
    const barRadius = chartBarCornerRadiusPx(input.barRadius)
    // VChart stacks a bucket's segments in datum order, so the last positive
    // row of every bucket is the visible top of that bar. Rounding each segment
    // on its own (all four corners) is what made the stacked bars look like
    // detached capsules; rounding only the top two corners of the top segment
    // keeps the stack reading as one bar that still meets the axis squarely.
    //
    // The shared builder resolves that top from the rows VChart is painting, so
    // this reading and the model cards follow the same rule even when a legend
    // hides rows after the spec exists. (This panel filters `trend.series`
    // before building, so the fallback rows and the painted rows agree here.)
    // VRender reads the array as [top-left, top-right, bottom-right, bottom-left]
    // and clamps each corner to min(width, height) / 2.
    spec.bar = {
      style: {
        cornerRadius: buildStackCornerRadius(
          values,
          TREND_STACK_FIELDS,
          barRadius
        ),
      },
    }
  } else {
    // Stacked bands keep the series colour with a light wash instead of the
    // opaque fill VChart defaults to, so the plot stays a surface rather than a
    // block of colour. The same `monotone` curve as the model/user analytics
    // cards keeps every dashboard area reading consistent.
    spec.area = {
      style: { fillOpacity: 0.3, curveType: 'monotone' },
    }
    // VChart's default point mark is an 8px symbol; pin the turning points to
    // the dashboard's 4px marker instead of inheriting that heavy default.
    spec.line = {
      style: {
        lineWidth: DASHBOARD_CHART_LINE_WIDTH,
        curveType: 'monotone',
      },
    }
    spec.point = buildDashboardPointSpec(true)
  }

  return spec as unknown as ISpec
}
