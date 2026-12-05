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
import type { QueryClient } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { overviewQueryKeys } from '../hooks/use-overview-data'
import { OverviewDashboard } from '../overview-dashboard'
import {
  makeUsageLog,
  makeUsageRows,
  mockOverviewApi,
  renderWithOverviewProviders,
  resetOverviewTestState,
  setOverviewUser,
} from './test-utils'

vi.mock('@visactor/react-vchart', () => ({
  VChart: () => <div data-testid='vchart' />,
}))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

beforeEach(() => {
  resetOverviewTestState()
})

afterEach(() => {
  resetOverviewTestState()
})

function hasQueryKey(client: QueryClient, key: readonly unknown[]): boolean {
  const target = JSON.stringify(key)
  return client
    .getQueryCache()
    .getAll()
    .some((query) => JSON.stringify(query.queryKey) === target)
}

describe('overview query contract', () => {
  it('uses the admin endpoints and design §E query keys for an administrator', async () => {
    setOverviewUser({ role: 10 })
    const get = mockOverviewApi({
      usage: makeUsageRows(),
      recentLogs: [makeUsageLog()],
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
    })

    const { client } = await renderWithOverviewProviders(<OverviewDashboard />)
    await screen.findByRole('heading', { name: 'Usage trend' })

    expect(get).toHaveBeenCalledWith(
      '/api/data',
      expect.objectContaining({
        params: expect.objectContaining({ default_time: 'hour' }),
      })
    )
    expect(get).toHaveBeenCalledWith('/api/data/perf-metrics/summary', {
      params: { hours: 24 },
    })
    expect(get).toHaveBeenCalledWith(expect.stringContaining('/api/log/stat?'))
    expect(get).toHaveBeenCalledWith(
      expect.stringContaining('/api/log?p=1&page_size=5')
    )
    expect(get).toHaveBeenCalledWith('/api/token/?p=1&size=10')
    expect(get).toHaveBeenCalledWith('/api/status')
    expect(get).not.toHaveBeenCalledWith('/api/uptime/status')

    await waitFor(() => {
      expect(
        hasQueryKey(client, overviewQueryKeys.usage('today', 'hour'))
      ).toBe(true)
      expect(hasQueryKey(client, overviewQueryKeys.perf(true))).toBe(true)
      expect(
        hasQueryKey(client, overviewQueryKeys.logStats(true, 'today'))
      ).toBe(true)
      expect(
        hasQueryKey(client, overviewQueryKeys.recentLogs(true, 'today'))
      ).toBe(true)
      expect(hasQueryKey(client, overviewQueryKeys.keys())).toBe(true)
    })
  })

  it('uses the self-scoped endpoints and user key scope for a normal account', async () => {
    setOverviewUser({ role: 1 })
    const get = mockOverviewApi({
      usage: makeUsageRows(),
      recentLogs: [makeUsageLog()],
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
    })

    const { client } = await renderWithOverviewProviders(<OverviewDashboard />)
    await screen.findByRole('heading', { name: 'Usage trend' })

    expect(get).toHaveBeenCalledWith(
      '/api/data/self',
      expect.objectContaining({
        params: expect.objectContaining({ default_time: 'hour' }),
      })
    )
    expect(get).toHaveBeenCalledWith(
      '/api/perf-metrics/summary',
      expect.objectContaining({
        params: expect.objectContaining({ hours: 24 }),
      })
    )
    expect(get).toHaveBeenCalledWith(
      expect.stringContaining('/api/log/self/stat?')
    )
    expect(get).toHaveBeenCalledWith(
      expect.stringContaining('/api/log/self?p=1&page_size=5')
    )
    expect(get).not.toHaveBeenCalledWith(
      '/api/data/perf-metrics/summary',
      expect.anything()
    )

    await waitFor(() => {
      expect(hasQueryKey(client, overviewQueryKeys.perf(false))).toBe(true)
      expect(
        hasQueryKey(client, overviewQueryKeys.logStats(false, 'today'))
      ).toBe(true)
      expect(
        hasQueryKey(client, overviewQueryKeys.recentLogs(false, 'today'))
      ).toBe(true)
    })
  })

  it('swaps the usage query and granularity when the time range changes', async () => {
    setOverviewUser()
    const user = userEvent.setup()
    const get = mockOverviewApi({
      usage: makeUsageRows(),
      recentLogs: [makeUsageLog()],
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
    })

    const { client } = await renderWithOverviewProviders(<OverviewDashboard />)
    await screen.findByRole('heading', { name: 'Usage trend' })

    await user.click(screen.getByRole('button', { name: '7 Days' }))

    await waitFor(() => {
      expect(hasQueryKey(client, overviewQueryKeys.usage('7d', 'day'))).toBe(
        true
      )
      expect(hasQueryKey(client, overviewQueryKeys.logStats(false, '7d'))).toBe(
        true
      )
      expect(
        hasQueryKey(client, overviewQueryKeys.recentLogs(false, '7d'))
      ).toBe(true)
    })
    expect(get).toHaveBeenCalledWith(
      '/api/data/self',
      expect.objectContaining({
        params: expect.objectContaining({ default_time: 'day' }),
      })
    )

    await user.click(screen.getByRole('button', { name: '30 Days' }))
    await waitFor(() => {
      expect(hasQueryKey(client, overviewQueryKeys.usage('30d', 'day'))).toBe(
        true
      )
    })
  })

  it('requests the one-year span with daily buckets when 1 Year is picked', async () => {
    setOverviewUser()
    const user = userEvent.setup()
    const get = mockOverviewApi({
      usage: makeUsageRows(),
      recentLogs: [makeUsageLog()],
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
    })

    const { client } = await renderWithOverviewProviders(<OverviewDashboard />)
    await screen.findByRole('heading', { name: 'Usage trend' })

    const before = Math.floor(Date.now() / 1000)
    await user.click(screen.getByRole('button', { name: '1 Year' }))

    await waitFor(() => {
      expect(hasQueryKey(client, overviewQueryKeys.usage('1y', 'day'))).toBe(
        true
      )
      expect(hasQueryKey(client, overviewQueryKeys.logStats(false, '1y'))).toBe(
        true
      )
      expect(
        hasQueryKey(client, overviewQueryKeys.recentLogs(false, '1y'))
      ).toBe(true)
      expect(
        usageRequests(get).some((params) => params.default_time === 'day')
      ).toBe(true)
    })

    const params = findUsageParams(get, 'day')

    // A year is 365 rolling days, and the end keeps the backend's one-hour
    // buffer so the current hour is included.
    expect(params.end_timestamp - params.start_timestamp).toBe(365 * 86_400)
    expect(Math.abs(params.end_timestamp - (before + 3600))).toBeLessThan(120)
  })

  it('clamps the one-year request to the log cap reported by /api/status', async () => {
    setOverviewUser()
    const user = userEvent.setup()
    const get = mockOverviewApi({
      usage: makeUsageRows(),
      recentLogs: [makeUsageLog()],
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
      status: { log_max_range_days: 30 },
    })

    const { client } = await renderWithOverviewProviders(<OverviewDashboard />)
    // The cap arrives with the shared status query; wait for it so the click
    // below already sees it instead of racing the 365-day fallback.
    await screen.findByText('Service operational')
    await user.click(screen.getByRole('button', { name: '1 Year' }))

    await waitFor(() => {
      expect(
        hasQueryKey(client, overviewQueryKeys.usage('1y', 'day', 30))
      ).toBe(true)
    })

    const params = findUsageParams(get, 'day')

    // The site caps the range at 30 days, so the one-year button asks for 30.
    expect(params.end_timestamp - params.start_timestamp).toBe(30 * 86_400)
  })

  it('requests uptime monitors only when the status page enables them', async () => {
    setOverviewUser()
    const get = mockOverviewApi({
      usage: makeUsageRows(),
      recentLogs: [makeUsageLog()],
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
      status: { uptime_kuma_enabled: true },
      uptime: [
        {
          categoryName: 'Core',
          monitors: [{ name: 'API', uptime: 0.99, status: 1 }],
        },
      ],
    })

    await renderWithOverviewProviders(<OverviewDashboard />)
    await waitFor(() => expect(get).toHaveBeenCalledWith('/api/uptime/status'))
    expect(await screen.findByText('API')).toBeVisible()
  })
})

/** Query parameters of a mocked `/api/data/self` request. */
type UsageRequestParams = {
  start_timestamp: number
  end_timestamp: number
  default_time?: string
}

/**
 * Request configs the mocked `api.get` received.
 *
 * `mockOverviewApi` only declares the URL parameter, so the call tuple is read
 * through a cast instead of widening the shared mock for every overview suite.
 */
function usageRequests(
  get: ReturnType<typeof mockOverviewApi>
): UsageRequestParams[] {
  const calls = get.mock.calls as unknown as [
    string,
    { params?: UsageRequestParams }?,
  ][]
  return calls
    .filter(([url]) => url === '/api/data/self')
    .map(([, config]) => config?.params ?? ({} as UsageRequestParams))
}

/** The `/api/data/self` request carrying the given bucket granularity. */
function findUsageParams(
  get: ReturnType<typeof mockOverviewApi>,
  defaultTime: string
): UsageRequestParams {
  const params = usageRequests(get).find(
    (item) => item.default_time === defaultTime
  )
  if (!params) {
    throw new Error(
      `no /api/data/self request carried default_time=${defaultTime}`
    )
  }
  return params
}
