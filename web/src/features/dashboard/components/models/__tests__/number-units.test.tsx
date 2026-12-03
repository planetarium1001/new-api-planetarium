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
 * Dashboard number units on the model-analytics page (U05 / ac-8, ac-9).
 *
 * The dashboard defaults to the plain grouped number: a stat card writes
 * `2,597,294`, never a compact `2.6M` that appears only after the value grows
 * past some character count. Turning the dashboard units on rewrites the same
 * numbers as `2.6M` / `259.73万` — cards, chart totals and chart axes together —
 * without touching the workbench scope or any money value.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useThemeCustomization } from '@/context/theme-customization-provider'
import { getUserQuotaDates } from '@/features/dashboard/api'
import { formatQuota } from '@/lib/format'

import { ConsumptionDistributionChart } from '../consumption-distribution-chart'
import { LogStatCards } from '../log-stat-cards'
import { ModelCharts } from '../model-charts'
import {
  MODEL_USAGE_COUNT_TOTAL,
  MODEL_USAGE_QUOTA_TOTAL,
  MODEL_USAGE_TOKEN_TOTAL,
  makeModelUsageRows,
  renderWithDashboardProviders,
  setDashboardNumberUnits,
  type DashboardNumberUnitsPreference,
} from './dashboard-test-utils'

interface ChartSpecFixture {
  type?: string
  data?: Array<{ id?: string; values?: Array<Record<string, unknown>> }>
  axes?: Array<{
    orient?: string
    label?: { formatMethod?: (value: number) => string }
  }>
  tooltip?: {
    mark?: {
      content?: Array<{ value?: (datum: Record<string, unknown>) => unknown }>
    }
  }
}

const chart = vi.hoisted(() =>
  vi.fn((_props: { spec: ChartSpecFixture }) => null)
)
vi.mock('@visactor/react-vchart', () => ({ VChart: chart }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))
vi.mock('@/features/dashboard/api', () => ({ getUserQuotaDates: vi.fn() }))

/**
 * A control that switches the dashboard scope from inside the providers, used
 * to prove a preference change re-renders an already-mounted card.
 */
function DashboardNumberUnitsSwitch(props: {
  preference: DashboardNumberUnitsPreference
}) {
  const { setNumberUnitsDashboard } = useThemeCustomization()
  return (
    <button
      type='button'
      onClick={() => setNumberUnitsDashboard(props.preference)}
    >
      Use {props.preference} dashboard units
    </button>
  )
}

function lastSpec(): ChartSpecFixture {
  const call = chart.mock.calls.at(-1)
  if (!call) throw new Error('the chart was never rendered')
  return call[0].spec
}

/** One stat card, addressed by its accessible title. */
function statCard(title: string): HTMLElement {
  return screen.getByRole('group', { name: title })
}

/** What the trend tab's mark tooltip writes for one model bucket. */
function modelTrendCountLabel(count: number): string {
  const row = lastSpec().tooltip?.mark?.content?.[0]
  if (typeof row?.value !== 'function') {
    throw new Error('the trend tooltip has no count row')
  }
  return String(row.value({ Model: 'model-a', Count: count }))
}

/** The axis label formatter of the rendered chart, by orientation. */
function axisFormatter(orient: 'left' | 'right'): (value: number) => string {
  const axis = lastSpec().axes?.find((item) => item.orient === orient)
  const formatMethod = axis?.label?.formatMethod
  if (!formatMethod) throw new Error(`the ${orient} axis has no formatter`)
  return formatMethod
}

beforeEach(() => {
  vi.mocked(getUserQuotaDates).mockResolvedValue({
    success: true,
    data: makeModelUsageRows(),
  } as never)
})

afterEach(() => {
  window.localStorage.clear()
})

/** Metric pill inside the card-head subject group, scoped by group name. */
function metricPill(name: string): HTMLElement {
  const group = screen.getByRole('group', { name: 'Value metric' })
  return within(group).getByRole('button', { name })
}

