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
import { MAX_CHART_TREND_POINTS } from '@/features/dashboard/constants'
import type {
  ChartNumberUnits,
  ConsumptionDistributionChartType,
  QuotaDataItem,
  ProcessedChartData,
  ProcessedUserChartData,
  VChartSpec,
} from '@/features/dashboard/types'
import { getChartPalette } from '@/lib/colors'
import { getCurrencyDisplay } from '@/lib/currency'
import { formatQuantity, type QuantityUnitSystem } from '@/lib/quantity-units'
import { chartPieCornerRadiusPx } from '@/lib/theme-radius'
import { formatChartTime, type TimeGranularity } from '@/lib/time'

import {
  DASHBOARD_CHART_LINE_WIDTH,
  DASHBOARD_STACK_TOP_RADIUS,
  buildDashboardPointSpec,
  buildStackCornerRadius,
  type StackSegmentFields,
} from './chart-marks'
import { resolveChartSurfaceStroke } from './chart-tokens'

/** Fields of the stacked model-quota bar in `spec_line`. */
const MODEL_STACK_FIELDS: StackSegmentFields = {
  bucket: 'Time',
  series: 'Model',
  value: 'Usage',
}

/** Fields of the stacked model-token bar in `spec_line_tokens`. */
const MODEL_TOKEN_STACK_FIELDS: StackSegmentFields = {
  bucket: 'Time',
  series: 'Model',
  value: 'Tokens',
}

/** Area fills are translucent: overlays must read as layers, not as blocks. */
const AREA_FILL_OPACITY = 0.08

/**
 * The dual-subject bars are fully opaque: the two subjects sit side by side in
 * their own slots (the `Subject` dimension), so nothing overlaps underneath and
 * there is no reason to let the card face show through. Solid fills also match
 * the card's other bar marks (PRD ac-12, 2026-12-04 revision).
 */
const DUAL_BAR_FILL_OPACITY = 1

/**
 * Top-corner rounding of the dual bars, in the VRender order
 * (top-left, top-right, bottom-right, bottom-left).
 *
 * A grouped bar is a single mark per subject, not a stack segment, so the two
 * top corners are the whole bar's top and the bottom stays square on the axis —
 * the same silhouette as the stacked model bars, whose visible top segment uses
 * `DASHBOARD_STACK_TOP_RADIUS` through `buildStackCornerRadius`.
 */
const DUAL_BAR_TOP_CORNERS = [
  DASHBOARD_STACK_TOP_RADIUS,
  DASHBOARD_STACK_TOP_RADIUS,
  0,
  0,
] as const

/**
 * Geometry of the two side-by-side subject bars (PRD ac-12): both series share
 * one time band and split it through the `Subject` dimension, so each bar stays
 * a thin column with a small gap between the pair.
 */
const DUAL_BAR_MAX_WIDTH = 18
const DUAL_BAR_MIN_WIDTH = 4
const DUAL_BAR_GAP_IN_GROUP = 2

/** The dual consumption chart plots exactly two subjects: amount and tokens. */
export const CONSUMPTION_DUAL_SERIES_COUNT = 2

type TFunction = (key: string) => string
type TooltipLineItem = {
  key: string
  value: string | number
  datum?: Record<string, unknown>
  hasShape?: boolean
  shapeType?: string
  shapeFill?: string
  shapeStroke?: string
  shapeSize?: number
}

/** How one dimension tooltip reads and totals its rows. */
interface DimensionTooltipOptions {
  collapseOverflow?: boolean
  /** Formatter of the per-row values and of the total (default: currency). */
  formatValue?: (value: number) => string
  /** Datum field holding the exact raw row value (default `rawQuota`). */
  rawField?: string
  /**
   * Datum field holding the full bucket total. `null` sums the raw row values
   * instead: the token rows carry no precomputed bucket total.
   */
  totalField?: string | null
}

/** Palette colours for an ordinal chart domain, cycled through `--chart-1…8`. */
export function getDashboardChartColors(
  domainLength: number,
  palette?: readonly string[]
): string[] {
  const colors = palette && palette.length > 0 ? palette : getChartPalette()
  if (colors.length === 0) return []
  return Array.from(
    { length: Math.max(domainLength, 0) },
    (_, index) => colors[index % colors.length]
  )
}

/**
 * Palette to draw with: the active flavor's `--chart-1…8`.
 *
 * Chart libraries cannot read CSS tokens, so the caller that owns a theme
 * subscription (`useChartPalette`) passes the resolved colours in; the token
 * read here is the fallback for callers without one (tests, first paint).
 */
function resolveChartPalette(palette?: readonly string[]): string[] {
  return palette && palette.length > 0 ? [...palette] : getChartPalette()
}

function renderQuotaCompat(rawQuota: number, digits = 4): string {
  const { config, meta } = getCurrencyDisplay()
  if (meta.kind === 'tokens') return rawQuota.toLocaleString()
  const usd = rawQuota / config.quotaPerUnit
  const rate = 'exchangeRate' in meta ? meta.exchangeRate : 1
  const symbol = 'symbol' in meta ? meta.symbol : '$'
  const value = usd * rate
  const fixed = value.toFixed(digits)
  if (Number.parseFloat(fixed) === 0 && rawQuota > 0 && value > 0) {
    return symbol + Math.pow(10, -digits).toFixed(digits)
  }
  return symbol + fixed
}

/**
 * Fraction digits for a money axis.
 *
 * A fixed two digits collapses a small-range axis into repeated labels
 * (`$0.02 / $0.02 / $0.01`), so the axis keeps roughly three significant digits
 * for totals below ten and falls back to cents once the range is readable.
 */
function amountAxisDigits(maxRawQuota: number): number {
  const { config, meta } = getCurrencyDisplay()
  const rate = 'exchangeRate' in meta ? meta.exchangeRate : 1
  const displayed = (maxRawQuota / config.quotaPerUnit) * rate
  if (!Number.isFinite(displayed) || displayed <= 0) return 2
  if (displayed < 1) return 4
  if (displayed < 10) return 3
  return 2
}

