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
 * Model/flow filter dialog quick ranges (PRD ac-3 / ac-4 / ac-5).
 *
 * The dialog now offers the same four spans as the workbench switch — 1 day,
 * 7 days, 30 days and 1 year — and pairs each one with a granularity the card
 * can actually draw. The one-year span is clamped to the site's
 * `log_max_range_days` before it is applied, so a site with a smaller cap never
 * sends the backend a range it will reject with a 400. The range the dialog
 * opens with and the range Reset applies are clamped the same way.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  DEFAULT_DASHBOARD_CHART_PREFERENCES,
  TIME_RANGE_PRESETS,
} from '@/features/dashboard/constants'
import { buildDefaultDashboardFilters } from '@/features/dashboard/lib'
import type {
  DashboardChartPreferences,
  DashboardFilters,
} from '@/features/dashboard/types'
import { api } from '@/lib/api'
import { STATUS_STORAGE_KEY } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

import { ModelsFilter } from '../models-filter-dialog'

// jsdom has no Web Animations API; Base UI's scroll area reads it when the
// dialog settles, which would surface as an unhandled error after the test.
const originalGetAnimations = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'getAnimations'
)

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
    configurable: true,
    value: () => [],
  })
})

afterAll(() => {
  if (originalGetAnimations) {
    Object.defineProperty(
      HTMLElement.prototype,
      'getAnimations',
      originalGetAnimations
    )
    return
  }
  Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
})

/** A normal account: the admin-only fields stay out of the way. */
const CURRENT_FILTERS: DashboardFilters = buildDefaultDashboardFilters(
  DEFAULT_DASHBOARD_CHART_PREFERENCES
)

/** A returning reader whose saved default is the one-year range. */
const ONE_YEAR_PREFERENCES: DashboardChartPreferences = {
  ...DEFAULT_DASHBOARD_CHART_PREFERENCES,
  defaultTimeRangeDays: 365,
  defaultTimeGranularity: 'week',
}

/** Day span the applied filters ask the log endpoints for. */
function appliedSpanDays(filters: DashboardFilters): number {
  const start = filters.start_timestamp?.getTime() ?? 0
  const end = filters.end_timestamp?.getTime() ?? 0
  return Math.round((end - start) / 86_400_000)
}

/**
 * `/api/status` is the dialog's only request; the cap is optional there.
 *
 * A reported cap is also written to the cached snapshot, because `useStatus`
 * seeds its first render from it — the path a returning visitor takes.
 * Without it the first render races the query and the dialog would start from
 * the 365-day fallback.
 */
function mockStatus(logMaxRangeDays?: number) {
  if (logMaxRangeDays !== undefined) {
    window.localStorage.setItem(
      STATUS_STORAGE_KEY,
      JSON.stringify({
        system_name: 'Planetarium',
        log_max_range_days: logMaxRangeDays,
      })
    )
  }
  return vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
    if (url === '/api/status') {
      return {
        data: {
          success: true,
          data: {
            system_name: 'Planetarium',
            ...(logMaxRangeDays === undefined
              ? {}
              : { log_max_range_days: logMaxRangeDays }),
          },
        },
      } as never
    }
    throw new Error(`Unexpected request: ${url}`)
  })
}

interface RenderFilterOptions {
  preferences?: DashboardChartPreferences
  /** Omit to render the dialog with no applied range: it uses its defaults. */
  currentFilters?: DashboardFilters
  onFilterChange?: ReturnType<typeof vi.fn<(filters: DashboardFilters) => void>>
}

function renderFilter(options: RenderFilterOptions = {}) {
  const onFilterChange =
    options.onFilterChange ?? vi.fn<(filters: DashboardFilters) => void>()
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: Infinity },
    },
  })
  render(
    <QueryClientProvider client={client}>
      <ModelsFilter
        preferences={options.preferences ?? DEFAULT_DASHBOARD_CHART_PREFERENCES}
        currentFilters={options.currentFilters}
        onFilterChange={onFilterChange}
      />
    </QueryClientProvider>
  )
  return { onFilterChange }
}

async function openFilterDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Filter' }))
  return screen.findByRole('dialog')
}

beforeEach(() => {
  window.localStorage.clear()
  useAuthStore.setState(useAuthStore.getInitialState(), true)
})

