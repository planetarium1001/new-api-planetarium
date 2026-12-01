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
import type { VChartSpec } from '@/features/dashboard/types'
import { getChartPalette } from '@/lib/colors'

/**
 * Datum field naming the series of every dashboard model chart.
 *
 * The stacked bar, area, call trend, ranking and the proportion pie all key
 * their series on the same field, so one legend selection stays valid when the
 * reader switches tabs.
 */
export const DASHBOARD_MODEL_SERIES_FIELD = 'Model'

/** Datum field naming the series of every dashboard user chart. */
export const DASHBOARD_USER_SERIES_FIELD = 'User'

/** One legend entry: the series name and the colour the spec paints it with. */
export interface ChartSeriesEntry {
  name: string
  color: string
}

/** How VChart maps a series name to a colour inside a spec. */
interface ChartColorScale {
  domain?: unknown[]
  range?: unknown[]
  specified?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Data blocks of a spec (`[{ id, values }]`), ignoring anything unusable. */
function specDataBlocks(spec: VChartSpec): Record<string, unknown>[] {
  const data: unknown = spec.data
  if (!Array.isArray(data)) return []
  return data.filter(isRecord)
}

/** Data rows of one block. Charts with several blocks are rare but supported. */
function blockValues(block: Record<string, unknown>): unknown[] {
  const values: unknown = block.values
  return Array.isArray(values) ? values : []
}

/** Series name a row belongs to; rows without a name belong to no series. */
function rowSeriesName(row: unknown, field: string): string | undefined {
  if (!isRecord(row)) return undefined
  const raw = row[field]
  if (raw === undefined || raw === null) return undefined
  const name = String(raw)
  return name === '' ? undefined : name
}

/**
 * Series names of a spec, in declaration order.
 *
 * The order is the data's own order (ranking order, "Other" bucket last), which
 * is what the reader sees in the chart, so the legend mirrors the chart instead
 * of imposing an alphabetical order.
 */
export function chartSeriesNames(spec: VChartSpec, field: string): string[] {
  const names = new Set<string>()
  for (const block of specDataBlocks(spec)) {
    for (const row of blockValues(block)) {
      const name = rowSeriesName(row, field)
      if (name !== undefined) names.add(name)
    }
  }
  return [...names]
}

/** The spec's colour mapping, whatever shape it declares. */
function chartColorScale(spec: VChartSpec): ChartColorScale | undefined {
  const color: unknown = spec.color
  return isRecord(color) ? color : undefined
}

function stringRange(scale: ChartColorScale): string[] {
  const range: unknown = scale.range
  if (!Array.isArray(range)) return []
  return range.filter((entry): entry is string => typeof entry === 'string')
}

/**
 * Colour the spec paints one series with.
 *
 * Covers the two mappings the dashboard emits: `specified` (an explicit
 * name→colour map, used by the user charts) and `domain`/`range` (an ordinal
 * scale, used by the model charts). A name outside the domain — a series added
 * by newer data while the spec is stale — falls back to its position in the
 * data, which is the same slot the ordinal scale would have given it.
 */
function seriesColor(
  scale: ChartColorScale | undefined,
  name: string,
  index: number
): string | undefined {
  if (!scale) return undefined

  if (isRecord(scale.specified)) {
    const specified = scale.specified[name]
    return typeof specified === 'string' ? specified : undefined
  }

  const range = stringRange(scale)
  if (range.length === 0) return undefined
  const domain = Array.isArray(scale.domain) ? scale.domain : []
  const domainIndex = domain.indexOf(name)
  const slot = domainIndex >= 0 ? domainIndex : index
  return range[slot % range.length]
}

/**
 * Legend entries of a spec: every series the chart draws, with its colour.
 *
 * The colour is read from the spec itself rather than recomputed, so a legend
 * dot can never drift from the mark it describes. The flavor palette is only a
 * safety net for a spec that declares no colour scale.
 *
 * When the spec declares an ordinal domain, the entries follow it instead of the
 * data: the domain is what assigns the colours, so the legend then reads in
 * palette order and keeps that order when a chart re-sorts its rows (a ranking
 * by count, a pie by share) or when the reader switches chart type. Specs
 * without a domain — the user charts' explicit colour map — keep the data order,
 * which is the ranking the reader is looking at.
 */
export function chartLegendItems(
  spec: VChartSpec,
  field: string
): ChartSeriesEntry[] {
  const names = chartSeriesNames(spec, field)
  if (names.length === 0) return []
  const scale = chartColorScale(spec)
  const palette = getChartPalette()
  const domain = scale && Array.isArray(scale.domain) ? scale.domain : []

  const slots = names.map((name, index) => ({
    name,
    index,
    slot: domain.indexOf(name),
  }))
  if (domain.length > 0 && slots.every((entry) => entry.slot >= 0)) {
    slots.sort((a, b) => a.slot - b.slot)
  }

  return slots.map((entry) => ({
    name: entry.name,
    color:
      seriesColor(scale, entry.name, entry.index) ??
      palette[entry.index % palette.length] ??
      '',
  }))
}

/**
 * Restrict a spec to the visible series of a legend selection.
 *
 * Pure and non-mutating: unchanged blocks keep their identity, and a spec that
 * would end up with no data at all is returned untouched — the legend state
 * machine never emits an empty selection, and a chart must never go blank even
 * if it somehow did.
 */
export function filterChartSpec(
  spec: VChartSpec,
  field: string,
  visible: readonly string[]
): VChartSpec {
  if (visible.length === 0) return spec
  const data: unknown = spec.data
  if (!Array.isArray(data)) return spec

  const keep = new Set(visible)
  let changed = false
  const filteredData = data.map((block) => {
    if (!isRecord(block)) return block
    const values = blockValues(block)
    if (values.length === 0) return block
    const filteredValues = values.filter((row) => {
      const name = rowSeriesName(row, field)
      return name === undefined || keep.has(name)
    })
    // Nothing to drop, or everything would be dropped: keep the block as it is.
    // A chart is never allowed to end up without data.
    if (
      filteredValues.length === values.length ||
      filteredValues.length === 0
    ) {
      return block
    }
    changed = true
    return { ...block, values: filteredValues }
  })

  if (!changed) return spec
  return { ...spec, data: filteredData }
}
