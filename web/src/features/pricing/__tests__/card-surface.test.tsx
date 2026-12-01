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
 * 定价详情图表卡的表面契约（U02 / ac-4）。
 *
 * 定价详情页的两张趋势图（延迟 / 可用性）原先直接渲染裸图表，没有卡片面，
 * 不透明档也会透出背景。卡片面加在消费点（`ModelDetailsPerformance`），
 * 图表组件本身继续是裸的 `role='img'` 定高盒 + 透明画布：
 * - 卡片面：`bg-surface-1 border-hairline rounded-card border`（p-2 内缩让画布不贴边）；
 * - 画布：`background: 'transparent'`；
 * - 档位只改 `body[data-theme-card-surface]`，不改 class 列表。
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ModelDetailsPerformance } from '../components/model-details-performance'

const chart = vi.hoisted(() =>
  vi.fn((_props: { spec: { background?: unknown } }) => null)
)
vi.mock('@visactor/react-vchart', () => ({ VChart: chart }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

const CARD_SURFACE_CLASSES = [
  'bg-surface-1',
  'border-hairline',
  'rounded-card',
  'border',
] as const

const WINDOW_START = 1789387200
const MODEL = {
  id: 1,
  model_name: 'test-model',
  quota_type: 0,
  model_ratio: 1,
  completion_ratio: 1,
  enable_groups: ['default'],
}

function createQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: Infinity },
    },
  })
  client.setQueryData(['perf-metrics', MODEL.model_name], {
    success: true,
    data: {
      model_name: MODEL.model_name,
      summary: { success_rate: 99.01, avg_latency_ms: 1009, avg_tps: 5 },
      series: [
        {
          ts: WINDOW_START,
          avg_ttft_ms: 100,
          avg_latency_ms: 1009,
          success_rate: 99.01,
          avg_tps: 5,
        },
      ],
      window_start: WINDOW_START,
      window_end: WINDOW_START + 23 * 3600,
      groups: [
        {
          group: 'default',
          success_rate: 100,
          avg_latency_ms: 1000,
          avg_ttft_ms: 100,
          avg_tps: 5,
          series: [
            {
              ts: WINDOW_START,
              avg_ttft_ms: 100,
              avg_latency_ms: 1000,
              success_rate: 100,
              avg_tps: 5,
            },
          ],
        },
      ],
    },
  })
  return client
}

function renderPerformance() {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <ModelDetailsPerformance model={MODEL} />
    </QueryClientProvider>
  )
}

function queryChartCards(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('[data-slot="chart-card"]')]
}

function expectUnifiedCardSurface(card: HTMLElement) {
  expect(card).toHaveClass(...CARD_SURFACE_CLASSES)
  expect(card.className).not.toMatch(/(^|\s)bg-card(\s|$|\/)/)
  expect(card.className).not.toContain('backdrop-blur')
  expect(card.className).not.toContain('transition-opacity')
  expect(card.className).not.toContain('hover:bg-')
}

afterEach(() => {
  document.body.removeAttribute('data-theme-card-surface')
})

describe('pricing chart card surfaces', () => {
  it('wraps both performance charts in the shared card surface', async () => {
    const { container } = renderPerformance()

    const cards = queryChartCards(container)
    expect(cards).toHaveLength(2)
    for (const card of cards) expectUnifiedCardSurface(card)

    // 图表组件本身仍是带可访问名称的裸盒子，包面不改变 a11y 契约。
    expect(
      screen.getByRole('img', { name: 'Latency trend (last 24h)' })
    ).toBeVisible()
    expect(
      screen.getByRole('img', { name: 'Availability (last 24h)' })
    ).toBeVisible()
  })

  it('keeps both chart canvases transparent', async () => {
    renderPerformance()

    await waitFor(() => expect(chart).toHaveBeenCalled())
    for (const call of chart.mock.calls) {
      expect(call[0].spec.background).toBe('transparent')
    }
  })

  it('keeps the card class list unchanged across both card-opacity preferences', () => {
    const classesFor = (surface: 'opaque' | 'translucent') => {
      document.body.setAttribute('data-theme-card-surface', surface)
      const view = renderPerformance()
      const classes = queryChartCards(view.container).map(
        (card) => card.className
      )
      view.unmount()
      return classes
    }

    expect(classesFor('translucent')).toEqual(classesFor('opaque'))
  })
})
