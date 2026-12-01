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
import { cn } from '@/lib/utils'

import type { DataTableColumnClassName, DataTablePinnedColumn } from './types'

export function getResolvedColumnClassName(
  getColumnClassName?: DataTableColumnClassName,
  pinnedColumns?: DataTablePinnedColumn[]
): DataTableColumnClassName {
  return getResolvedColumnClassNameFromMap(
    getColumnClassName,
    getPinnedColumnMap(pinnedColumns)
  )
}

export function getResolvedColumnClassNameFromMap(
  getColumnClassName?: DataTableColumnClassName,
  pinnedColumnById?: Map<string, DataTablePinnedColumn>
): DataTableColumnClassName {
  return (columnId, kind) => {
    const customClassName = getColumnClassName?.(columnId, kind)
    const pinnedColumn = pinnedColumnById?.get(columnId)

    if (!pinnedColumn) {
      return customClassName
    }

    return cn(customClassName, getPinnedColumnClassName(pinnedColumn, kind))
  }
}

export function getPinnedColumnMap(pinnedColumns?: DataTablePinnedColumn[]) {
  if (!pinnedColumns?.length) {
    return undefined
  }

  return new Map(pinnedColumns.map((column) => [column.columnId, column]))
}

/**
 * A sticky cell is opaque, so it has to paint a background of its own; anything
 * else lets the horizontally scrolled content run through the pinned column.
 *
 * That background must be the *same* surface the row behind it already paints.
 * Painting `--background` instead (the 0.0.5 behaviour) cut a darker strip out
 * of the card face on every night flavor, and a pinned column is part of its
 * row, not a separate plate.
 *
 * Every state below mirrors the matching utility on `TableRow` one-for-one
 * (`ui/table.tsx`: hover = L2 plate, `aria-expanded` = L2 plate, selected = L3
 * track), so the two elements resolve through the same cascade order and can
 * never disagree: hovered and selected rows keep an unbroken surface.
 */
const PINNED_BODY_CELL_CLASSNAME = cn(
  // Rest: the table face. `--table-row` is the token the table stack paints, and
  // `--data-table-card-bg` is how a row publishes a different face for itself —
  // `DISABLED_ROW_*` sets it on the `<tr>`, so a disabled row's pinned column
  // follows for free instead of needing a parallel rule here.
  'bg-(--data-table-card-bg,var(--table-row))',
  'group-hover:bg-surface-2',
  'group-has-aria-expanded:bg-surface-2',
  // `--data-table-card-bg` again: a disabled row keeps its own face while
  // selected (the row's override is important there).
  'group-data-[state=selected]:bg-(--data-table-card-bg,var(--surface-3))',
  'z-10'
)

/**
 * The 1px edge that tells the reader the column floats above the scrolled
 * content.
 *
 * 0.0.6 painted a `box-shadow` (8px offset, 24 % `--foreground`, blurred) on
 * every pinned cell. A shadow blends with whatever sits behind it, and behind
 * every pinned cell sits the next row's identical shadow: on a long list they
 * add up top to bottom into one vertical glow band — the strip reported on the
 * keys page. A 1px line cannot accumulate, because every row repaints the same
 * pixel column, so the separator stays crisp at any row count.
 *
 * The line is a real `border-*` on the edge facing the scrolled content — the
 * *inner* edge: the right-pinned action column paints `border-l`, a left-pinned
 * column paints `border-r`. `--hairline` is the token the card frame already
 * uses, so the edge reads as part of the table surface in every flavor instead
 * of introducing a colour of its own.
 *
 * The `::after` box is not decoration. Tailwind preflight puts every table on
 * `border-collapse: collapse`, and Chromium paints a collapsed table's cell
 * borders in the table's own pass at the cell's *static* position — so a sticky
 * cell's border is left behind when the column pins. A pseudo-element is
 * painted inside the cell's stacking context and therefore sticks with it in
 * every engine; where the border does paint (the collapsed-border limitation is
 * Chromium-specific) the two sit on the same pixel, so the edge stays a single
 * hairline instead of doubling. `-1px` puts the box exactly on the border's
 * pixel, which also covers the 1px strip the unpainted border leaves behind.
 * The box is clipped by a cell that also carries `overflow-hidden` (the one
 * `DataTableRow` adds to primitive values); every column pinned today renders a
 * component cell, so a text-only pinned column would need that reviewed.
 *
 * Both variants are written out in full on purpose: the class scanner reads
 * source text, so a template literal would never reach the stylesheet.
 */
const PINNED_EDGE_BORDER_LEFT_CLASSNAME =
  'border-l border-hairline after:pointer-events-none after:absolute after:inset-y-0 after:-left-px after:w-px after:bg-hairline after:content-[""]'
const PINNED_EDGE_BORDER_RIGHT_CLASSNAME =
  'border-r border-hairline after:pointer-events-none after:absolute after:inset-y-0 after:-right-px after:w-px after:bg-hairline after:content-[""]'

function getPinnedColumnClassName(
  pinnedColumn: DataTablePinnedColumn,
  kind: 'header' | 'cell'
): string {
  // Inner edge, not the pinned side: `side: 'right'` sticks to the right edge
  // and the content scrolls underneath it from the left, so its scroll-facing
  // edge is the left one.
  const edgeClassName =
    pinnedColumn.side === 'left'
      ? PINNED_EDGE_BORDER_RIGHT_CLASSNAME
      : PINNED_EDGE_BORDER_LEFT_CLASSNAME

  return cn(
    'sticky whitespace-nowrap',
    pinnedColumn.side === 'left' ? 'left-0' : 'right-0',
    edgeClassName,
    kind === 'header'
      ? '[background-color:var(--table-header-bg,var(--table-header))] group-hover:[background-color:var(--table-header-hover)] z-30'
      : PINNED_BODY_CELL_CLASSNAME,
    pinnedColumn.className,
    kind === 'header'
      ? pinnedColumn.headerClassName
      : pinnedColumn.cellClassName
  )
}
