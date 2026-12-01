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
import { useCallback, useMemo, useState } from 'react'

/**
 * Selection of a chart legend, in the user's own terms.
 *
 * `null` means "every series is visible" — the initial state and the state the
 * reader returns to. An array is an explicit subset of series names. Keeping the
 * "all" case symbolic (instead of storing every name) is what makes a series
 * that appears later in the data visible by itself once the reader is back on
 * "all", which is the behaviour of a chart that simply draws its data.
 */
export type ChartLegendSelection = readonly string[] | null

/** Everything a legend consumer needs to render and to filter its series. */
export interface ChartLegendSelectionControls {
  /** Names of the visible series, in the order the data declares them. */
  selected: string[]
  /** True while every series is visible (also true for an empty series list). */
  isAllSelected: boolean
  /** Apply one legend click. */
  toggle: (name: string) => void
  /** Show every series again. */
  selectAll: () => void
}

/** Deduplicate while keeping the declaration order (icon/name order is the UI order). */
function uniqueNames(names: readonly string[]): string[] {
  return [...new Set(names)]
}

/** `JSON` round trip keeps the serialised key unambiguous for any name. */
function parseNames(namesKey: string): string[] {
  const parsed: unknown = JSON.parse(namesKey)
  if (!Array.isArray(parsed)) return []
  return parsed.map(String)
}

/**
 * Resolve the visible series of a selection.
 *
 * Unknown names are dropped, survivors keep the data's order, and an empty
 * result falls back to "everything visible" — a chart must never end up with no
 * series at all, which is also why `selected` is never empty while data exists.
 */
export function resolveChartLegendSelection(
  names: readonly string[],
  selection: ChartLegendSelection
): string[] {
  const all = uniqueNames(names)
  if (all.length === 0) return []
  if (selection === null) return all
  const visible = all.filter((name) => selection.includes(name))
  return visible.length > 0 ? visible : all
}

/**
 * The legend click state machine.
 *
 * User-facing rules, in order:
 * 1. everything visible → clicking a series shows only that series;
 * 2. a subset is visible → clicking a hidden series adds it (multi-select);
 * 3. a subset is visible → clicking a visible series hides it;
 * 4. hiding the last visible series returns to "everything visible".
 *
 * Clicking a name that is not part of `names` is a no-op. The returned state is
 * `null` for rule 1's counterpart (the reader is back on "all"), otherwise the
 * new subset, so callers never see an empty selection.
 */
export function toggleChartLegendSelection(
  names: readonly string[],
  selection: ChartLegendSelection,
  name: string
): ChartLegendSelection {
  const all = uniqueNames(names)
  if (all.length === 0 || !all.includes(name)) return selection
  const visible = resolveChartLegendSelection(all, selection)
  if (visible.length === all.length) return [name]
  if (visible.includes(name)) {
    const remaining = visible.filter((candidate) => candidate !== name)
    return remaining.length > 0 ? remaining : null
  }
  return all.filter(
    (candidate) => candidate === name || visible.includes(candidate)
  )
}

/**
 * Legend selection state for a chart.
 *
 * The caller passes the series names it is drawing; they come from query data
 * and therefore change identity on every render, so the hook keys off their
 * serialised content instead of the array: `selected` and `toggle` stay
 * referentially stable while the series list does, which is what lets chart
 * panels memoise their spec on them. A new series is auto-visible while the
 * reader is on "all"; once they picked an explicit subset, new series stay
 * hidden until they allow them.
 */
export function useChartLegendSelection(
  names: readonly string[]
): ChartLegendSelectionControls {
  const namesKey = JSON.stringify(uniqueNames(names))
  const all = useMemo(() => parseNames(namesKey), [namesKey])
  const [selection, setSelection] = useState<ChartLegendSelection>(null)

  const selected = useMemo(
    () => resolveChartLegendSelection(all, selection),
    [all, selection]
  )

  const toggle = useCallback(
    (name: string) => {
      setSelection((previous) =>
        toggleChartLegendSelection(all, previous, name)
      )
    },
    [all]
  )

  const selectAll = useCallback(() => setSelection(null), [])

  return {
    selected,
    isAllSelected: selected.length === all.length,
    toggle,
    selectAll,
  }
}
