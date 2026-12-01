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
 * 用户图表卡的表面契约（U02 / ac-4）。
 *
 * `UserCharts` 一次渲染两张卡（消费排行 / 消费趋势），两张都必须落在同一
 * 卡片面上：`bg-surface-1 border-hairline rounded-card border`（= `--card-face`，
 * 由 `body[data-theme-card-surface]` 驱动两档），画布保持 `transparent`。
 * 旧实现只有 `border` 没有 `bg-*`，不透明档也会透出环境星场，这里用渲染断言
 * 锁住「每张卡都有面 + 档位不改 class」。
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserChartsFilters } from '@/features/dashboard/types'
import { api } from '@/lib/api'

import { UserCharts } from '../user-charts'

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

const FILTERS: UserChartsFilters = {
  timeGranularity: 'hour',
  selectedRange: 1,
  topUserLimit: 10,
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

function queryChartCards(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('[data-slot="chart-card"]')]
}

function expectUnifiedCardSurface(card: HTMLElement) {
  expect(card).toHaveClass(...CARD_SURFACE_CLASSES)
  expect(card.className).not.toMatch(/(^|\s)bg-card(\s|$|\/)/)
  expect(card.className).not.toContain('backdrop-blur')
  expect(card.className).not.toContain('transition-opacity')
  expect(card.className).not.toContain('hover:bg-')
  expect(card.className).not.toContain('rounded-lg')
}

beforeEach(() => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: [] },
  } as never)
})

afterEach(() => {
  document.body.removeAttribute('data-theme-card-surface')
})

describe('user chart card surfaces', () => {
  it('draws every user chart card on the shared card surface', async () => {
    const { container } = renderUserCharts()

    const cards = queryChartCards(container)
    expect(cards).toHaveLength(2)
    for (const card of cards) {
      expectUnifiedCardSurface(card)
      // 卡片头部与卡片边框同层 hairline，避免 --border 的半透明分隔线。
      expect(card.firstElementChild).toHaveClass('border-hairline', 'border-b')
    }

    await waitFor(() => expect(chart).toHaveBeenCalledTimes(2))
    for (const call of chart.mock.calls) {
      expect(call[0].spec.background).toBe('transparent')
    }
  })

  it('keeps the card class list unchanged across both card-opacity preferences', () => {
    const classesFor = (surface: 'opaque' | 'translucent') => {
      document.body.setAttribute('data-theme-card-surface', surface)
      const view = renderUserCharts()
      const classes = queryChartCards(view.container).map(
        (card) => card.className
      )
      view.unmount()
      return classes
    }

    expect(classesFor('translucent')).toEqual(classesFor('opaque'))
  })
})
