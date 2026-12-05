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
 * Regression suite for the "dark box under the divider text" defect (PRD ac-6 /
 * ac-7).
 *
 * The old pattern absolutely positioned a line behind a label that painted
 * `bg-background`. That fill is only invisible when it matches the host
 * surface, and no single token does: `--background` is darker than
 * `--card`/`--popover` on 11 of the 12 flavors, and `latte` is the counter
 * example where the card is darker. So the label showed as a rectangle on a
 * dialog (`bg-popover`), on the auth glass panel, and on a Latte card alike.
 *
 * The contract these tests pin is therefore "the divider paints no fill at
 * all", which is what makes it surface-agnostic.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DividerLabel } from '../divider-label'

/** Every class token that would paint a background (`bg-card`, `hover:bg-x`, …). */
const BACKGROUND_CLASS = /(?:^|\s|:)bg-/

function classOf(element: Element | null): string {
  return element?.getAttribute('class') ?? ''
}

describe('divider label structure', () => {
  it('renders the label text with one decorative rule on each side', () => {
    const view = render(<DividerLabel>Or continue with</DividerLabel>)

    expect(screen.getByText('Or continue with')).toBeVisible()

    const rules = view.container.querySelectorAll('[aria-hidden="true"]')
    expect(rules).toHaveLength(2)
    for (const rule of rules) {
      // The rules stretch to fill the space the label leaves free; without
      // `flex-1` they collapse to zero width and the divider disappears.
      expect(rule).toHaveClass('flex-1')
      expect(rule).toHaveClass('border-t')
    }
  })

  it('leaves the label text as the only announced content', () => {
    const view = render(<DividerLabel>Or continue with</DividerLabel>)

    // The two rules are decoration: they contribute no text and are hidden from
    // the accessibility tree, so the label stays the whole message.
    expect(view.container.textContent).toBe('Or continue with')
  })
})

describe('divider label surface independence', () => {
  it('paints no background on the label, the rules or the container', () => {
    const view = render(<DividerLabel>Or continue with</DividerLabel>)
    const root = view.container.firstElementChild

    const filled = [...view.container.querySelectorAll('*')]
      .filter((element) => BACKGROUND_CLASS.test(classOf(element)))
      .map((element) => element.outerHTML)

    // A single `bg-*` token here is the defect: it can only match one surface,
    // so it is wrong on every flavor that puts this divider somewhere else.
    expect(filled).toEqual([])
    expect(BACKGROUND_CLASS.test(classOf(root))).toBe(false)
  })
})

describe('divider label focus behaviour', () => {
  it('exposes no focusable element of its own', () => {
    const view = render(<DividerLabel>Or continue with</DividerLabel>)

    expect(
      view.container.querySelectorAll(
        'a, button, input, select, textarea, [tabindex]'
      )
    ).toHaveLength(0)
    for (const element of view.container.querySelectorAll<HTMLElement>('*')) {
      expect(element.tabIndex).toBeLessThan(0)
    }
  })
})

describe('divider label customisation', () => {
  it('merges caller class names into the container and the label', () => {
    const view = render(
      <DividerLabel className='my-4' labelClassName='normal-case'>
        Custom
      </DividerLabel>
    )

    expect(view.container.firstElementChild).toHaveClass('my-4')
    expect(screen.getByText('Custom')).toHaveClass('normal-case')
  })

  it('applies the same label typography at every call site', () => {
    // One shared recipe is the point of the primitive: the three dividers that
    // used to hand-roll it (`field`, the OAuth panel, the model filter dialog)
    // now cannot drift apart.
    render(<DividerLabel>Custom</DividerLabel>)

    const label = screen.getByText('Custom')
    expect(label).toHaveClass('text-muted-foreground')
    expect(label).toHaveClass('text-xs')
    expect(label).toHaveClass('uppercase')
    expect(label).toHaveClass('tracking-wide')
  })
})
