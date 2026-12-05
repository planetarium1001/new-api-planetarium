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
 * Consumption-distribution subject pills (U05 / PRD ac-12, 2026-12-03 revision).
 *
 * The card head now offers two independently pressed subject pills — `Amount`
 * and `Tokens` — instead of the old three single-choice options: one pressed
 * plots that subject alone, both pressed plot the dual chart, and the pressed
 * pill cannot be cleared when it is the only one left. The stored preference
 * keeps the derived three-state form `quota | tokens | both`, so these tests
 * also pin the selection ↔ metric mapping. The always-visible shape group is
 * covered by `consumption-dual-shape.test.tsx`; here we only pin that the same
 * bar/area switch stays in the card head in every subject and that the
 * single-subject model legend comes back.
 *
 * The subject key moved out of the card head into the legend slot above the
 * canvas (2026-12-05 revision, ac-1): both subjects now explain themselves from
 * the same slot, with the same padding, and the card head keeps only the badge
 * and the title when the dual subject is open. The static, non-interactive
 * nature of that key is pinned in `consumption-dual-shape.test.tsx` (ac-2).
 */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  consumptionMetricSelection,
  toggleConsumptionMetricSubject,
} from '@/features/dashboard/constants'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'

import { ConsumptionDistributionChart } from '../consumption-distribution-chart'
import {
  renderWithDashboardProviders,
  setDashboardNumberUnits,
} from './dashboard-test-utils'

interface ChartSpecFixture {
  type?: string
  data?: Array<{ id?: string; values?: Array<Record<string, unknown>> }>
  series?: Array<{ id?: string; dataId?: string; yField?: string }>
  yField?: string
  legends?: { visible?: boolean }
  color?: unknown
}