describe('dashboard stat cards', () => {
  it('writes the full grouped number by default instead of a compact jump', async () => {
    renderWithDashboardProviders(<LogStatCards />)

    const tokens = await screen.findByText('2,597,294')
    expect(tokens).toHaveAttribute('title', '2,597,294')
    expect(
      within(statCard('Total Count')).getByText('13,345')
    ).toBeInTheDocument()

    // A compact value only appeared above a character count; nothing here may
    // shorten a number the reader asked to see in full.
    expect(within(statCard('Total Tokens')).queryByText('2.6M')).toBeNull()
  })

  it('writes the same numbers in the English unit system', async () => {
    setDashboardNumberUnits('en')
    renderWithDashboardProviders(<LogStatCards />)

    const tokens = await screen.findByText('2.6M')
    expect(tokens).toHaveAttribute('title', '2,597,294')
    expect(
      within(statCard('Total Count')).getByText('13.35K')
    ).toBeInTheDocument()
  })

  it('writes the same numbers in the Chinese unit system', async () => {
    setDashboardNumberUnits('zh')
    renderWithDashboardProviders(<LogStatCards />)

    const tokens = await screen.findByText('259.73万')
    expect(tokens).toHaveAttribute('title', '2,597,294')
    expect(
      within(statCard('Total Count')).getByText('1.33万')
    ).toBeInTheDocument()
  })

  it('keeps money on the currency formatter whatever the unit setting is', async () => {
    setDashboardNumberUnits('en')
    renderWithDashboardProviders(<LogStatCards />)

    const quota = await within(statCard('Total Quota')).findByTitle(
      formatQuota(MODEL_USAGE_QUOTA_TOTAL)
    )
    expect(quota.textContent).toBe(formatQuota(MODEL_USAGE_QUOTA_TOTAL))
  })

  it('re-renders immediately when the dashboard preference changes', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <>
        <DashboardNumberUnitsSwitch preference='zh' />
        <LogStatCards />
      </>
    )

    await screen.findByText('2,597,294')
    await user.click(
      screen.getByRole('button', { name: 'Use zh dashboard units' })
    )

    expect(await screen.findByText('259.73万')).toBeInTheDocument()
    expect(screen.queryByText('2,597,294')).toBeNull()
  })
})

describe('dashboard chart numbers', () => {
  it('keeps the model-analytics total and tooltip in full numbers by default', async () => {
    renderWithDashboardProviders(<ModelCharts data={makeModelUsageRows()} />)
    await waitFor(() => expect(chart).toHaveBeenCalled())

    expect(
      screen.getByText(MODEL_USAGE_COUNT_TOTAL.toLocaleString('en-US'))
    ).toBeInTheDocument()
    expect(modelTrendCountLabel(MODEL_USAGE_COUNT_TOTAL)).toBe('13,345')
  })

  it('follows the dashboard units on the total and on the tooltip', async () => {
    setDashboardNumberUnits('zh')
    renderWithDashboardProviders(<ModelCharts data={makeModelUsageRows()} />)
    await waitFor(() => expect(chart).toHaveBeenCalled())

    expect(screen.getByText('1.33万')).toBeInTheDocument()
    expect(modelTrendCountLabel(MODEL_USAGE_COUNT_TOTAL)).toBe('1.33万')
  })

  it('follows the dashboard units on the consumption amount total', async () => {
    setDashboardNumberUnits('en')
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    // Money stays money: the amount total is the currency formatter, and the
    // quantity formatter never reaches it.
    const total = screen.getByText(/^\$/)
    expect(total).toHaveTextContent(/^\$\d/)
    expect(total).not.toHaveTextContent('M')
  })

  it('keeps the Token axis in full numbers while the dashboard units are off', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    // Amount is selected by default; pick Tokens (dual), then drop Amount so the
    // card shows the Token subject alone. Queries stay scoped to the subject
    // group so the always-visible shape group cannot be mistaken for it.
    await user.click(metricPill('Tokens'))
    await user.click(metricPill('Amount'))
    await waitFor(() =>
      expect(axisFormatter('left')(MODEL_USAGE_TOKEN_TOTAL)).toBe('2,597,294')
    )
  })

  it('formats the Token axis with the page units once the Token metric is on', async () => {
    const user = userEvent.setup()
    setDashboardNumberUnits('zh')
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await user.click(metricPill('Tokens'))
    await user.click(metricPill('Amount'))
    await waitFor(() =>
      expect(axisFormatter('left')(MODEL_USAGE_TOKEN_TOTAL)).toBe('259.73万')
    )
  })
})

describe('dashboard units scope isolation', () => {
  it('does not follow the workbench preference', async () => {
    window.localStorage.setItem('newapi:theme:v1:number-units-workbench', 'zh')
    renderWithDashboardProviders(<ModelCharts data={makeModelUsageRows()} />)
    await waitFor(() => expect(chart).toHaveBeenCalled())

    // The dashboard is still off: a workbench preference never leaks into it.
    expect(screen.getByText('13,345')).toBeInTheDocument()
  })
})

describe('dashboard render outside the provider', () => {
  it('falls back to the dashboard default (off) when no preference exists', async () => {
    render(<ModelCharts data={makeModelUsageRows()} />)
    await waitFor(() => expect(chart).toHaveBeenCalled())

    expect(screen.getByText('13,345')).toBeInTheDocument()
  })
})
