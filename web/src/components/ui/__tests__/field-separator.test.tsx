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
 * `FieldSeparator` used to draw an absolutely positioned line with a
 * `bg-background` label chip on top — the same "dark box under the text"
 * defect as the OAuth panel and the model filter dialog (PRD ac-6). A field
 * group can sit on a card, a dialog or a page, and `--background` matches only
 * one of them, so the chip has to go: with a label the separator now frames the
 * text with two hairlines instead.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { FieldSeparator } from '../field'

/** Every class token that would paint a background (`bg-card`, `hover:bg-x`, …). */
const BACKGROUND_CLASS = /(?:^|\s|:)bg-/

describe('field separator with a label', () => {
  it('frames the label with rules and paints no chip behind it', () => {
    const view = render(<FieldSeparator>or pick existing</FieldSeparator>)

    expect(screen.getByText('or pick existing')).toBeVisible()

    const filled = [...view.container.querySelectorAll('*')]
      .filter((element) =>
        BACKGROUND_CLASS.test(element.getAttribute('class') ?? '')
      )
      .map((element) => element.outerHTML)
    expect(filled).toEqual([])
  })

  it('keeps the separator slot hooks on the wrapper', () => {
    const view = render(<FieldSeparator>or pick existing</FieldSeparator>)
    const wrapper = view.container.firstElementChild

    expect(wrapper).toHaveAttribute('data-slot', 'field-separator')
    expect(wrapper).toHaveAttribute('data-content', 'true')
  })

  it('keeps the field-group body typography on the label', () => {
    // `DividerLabel` defaults to the 12px uppercase section-label recipe, which
    // is what the model filter dialog wants. This separator's label has always
    // read as body text — it inherits the field group's `text-sm` and is never
    // uppercased — so the caller has to state that instead of inheriting the
    // shared default.
    render(<FieldSeparator>or pick existing</FieldSeparator>)

    const label = screen.getByText('or pick existing')
    expect(label).toHaveClass('text-sm')
    expect(label).not.toHaveClass('text-xs')
    expect(label).not.toHaveClass('uppercase')
    expect(label).not.toHaveClass('tracking-wide')
  })
})

describe('field separator without a label', () => {
  it('still draws the plain rule and marks itself contentless', () => {
    const view = render(<FieldSeparator />)

    // Nothing to frame, so the full-width separator stays: without it an
    // unlabelled separator would render as empty space.
    expect(screen.getByRole('separator')).toBeInTheDocument()
    expect(view.container.firstElementChild).toHaveAttribute(
      'data-content',
      'false'
    )
  })
})
