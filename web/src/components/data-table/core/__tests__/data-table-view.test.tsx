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
/**
 * The table card must never clip a wide row: the scrollport owns the overflow,
 * the card keeps its rounded face, and the table itself keeps its declared
 * minimum width instead of letting the browser squeeze cells at narrow widths.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DataTableView } from '../data-table-view'

type Row = { id: number; alpha: string; beta: string; gamma: string }

const helper = createColumnHelper<Row>()
const columns = [
  helper.accessor('alpha', { header: 'Alpha', size: 100 }),
  helper.accessor('beta', { header: 'Beta', size: 100 }),
  helper.accessor('gamma', { header: 'Gamma', size: 100 }),
]
const data: Row[] = [{ id: 1, alpha: 'a', beta: 'b', gamma: 'c' }]

function Harness(props: { splitHeader: boolean }) {
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return <DataTableView table={table} splitHeader={props.splitHeader} />
}

describe('DataTableView horizontal overflow', () => {
  it('keeps the card body scrollable and preserves the declared table width', () => {
    render(<Harness splitHeader />)

    const table = screen.getByRole('table')
    const scrollport = table.closest('.overflow-auto')

    expect(scrollport).not.toBeNull()
    expect(scrollport).toHaveClass('min-w-0', '[&::-webkit-scrollbar]:h-2')
    expect(table.style.minWidth).toBe('max(100%, 300px)')
  })

  it('scrolls the unified layout horizontally and never clips it on the card', () => {
    render(<Harness splitHeader={false} />)

    const table = screen.getByRole('table')
    const scrollport = table.parentElement

    expect(scrollport).toHaveClass('overflow-x-auto', 'min-w-0')
    expect(scrollport?.parentElement).toHaveClass('overflow-hidden', 'min-w-0')
  })
})
