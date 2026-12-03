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
 * Flow page number units (U05 / ac-9).
 *
 * The Sankey tooltip mixes one money row (quota) with two quantity rows (tokens,
 * requests). Turning the dashboard units on must rewrite only the quantity rows,
 * and the card must take the formatter from the dashboard scope — not from the
 * workbench preference and not from a module-level default.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { getFlowQuotaDates } from '@/features/dashboard/api'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'

import { FlowCharts } from '../flow-charts'

interface ChartSpecFixture {
  tooltip?: {
    mark?: {
      content?: Array<{
        key?: unknown
        value?: unknown
        visible?: (context: { datum: unknown }) => boolean
      }>
    }
  }
  data?: Array<{
    values?: Array<{ links?: Array<Record<string, unknown>> }>
  }>
}

const chart = vi.hoisted(() =>
  vi.fn((_props: { spec: ChartSpecFixture }) => null)
)
vi.mock('@visactor/react-vchart', () => ({ VChart: chart }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))
vi.mock('@/features/dashboard/api', () => ({ getFlowQuotaDates: vi.fn() }))
// jsdom resolves no CSS variables, so the theme colour the Sankey needs for its
// labels never resolves: hand the card the colour it would get in a browser.
vi.mock('@/lib/theme-color', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/theme-color')>()
  return { ...actual, useThemeColor: () => 'rgba(0, 0, 0, 1.00)' }
})

const FLOW_ROW = {
  user_id: 1,
  username: 'alice',
  node_name: 'node-a',
  token_id: 11,
  token_name: 'primary',
  use_group: 'vip',
  channel_id: 101,
  channel_name: 'east',
  model_name: 'gpt-4.1',
  quota: 1_000_000,
  token_used: 40_000,
  count: 2,
}

function renderFlowCharts() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: Infinity },
    },
  })
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ThemeCustomizationProvider>
          <FlowCharts />
        </ThemeCustomizationProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

function lastSpec(): ChartSpecFixture {
  const call = chart.mock.calls.at(-1)
  if (!call) throw new Error('the chart was never rendered')
  return call[0].spec
}

/** One tooltip row of the rendered Sankey, addressed by its label. */
function tooltipRow(label: string): (context: { datum: unknown }) => unknown {
  const content = lastSpec().tooltip?.mark?.content ?? []
  const row = content.find((item) => item.key === label)
  const value = row?.value
  if (typeof value !== 'function') {
    throw new Error(`the tooltip has no ${label} row`)
  }
  return value as (context: { datum: unknown }) => unknown
}

/** The first rendered link datum, which carries quota / tokens / requests. */
function firstLink(): Record<string, unknown> {
  const link = lastSpec().data?.[0]?.values?.[0]?.links?.[0]
  if (!link) throw new Error('the Sankey has no link')
  return link as Record<string, unknown>
}

async function waitForChart(): Promise<void> {
  await waitFor(() => {
    expect(chart).toHaveBeenCalled()
    expect(
      lastSpec().data?.[0]?.values?.[0]?.links?.length ?? 0
    ).toBeGreaterThan(0)
  })
}

beforeEach(() => {
  vi.mocked(getFlowQuotaDates).mockResolvedValue({
    success: true,
    data: [FLOW_ROW],
  } as never)
  window.localStorage.clear()
})

afterEach(() => {
  window.localStorage.clear()
})

describe('flow chart numbers', () => {
  it('writes the token and request tooltip rows in the dashboard units', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsDashboard, 'zh')
    renderFlowCharts()
    await waitForChart()

    await user.click(screen.getByRole('tab', { name: 'By tokens' }))
    await waitFor(() =>
      expect(tooltipRow('Tokens')({ datum: firstLink() })).toBe('4万')
    )
    // Money never takes the quantity formatter.
    expect(String(tooltipRow('Quota')({ datum: firstLink() }))).toContain('$')
  })

  it('keeps the plain grouped numbers while the dashboard scope is off', async () => {
    renderFlowCharts()
    await waitForChart()

    expect(tooltipRow('Tokens')({ datum: firstLink() })).toBe('40,000')
    expect(tooltipRow('Requests')({ datum: firstLink() })).toBe('2')
  })
})