afterEach(() => {
  window.localStorage.clear()
  useAuthStore.setState(useAuthStore.getInitialState(), true)
})

describe('dashboard filter quick ranges', () => {
  it('offers the four unified quick ranges and none of the retired presets', async () => {
    mockStatus()
    const user = userEvent.setup()
    renderFilter({ currentFilters: CURRENT_FILTERS })
    const dialog = await openFilterDialog(user)

    expect(TIME_RANGE_PRESETS.map((preset) => preset.label)).toEqual([
      '1 Day',
      '7 Days',
      '30 Days',
      '1 Year',
    ])
    const quickRange = screen.getByText('Quick Range').parentElement
    expect(quickRange).toBeInstanceOf(HTMLElement)
    expect(
      within(quickRange as HTMLElement)
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual(['1 Day', '7 Days', '30 Days', '1 Year'])
    expect(within(dialog).queryByRole('button', { name: '14 Days' })).toBeNull()
    expect(within(dialog).queryByRole('button', { name: '29 Days' })).toBeNull()
  })

  it('pairs every quick range with the granularity the backend groups by', async () => {
    mockStatus()
    const user = userEvent.setup()
    renderFilter({ currentFilters: CURRENT_FILTERS })
    const dialog = await openFilterDialog(user)
    const granularity = within(dialog).getByRole('combobox')

    await user.click(within(dialog).getByRole('button', { name: '7 Days' }))
    expect(granularity).toHaveTextContent('Day')

    // A month or a year per day would be more points than the card can draw, so
    // both read per week.
    await user.click(within(dialog).getByRole('button', { name: '30 Days' }))
    expect(granularity).toHaveTextContent('Week')

    await user.click(within(dialog).getByRole('button', { name: '1 Year' }))
    expect(granularity).toHaveTextContent('Week')

    await user.click(within(dialog).getByRole('button', { name: '1 Day' }))
    expect(granularity).toHaveTextContent('Hour')
  })

  it('clamps the one-year range to the site cap and explains it in the title', async () => {
    mockStatus(30)
    const user = userEvent.setup()
    const { onFilterChange } = renderFilter({
      currentFilters: CURRENT_FILTERS,
    })
    const dialog = await openFilterDialog(user)

    const oneYear = within(dialog).getByRole('button', { name: '1 Year' })
    await waitFor(() =>
      expect(oneYear).toHaveAttribute(
        'title',
        'The time range cannot exceed 30 days'
      )
    )
    // A preset inside the cap is applied as-is, so it needs no explanation.
    expect(
      within(dialog).getByRole('button', { name: '30 Days' })
    ).not.toHaveAttribute('title')

    await user.click(oneYear)
    await user.click(
      within(dialog).getByRole('button', { name: 'Apply Filters' })
    )

    const applied = onFilterChange.mock.calls[0]?.[0] as DashboardFilters
    expect(appliedSpanDays(applied)).toBe(30)
    expect(applied.time_granularity).toBe('week')
  })
})

describe('dashboard filter default range clamp', () => {
  it('clamps Reset to the site cap when the saved default is one year', async () => {
    mockStatus(30)
    const user = userEvent.setup()
    // The applied range still carries the unclamped one-year default, which is
    // what a cold start produced before `/api/status` reported the cap.
    const { onFilterChange } = renderFilter({
      preferences: ONE_YEAR_PREFERENCES,
      currentFilters: buildDefaultDashboardFilters(ONE_YEAR_PREFERENCES),
    })
    await openFilterDialog(user)

    await user.click(screen.getByRole('button', { name: 'Reset' }))

    const applied = onFilterChange.mock.calls[0]?.[0] as DashboardFilters
    expect(appliedSpanDays(applied)).toBe(30)
    expect(applied.time_granularity).toBe('week')
  })

  it('opens on the clamped default range when no filters are applied yet', async () => {
    mockStatus(30)
    const user = userEvent.setup()
    const { onFilterChange } = renderFilter({
      preferences: ONE_YEAR_PREFERENCES,
    })
    const dialog = await openFilterDialog(user)

    await user.click(
      within(dialog).getByRole('button', { name: 'Apply Filters' })
    )

    const applied = onFilterChange.mock.calls[0]?.[0] as DashboardFilters
    expect(appliedSpanDays(applied)).toBe(30)
    expect(applied.time_granularity).toBe('week')
  })
})
