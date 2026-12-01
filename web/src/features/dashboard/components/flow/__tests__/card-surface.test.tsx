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
 * 流量 Sankey 卡片的表面契约（U02 / ac-4）。
 *
 * 流量卡原本已有卡片面，但圆角与头部分隔线没对齐：`rounded-lg` 会在网格里
 * 比相邻卡片更方，`border-b` 落回半透明的 `--border`。这里锁住
 * `bg-surface-1 border-hairline rounded-card border` 与头部 hairline，
 * 防止退回 `rounded-lg` / 透明面。
 *
 * Sankey 画布在 jsdom 里等不到 `useThemeColor` 解析出的 `--foreground`
 * （jsdom 不解析 CSS 变量），所以画布透明用源码契约断言，而不是渲染断言。
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { FlowCharts } from '../flow-charts'

// 图表库在 jsdom 下没有可用实现；本用例只验证卡片表面与透明画布契约。
const chart = vi.hoisted(() => vi.fn(() => null))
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

const FLOW_CHARTS_FILE = path.resolve(
  process.cwd(),
  'src/features/dashboard/components/flow/flow-charts.tsx'
)

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: Infinity },
    },
  })
}

function renderFlowCharts() {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <FlowCharts />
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

describe('flow chart card surfaces', () => {
  it('draws the flow card on the shared card surface with a hairline head', async () => {
    const { container } = renderFlowCharts()

    const cards = queryChartCards(container)
    expect(cards).toHaveLength(1)
    expectUnifiedCardSurface(cards[0])
    expect(cards[0].firstElementChild).toHaveClass(
      'border-hairline',
      'border-b'
    )

    // 空数据态下卡片仍在同一容器里：class 不随加载/空态切换。
    await screen.findByText('No flow data available')
    expect(queryChartCards(container)).toHaveLength(1)
  })

  it('keeps the card class list unchanged across both card-opacity preferences', () => {
    const classesFor = (surface: 'opaque' | 'translucent') => {
      document.body.setAttribute('data-theme-card-surface', surface)
      const view = renderFlowCharts()
      const classes = queryChartCards(view.container).map(
        (card) => card.className
      )
      view.unmount()
      return classes
    }

    expect(classesFor('translucent')).toEqual(classesFor('opaque'))
  })

  it('keeps the sankey canvas transparent so the card face shows through', () => {
    const source = readFileSync(FLOW_CHARTS_FILE, 'utf8')
    expect(source).toContain("background: 'transparent'")
    expect(source).not.toMatch(/background:\s*'(?!transparent)[^']+'/)
  })
})