const chart = vi.hoisted(() =>
  vi.fn((_props: { spec: ChartSpecFixture }) => null)
)
vi.mock('@visactor/react-vchart', () => ({ VChart: chart }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

/** `#rrggbb` → the `rgb()` form jsdom reports for an inline style. */
function rgbStyle(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16)
  const red = (value >> 16) & 255
  const green = (value >> 8) & 255
  const blue = value & 255
  return `rgb(${red}, ${green}, ${blue})`
}

/** Two models over two hourly buckets, with request / token / quota values. */
function modelUsage() {
  const start = new Date('2025-12-31T20:00:00').getTime() / 1000
  return [
    {
      created_at: start,
      model_name: 'model-a',
      username: 'alice',
      count: 12_345,
      quota: 1_000_000,
      token_used: 2_497_294,
    },
    {
      created_at: start + 3600,
      model_name: 'model-b',
      username: 'alice',
      count: 1_000,
      quota: 2_000_000,
      token_used: 100_000,
    },
  ]
}

function lastSpec(): ChartSpecFixture {
  const call = chart.mock.calls.at(-1)
  if (!call) throw new Error('the chart was never rendered')
  return call[0].spec
}

/** The card-head subject group; it exists in every subject. */
function metricGroup(): HTMLElement {
  return screen.getByRole('group', { name: 'Value metric' })
}

/** One subject pill, scoped so "Tokens" is not confused with the shape pill. */
function metricPill(name: 'Amount' | 'Tokens'): HTMLElement {
  return within(metricGroup()).getByRole('button', { name })
}

/** The card-head total line (the single-subject total). */
function headTotal(): HTMLElement {
  const node = document.querySelector<HTMLElement>(
    '[data-slot="consumption-total"]'
  )
  if (!node) throw new Error('the card head has no total line')
  return node
}

/** The legend slot between the card head and the canvas; it exists in both subjects. */
function legendSlot(): HTMLElement {
  const node = document.querySelector<HTMLElement>(
    '[data-slot="chart-legend-slot"]'
  )
  if (!node) throw new Error('the card has no legend slot')
  return node
}

/** The static dual-subject legend (a `ul`, not a group of buttons). */
function dualSubjectKey(): HTMLElement {
  const node = document.querySelector<HTMLElement>(
    '[data-slot="consumption-dual-key"]'
  )
  if (!node) throw new Error('the dual subject legend is not rendered')
  return node
}

/** The dual subject opens by pressing the second pill from the amount default. */
async function enterDualSubject(user: ReturnType<typeof userEvent.setup>) {
  await user.click(metricPill('Tokens'))
  await waitFor(() => expect(lastSpec().type).toBe('common'))
}

afterEach(() => {
  window.localStorage.clear()
})

describe('consumption distribution subject pills', () => {
  it('opens on the amount subject with two independent pills and the single-subject switch', async () => {
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    const pills = within(metricGroup()).getAllByRole('button')
    expect(pills.map((pill) => pill.textContent)).toEqual(['Amount', 'Tokens'])
    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'true')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'false')
    expect(
      screen.getByRole('button', { name: 'Bar Chart' })
    ).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Models' })).toBeInTheDocument()
    expect(lastSpec().yField).toBe('Usage')
    expect(lastSpec().type).toBe('bar')
    expect(headTotal().textContent).toContain('$')
  })

  it('presses both pills for the dual chart instead of offering a third option', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await enterDualSubject(user)

    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'true')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'true')
    const spec = lastSpec()
    expect(spec.type).toBe('common')
    expect(spec.series?.map((series) => series.yField)).toEqual([
      'Amount',
      'Tokens',
    ])
    expect(spec.legends?.visible).toBe(false)
    // The dual subject has no model breakdown: filtering by model would empty
    // the two total series.
    expect(JSON.stringify(spec.data)).not.toContain('Model')
    expect(screen.queryByRole('group', { name: 'Models' })).toBeNull()
    // The card head keeps the original bar/area switch: the shape pills are
    // not replaced by per-subject pills when the dual subject opens.
    const shape = screen.getByRole('group', { name: 'Bar shape' })
    expect(
      within(shape)
        .getAllByRole('button')
        .map((pill) => pill.textContent)
    ).toEqual(['Bar Chart', 'Area Chart'])
    expect(
      within(shape).getByRole('button', { name: 'Bar Chart' })
    ).toHaveAttribute('aria-pressed', 'true')
    // The legend slot explains both subjects with two dots and both totals;
    // the card head keeps only the badge and the title.
    expect(legendSlot()).toContainElement(dualSubjectKey())
    expect(document.querySelector('[data-slot="consumption-total"]')).toBeNull()
  })

  it('plots the Token subject alone after the amount pill is unpressed', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await enterDualSubject(user)
    await user.click(metricPill('Amount'))

    await waitFor(() => expect(lastSpec().yField).toBe('Tokens'))
    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'false')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'true')
    // The Token subject keeps the model breakdown and the bar/area switch.
    expect(lastSpec().type).toBe('bar')
    expect(screen.getByRole('group', { name: 'Models' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Bar Chart' })
    ).toBeInTheDocument()
    // The shape group stays visible in the single subject too.
    expect(screen.getByRole('group', { name: 'Bar shape' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Area Chart' }))
    await waitFor(() => expect(lastSpec().type).toBe('area'))
    expect(lastSpec().yField).toBe('Tokens')
  })

  it('keeps at least one subject pill pressed when the only pressed pill is clicked', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    // From the amount-only default: pressing Amount is a no-op.
    await user.click(metricPill('Amount'))
    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'true')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'false')
    expect(lastSpec().yField).toBe('Usage')

    // Token-only: pressing Tokens again keeps it pressed.
    await enterDualSubject(user)
    await user.click(metricPill('Amount'))
    await waitFor(() => expect(lastSpec().yField).toBe('Tokens'))
    await user.click(metricPill('Tokens'))
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'true')
    expect(lastSpec().yField).toBe('Tokens')
  })

  it('returns to the amount subject and its model legend when both pills end up separate', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await enterDualSubject(user)
    await user.click(metricPill('Tokens'))

    await waitFor(() => expect(lastSpec().type).toBe('bar'))
    expect(lastSpec().yField).toBe('Usage')
    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'true')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('group', { name: 'Models' })).toBeInTheDocument()
    expect(
      document.querySelector('[data-slot="consumption-dual-key"]')
    ).toBeNull()
  })

  it('switches the card-head total with the single subject', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    const amountTotal = headTotal().textContent
    await enterDualSubject(user)
    await user.click(metricPill('Amount'))

    await waitFor(() => expect(headTotal().textContent).not.toBe(amountTotal))
    expect(headTotal().textContent).toContain('2,597,294')
  })

  it('shows the static subject legend with two dots and both totals in the legend slot when both pills are pressed', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await enterDualSubject(user)

    const key = await waitFor(() => dualSubjectKey())
    expect(within(key).getAllByRole('listitem')).toHaveLength(2)
    expect(within(key).getByText('Amount')).toBeInTheDocument()
    expect(within(key).getByText('Tokens')).toBeInTheDocument()
    expect(key.textContent).toContain('$')
    expect(key.textContent).toContain('2,597,294')

    // It explains the chart from the legend slot above the canvas, not from the
    // card head.
    expect(legendSlot()).toContainElement(key)

    // The dots must carry the colours the dual spec paints its two areas with.
    const specColors = lastSpec().color as string[]
    const dots = [...key.querySelectorAll<HTMLElement>('[aria-hidden="true"]')]
    expect(dots).toHaveLength(2)
    expect(dots.map((dot) => dot.style.backgroundColor)).toEqual(
      specColors.map((hex) => rgbStyle(hex))
    )
  })

  it('keeps the same legend slot and padding when the dual subject replaces the model legend', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    const singleSlot = legendSlot()
    const slotIndex = [...(singleSlot.parentElement?.children ?? [])].indexOf(
      singleSlot
    )
    expect(
      within(singleSlot).getByRole('group', { name: 'Models' })
    ).toBeInTheDocument()
    expect(singleSlot).toHaveClass('px-2', 'pt-1.5', 'sm:px-4', 'sm:pt-2')

    await enterDualSubject(user)

    const dualSlot = await waitFor(() => {
      const slot = legendSlot()
      if (!within(slot).queryByRole('list')) {
        throw new Error('the dual subject legend is not in the slot yet')
      }
      return slot
    })
    const dualIndex = [...(dualSlot.parentElement?.children ?? [])].indexOf(
      dualSlot
    )
    // Same DOM node, same place in the card, same padding: only the content of
    // the slot changes with the subject, so the legend never jumps.
    expect(dualSlot).toBe(singleSlot)
    expect(dualIndex).toBe(slotIndex)
    expect(dualSlot).toHaveClass('px-2', 'pt-1.5', 'sm:px-4', 'sm:pt-2')
    expect(within(dualSlot).queryByRole('group', { name: 'Models' })).toBeNull()
  })

  it('maps the stored three-state preference onto the two pills', async () => {
    window.localStorage.setItem(
      'dashboard_models_chart_preferences',
      JSON.stringify({ consumptionDistributionMetric: 'both' })
    )
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'true')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'true')
    expect(lastSpec().type).toBe('common')
    window.localStorage.removeItem('dashboard_models_chart_preferences')
  })

  it('starts on the saved token-only subject and degrades an unknown value to amount', async () => {
    window.localStorage.setItem(
      'dashboard_models_chart_preferences',
      JSON.stringify({ consumptionDistributionMetric: 'tokens' })
    )
    const { unmount } = renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'false')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'true')
    expect(lastSpec().yField).toBe('Tokens')
    unmount()

    window.localStorage.setItem(
      'dashboard_models_chart_preferences',
      JSON.stringify({ consumptionDistributionMetric: 'amount' })
    )
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'true')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'false')
    expect(lastSpec().yField).toBe('Usage')
    window.localStorage.removeItem('dashboard_models_chart_preferences')
  })

  it('formats both subjects in the dashboard unit system', async () => {
    const user = userEvent.setup()
    setDashboardNumberUnits('en')
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={modelUsage()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await enterDualSubject(user)

    const key = await waitFor(() => dualSubjectKey())
    expect(key.textContent).toContain('2.6M')
  })
})

