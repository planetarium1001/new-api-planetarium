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
 * Behaviour of the static chart legend key (PRD ac-1 / ac-2): it names the
 * series a chart paints, so it renders one entry per series with that series'
 * colour — but it is *not* a filter. The interaction contract lives in
 * `chart-legend.test.tsx`; here the point is the absence of one: no buttons, no
 * `aria-pressed`, no focus target, and a list name supplied by the caller.
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import {
  ChartLegendKey,
  type ChartLegendKeyItem,
} from '@/components/chart-legend'

const ITEMS: ChartLegendKeyItem[] = [
  { name: 'Amount', color: '#c23a7c', value: '$3,000,000' },
  { name: 'Tokens', color: '#3b6fd4', value: '2,597,294' },
]

/** Normalise a hex through the same css pipeline jsdom uses for inline styles. */
function cssColor(hex: string): string {
  const probe = document.createElement('span')
  probe.style.backgroundColor = hex
  return probe.style.backgroundColor
}

describe('ChartLegendKey', () => {
  it('renders one entry per series with its name and its total', () => {
    render(<ChartLegendKey items={ITEMS} />)

    expect(screen.getAllByRole('listitem')).toHaveLength(ITEMS.length)
    expect(screen.getByText('Amount')).toBeInTheDocument()
    expect(screen.getByText('Tokens')).toBeInTheDocument()
    expect(screen.getByText('$3,000,000')).toBeInTheDocument()
    expect(screen.getByText('2,597,294')).toHaveClass('tabular-nums')
  })

  it('paints each dot with that series colour and keeps it decorative', () => {
    const { container } = render(<ChartLegendKey items={ITEMS} />)

    const dots = [
      ...container.querySelectorAll<HTMLElement>('[aria-hidden="true"]'),
    ]
    expect(dots).toHaveLength(ITEMS.length)
    expect(dots.map((dot) => dot.style.backgroundColor)).toEqual(
      ITEMS.map((item) => cssColor(item.color))
    )
  })

  it('offers no button, no pressed state and no focus target', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <ChartLegendKey items={ITEMS} ariaLabel='Series' />
    )

    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(container.querySelectorAll('[aria-pressed]')).toHaveLength(0)
    expect(
      container.querySelectorAll(
        'button, a, input, select, textarea, [tabindex]'
      )
    ).toHaveLength(0)

    // Nothing in the key can take focus, so tabbing leaves the page body focused.
    await user.tab()
    expect(document.activeElement).toBe(document.body)
  })

  it('takes its list name from the caller', () => {
    render(<ChartLegendKey items={ITEMS} ariaLabel='Series' />)

    expect(screen.getByRole('list', { name: 'Series' })).toBeInTheDocument()
  })

  it('keeps the caller data-slot on the root list', () => {
    const { container } = render(
      <ChartLegendKey items={ITEMS} dataSlot='consumption-dual-key' />
    )

    expect(container.querySelector('[data-slot="consumption-dual-key"]')).toBe(
      screen.getByRole('list')
    )
  })

  it('renders an empty list when the chart has no series', () => {
    render(<ChartLegendKey items={[]} />)

    expect(screen.getByRole('list')).toBeEmptyDOMElement()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })
})
