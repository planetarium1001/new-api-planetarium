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
 * User-analytics number formatting (U05 / ac-9).
 *
 * Every number on the user page is a quota amount, so the dashboard quantity
 * units must not reach it: the axis and label formatters stay the currency ones
 * whatever the number-unit preference says. This test pins that boundary — it
 * is the "does not leak" half of "the dashboard follows its own setting".
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { getUserQuotaDataByUsers } from '@/features/dashboard/api'
import type { UserChartsFilters } from '@/features/dashboard/types'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'

import { UserCharts } from '../user-charts'

interface AxisSpec {
  label?: { formatMethod?: (value: number) => string }
}

interface ChartSpecFixture {
  label?: { formatMethod?: (value: number) => string }
  axes?: AxisSpec[]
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
vi.mock('@/features/dashboard/api', () => ({
  getUserQuotaDataByUsers: vi.fn(),
}))

const FILTERS: UserChartsFilters = {
  timeGranularity: 'hour',
  selectedRange: 1,
  topUserLimit: 10,
}

/** The one quota amount every axis in this test formats. */
const USER_AMOUNT = 2_497_294

/** A user whose quota makes the money formatter produce a grouped amount. */
const USER_ROWS = [
  {
    user_id: 1,
    username: 'alice',
    created_at: new Date('2025-12-31T20:00:00').getTime() / 1000,
    quota: USER_AMOUNT,
    token_used: 40_000,
    count: 7,
  },
]

function renderUserCharts() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: Infinity },
    },
  })
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ThemeCustomizationProvider>
          <UserCharts filters={FILTERS} onFiltersChange={() => undefined} />
        </ThemeCustomizationProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

/** Every axis-label formatter the user page rendered. */
function axisFormatters(): Array<(value: number) => string> {
  const formatters: Array<(value: number) => string> = []
  for (const call of chart.mock.calls) {
    const spec = call[0].spec
    if (spec.label?.formatMethod) formatters.push(spec.label.formatMethod)
    for (const axis of spec.axes ?? []) {
      if (axis.label?.formatMethod) formatters.push(axis.label.formatMethod)
    }
  }
  return formatters
}

async function waitForUserCharts(): Promise<void> {
  await waitFor(() => {
    expect(chart).toHaveBeenCalledTimes(2)
    expect(axisFormatters().length).toBeGreaterThan(0)
  })
}

beforeEach(() => {
  vi.mocked(getUserQuotaDataByUsers).mockResolvedValue({
    success: true,
    data: USER_ROWS,
  } as never)
  window.localStorage.clear()
})

afterEach(() => {
  window.localStorage.clear()
})

/** Render the page and collect what every axis writes for one amount. */
async function axisLabelsFor(units: 'off' | 'en'): Promise<string[]> {
  if (units === 'off') {
    window.localStorage.removeItem(THEME_STORAGE_KEYS.numberUnitsDashboard)
  } else {
    window.localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsDashboard, units)
  }
  const view = renderUserCharts()
  await waitForUserCharts()
  const labels = axisFormatters().map((format) => format(USER_AMOUNT))
  view.unmount()
  chart.mockClear()
  return labels
}

describe('user analytics numbers', () => {
  it('writes user amounts with the currency formatter', async () => {
    const labels = await axisLabelsFor('off')

    expect(labels.length).toBeGreaterThan(0)
    for (const label of labels) {
      expect(label).toMatch(/^\$/)
      expect(label).not.toMatch(/[KMBT万]/)
    }
  })

  it('leaves the user amounts untouched when the dashboard units are on', async () => {
    const off = await axisLabelsFor('off')
    const on = await axisLabelsFor('en')

    expect(on).toEqual(off)
  })
})