describe('subject pill selection mapping', () => {
  it('reads the stored metric as a pill selection and degrades unknown values', () => {
    expect(consumptionMetricSelection('quota')).toEqual({
      quota: true,
      tokens: false,
    })
    expect(consumptionMetricSelection('tokens')).toEqual({
      quota: false,
      tokens: true,
    })
    expect(consumptionMetricSelection('both')).toEqual({
      quota: true,
      tokens: true,
    })
    expect(
      consumptionMetricSelection(
        'amount' as unknown as Parameters<typeof consumptionMetricSelection>[0]
      )
    ).toEqual({ quota: true, tokens: false })
  })

  it('writes the pill selection back as the stored metric and never empties it', () => {
    // Pressing an unpressed pill adds it, so the pair becomes the dual subject.
    expect(toggleConsumptionMetricSubject('quota', 'tokens')).toBe('both')
    expect(toggleConsumptionMetricSubject('tokens', 'quota')).toBe('both')
    // Pressing a pressed pill removes it while the other one stays.
    expect(toggleConsumptionMetricSubject('both', 'quota')).toBe('tokens')
    expect(toggleConsumptionMetricSubject('both', 'tokens')).toBe('quota')
    // The only pressed pill cannot be cleared.
    expect(toggleConsumptionMetricSubject('quota', 'quota')).toBe('quota')
    expect(toggleConsumptionMetricSubject('tokens', 'tokens')).toBe('tokens')
  })
})

describe('consumption distribution stored preference', () => {
  it('keeps the theme number-unit key out of the chart preference record', () => {
    setDashboardNumberUnits('en')
    expect(
      window.localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)
    ).toBe('en')
    expect(
      window.localStorage.getItem('dashboard_models_chart_preferences')
    ).toBeNull()
  })
})
