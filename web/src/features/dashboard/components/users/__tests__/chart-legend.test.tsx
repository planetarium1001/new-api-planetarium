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
 * User chart legend + palette (U07 / ac-5).
 *
 * Both user cards draw the same top users in the same colours; each card owns
 * its legend so hiding a user in the ranking does not silently hide them in the
 * trend. The colours come from the flavor palette (`useChartPalette`), which in
 * a token-less jsdom document resolves to the documented `:root` fallback.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  QuotaDataItem,
  UserChartsFilters,
} from '@/features/dashboard/types'
import { api } from '@/lib/api'
import { CHART_PALETTE_FALLBACK } from '@/lib/colors'

import { UserCharts } from '../user-charts'

interface ChartSpecFixture {
  type?: string
  xField?: string
  direction?: string
  color?: { specified?: Record<string, string> }
  legends?: unknown
  data?: Array<{ id?: string; values?: Array<Record<string, unknown>> }>
}

const chart = vi.hoisted(() =>
  vi.fn((_props: { spec: ChartSpecFixture }) => null)
)
vi.mock('@visactor/react-vchart', () => ({ VChart: chart }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

const FILTERS: UserChartsFilters = {
  timeGranularity: 'hour',
  selectedRange: 1,
  topUserLimit: 10,
}

/** Two users over eight hours; bob spends twice as much as alice. */
function userUsage(): QuotaDataItem[] {
  const first = new Date('2025-12-31T20:00:00').getTime() / 1000
  const rows: QuotaDataItem[] = []
  for (let hour = 0; hour < 8; hour += 1) {
    rows.push({
      created_at: first + hour * 3600,
      username: 'alice',
      model_name: 'model-a',
      quota: (hour + 1) * 100_000,
      count: hour + 1,
    })
    rows.push({
      created_at: first + hour * 3600,
      username: 'bob',
      model_name: 'model-a',
      quota: (hour + 1) * 200_000,
      count: hour + 1,
    })
  }
  return rows
}

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: Infinity },
    },
  })
}

function renderUserCharts() {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <UserCharts filters={FILTERS} onFiltersChange={() => undefined} />
    </QueryClientProvider>
  )
}

/** The rendered spec of the ranking card (horizontal) or the trend card. */
function specOf(kind: 'rank' | 'trend'): ChartSpecFixture {
  const matches = chart.mock.calls
    .map((call) => call[0].spec)
    .filter((spec) =>
      kind === 'rank' ? spec.direction === 'horizontal' : spec.xField === 'Time'
    )
  const last = matches.at(-1)
  if (!last) throw new Error(`the ${kind} chart was never rendered`)
  return last
}

function rankedUsers(spec: ChartSpecFixture): string[] {
  const values = spec.data?.[0]?.values ?? []
  return [...new Set(values.map((row) => String(row.User)))]
}

/** `#rrggbb` → the `rgb()` form jsdom reports for an inline style. */
function rgbStyle(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16)
  const red = (value >> 16) & 255
  const green = (value >> 8) & 255
  const blue = value & 255
  return `rgb(${red}, ${green}, ${blue})`
}

function cardLegends(): HTMLElement[] {
  return screen.getAllByRole('group', { name: 'Users' })
}

beforeEach(() => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: userUsage() },
  } as never)
})

describe('user chart card legends', () => {
  it('paints both charts from the flavor palette with no built-in legend', async () => {
    renderUserCharts()
    await waitFor(() => expect(chart).toHaveBeenCalledTimes(2))

    const rank = specOf('rank')
    const trend = specOf('trend')
    const expected = {
      bob: CHART_PALETTE_FALLBACK[0],
      alice: CHART_PALETTE_FALLBACK[1],
    }

    expect(rank.color?.specified).toEqual(expected)
    expect(trend.color?.specified).toEqual(expected)
    expect(rank.legends).toEqual({ visible: false })
    expect(trend.legends).toEqual({ visible: false })
  })

  it('renders one legend per card, in ranking order and with the spec colours', async () => {
    renderUserCharts()
    await waitFor(() => expect(chart).toHaveBeenCalledTimes(2))

    const legends = cardLegends()
    expect(legends).toHaveLength(2)
    for (const legend of legends) {
      const chips = within(legend).getAllByRole('button')
      expect(chips.map((chip) => chip.textContent)).toEqual(['bob', 'alice'])
      const dots = chips.map((chip) =>
        chip.querySelector<HTMLElement>('span[aria-hidden="true"]')
      )
      expect(dots[0]?.style.backgroundColor).toBe(
        rgbStyle(CHART_PALETTE_FALLBACK[0])
      )
      expect(dots[1]?.style.backgroundColor).toBe(
        rgbStyle(CHART_PALETTE_FALLBACK[1])
      )
    }
  })

  it('filters only the card whose legend was clicked', async () => {
    const user = userEvent.setup()
    renderUserCharts()
    await waitFor(() => expect(chart).toHaveBeenCalledTimes(2))
    expect(rankedUsers(specOf('rank'))).toEqual(['bob', 'alice'])

    const [rankLegend] = cardLegends()
    await user.click(within(rankLegend).getByRole('button', { name: 'bob' }))

    // The ranking draws bob alone; the trend card has its own selection state.
    await waitFor(() => expect(rankedUsers(specOf('rank'))).toEqual(['bob']))
    expect(rankedUsers(specOf('trend'))).toEqual(['bob', 'alice'])
  })

  it('returns to every user when the last visible one is hidden', async () => {
    const user = userEvent.setup()
    renderUserCharts()
    await waitFor(() => expect(chart).toHaveBeenCalledTimes(2))

    const [rankLegend] = cardLegends()
    await user.click(within(rankLegend).getByRole('button', { name: 'alice' }))
    await waitFor(() => expect(rankedUsers(specOf('rank'))).toEqual(['alice']))

    await user.click(within(rankLegend).getByRole('button', { name: 'alice' }))
    await waitFor(() =>
      expect([...rankedUsers(specOf('rank'))].sort()).toEqual(['alice', 'bob'])
    )
  })
})
