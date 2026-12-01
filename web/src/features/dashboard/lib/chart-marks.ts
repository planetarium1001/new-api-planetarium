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
 * Shared mark styling for the dashboard's cartesian charts.
 *
 * VChart's built-in point mark is an 8px symbol with a 1px contrast stroke
 * (see the `point` entry in its default theme). On the dashboard's short area
 * charts (h-56 / h-64) that renders a heavy dot at every bucket, so every
 * line/area spec pins the marker to 4px instead of relying on the default.
 * Hover and selected states repeat the same size so the marker never grows
 * under the pointer.
 *
 * The stacked-bar corner rule lives here too. VChart stacks a bucket's segments
 * in datum order, so only the last painted (positive) row of a bucket is the
 * visible top and carries the two top corners. That top is resolved from the
 * rows the chart is painting *at that moment* (VChart hands the mark data view
 * to every style callback), not from a set frozen when the spec was authored:
 * the dashboard legend filters the series after the spec exists, and a stale set
 * would leave the new top segment square (0.0.7 regression).
 */
const DASHBOARD_CHART_POINT_SIZE = 4

/** Explicit stroke width so the line never falls back to a heavier default. */
export const DASHBOARD_CHART_LINE_WIDTH = 2

/**
 * Corner radius of the visible top segment of a stacked bar, in px.
 *
 * The model analytics cards cannot measure the theme token inside their pure
 * spec builders, so their stacked bars use this fixed radius. It is the same
 * 6px the workbench trend chart resolves from the default `--radius-md`:
 * big enough to soften the bar, small enough that the short segments of the
 * dashboard's h-56 / h-64 charts still read as a single bar.
 */
export const DASHBOARD_STACK_TOP_RADIUS = 6

/** Corner radii in the VRender order: top-left, top-right, bottom-right, bottom-left. */
export type StackSegmentCorners = [number, number, number, number]

/** Field names that address one stacked segment inside a datum row. */
export interface StackSegmentFields {
  bucket: string
  series: string
  value: string
}

/** One datum row, as VChart passes it to a mark-style callback. */
type StackDatum = Record<string, unknown>

/**
 * Signature of the stacked bar's `bar.style.cornerRadius` callback.
 *
 * VChart calls a function-valued mark style attribute with
 * `(datum, attributeContext, { mark }, markDataView)`, so the callback can read
 * the rows the chart is painting from the last argument. The trailing
 * parameters are optional here: evaluating the callback with a datum only (a
 * caller or a test without the chart) falls back to the rows the spec was built
 * from.
 */
export type StackCornerRadiusFn = (
  datum: StackDatum,
  attributeContext?: unknown,
  params?: unknown,
  markDataView?: unknown
) => number | StackSegmentCorners

function readStackField(row: object, field: string): unknown {
  return (row as Record<string, unknown>)[field]
}

function isStackRow(row: unknown): row is object {
  return typeof row === 'object' && row !== null
}

/** The row array of a VChart mark data view (the 4th mark-style argument). */
function markDataViewRows(
  markDataView: unknown
): readonly unknown[] | undefined {
  if (!isStackRow(markDataView)) return undefined
  const latestData = (markDataView as { latestData?: unknown }).latestData
  return Array.isArray(latestData) ? latestData : undefined
}

/**
 * Key of one segment in the `bucket × series` matrix.
 *
 * The stacked-bar builders derive it for every row when they resolve the top
 * segments, and the mark callback derives it again for the datum it is painting,
 * so it lives here instead of being re-typed in both builders.
 */
export function stackSegmentKey(bucket: unknown, series: unknown): string {
  return `${String(bucket)}|${String(series)}`
}

/**
 * Keys of the segments that form the visible top of each stack group.
 *
 * VChart stacks a bucket's segments in datum order, so the last row of a bucket
 * that carries a positive value is the segment sitting on top. Both dashboard
 * data shapes satisfy that contract: the workbench trend is series-major and
 * the model cards are bucket-major, and in both the rows of a bucket keep their
 * declaration order.
 *
 * A zero-value row paints nothing, and a negative value stacks *below* the axis
 * (`negativeStart` in VChart's stack util), where it is not the visible top of
 * the positive stack: the bucket's top stays the last positive row, so a
 * negative row must not take the corners away from it. A bucket without a
 * positive value therefore stays square, including an all-negative one whose
 * segment meets the zero line with square corners by design.
 *
 * Returns `${bucket}|${series}` keys rather than a decorated datum so the
 * builders never touch the values they hand to VChart: the tooltips and the
 * existing `toEqual` suites keep seeing exactly the same rows.
 */
