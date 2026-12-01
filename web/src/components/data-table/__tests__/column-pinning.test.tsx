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
import {
  createColumnHelper,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  getResolvedColumnClassName,
  getPinnedColumnMap,
} from '../core/column-pinning'
import { DataTableView } from '../core/data-table-view'

/**
 * A pinned (sticky) column is part of its row, not a plate of its own. Every
 * surface it paints has to come from the same token the row behind it paints,
 * otherwise the sticky column reads as a hard-edged block cut out of the card:
 * on 0.0.5 the body cell painted `--background` (#0a1019) while the row painted
 * the card face (#121a29), which is exactly the dark strip reported on the keys
 * list.
 *
 * The column edge follows the same rule of thumb: 0.0.6 cast a blurred
 * `box-shadow` from every pinned cell, and because a shadow blends with what is
 * behind it, stacked rows added up into one vertical glow band (the keys page
 * strip). The edge is now a 1px `--hairline` line, which repaints on every row
 * instead of accumulating, plus an `::after` box that carries the same line for
 * engines that do not paint a sticky cell's own border in a collapsed table.
 *
 * The assertions below pin down stable class fragments (never a full snapshot)
 * because the contract *is* "which theme token is painted in which row state".
 */
function pinnedClassName(
  kind: 'header' | 'cell',
  side: 'left' | 'right' = 'right'
) {
  return getResolvedColumnClassName(undefined, [{ columnId: 'actions', side }])(
    'actions',
    kind
  )
}

describe('pinned body surface', () => {
  it('paints the table face instead of the page background', () => {
    const className = pinnedClassName('cell')

    expect(className).toContain('bg-(--data-table-card-bg,var(--table-row))')
    expect(className).not.toContain('bg-background')
  })

  it('steps to the row hover plate so a hovered row keeps one surface', () => {
    expect(pinnedClassName('cell')).toContain('group-hover:bg-surface-2')
  })

  it('steps to the row selected track so a selected row keeps one surface', () => {
    expect(pinnedClassName('cell')).toContain(
      'group-data-[state=selected]:bg-(--data-table-card-bg,var(--surface-3))'
    )
  })

  it('follows the open row-menu state the row itself paints', () => {
    expect(pinnedClassName('cell')).toContain(
      'group-has-aria-expanded:bg-surface-2'
    )
  })

  it('stays sticky inside its own side and below the header', () => {
    const right = pinnedClassName('cell')
    const left = pinnedClassName('cell', 'left')

    expect(right).toContain('sticky')
    expect(right).toContain('right-0')
    expect(right).toContain('z-10')
    expect(left).toContain('left-0')
  })
})

describe('pinned header', () => {
  it('keeps the sticky header on the table header tokens above the body', () => {
    const className = pinnedClassName('header')

    expect(className).toContain(
      '[background-color:var(--table-header-bg,var(--table-header))]'
    )
    expect(className).toContain('z-30')
    expect(className).not.toContain('bg-(--data-table-card-bg')
  })

  it('carries the same hairline edge as the body so the separator continues through the header', () => {
    expect(pinnedClassName('header')).toContain('border-l')
    expect(pinnedClassName('header', 'left')).toContain('border-r')
  })
})

/**
 * 0.0.6 painted a blurred `box-shadow` on every pinned cell. A shadow is
 * additive: each row cast the same soft edge and the rows stacked into a
 * single vertical glow band down the pinned column (the strip reported on the
 * keys page). A 1px line cannot accumulate — every row repaints the same pixel
 * column — so these assertions protect "no shadow, one hairline".
 */
