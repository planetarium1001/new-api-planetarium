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
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'

import { DataTableRowActionMenu } from '../core/row-action-menu'

/** The `size-*` token a button resolves to, e.g. `size-7` for `icon-sm`. */
function iconSizeToken(element: HTMLElement) {
  return element.className
    .split(/\s+/)
    .find((token) => token.startsWith('size-'))
}

function renderMenuNextToIconButton() {
  render(
    <>
      <Button variant='ghost' size='icon-sm' aria-label='Edit' />
      <DataTableRowActionMenu ariaLabel='Open menu'>
        <DropdownMenuItem>Copy</DropdownMenuItem>
      </DataTableRowActionMenu>
    </>
  )

  return {
    trigger: screen.getByRole('button', { name: 'Open menu' }),
    iconButton: screen.getByRole('button', { name: 'Edit' }),
  }
}

describe('DataTableRowActionMenu trigger', () => {
  it('sizes the overflow trigger like the icon buttons sharing its row', () => {
    const { trigger, iconButton } = renderMenuNextToIconButton()

    // `icon-sm` is a 28px square. The previous 32px trigger sat next to 28px
    // peers, so the action column's buttons did not line up.
    expect(trigger).toHaveClass('size-7')
    expect(iconSizeToken(trigger)).toBe(iconSizeToken(iconButton))
  })

  it('keeps the caller accessible name on the smaller trigger', () => {
    renderMenuNextToIconButton()

    expect(
      screen.getByRole('button', { name: 'Open menu' })
    ).toBeInTheDocument()
  })
})