export function buildStackTopKeys(
  rows: readonly unknown[],
  fields: StackSegmentFields
): ReadonlySet<string> {
  const topKeyByBucket = new Map<string, string>()

  for (const row of rows) {
    if (!isStackRow(row)) continue
    const value = Number(readStackField(row, fields.value))
    if (!Number.isFinite(value) || value <= 0) continue

    const bucket = String(readStackField(row, fields.bucket) ?? '')
    const series = String(readStackField(row, fields.series) ?? '')
    topKeyByBucket.set(bucket, stackSegmentKey(bucket, series))
  }

  return new Set(topKeyByBucket.values())
}

/**
 * Corner radius for one stacked segment: `[r, r, 0, 0]` on the top segment,
 * square everywhere else.
 *
 * Rounding all four corners of every segment is what made the stacked bars look
 * like detached capsules (see the 0.0.7 trend-chart screenshot), and rounding
 * the whole stack silhouette (`stackCornerRadius`) would lift the bottom
 * corners off the axis. The array form rounds exactly the two top corners and
 * VRender clamps each value to `min(width, height) / 2` on its own.
 */
export function stackSegmentCornerRadius(
  isTop: boolean,
  radiusPx: number
): number | StackSegmentCorners {
  if (!isTop || radiusPx <= 0) return 0
  return [radiusPx, radiusPx, 0, 0]
}

/**
 * Build the per-datum `cornerRadius` callback of a stacked bar spec.
 *
 * The callback returns `[r, r, 0, 0]` for the visible top segment of a bucket
 * and `0` everywhere else. Which segment that is is resolved from the rows the
 * chart is painting: VChart passes the mark data view to every function-valued
 * style attribute, and after the dashboard legend hides a series that view holds
 * the filtered rows, so hiding the bucket's top series rounds the segment that
 * becomes the new top instead of leaving the whole stack square.
 *
 * `rows` is what the spec hands to VChart; its top keys are the fallback for the
 * frames before the chart has data (and for callers that evaluate the callback
 * without the data view). Both stacked-bar builders — the workbench trend and
 * the model analytics cards — go through this one function so the two paths
 * cannot drift apart again.
 *
 * Recomputed keys are cached per painted row array, so hovering and unrelated
 * re-renders never rescan the data once per segment.
 */
export function buildStackCornerRadius(
  rows: readonly unknown[],
  fields: StackSegmentFields,
  radiusPx: number
): StackCornerRadiusFn {
  const specTopKeys = buildStackTopKeys(rows, fields)
  const topKeysByPaintedRows = new WeakMap<
    readonly unknown[],
    ReadonlySet<string>
  >()

  const resolveTopKeys = (markDataView?: unknown): ReadonlySet<string> => {
    const paintedRows = markDataViewRows(markDataView)
    if (!paintedRows || paintedRows.length === 0) return specTopKeys

    const cached = topKeysByPaintedRows.get(paintedRows)
    if (cached) return cached

    const topKeys = buildStackTopKeys(paintedRows, fields)
    topKeysByPaintedRows.set(paintedRows, topKeys)
    return topKeys
  }

  return (datum, _attributeContext, _params, markDataView) =>
    stackSegmentCornerRadius(
      resolveTopKeys(markDataView).has(
        stackSegmentKey(
          readStackField(datum, fields.bucket),
          readStackField(datum, fields.series)
        )
      ),
      radiusPx
    )
}

interface DashboardPointSpec {
  visible: boolean
  style: { size: number; lineWidth: number }
  state: { hover: { size: number }; selected: { size: number } }
}

/**
 * Build the `point` block for a line/area spec.
 *
 * `visible` is passed through because the dense model/user analytics charts
 * keep their markers hidden; the explicit size still guards those charts in
 * case a future VChart default or state makes the marker appear.
 */
export function buildDashboardPointSpec(visible: boolean): DashboardPointSpec {
  return {
    visible,
    style: { size: DASHBOARD_CHART_POINT_SIZE, lineWidth: 0 },
    state: {
      hover: { size: DASHBOARD_CHART_POINT_SIZE },
      selected: { size: DASHBOARD_CHART_POINT_SIZE },
    },
  }
}