describe('pinned edge', () => {
  it('paints no box-shadow so stacked rows cannot accumulate into a glow band', () => {
    expect(pinnedClassName('cell')).not.toMatch(/\bshadow-/)
    expect(pinnedClassName('cell', 'left')).not.toMatch(/\bshadow-/)
    expect(pinnedClassName('header')).not.toMatch(/\bshadow-/)
  })

  it('paints a 1px hairline on the edge facing the scrolled content', () => {
    const right = pinnedClassName('cell')
    const left = pinnedClassName('cell', 'left')

    expect(right).toContain('border-l')
    expect(right).toContain('border-hairline')
    expect(right).not.toContain('border-r')

    expect(left).toContain('border-r')
    expect(left).toContain('border-hairline')
    expect(left).not.toContain('border-l')
  })

  it('keeps the edge at the default 1px instead of a thicker rule', () => {
    const className = pinnedClassName('cell') ?? ''

    expect(className).not.toMatch(/\bborder(?:-[trblxy])?-(?:\d|\[)/)
  })

  // Chromium paints collapsed-table cell borders at the cell's static position,
  // so a sticky cell's own border does not follow the pinned column. The
  // `::after` box is what actually carries the edge there; it has to be a 1px,
  // absolutely positioned, hairline-filled box with explicit content.
  it('repeats the edge as an ::after box so it follows the sticky cell everywhere', () => {
    const right = pinnedClassName('cell') ?? ''
    const left = pinnedClassName('cell', 'left') ?? ''

    for (const className of [right, left]) {
      expect(className).toContain('after:absolute')
      expect(className).toContain('after:inset-y-0')
      expect(className).toContain('after:w-px')
      expect(className).toContain('after:bg-hairline')
      expect(className).toContain('after:content-[""]')
      expect(className).toContain('after:pointer-events-none')
    }

    expect(right).toContain('after:-left-px')
    expect(right).not.toContain('after:-right-px')
    expect(left).toContain('after:-right-px')
    expect(left).not.toContain('after:-left-px')
  })

  it('derives every colour from theme tokens so both flavors stay correct', () => {
    const className = pinnedClassName('cell') ?? ''

    expect(className).not.toMatch(/#[0-9a-f]{3,8}/i)
    expect(className).not.toMatch(/\b(?:rgb|hsl|oklch)\(/)
  })
})

describe('pinned class composition', () => {
  it('keeps the caller class and appends the pinned surface', () => {
    const className = getResolvedColumnClassName(
      () => 'text-right',
      [{ columnId: 'actions', side: 'right' }]
    )('actions', 'cell')

    expect(className).toContain('text-right')
    expect(className).toContain('sticky')
  })

  it('lets the pinned surface win over a caller background', () => {
    const className = getResolvedColumnClassName(
      () => 'bg-background',
      [{ columnId: 'actions', side: 'right' }]
    )('actions', 'cell')

    expect(className).not.toContain('bg-background')
  })

  it('leaves a column that is not pinned untouched', () => {
    const className = getResolvedColumnClassName(
      () => 'text-right',
      [{ columnId: 'actions', side: 'right' }]
    )('name', 'cell')

    expect(className).toBe('text-right')
  })

  it('appends the per-column pinned class names', () => {
    const className = getResolvedColumnClassName(undefined, [
      { columnId: 'actions', side: 'right', cellClassName: 'pe-4' },
    ])('actions', 'cell')

    expect(className).toContain('pe-4')
    expect(className).toContain('sticky')
  })

  it('maps pinned columns by id and ignores an empty list', () => {
    expect(getPinnedColumnMap(undefined)).toBeUndefined()
    expect(getPinnedColumnMap([])).toBeUndefined()
    expect(
      getPinnedColumnMap([{ columnId: 'actions', side: 'right' }])?.get(
        'actions'
      )
    ).toEqual({ columnId: 'actions', side: 'right' })
  })
})

type SampleRow = { id: number; name: string }

const columnHelper = createColumnHelper<SampleRow>()
const sampleColumns = [
  columnHelper.accessor('name', { header: 'Name', size: 160 }),
  columnHelper.display({
    id: 'actions',
    header: 'Actions',
    cell: () => <button type='button'>Open menu</button>,
    // Exactly how the six list pages declare their action column.
    meta: { pinned: 'right' as const },
  }),
]
const sampleRows: SampleRow[] = [{ id: 1, name: 'primary' }]

function PinnedTable(props: { selectedRowIds?: string[] }) {
  const table = useReactTable({
    data: sampleRows,
    columns: sampleColumns,
    getCoreRowModel: getCoreRowModel(),
    enableRowSelection: true,
    initialState: {
      rowSelection: Object.fromEntries(
        (props.selectedRowIds ?? []).map((id) => [id, true])
      ),
    },
  })

  return <DataTableView table={table} />
}

/**
 * `columnDef.meta.pinned` is the contract all six lists use (keys, users,
 * redemption codes, channels, subscriptions, deployments), so rendering through
 * it covers the integration the feature pages rely on rather than only the
 * resolver.
 */
describe('rendered pinned column', () => {
  it('renders the pinned action cell on the row surface inside the scrollport', () => {
    const { container } = render(<PinnedTable />)

    const cell = container.querySelector('td[data-column-id="actions"]')

    expect(cell).toHaveClass('sticky', 'right-0', 'z-10')
    expect(cell?.className).toContain(
      'bg-(--data-table-card-bg,var(--table-row))'
    )
    expect(cell).not.toHaveClass('bg-background')
  })

  it('renders the hairline edge instead of a shadow on the scroll-facing side', () => {
    const { container } = render(<PinnedTable />)

    const cell = container.querySelector('td[data-column-id="actions"]')
    const header = container.querySelector('th[data-column-id="actions"]')

    expect(cell).toHaveClass('border-l', 'border-hairline')
    expect(cell?.className).not.toMatch(/\bshadow-/)
    expect(cell?.className).toContain('after:-left-px')
    expect(cell?.className).toContain('after:bg-hairline')

    expect(header).toHaveClass('border-l', 'border-hairline')
    expect(header?.className).not.toMatch(/\bshadow-/)
    expect(header?.className).toContain('after:-left-px')
  })

  it('leaves the unpinned columns in the normal flow', () => {
    const { container } = render(<PinnedTable />)

    expect(
      container.querySelector('td[data-column-id="name"]')
    ).not.toHaveClass('sticky')
  })

  it('leaves unpinned cells without the pinned edge', () => {
    const { container } = render(<PinnedTable />)

    const cell = container.querySelector('td[data-column-id="name"]')

    expect(cell?.className).not.toMatch(/\bshadow-|\bborder-[lr]\b/)
  })

  it('keeps the pinned header on the header tokens above the pinned body', () => {
    const { container } = render(<PinnedTable />)

    const header = container.querySelector('th[data-column-id="actions"]')

    expect(header).toHaveClass('sticky', 'right-0', 'z-30')
    expect(header?.className).toContain(
      '[background-color:var(--table-header-bg,var(--table-header))]'
    )
  })

  it('publishes the selected state on the row group the pinned cell follows', () => {
    const { container } = render(<PinnedTable selectedRowIds={['0']} />)

    const row = container.querySelector('tbody tr')
    const cell = container.querySelector('td[data-column-id="actions"]')

    expect(row).toHaveClass('group')
    expect(row).toHaveAttribute('data-state', 'selected')
    expect(cell?.className).toContain(
      'group-data-[state=selected]:bg-(--data-table-card-bg,var(--surface-3))'
    )
  })
})
