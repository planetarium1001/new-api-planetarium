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
 * PRD ac-11 data contract: the square reads performance with **one** batched
 * summary request per page (`recent_model`), never one request per card, and
 * the admin-only usage endpoint stays untried for visitors who cannot read it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import {
  buildSquarePerfMap,
  useSquarePerf,
  useSquareUsage,
} from '../hooks/use-square-data'

let queryClient: QueryClient

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
})

afterEach(() => {
  queryClient.clear()
  vi.restoreAllMocks()
  useAuthStore.setState({ auth: { user: null } } as never)
})

function wrapper(props: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      {props.children}
    </QueryClientProvider>
  )
}

function setRole(role: number) {
  useAuthStore.setState({
    auth: {
      user: { id: 1, username: 'user', role, status: 1, group: 'default' },
    },
  } as never)
}

describe('buildSquarePerfMap', () => {
  it('merges the summary models with the idle-model series map', () => {
    const map = buildSquarePerfMap(
      [
        {
          model_name: 'active',
          avg_latency_ms: 1200,
          success_rate: 99.8,
          avg_tps: 42,
        },
      ],
      { idle: [{ ts: 3600, success_rate: 100 }] }
    )

    expect(map.get('active')?.success_rate).toBe(99.8)
    expect(map.get('active')?.recent_success_series).toBeUndefined()
    expect(map.get('idle')?.success_rate).toBeUndefined()
    expect(map.get('idle')?.recent_success_series).toEqual([
      { ts: 3600, success_rate: 100 },
    ])
  })

  it('keeps both the window metrics and the series when a model has both', () => {
    const map = buildSquarePerfMap(
      [
        {
          model_name: 'model',
          avg_latency_ms: 900,
          success_rate: 100,
          avg_tps: 12,
        },
      ],
      { model: [{ ts: 3600, success_rate: 0 }] }
    )

    expect(map.get('model')).toEqual({
      avg_latency_ms: 900,
      success_rate: 100,
      avg_tps: 12,
      recent_success_series: [{ ts: 3600, success_rate: 0 }],
    })
  })

  it('returns an empty map when the payload has nothing', () => {
    expect(buildSquarePerfMap(undefined, undefined).size).toBe(0)
    expect(buildSquarePerfMap([], {}).size).toBe(0)
  })
})

describe('useSquarePerf', () => {
  it('requests the summary once for the whole page instead of once per model', async () => {
    const request = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        success: true,
        data: {
          models: [
            {
              model_name: 'a',
              avg_latency_ms: 1000,
              success_rate: 100,
              avg_tps: 10,
            },
          ],
          recent_success_series: {},
        },
      },
    })

    const { result } = renderHook(() => useSquarePerf(['a', 'b', 'c']), {
      wrapper,
    })

    await waitFor(() => expect(result.current.perfMap.size).toBe(1))
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith('/api/perf-metrics/summary', {
      params: { hours: 24, recent_model: ['a', 'b', 'c'] },
      paramsSerializer: { indexes: null },
    })
  })

  it('issues no request when the page has no models', async () => {
    const request = vi.spyOn(api, 'get').mockResolvedValue({ data: {} })
    const { result } = renderHook(() => useSquarePerf([]), { wrapper })

    expect(result.current.perfMap.size).toBe(0)
    expect(result.current.isLoading).toBe(false)
    expect(request).not.toHaveBeenCalled()
  })

  it('surfaces a failed summary as an error without throwing', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new Error('unavailable'))
    const { result } = renderHook(() => useSquarePerf(['a']), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.perfMap.size).toBe(0)
  })
})

describe('useSquareUsage', () => {
  it('does not request the admin-only endpoint for a normal user', async () => {
    setRole(1)
    const request = vi.spyOn(api, 'get').mockResolvedValue({ data: {} })

    const { result } = renderHook(() => useSquareUsage(7), { wrapper })

    expect(result.current.isAdmin).toBe(false)
    expect(result.current.usageMap.size).toBe(0)
    expect(result.current.isLoading).toBe(false)
    expect(request).not.toHaveBeenCalled()
  })

  it('reads the per-model usage for an admin', async () => {
    setRole(10)
    const request = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        success: true,
        data: [{ model_name: 'a', requests: 12, tokens: 340 }],
      },
    })

    const { result } = renderHook(() => useSquareUsage(7), { wrapper })

    await waitFor(() => expect(result.current.usageMap.size).toBe(1))
    expect(result.current.usageMap.get('a')).toEqual({
      model_name: 'a',
      requests: 12,
      tokens: 340,
    })
    expect(request).toHaveBeenCalledWith('/api/models/square_usage', {
      params: { days: 7 },
    })
  })
})