/**
 * Process and aggregate chart data into the dashboard's chart specs.
 *
 * `palette` is the active flavor's `--chart-1…8` palette (`useChartPalette`);
 * leaving it out resolves the tokens here instead, which keeps the function
 * usable — and testable — without a React tree. Every series colour in every
 * spec comes from that palette, and every spec leaves VChart's built-in legend
 * hidden: the dashboard draws the shared `ChartLegend` and filters the data.
 *
 * `numberUnits` is the page's resolved quantity-unit setting
 * (`useNumberUnits('dashboard')`). It only formats counts and tokens — money is
 * always `renderQuotaCompat` — and leaving it out keeps the historical plain
 * grouped number, so the existing five-argument callers are unchanged.
 *
 * `dualChartType` is appended last so those callers and the
 * `chartRadius, palette` argument order stay untouched: it only shapes the
 * "both" spec, where `area` (the default) keeps two translucent overlays and
 * `bar` draws the two subjects as side-by-side thin bars.
 */
export function processChartData(
  data: QuotaDataItem[],
  timeGranularity: TimeGranularity = 'day',
  t?: TFunction,
  chartCornerRadius?: number,
  palette?: readonly string[],
  numberUnits?: ChartNumberUnits,
  dualChartType: ConsumptionDistributionChartType = 'area'
): ProcessedChartData {
  const tt: TFunction = t ?? ((x) => x)
  const otherLabel = tt('Other')
  const chartPalette = resolveChartPalette(palette)
  // Translucent card-face ring for hover/selected outlines (was opaque black).
  const emphasisStroke = resolveChartSurfaceStroke()

  const quantitySystem: QuantityUnitSystem = numberUnits?.enabled
    ? numberUnits.system
    : 'off'

  /**
   * Format a count or a token total in the page's unit system.
   *
   * Without an injected `numberUnits` the historical grouped integer stays, so
   * every existing five-argument caller renders exactly as before.
   */
  const formatCount = (value: number) =>
    numberUnits
      ? formatQuantity(value, {
          locale: numberUnits.locale,
          system: quantitySystem,
        })
      : Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value)
  const formatQuotaValue = (value: number) => renderQuotaCompat(value, 4)
  const formatQuotaTotal = (value: number) => renderQuotaCompat(value, 2)

  const MAX_TOOLTIP_MODELS = 15
  const isOtherTooltipKey = (key: string) =>
    key === 'Other' || key === otherLabel

  const makeTooltipDimensionUpdateContent = (
    options?: DimensionTooltipOptions
  ) => {
    const collapseOverflow = options?.collapseOverflow ?? true
    const formatValue = options?.formatValue ?? formatQuotaValue
    const rawField = options?.rawField ?? 'rawQuota'
    const totalField =
      options?.totalField === undefined ? 'TimeSum' : options.totalField

    return (array: TooltipLineItem[]) => {
      const modelItems = array.filter((item) => !isOtherTooltipKey(item.key))
      const otherItems = array.filter((item) => isOtherTooltipKey(item.key))
      modelItems.sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))
      array = [...modelItems, ...otherItems]

      let sum = 0
      for (let i = 0; i < array.length; i++) {
        const v = Number(array[i].value) || 0
        const datum = array[i].datum as Record<string, unknown> | undefined
        if (totalField === null) {
          // No precomputed bucket total on the row: sum the exact raw values.
          sum += Number(datum?.[rawField]) || 0
        } else if (datum?.[totalField] !== undefined) {
          sum = Number(datum[totalField]) || sum
        }
        array[i].value = formatValue(v)
      }

      if (collapseOverflow && array.length > MAX_TOOLTIP_MODELS) {
        const visible = modelItems.slice(0, MAX_TOOLTIP_MODELS)
        const otherSum = [
          ...modelItems.slice(MAX_TOOLTIP_MODELS),
          ...otherItems,
        ].reduce((sum, item) => {
          const raw = item.datum
            ? Number((item.datum as Record<string, unknown>)?.[rawField]) || 0
            : 0
          return sum + raw
        }, 0)
        array = [
          ...visible,
          {
            key: otherLabel,
            value: formatValue(otherSum),
            hasShape: true,
            shapeType: 'square',
            shapeFill: otherTooltipColor,
            shapeStroke: otherTooltipColor,
            shapeSize: 8,
          },
        ]
      }

      array.unshift({
        key: tt('Total:'),
        value: formatValue(sum),
      })
      return array
    }
  }

  // The dual consumption chart colours two subjects, not a model domain: the
  // amount area takes palette slot 1, the token area slot 2. It is the only
  // spec without `color: modelColor` (PRD ac-12).
  const dualSeriesColors = getDashboardChartColors(
    CONSUMPTION_DUAL_SERIES_COUNT,
    chartPalette
  )

  /**
   * One subject of the dual chart: a translucent area, or one of the two
   * side-by-side bars, following the card's always-visible shape pills.
   *
   * Both shapes share the axis binding (`id` → `axes[].seriesId`), the data
   * block, the field and the palette colour, so switching the shape moves no
   * axis, no scale and no legend.
   *
   * The bars are grouped by the extra `Subject` dimension instead of the model
   * dimension: both series live in the same time band, VChart splits that band
   * into two adjacent bar slots (`barGapInGroup`) and positions the amount bar
   * left of the token bar. Without it the two series would paint on top of each
   * other in the band centre.
   *
   * The tooltip has two shapes. `mark` keeps the single-subject key the card
   * shows when a curve's mark is hovered. `dimension` feeds the shared bucket
   * tooltip: VChart concatenates the series' dimension lines, so the amount
   * series contributes the "Amount" row and the token series the "Tokens" row.
   * Before this, neither series declared a dimension key, so VChart fell back to
   * the dimension field and both rows repeated the bucket label (`11-23 – 11-29`).
   */
  const buildConsumptionDualSeries = (options: {
    id: string
    dataId: string
    yField: 'Amount' | 'Tokens'
    color: string
    label: string
    formatValue: (value: number) => string
    chartType: ConsumptionDistributionChartType
  }): VChartSpec => {
    const valueOf = (datum: Record<string, unknown>) =>
      Number(datum?.[options.yField]) || 0
    const series: VChartSpec = {
      type: options.chartType,
      id: options.id,
      dataId: options.dataId,
      // The bars split the shared time band by subject; the areas overlay the
      // band itself.
      xField: options.chartType === 'bar' ? ['Time', 'Subject'] : 'Time',
      yField: options.yField,
      // Overlay / grouped, never stack: the two subjects differ by 3–4 orders
      // of magnitude, so a stack would flatten one of them against the axis.
      stack: false,
      tooltip: {
        mark: {
          content: [
            {
              key: () => options.label,
              value: (datum: Record<string, unknown>) =>
                options.formatValue(valueOf(datum)),
            },
          ],
        },
        dimension: {
          // The bucket the pointer is in, as the bottom band labels it; VChart
          // would derive the same from the dimension field, stated here so the
          // title stays the bucket and not one of the two rows.
          title: {
            value: (datum: Record<string, unknown>) => datum?.Time,
          },
          content: [
            {
              key: () => options.label,
              value: (datum: Record<string, unknown>) =>
                options.formatValue(valueOf(datum)),
            },
          ],
        },
      },
    }

    if (options.chartType === 'bar') {
      // Two thin bars per time bucket, a small gap apart, each in its subject
      // colour: solid, with the card's 6px rounded top. No stack, so the whole
      // bar takes the corners instead of a per-segment stack callback.
      series.barMaxWidth = DUAL_BAR_MAX_WIDTH
      series.barMinWidth = DUAL_BAR_MIN_WIDTH
      series.barGapInGroup = DUAL_BAR_GAP_IN_GROUP
      series.bar = {
        style: {
          fill: options.color,
          fillOpacity: DUAL_BAR_FILL_OPACITY,
          cornerRadius: [...DUAL_BAR_TOP_CORNERS],
        },
        state: { hover: { stroke: emphasisStroke, lineWidth: 1 } },
      }
      return series
    }

    series.area = {
      style: {
        fill: options.color,
        fillOpacity: AREA_FILL_OPACITY,
        curveType: 'monotone',
      },
    }
    series.line = {
      style: {
        stroke: options.color,
        lineWidth: DASHBOARD_CHART_LINE_WIDTH,
        curveType: 'monotone',
      },
    }
    series.point = buildDashboardPointSpec(false)
    return series
  }

  /**
   * The `common` spec of the "both" subject: amount on the left axis, token on
   * the right axis, one shared time band.
   *
   * Each axis is bound to its series through `seriesId` (VChart's supported
   * dual-axis shape), and the right axis hides its grid so the plot keeps one
   * grid. `legends` stays hidden like every other spec: the card explains the
   * two subjects itself, because a model legend would empty these total blocks.
   *
   * `chartType` is the card's shape switch: `area` keeps both subjects as
   * translucent overlays, `bar` draws them side by side. The two series stay in
   * one paint order (amount, tokens) whichever shape is chosen.
   */
  const buildConsumptionDualSpec = (
    amountValues: Array<{ Time: string; Amount: number; Subject: 'Amount' }>,
    tokenValues: Array<{ Time: string; Tokens: number; Subject: 'Tokens' }>,
    chartType: ConsumptionDistributionChartType = 'area'
  ): VChartSpec => {
    const amountAxisMax = amountValues.reduce(
      (max, row) => Math.max(max, Number(row.Amount) || 0),
      0
    )

    const amountSeries = buildConsumptionDualSeries({
      id: 'consumption-amount',
      dataId: 'consumptionAmountData',
      yField: 'Amount',
      color: dualSeriesColors[0],
      label: tt('Amount'),
      formatValue: formatQuotaValue,
      chartType,
    })
    const tokenSeries = buildConsumptionDualSeries({
      id: 'consumption-tokens',
      dataId: 'consumptionTokenData',
      yField: 'Tokens',
      color: dualSeriesColors[1],
      label: tt('Tokens'),
      formatValue: formatCount,
      chartType,
    })

    return {
      type: 'common',
      data: [
        { id: 'consumptionAmountData', values: amountValues },
        { id: 'consumptionTokenData', values: tokenValues },
      ],
      series: [amountSeries, tokenSeries],
      color: dualSeriesColors,
      axes: [
        {
          orient: 'left',
          type: 'linear',
          seriesId: ['consumption-amount'],
          label: {
            formatMethod: (value: number) =>
              renderQuotaCompat(value, amountAxisDigits(amountAxisMax)),
          },
          grid: { visible: true },
        },
        {
          orient: 'right',
          type: 'linear',
          seriesId: ['consumption-tokens'],
          label: { formatMethod: (value: number) => formatCount(value) },
          grid: { visible: false },
        },
        { orient: 'bottom', type: 'band' },
      ],
      legends: { visible: false },
      background: { fill: 'transparent' },
      animation: true,
    }
  }

  if (!data || data.length === 0) {
    // Same palette and the same "legend lives outside the canvas" contract as
    // the populated specs, so switching between loading and data never swaps
    // the chart's colour scheme.
    const emptyColor = {
      type: 'ordinal',
      domain: [],
      range: getDashboardChartColors(chartPalette.length, chartPalette),
    }
    return {
      spec_pie: {
        type: 'pie',
        data: [{ id: 'id0', values: [] }],
        outerRadius: 0.8,
        innerRadius: 0.5,
        padAngle: 0.6,
        valueField: 'value',
        categoryField: 'Model',
        title: {
          visible: true,
          text: tt('Call Count Distribution'),
          subtext: tt('No data available'),
        },
        legends: { visible: false },
        label: { visible: false },
        color: emptyColor,
        tooltip: {
          mark: {
            content: [],
          },
        },
      },
      spec_line: {
        type: 'bar',
        data: [{ id: 'barData', values: [] }],
        xField: 'Time',
        yField: 'Usage',
        seriesField: 'Model',
        stack: true,
        legends: { visible: false },
        color: emptyColor,
      },
      spec_area: {
        type: 'area',
        data: [{ id: 'areaData', values: [] }],
        xField: 'Time',
        yField: 'Usage',
        seriesField: 'Model',
        // Overlay in every branch: the loading/empty chart must not flip the
        // area subject to a stack before the first data frame arrives.
        stack: false,
        legends: { visible: false },
        color: emptyColor,
        area: {
          style: {
            fillOpacity: AREA_FILL_OPACITY,
            curveType: 'monotone',
          },
        },
        line: {
          style: {
            lineWidth: DASHBOARD_CHART_LINE_WIDTH,
            curveType: 'monotone',
          },
        },
        point: buildDashboardPointSpec(false),
      },
      spec_line_tokens: {
        type: 'bar',
        data: [{ id: 'barTokensData', values: [] }],
        xField: 'Time',
        yField: 'Tokens',
        seriesField: 'Model',
        stack: true,
        legends: { visible: false },
        color: emptyColor,
      },
      spec_area_tokens: {
        type: 'area',
        data: [{ id: 'areaTokensData', values: [] }],
        xField: 'Time',
        yField: 'Tokens',
        seriesField: 'Model',
        stack: false,
        legends: { visible: false },
        color: emptyColor,
        area: {
          style: {
            fillOpacity: AREA_FILL_OPACITY,
            curveType: 'monotone',
          },
        },
        line: {
          style: {
            lineWidth: DASHBOARD_CHART_LINE_WIDTH,
            curveType: 'monotone',
          },
        },
        point: buildDashboardPointSpec(false),
      },
      spec_consumption_dual: buildConsumptionDualSpec([], [], dualChartType),
      spec_model_line: {
        type: 'area',
        data: [{ id: 'lineData', values: [] }],
        xField: 'Time',
        yField: 'Count',
        seriesField: 'Model',
        stack: false,
        legends: { visible: false },
        color: emptyColor,
        point: buildDashboardPointSpec(false),
        title: {
          visible: true,
          text: tt('Call Trend'),
        },
      },
      spec_rank_bar: {
        type: 'bar',
        data: [{ id: 'rankData', values: [] }],
        xField: 'Model',
        yField: 'Count',
        seriesField: 'Model',
        legends: { visible: false },
        color: emptyColor,
        title: {
          visible: true,
          text: tt('Call Count Ranking'),
        },
      },
      totalQuotaDisplay: formatQuotaTotal(0),
      totalCountDisplay: formatCount(0),
      totalTokensDisplay: formatCount(0),
    }
  }

  const { config } = getCurrencyDisplay()
  const quotaPerUnit = config.quotaPerUnit

  // Aggregate all metrics by time and model
  const timeModelMap = new Map<
    string,
    Map<string, { quota: number; count: number; tokens: number }>
  >()
  const modelTotalsMap = new Map<
    string,
    { quota: number; count: number; tokens: number }
  >()
  const timeTimestamps = new Map<string, number>()

  data.forEach((item) => {
    const timestamp = Number(item.created_at)
    const timeKey = formatChartTime(timestamp, timeGranularity)
    timeTimestamps.set(
      timeKey,
      Math.min(timeTimestamps.get(timeKey) ?? timestamp, timestamp)
    )
    const model = item.model_name || 'Unknown'
    const quota = Number(item.quota) || 0
    const count = Number(item.count) || 0
    const tokens = Number(item.token_used) || 0

    // Aggregate by time and model
    let modelMap = timeModelMap.get(timeKey)
    if (!modelMap) {
      modelMap = new Map()
      timeModelMap.set(timeKey, modelMap)
    }
    const existing = modelMap.get(model) || { quota: 0, count: 0, tokens: 0 }
    modelMap.set(model, {
      quota: existing.quota + quota,
      count: existing.count + count,
      tokens: existing.tokens + tokens,
    })

    // Calculate totals
    const totalExisting = modelTotalsMap.get(model) || {
      quota: 0,
      count: 0,
      tokens: 0,
    }
    modelTotalsMap.set(model, {
      quota: totalExisting.quota + quota,
      count: totalExisting.count + count,
      tokens: totalExisting.tokens + tokens,
    })
  })

  const allModels = [...modelTotalsMap.keys()]
  const sortedTimes = [...timeTimestamps]
    .sort((a, b) => a[1] - b[1])
    .map(([time]) => time)
  const sortedModels = [...allModels].sort()
  const modelColorDomain = [...new Set([...sortedModels, otherLabel])]
  const modelColorRange = getDashboardChartColors(
    modelColorDomain.length,
    chartPalette
  )
  const otherColor = modelColorRange[modelColorDomain.indexOf(otherLabel)]
  const otherTooltipColor = otherColor ?? chartPalette[0]
  const modelColor = {
    type: 'ordinal',
    domain: modelColorDomain,
    range: modelColorRange,
  }

  // Pad time points if too few (default 7 points).
  //
  // Padding must never replace the real buckets: the totals rendered next to
  // the chart count every row, so a synthetic window that dropped older real
  // buckets made the chart describe a sub-window while the cards described the
  // whole selection. Real buckets are therefore always kept; only a dataset
  // narrower than the window is padded, and the padding goes *before* its
  // earliest bucket so the real buckets stay chronologically last.
  const MAX_TREND_POINTS = MAX_CHART_TREND_POINTS
  const fillTimePoints = (times: string[]) => {
    if (times.length >= MAX_TREND_POINTS) return times
    let intervalSec = 3600
    if (timeGranularity === 'week') {
      intervalSec = 604800
    } else if (timeGranularity === 'day') {
      intervalSec = 86400
    }
    let firstTimestamp = Number.POSITIVE_INFINITY
    let lastTimestamp = Number.NEGATIVE_INFINITY
    data.forEach((item) => {
      const timestamp = Number(item.created_at) || 0
      if (timestamp < firstTimestamp) firstTimestamp = timestamp
      if (timestamp > lastTimestamp) lastTimestamp = timestamp
    })
    // The data already spans the window (sparse hours): show its real range
    // instead of a seven-bucket window that would hide the earlier buckets.
    const spannedBuckets =
      Math.floor((lastTimestamp - firstTimestamp) / intervalSec) + 1
    if (spannedBuckets >= MAX_TREND_POINTS) return times
    const missingPoints = MAX_TREND_POINTS - times.length
    const paddedPrefix = Array.from({ length: missingPoints }, (_, index) =>
      formatChartTime(
        firstTimestamp - (missingPoints - index) * intervalSec,
        timeGranularity
      )
    )
    return [...paddedPrefix, ...times]
  }
  const chartTimes = fillTimePoints(sortedTimes)

  const totalTimes = [...modelTotalsMap.values()].reduce(
    (sum, x) => sum + (Number(x.count) || 0),
    0
  )
  const totalQuotaRaw = [...modelTotalsMap.values()].reduce(
    (sum, x) => sum + (Number(x.quota) || 0),
    0
  )

  // Pie chart (model call count proportion)
  const pieValues = [...modelTotalsMap.entries()]
    .map(([model, stats]) => ({
      // `Model` is the series field of every model chart, so the legend
      // selection survives switching between the pie and the trend tabs.
      Model: model,
      value: Number(stats.count) || 0,
    }))
    .sort((a, b) => b.value - a.value)

  // Stacked bar: model quota distribution (quota -> USD) and the token subject
  // shares these rows, so the amount and the Token charts always describe the
  // same buckets and the same model order.
  const lineValues: Array<{
    Time: string
    Model: string
    rawQuota: number
    Usage: number
    Tokens: number
    TimeSum: number
  }> = []

  chartTimes.forEach((time) => {
    let timeData = sortedModels.map((model) => {
      const stats = timeModelMap.get(time)?.get(model)
      const rawQuota = Number(stats?.quota) || 0
      const usd = rawQuota ? rawQuota / quotaPerUnit : 0
      // Match legacy frontend getQuotaWithUnit(..., 4)
      const usage = usd ? Number(usd.toFixed(4)) : 0
      return {
        Time: time,
        Model: model,
        rawQuota,
        Usage: usage,
        Tokens: Number(stats?.tokens) || 0,
        TimeSum: 0,
      }
    })

    const timeSum = timeData.reduce((sum, item) => sum + item.rawQuota, 0)
    timeData.sort((a, b) => b.rawQuota - a.rawQuota)
    timeData = timeData.map((item) => ({ ...item, TimeSum: timeSum }))
    lineValues.push(...timeData)
  })

  // Area chart: top models by quota + "Other" bucket (too many series = unreadable)
  const MAX_AREA_MODELS = 15
  const rankedQuotaModels = [...modelTotalsMap.entries()]
    .map(([model, stats]) => ({
      Model: model,
      Quota: Number(stats.quota) || 0,
    }))
    .sort((a, b) => b.Quota - a.Quota)
  const topAreaModels = new Set(
    rankedQuotaModels.slice(0, MAX_AREA_MODELS).map((m) => m.Model)
  )

  const areaValues: typeof lineValues = []
  chartTimes.forEach((time) => {
    const buckets = new Map<
      string,
      { rawQuota: number; usage: number; tokens: number }
    >()
    const modelMap = timeModelMap.get(time)
    let timeSum = 0
    sortedModels.forEach((model) => {
      const stats = modelMap?.get(model)
      const rawQuota = Number(stats?.quota) || 0
      const usd = rawQuota ? rawQuota / quotaPerUnit : 0
      const usage = usd ? Number(usd.toFixed(4)) : 0
      const tokens = Number(stats?.tokens) || 0
      timeSum += rawQuota
      const key = topAreaModels.has(model) ? model : otherLabel
      const prev = buckets.get(key) || { rawQuota: 0, usage: 0, tokens: 0 }
      buckets.set(key, {
        rawQuota: prev.rawQuota + rawQuota,
        usage: Number((prev.usage + usage).toFixed(4)),
        tokens: prev.tokens + tokens,
      })
    })
    for (const [model, vals] of buckets) {
      areaValues.push({
        Time: time,
        Model: model,
        rawQuota: vals.rawQuota,
        Usage: vals.usage,
        Tokens: vals.tokens,
        TimeSum: timeSum,
      })
    }
  })

  // Dual subject chart: one amount row and one token row per time bucket. The
  // model breakdown stays out of "both" mode — 12 models × 2 subjects would be
  // 24 series on two axes.
  const totalsByTime = new Map<string, { amount: number; tokens: number }>()
  lineValues.forEach((row) => {
    const prev = totalsByTime.get(row.Time) || { amount: 0, tokens: 0 }
    totalsByTime.set(row.Time, {
      amount: prev.amount + row.rawQuota,
      tokens: prev.tokens + row.Tokens,
    })
  })
  // The `Subject` column is what lets the bar shape split one time band into
  // the amount bar and the token bar; the area shape simply ignores it.
  const dualAmountValues = chartTimes.map((time) => ({
    Time: time,
    Amount: totalsByTime.get(time)?.amount ?? 0,
    Subject: 'Amount' as const,
  }))
  const dualTokenValues = chartTimes.map((time) => ({
    Time: time,
    Tokens: totalsByTime.get(time)?.tokens ?? 0,
    Subject: 'Tokens' as const,
  }))
  // Also sum every row, not only the painted buckets: the token total must use
  // the same full-selection source as `totalQuotaRaw` and `totalTimes`, so the
  // two headline numbers of the dual chart stay comparable.
  const totalTokensRaw = [...modelTotalsMap.values()].reduce(
    (sum, stats) => sum + (Number(stats.tokens) || 0),
    0
  )

  // Line chart: model call trend (top models + "Other" bucket)
  const MAX_TREND_MODELS = 20
  const rankedTrendModels = [...modelTotalsMap.entries()]
    .map(([model, stats]) => ({
      Model: model,
      Count: Number(stats.count) || 0,
    }))
    .sort((a, b) => b.Count - a.Count)
  const topTrendModels = rankedTrendModels
    .slice(0, MAX_TREND_MODELS)
    .map((item) => item.Model)
  const otherTrendModels = rankedTrendModels
    .slice(MAX_TREND_MODELS)
    .map((item) => item.Model)

  const modelLineValues: Array<{
    Time: string
    Model: string
    Count: number
  }> = []
  chartTimes.forEach((time) => {
    const timeData = topTrendModels.map((model) => {
      const stats = timeModelMap.get(time)?.get(model)
      return {
        Time: time,
        Model: model,
        Count: Number(stats?.count) || 0,
      }
    })
    if (otherTrendModels.length > 0) {
      const otherCount = otherTrendModels.reduce((sum, model) => {
        const stats = timeModelMap.get(time)?.get(model)
        return sum + (Number(stats?.count) || 0)
      }, 0)
      timeData.push({
        Time: time,
        Model: otherLabel,
        Count: otherCount,
      })
    }
    modelLineValues.push(...timeData)
  })

  // Rank bar: model call count ranking (top 20 + "Other" bucket)
  const MAX_RANK_MODELS = 20
  const allRankValues = [...modelTotalsMap.entries()]
    .map(([model, stats]) => ({
      Model: model,
      Count: Number(stats.count) || 0,
    }))
    .sort((a, b) => b.Count - a.Count)

  let rankValues: typeof allRankValues
  if (allRankValues.length > MAX_RANK_MODELS) {
    const topModels = allRankValues.slice(0, MAX_RANK_MODELS)
    const otherCount = allRankValues
      .slice(MAX_RANK_MODELS)
      .reduce((sum, item) => sum + item.Count, 0)
    rankValues = [...topModels, { Model: otherLabel, Count: otherCount }]
  } else {
    rankValues = allRankValues
  }

  return {
    spec_pie: {
      type: 'pie',
      data: [{ id: 'id0', values: pieValues }],
      outerRadius: 0.8,
      innerRadius: 0.5,
      padAngle: 0.6,
      valueField: 'value',
      categoryField: 'Model',
      pie: {
        // The arc mark only takes a scalar corner radius. Halve the measured
        // `--radius-md` and clamp it to 2–6px: at `padAngle: 0.6` a larger
        // corner makes the sectors bite into their gap, and the 6px fallback
        // keeps the first frame identical to the settled default theme.
        style: {
          cornerRadius: chartPieCornerRadiusPx(chartCornerRadius),
        },
        // A translucent card-face ring separates the sector from its
        // neighbours in every flavor; it used to be opaque black.
        state: {
          hover: { outerRadius: 0.85, stroke: emphasisStroke, lineWidth: 1 },
          selected: { outerRadius: 0.85, stroke: emphasisStroke, lineWidth: 1 },
        },
      },
      title: {
        visible: true,
        text: tt('Call Count Distribution'),
      },
      // Legend is drawn by the shared `ChartLegend` above the canvas.
      legends: { visible: false },
      label: { visible: true },
      color: modelColor,
      tooltip: {
        mark: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                formatCount(Number(datum?.value) || 0),
            },
          ],
        },
      },
      background: { fill: 'transparent' },
      animation: true,
    },
    spec_line: {
      type: 'bar',
      data: [{ id: 'barData', values: lineValues }],
      xField: 'Time',
      yField: 'Usage',
      seriesField: 'Model',
      stack: true,
      legends: { visible: false },
      color: modelColor,
      bar: {
        // VChart stacks a bucket's rows in datum order, so the last positive
        // row of each `Time` is the visible top segment. Only that segment gets
        // [top-left, top-right] corners; rounding every segment turned the
        // stacks into detached capsules, and `stackCornerRadius` would round
        // the whole silhouette and lift the bottom corners off the axis.
        //
        // The callback resolves the top from the rows VChart is painting, not
        // from a set frozen here: the legend hides series after this spec is
        // built (`filterChartSpec`), and a stale set left the new top segment
        // square (0.0.7 regression).
        style: {
          cornerRadius: buildStackCornerRadius(
            lineValues,
            MODEL_STACK_FIELDS,
            DASHBOARD_STACK_TOP_RADIUS
          ),
        },
        state: {
          hover: { stroke: emphasisStroke, lineWidth: 1 },
        },
      },
      tooltip: {
        mark: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                formatQuotaValue(Number(datum?.rawQuota) || 0),
            },
          ],
        },
        dimension: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                Number(datum?.rawQuota) || 0,
            },
          ],
          updateContent: makeTooltipDimensionUpdateContent(),
        },
      },
      background: { fill: 'transparent' },
      animation: true,
    },
    spec_area: {
      type: 'area',
      data: [{ id: 'areaData', values: areaValues }],
      xField: 'Time',
      yField: 'Usage',
      seriesField: 'Model',
      stack: false,
      legends: { visible: false },
      color: modelColor,
      tooltip: {
        mark: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                formatQuotaValue(Number(datum?.rawQuota) || 0),
            },
          ],
        },
        dimension: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                Number(datum?.rawQuota) || 0,
            },
          ],
          updateContent: makeTooltipDimensionUpdateContent({
            collapseOverflow: false,
          }),
        },
      },
      area: {
        style: {
          fillOpacity: AREA_FILL_OPACITY,
          curveType: 'monotone',
        },
      },
      line: {
        style: {
          lineWidth: DASHBOARD_CHART_LINE_WIDTH,
          curveType: 'monotone',
        },
      },
      point: buildDashboardPointSpec(false),
      background: { fill: 'transparent' },
      animation: true,
    },
    spec_line_tokens: {
      type: 'bar',
      data: [{ id: 'barTokensData', values: lineValues }],
      xField: 'Time',
      yField: 'Tokens',
      seriesField: 'Model',
      stack: true,
      legends: { visible: false },
      color: modelColor,
      bar: {
        // Same corner rule as the amount bar: only the visible top segment of a
        // bucket is rounded, resolved from the rows VChart is painting.
        style: {
          cornerRadius: buildStackCornerRadius(
            lineValues,
            MODEL_TOKEN_STACK_FIELDS,
            DASHBOARD_STACK_TOP_RADIUS
          ),
        },
        state: {
          hover: { stroke: emphasisStroke, lineWidth: 1 },
        },
      },
      axes: [
        { orient: 'bottom', type: 'band' },
        {
          orient: 'left',
          type: 'linear',
          label: { formatMethod: (value: number) => formatCount(value) },
        },
      ],
      tooltip: {
        mark: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                formatCount(Number(datum?.Tokens) || 0),
            },
          ],
        },
        dimension: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                Number(datum?.Tokens) || 0,
            },
          ],
          updateContent: makeTooltipDimensionUpdateContent({
            formatValue: formatCount,
            rawField: 'Tokens',
            totalField: null,
          }),
        },
      },
      background: { fill: 'transparent' },
      animation: true,
    },
    spec_area_tokens: {
      type: 'area',
      data: [{ id: 'areaTokensData', values: areaValues }],
      xField: 'Time',
      yField: 'Tokens',
      seriesField: 'Model',
      stack: false,
      legends: { visible: false },
      color: modelColor,
      axes: [
        { orient: 'bottom', type: 'band' },
        {
          orient: 'left',
          type: 'linear',
          label: { formatMethod: (value: number) => formatCount(value) },
        },
      ],
      tooltip: {
        mark: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                formatCount(Number(datum?.Tokens) || 0),
            },
          ],
        },
        dimension: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                Number(datum?.Tokens) || 0,
            },
          ],
          updateContent: makeTooltipDimensionUpdateContent({
            collapseOverflow: false,
            formatValue: formatCount,
            rawField: 'Tokens',
            totalField: null,
          }),
        },
      },
      area: {
        style: {
          fillOpacity: AREA_FILL_OPACITY,
          curveType: 'monotone',
        },
      },
      line: {
        style: {
          lineWidth: DASHBOARD_CHART_LINE_WIDTH,
          curveType: 'monotone',
        },
      },
      point: buildDashboardPointSpec(false),
      background: { fill: 'transparent' },
      animation: true,
    },
    spec_consumption_dual: buildConsumptionDualSpec(
      dualAmountValues,
      dualTokenValues,
      dualChartType
    ),
    spec_model_line: {
      type: 'area',
      data: [{ id: 'lineData', values: modelLineValues }],
      xField: 'Time',
      yField: 'Count',
      seriesField: 'Model',
      stack: false,
      legends: { visible: false },
      color: modelColor,
      title: {
        visible: true,
        text: tt('Call Trend'),
      },
      tooltip: {
        mark: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                formatCount(Number(datum?.Count) || 0),
            },
          ],
        },
        dimension: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                Number(datum?.Count) || 0,
            },
          ],
          updateContent: (
            array: Array<{
              key: string
              value: string | number
            }>
          ) => {
            const modelItems = array.filter(
              (item) => !isOtherTooltipKey(item.key)
            )
            const otherItems = array.filter((item) =>
              isOtherTooltipKey(item.key)
            )
            modelItems.sort(
              (a, b) => (Number(b.value) || 0) - (Number(a.value) || 0)
            )
            array = [...modelItems, ...otherItems]

            let sum = 0
            for (let i = 0; i < array.length; i++) {
              const v = Number(array[i].value) || 0
              sum += v
              array[i].value = formatCount(v)
            }
            array.unshift({
              key: tt('Total:'),
              value: formatCount(sum),
            })
            return array
          },
        },
      },
      area: {
        style: {
          fillOpacity: AREA_FILL_OPACITY,
          curveType: 'monotone',
        },
      },
      line: {
        style: {
          lineWidth: DASHBOARD_CHART_LINE_WIDTH,
          curveType: 'monotone',
        },
      },
      point: buildDashboardPointSpec(false),
      background: { fill: 'transparent' },
      animation: true,
    },
    spec_rank_bar: {
      type: 'bar',
      data: [{ id: 'rankData', values: rankValues }],
      xField: 'Model',
      yField: 'Count',
      seriesField: 'Model',
      legends: { visible: false },
      color: modelColor,
      title: {
        visible: true,
        text: tt('Call Count Ranking'),
      },
      bar: {
        state: {
          hover: { stroke: emphasisStroke, lineWidth: 1 },
        },
      },
      tooltip: {
        mark: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.Model,
              value: (datum: Record<string, unknown>) =>
                formatCount(Number(datum?.Count) || 0),
            },
          ],
        },
      },
      background: { fill: 'transparent' },
      animation: true,
    },
    totalQuotaDisplay: formatQuotaTotal(totalQuotaRaw),
    totalCountDisplay: formatCount(totalTimes),
    totalTokensDisplay: formatCount(totalTokensRaw),
  }
}

