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
 * Behaviour of the shared chart legend (PRD ac-3): the chip is a toggle button
 * (`aria-pressed`), the colour dot carries the series colour, and the keyboard
 * reaches every chip. The selection rules themselves are covered by
 * `selection.test.ts`; the last case here wires both halves together the way the
 * dashboard panels consume them.
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import {
  ChartLegend,
  useChartLegendSelection,
  type ChartLegendItem,
} from '@/components/chart-legend'

const ITEMS: ChartLegendItem[] = [
  { name: 'gpt-4o', color: '#c23a7c' },
  { name: 'claude', color: '#3b6fd4' },
  { name: 'gemini', color: '#7b5cd6' },
]
const ALL_NAMES = ITEMS.map((item) => item.name)

/** Normalise a hex through the same css pipeline jsdom uses for inline styles. */
function cssColor(hex: string): string {
  const probe = document.createElement('span')
  probe.style.backgroundColor = hex
  return probe.style.backgroundColor
}

describe('ChartLegend', () => {
  it('renders one toggle button per series', () => {
    render(
      <ChartLegend items={ITEMS} selected={['gpt-4o']} onToggle={vi.fn()} />
    )

    expect(screen.getAllByRole('button')).toHaveLength(ITEMS.length)
  })

  it('marks visible series pressed and hidden series unpressed', () => {
    render(
      <ChartLegend items={ITEMS} selected={['claude']} onToggle={vi.fn()} />
    )

    expect(screen.getByRole('button', { name: 'claude' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(screen.getByRole('button', { name: 'gpt-4o' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
    expect(screen.getByRole('button', { name: 'gemini' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
  })

  it('uses the solid ink for visible series and the muted one for hidden', () => {
    render(
      <ChartLegend items={ITEMS} selected={['claude']} onToggle={vi.fn()} />
    )

    expect(screen.getByRole('button', { name: 'claude' })).toHaveClass(
      'text-foreground'
    )
    expect(screen.getByRole('button', { name: 'claude' })).not.toHaveClass(
      'text-muted-foreground'
    )
    expect(screen.getByRole('button', { name: 'gemini' })).toHaveClass(
      'text-muted-foreground'
    )
  })

  it('names the button group for assistive technology', () => {
    render(
      <ChartLegend
        items={ITEMS}
        selected={ALL_NAMES}
        onToggle={vi.fn()}
        ariaLabel='Series'
      />
    )

    expect(screen.getByRole('group', { name: 'Series' })).toBeInTheDocument()
  })

  it('paints each series dot with that series colour', () => {
    render(<ChartLegend items={ITEMS} selected={[]} onToggle={vi.fn()} />)

    for (const item of ITEMS) {
      const button = screen.getByRole('button', { name: item.name })
      const dot = button.querySelector<HTMLElement>('span[aria-hidden="true"]')
      expect(dot?.style.backgroundColor).toBe(cssColor(item.color))
    }
  })

  it('reports the clicked series name', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    render(
      <ChartLegend items={ITEMS} selected={ALL_NAMES} onToggle={onToggle} />
    )

    await user.click(screen.getByRole('button', { name: 'gemini' }))

    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(onToggle).toHaveBeenCalledWith('gemini')
  })

  it('activates a chip with Enter and with Space', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    render(<ChartLegend items={ITEMS} selected={[]} onToggle={onToggle} />)

    await user.tab()
    expect(screen.getByRole('button', { name: 'gpt-4o' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onToggle).toHaveBeenLastCalledWith('gpt-4o')

    await user.tab()
    expect(screen.getByRole('button', { name: 'claude' })).toHaveFocus()
    await user.keyboard(' ')
    expect(onToggle).toHaveBeenLastCalledWith('claude')
    expect(onToggle).toHaveBeenCalledTimes(2)
  })

  it('renders an empty group when the chart has no series', () => {
    render(<ChartLegend items={[]} selected={[]} onToggle={vi.fn()} />)

    expect(screen.getByRole('group')).toBeEmptyDOMElement()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('drives the shared selection state machine from clicks', async () => {
    const user = userEvent.setup()

    function Harness() {
      const legend = useChartLegendSelection(ALL_NAMES)
      return (
        <ChartLegend
          items={ITEMS}
          selected={legend.selected}
          onToggle={legend.toggle}
          ariaLabel='Series'
        />
      )
    }

    render(<Harness />)
    const pressedSeries = () =>
      screen
        .getAllByRole('button')
        .filter((button) => button.getAttribute('aria-pressed') === 'true')
        .map((button) => button.textContent)

    // Default: everything is visible.
    expect(pressedSeries()).toEqual(['gpt-4o', 'claude', 'gemini'])

    // A click on "everything visible" narrows the chart to that one series.
    await user.click(screen.getByRole('button', { name: 'claude' }))
    expect(pressedSeries()).toEqual(['claude'])

    // A click on a hidden series stacks it on top.
    await user.click(screen.getByRole('button', { name: 'gemini' }))
    expect(pressedSeries()).toEqual(['claude', 'gemini'])

    // Clicking the visible ones away falls back to "everything visible".
    await user.click(screen.getByRole('button', { name: 'claude' }))
    await user.click(screen.getByRole('button', { name: 'gemini' }))
    expect(pressedSeries()).toEqual(['gpt-4o', 'claude', 'gemini'])
  })
})
