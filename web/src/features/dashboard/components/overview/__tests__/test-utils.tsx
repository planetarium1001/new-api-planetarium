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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, type RenderResult } from '@testing-library/react'
import i18n from 'i18next'
import { vi } from 'vitest'

import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import type { QuotaDataItem } from '@/features/dashboard/types'
import type { PerformanceSummary } from '@/features/performance-metrics/types'
import type { UsageLog } from '@/features/usage-logs/data/schema'
import type { LogStatistics } from '@/features/usage-logs/types'
import { api } from '@/lib/api'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

/** The four workbench number-unit preferences the theme sheet offers. */
export type TestNumberUnitsPreference = 'off' | 'auto' | 'zh' | 'en'

export const OVERVIEW_STATUS = {
  system_name: 'Planetarium',
  version: '0.9.0',
  announcements_enabled: false,
  api_info_enabled: false,
  faq_enabled: false,
  uptime_kuma_enabled: false,
} as const

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: Infinity },
    },
  })
}

export function makeUsageRows(
  now = Math.floor(Date.now() / 1000)
): QuotaDataItem[] {
  return [
    {
      created_at: now - 3600,
      model_name: 'gpt-5-mini',
      count: 30,
      quota: 1200,
      token_used: 4000,
      cache_read_tokens: 1000,
      cache_creation_tokens: 100,
    },
    {
      created_at: now - 3600,
      model_name: 'claude-sonnet',
      count: 20,
      quota: 2400,
      token_used: 2000,
      cache_read_tokens: 500,
      cache_creation_tokens: 50,
    },
    {
      created_at: now - 7200,
      model_name: 'gpt-5-mini',
      count: 10,
      quota: 600,
      token_used: 1000,
      cache_read_tokens: 100,
      cache_creation_tokens: 0,
    },
  ]
}

export function makeUsageLog(overrides: Partial<UsageLog> = {}): UsageLog {
  const now = Math.floor(Date.now() / 1000)
  return {
    id: 1,
    user_id: 1,
    created_at: now - 60,
    type: 2,
    content: 'consume',
    username: 'dashboard-user',
    token_name: 'default',
    model_name: 'gpt-5-mini',
    quota: 100,
    prompt_tokens: 1000,
    completion_tokens: 500,
    use_time: 1.5,
    is_stream: true,
    channel: 1,
    channel_name: 'openai',
    token_id: 1,
    group: 'default',
    ip: '',
    other: '',
    request_id: 'req-1',
    upstream_request_id: '',
    ...overrides,
  }
}

export function makePerfSummary(
  overrides: Partial<PerformanceSummary> = {}
): PerformanceSummary {
  return { success_rate: 99.2, avg_latency_ms: 1200, avg_tps: 12, ...overrides }
}

export interface OverviewApiOptions {
  usage?: QuotaDataItem[]
  usageFailure?: boolean
  perfSummary?: PerformanceSummary
  perfFailure?: boolean
  logStats?: LogStatistics
  logStatsFailure?: boolean
  recentLogs?: UsageLog[]
  recentLogsFailure?: boolean
  apiKeys?: { id: number; name: string; key: string; status: number }[]
  keysFailure?: boolean
  status?: Record<string, unknown>
  uptime?: { categoryName: string; monitors: unknown[] }[]
  uptimeFailure?: boolean
}

export function mockOverviewApi(options: OverviewApiOptions = {}) {
  const usageStatus = () => {
    if (options.usageFailure) throw new Error('usage failed')
    return { success: true, data: options.usage ?? [] }
  }

  return vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
    if (url === '/api/status') {
      return {
        data: {
          success: true,
          data: { ...OVERVIEW_STATUS, ...options.status },
        },
      } as never
    }
    if (url === '/api/token/?p=1&size=10') {
      if (options.keysFailure) throw new Error('keys failed')
      return {
        data: {
          success: true,
          data: {
            items: options.apiKeys ?? [],
            total: 1,
            page: 1,
            page_size: 10,
          },
        },
      } as never
    }
    if (url.startsWith('/api/data/perf-metrics/summary')) {
      if (options.perfFailure) throw new Error('perf failed')
      return {
        data: {
          success: true,
          data: {
            summary: options.perfSummary ?? makePerfSummary(),
            models: [],
          },
        },
      } as never
    }
    if (url.startsWith('/api/perf-metrics/summary')) {
      if (options.perfFailure) throw new Error('perf failed')
      return {
        data: {
          success: true,
          data: {
            summary: options.perfSummary ?? makePerfSummary(),
            models: [],
          },
        },
      } as never
    }
    if (url.startsWith('/api/data/self') || url === '/api/data') {
      return { data: usageStatus() } as never
    }
    if (
      url.startsWith('/api/log/self/stat') ||
      url.startsWith('/api/log/stat')
    ) {
      if (options.logStatsFailure) throw new Error('log stats failed')
      return {
        data: {
          success: true,
          data: options.logStats ?? { quota: 0, rpm: 42, tpm: 9000 },
        },
      } as never
    }
    if (url.startsWith('/api/log/self?') || url.startsWith('/api/log?')) {
      if (options.recentLogsFailure) throw new Error('recent logs failed')
      const wantsErrors = url.includes('type=5')
      const items = (options.recentLogs ?? []).filter((log) =>
        wantsErrors ? log.type === 5 : log.type !== 5
      )
      return {
        data: {
          success: true,
          data: {
            items,
            total: items.length,
            page: 1,
            page_size: 5,
          },
        },
      } as never
    }
    if (url === '/api/uptime/status') {
      if (options.uptimeFailure) throw new Error('uptime failed')
      return {
        data: { success: true, data: options.uptime ?? [] },
      } as never
    }
    throw new Error(`Unexpected overview request: ${url}`)
  })
}

export function resetOverviewTestState(): void {
  window.localStorage.clear()
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  useAuthStore.setState(useAuthStore.getInitialState(), true)
}

export function setOverviewUser(overrides: Record<string, unknown> = {}): void {
  useAuthStore.getState().auth.setUser({
    id: 1,
    username: 'dashboard-user',
    display_name: 'Planetarium',
    role: 1,
    quota: 500000,
    used_quota: 100000,
    request_count: 12,
    ...overrides,
  })
}

/**
 * Persist a workbench number-unit preference before rendering.
 *
 * The customization provider reads the preference once on mount (no storage
 * event listener), so a test states the preference first and then renders —
 * exactly like a returning visitor with a saved setting.
 */
export function setWorkbenchNumberUnits(
  preference: TestNumberUnitsPreference
): void {
  window.localStorage.setItem(
    THEME_STORAGE_KEYS.numberUnitsWorkbench,
    preference
  )
}

/** Register the two Chinese bundles so `changeLanguage` resolves them. */
export function registerChineseTestLanguages(): void {
  i18n.addResourceBundle('zhCN', 'translation', {}, true, true)
  i18n.addResourceBundle('zhTW', 'translation', {}, true, true)
}

/** Switch the interface language inside `act` so every subscriber re-renders. */
export async function switchTestLanguage(
  code: 'en' | 'zhCN' | 'zhTW'
): Promise<void> {
  await act(() => i18n.changeLanguage(code))
}

export async function renderWithOverviewProviders(
  ui: React.ReactNode
): Promise<{ result: RenderResult; client: QueryClient; router: unknown }> {
  const client = createTestQueryClient()
  const RootComponent = () => ui
  const rootRoute = createRootRoute({ component: RootComponent })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  const result = render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ThemeCustomizationProvider>
          <RouterProvider router={router} />
        </ThemeCustomizationProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
  return { result, client, router }
}
