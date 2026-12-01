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
 * Model chart legends (U07 / ac-5).
 *
 * The cards no longer hand a `selectMode` to VChart: the shared `ChartLegend`
 * owns the interaction and the spec reaches the canvas already filtered. These
 * tests drive the legend the way a reader does and assert the series the chart
 * would draw — the four-step rule (all → single → add → back to all), the
 * selection surviving a tab/chart-type switch, and the dots matching the
 * palette the spec paints with.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { QuotaDataItem } from '@/features/dashboard/types'
import { CHART_PALETTE_FALLBACK } from '@/lib/colors'

import { ConsumptionDistributionChart } from '../consumption-distribution-chart'
import { ModelCharts } from '../model-charts'

interface ChartSpecFixture {
  type?: string
  background?: unknown
  categoryField?: string
  data?: Array<{ id?: string; values?: Array<Record<string, unknown>> }>
}

const chart = vi.hoisted(() =>
  vi.fn((_props: { spec: ChartSpecFixture }) => null)
)
vi.mock('@visactor/react-vchart', () => ({ VChart: chart }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

/** Three models over eight hours, ranked model-c > model-b > model-a. */
function modelUsage(): QuotaDataItem[] {
  const first = new Date('2025-12-31T20:00:00').getTime() / 1000
  const rows: QuotaDataItem[] = []
  const models = ['model-a', 'model-b', 'model-c']
  models.forEach((model, modelIndex) => {
    for (let hour = 0; hour < 8; hour += 1) {
      rows.push({
        created_at: first + hour * 3600,
        model_name: model,
        username: 'alice',
        quota: (hour + 1) * 100_000 * (modelIndex + 1),
        count: (hour + 1) * (modelIndex + 1),
      })
    }
  })
  return rows
}

/** The spec of the most recent canvas render. */
function lastSpec(): ChartSpecFixture {
  const call = chart.mock.calls.at(-1)
  if (!call) throw new Error('the chart was never rendered')
  return call[0].spec
}

/** Series names the rendered spec would draw, in row order, deduplicated. */
function renderedSeries(): string[] {
  const values = lastSpec().data?.[0]?.values ?? []
  return [...new Set(values.map((row) => String(row.Model)))]
}

function legendChips(): HTMLElement[] {
  const group = screen.getByRole('group', { name: 'Models' })
  return within(group).getAllByRole('button')
}

function chipNames(): string[] {
  return legendChips().map((chip) => chip.textContent ?? '')
}

/** `#rrggbb` → the `rgb()` form jsdom reports for an inline style. */
function rgbStyle(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16)
  const red = (value >> 16) & 255
  const green = (value >> 8) & 255
  const blue = value & 255
  return `rgb(${red}, ${green}, ${blue})`
}

function dotOf(chip: HTMLElement): HTMLElement | null {
  return chip.querySelector<HTMLElement>('span[aria-hidden="true"]')
}

describe('model analytics chart legend', () => {
  it('lists every series once, in palette order, with the colour the spec paints', async () => {
    render(<ModelCharts data={modelUsage()} />)
    await waitFor(() => expect(chart).toHaveBeenCalled())

    // The legend is ordered by the colour domain, not by the ranking, so it
    // reads model-a/model-b/model-c whatever order the rows arrive in.
    expect(chipNames()).toEqual(['model-a', 'model-b', 'model-c'])
    for (const chip of legendChips()) {
      expect(chip).toHaveAttribute('aria-pressed', 'true')
    }
    // model-a is slot 0 of the domain, i.e. `--chart-1`; model-c is slot 2.
    const [firstChip, , thirdChip] = legendChips()
    expect(dotOf(firstChip)?.style.backgroundColor).toBe(
      rgbStyle(CHART_PALETTE_FALLBACK[0])
    )
    expect(dotOf(thirdChip)?.style.backgroundColor).toBe(
      rgbStyle(CHART_PALETTE_FALLBACK[2])
    )
  })

  it('collapses to the clicked series, adds the next, and returns to all when the last one is hidden', async () => {
    const user = userEvent.setup()
    render(<ModelCharts data={modelUsage()} />)
    await waitFor(() => expect(chart).toHaveBeenCalled())
    expect(renderedSeries()).toHaveLength(3)

    // Rule 1: everything visible → clicking a series shows only that series.
    await user.click(screen.getByRole('button', { name: 'model-b' }))
    await waitFor(() => expect(renderedSeries()).toEqual(['model-b']))
    expect(screen.getByRole('button', { name: 'model-b' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(screen.getByRole('button', { name: 'model-a' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )

    // Rule 2: a subset is visible → clicking a hidden series adds it.
    await user.click(screen.getByRole('button', { name: 'model-c' }))
    await waitFor(() =>
      expect([...renderedSeries()].sort()).toEqual(['model-b', 'model-c'])
    )

    // Rule 3: clicking a visible series hides it.
    await user.click(screen.getByRole('button', { name: 'model-b' }))
    await waitFor(() => expect(renderedSeries()).toEqual(['model-c']))

    // Rule 4: hiding the last visible series returns to "everything visible".
    await user.click(screen.getByRole('button', { name: 'model-c' }))
    await waitFor(() => expect(renderedSeries()).toHaveLength(3))
    for (const chip of legendChips()) {
      expect(chip).toHaveAttribute('aria-pressed', 'true')
    }
  })

  it('keeps the selection when switching from the trend to the proportion tab', async () => {
    const user = userEvent.setup()
    render(<ModelCharts data={modelUsage()} />)
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await user.click(screen.getByRole('button', { name: 'model-b' }))
    await waitFor(() => expect(renderedSeries()).toEqual(['model-b']))

    await user.click(
      screen.getByRole('button', { name: 'Call Count Distribution' })
    )

    // The pie keys its slices on the same `Model` field, so the same single
    // model stays visible — and its slice keeps the colour from the legend.
    await waitFor(() => expect(lastSpec().categoryField).toBe('Model'))
    expect(renderedSeries()).toEqual(['model-b'])
    expect(screen.getByRole('button', { name: 'model-b' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })
})

describe('quota distribution chart legend', () => {
  it('filters the stacked bar and keeps the selection when switching to the area', async () => {
    const user = userEvent.setup()
    render(<ConsumptionDistributionChart data={modelUsage()} />)
    await waitFor(() => expect(chart).toHaveBeenCalled())
    expect(renderedSeries()).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: 'model-a' }))
    await waitFor(() => expect(renderedSeries()).toEqual(['model-a']))

    await user.click(screen.getByRole('button', { name: 'Area Chart' }))
    await waitFor(() => expect(lastSpec().type).toBe('area'))
    expect(renderedSeries()).toEqual(['model-a'])

    // Both chart types share one colour domain, so the legend does not
    // reshuffle when the reader switches type.
    expect(chipNames()).toEqual(['model-a', 'model-b', 'model-c'])
  })

  it('leaves the canvas without a legend while there is no data', async () => {
    render(<ConsumptionDistributionChart data={[]} />)
    await waitFor(() => expect(chart).toHaveBeenCalled())

    expect(screen.queryByRole('group', { name: 'Models' })).toBeNull()
  })
})