/**
 * Process the per-user quota data into the dashboard's user chart specs.
 *
 * `palette` carries the active flavor's `--chart-1…8` (see `processChartData`);
 * the ranking and the trend share one name→colour map, so a user keeps the same
 * colour in both charts and the legend dot matches the marks.
 */
export function processUserChartData(
  data: QuotaDataItem[],
  timeGranularity: TimeGranularity = 'day',
  t?: TFunction,
  limit = 10,
  palette?: readonly string[]
): ProcessedUserChartData {
  const tt: TFunction = t ?? ((x) => x)
  const chartPalette = resolveChartPalette(palette)
  const emphasisStroke = resolveChartSurfaceStroke()
  const { config } = getCurrencyDisplay()
  const quotaPerUnit = config.quotaPerUnit

  const formatVal = (raw: number) => renderQuotaCompat(raw, 2)
  const emptyColors = getDashboardChartColors(limit, chartPalette)

  const emptyResult: ProcessedUserChartData = {
    spec_user_rank: {
      type: 'bar',
      data: [{ id: 'userRankData', values: [] }],
      xField: 'rawQuota',
      yField: 'User',
      seriesField: 'User',
      direction: 'horizontal',
      title: {
        visible: true,
        text: tt('User Consumption Ranking'),
        subtext: tt('No data available'),
      },
      legends: { visible: false },
      color: { type: 'ordinal', domain: [], range: emptyColors },
      background: { fill: 'transparent' },
    },
    spec_user_trend: {
      type: 'area',
      data: [{ id: 'userTrendData', values: [] }],
      xField: 'Time',
      yField: 'rawQuota',
      seriesField: 'User',
      title: {
        visible: true,
        text: tt('User Consumption Trend'),
        subtext: tt('No data available'),
      },
      legends: { visible: false },
      color: { type: 'ordinal', domain: [], range: emptyColors },
      point: buildDashboardPointSpec(false),
      background: { fill: 'transparent' },
    },
  }

  if (!data || data.length === 0) return emptyResult

  const userQuotaTotal = new Map<string, number>()
  data.forEach((item) => {
    const username = item.username || 'unknown'
    const prev = userQuotaTotal.get(username) || 0
    userQuotaTotal.set(username, prev + (Number(item.quota) || 0))
  })

  const sorted = [...userQuotaTotal.entries()].sort((a, b) => b[1] - a[1])
  const topUsers = sorted.slice(0, limit).map(([u]) => u)
  const topUserSet = new Set(topUsers)
  const totalQuota = sorted.slice(0, limit).reduce((s, [, q]) => s + q, 0)

  const rankValues = sorted.slice(0, limit).map(([username, quota]) => ({
    User: username,
    rawQuota: quota,
    Usage: Number((quota / quotaPerUnit).toFixed(4)),
  }))

  const userColors = getDashboardChartColors(topUsers.length, chartPalette)
  const userColorMap = topUsers.reduce<Record<string, string>>(
    (acc, user, i) => {
      acc[user] = userColors[i]
      return acc
    },
    {}
  )

  const timeUserMap = new Map<string, Map<string, number>>()
  const timeTimestamps = new Map<string, number>()

  data.forEach((item) => {
    const ts = Number(item.created_at)
    const timeKey = formatChartTime(ts, timeGranularity)
    timeTimestamps.set(timeKey, Math.min(timeTimestamps.get(timeKey) ?? ts, ts))
    const user = item.username || 'unknown'
    if (!topUserSet.has(user)) return
    let map = timeUserMap.get(timeKey)
    if (!map) {
      map = new Map()
      timeUserMap.set(timeKey, map)
    }
    map.set(user, (map.get(user) || 0) + (Number(item.quota) || 0))
  })

  const sortedTimePoints = [...timeTimestamps]
    .sort((a, b) => a[1] - b[1])
    .map(([time]) => time)
  const trendValues: Array<{
    Time: string
    User: string
    rawQuota: number
    Usage: number
  }> = []

  sortedTimePoints.forEach((time) => {
    topUsers.forEach((user) => {
      const q = timeUserMap.get(time)?.get(user) || 0
      trendValues.push({
        Time: time,
        User: user,
        rawQuota: q,
        Usage: Number((q / quotaPerUnit).toFixed(4)),
      })
    })
  })

  return {
    spec_user_rank: {
      type: 'bar',
      data: [{ id: 'userRankData', values: rankValues }],
      xField: 'rawQuota',
      yField: 'User',
      seriesField: 'User',
      direction: 'horizontal',
      title: {
        visible: true,
        text: tt('User Consumption Ranking'),
        subtext: `${tt('Total:')} ${formatVal(totalQuota)}`,
      },
      legends: { visible: false },
      bar: {
        state: { hover: { stroke: emphasisStroke, lineWidth: 1 } },
      },
      label: {
        visible: true,
        position: 'outside',
        formatMethod: (value: number) => formatVal(value),
        style: { fontSize: 11 },
      },
      axes: [
        { orient: 'left', type: 'band' },
        { orient: 'bottom', type: 'linear', visible: false },
      ],
      tooltip: {
        mark: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.User,
              value: (datum: Record<string, unknown>) =>
                formatVal(Number(datum?.rawQuota) || 0),
            },
          ],
          updateContent: (
            array: Array<{
              key: string
              value: string | number
              datum?: Record<string, unknown>
            }>
          ) => {
            for (let i = 0; i < array.length; i++) {
              const rawQuota = array[i].datum?.rawQuota
              const value =
                rawQuota === undefined ? array[i].value : Number(rawQuota)
              array[i].value = formatVal(Number(value) || 0)
            }
            return array
          },
        },
      },
      color: { specified: userColorMap },
      background: { fill: 'transparent' },
      animation: true,
    },
    spec_user_trend: {
      type: 'area',
      data: [{ id: 'userTrendData', values: trendValues }],
      xField: 'Time',
      yField: 'rawQuota',
      seriesField: 'User',
      stack: false,
      title: {
        visible: true,
        text: tt('User Consumption Trend'),
        subtext: `${tt('Total:')} ${formatVal(totalQuota)}`,
      },
      legends: { visible: false },
      axes: [
        { orient: 'bottom', type: 'band' },
        {
          orient: 'left',
          type: 'linear',
          label: {
            formatMethod: (value: number) => formatVal(value),
          },
        },
      ],
      tooltip: {
        mark: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.User,
              value: (datum: Record<string, unknown>) =>
                formatVal(Number(datum?.rawQuota) || 0),
            },
          ],
        },
        dimension: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum?.User,
              value: (datum: Record<string, unknown>) =>
                Number(datum?.rawQuota) || 0,
            },
          ],
          updateContent: (
            array: Array<{
              key: string
              value: string | number
            }>
          ) => {
            array.sort(
              (a, b) => (Number(b.value) || 0) - (Number(a.value) || 0)
            )
            let sum = 0
            for (let i = 0; i < array.length; i++) {
              const v = Number(array[i].value) || 0
              sum += v
              array[i].value = formatVal(v)
            }
            array.unshift({
              key: tt('Total:'),
              value: formatVal(sum),
            })
            return array
          },
        },
      },
      area: {
        style: {
          fillOpacity: 0.15,
          curveType: 'monotone',
        },
      },
      line: {
        style: {
          lineWidth: DASHBOARD_CHART_LINE_WIDTH,
          curveType: 'monotone',
        },
      },
      point: buildDashboardPointSpec(false),
      color: { specified: userColorMap },
      background: { fill: 'transparent' },
      animation: true,
    },
  }
}
