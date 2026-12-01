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
 * Focus-indicator contract for the shared Button primitive.
 *
 * The accessibility audit measured `ring-ring/50` at 1.90–2.71:1 on the
 * day/latte/mocha card surfaces, below the 3:1 non-text minimum (WCAG 2.2
 * SC 2.4.11 / 1.4.11). These tests pin the opaque ring token so a future
 * upstream sync cannot silently reintroduce the translucent ring on the base
 * or destructive recipe.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Button, buttonVariants } from '../button'

describe('button focus indicator', () => {
  it('uses an opaque ring token in the base recipe', () => {
    const classes = buttonVariants()

    expect(classes).toContain('focus-visible:ring-3')
    expect(classes).toContain('focus-visible:ring-ring')
    expect(classes).not.toContain('ring-ring/50')
  })

  it('keeps the destructive focus ring opaque', () => {
    const classes = buttonVariants({ variant: 'destructive' })

    expect(classes).toContain('focus-visible:ring-destructive')
    expect(classes).not.toContain('focus-visible:ring-destructive/20')
  })

  it('applies the opaque focus ring to icon-only buttons', () => {
    render(<Button size='icon' aria-label='Open settings' />)

    const classes = screen.getByRole('button', {
      name: 'Open settings',
    }).className
    expect(classes).toContain('focus-visible:ring-ring')
    expect(classes).not.toContain('ring-ring/50')
  })
})
