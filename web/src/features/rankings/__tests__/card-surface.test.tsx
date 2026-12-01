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
 * 排行榜卡片的表面契约（U02 / ac-4）。
 *
 * 三张排行榜卡（Top Models / Market Share / Trending）原先用 `bg-card`
 * （`--card` 调色板 token），永远不跟随主题里的「卡片不透明度」偏好，
 * 与看板图表卡肉眼可见地不一致。这里锁住：
 * - 卡片根节点使用 `bg-surface-1 border-hairline rounded-card border`
 *   （= `--card-face`，由 `body[data-theme-card-surface]` 两档驱动）；
 * - 卡内分块分隔线用 hairline，和卡片边框同一层；
 * - 图表画布保持 `transparent`，档位只切 token 不改 class 列表。
 *
 * 卡片内的实体链接使用 TanStack Router 的 `Link`，所以用真实的
 * RouterProvider 包一层（内存 history + 目标路由），不 mock 路由库。
 */
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MarketShareSection } from '../components/market-share-section'
import { ModelsSection } from '../components/models-section'
import { PulseSection } from '../components/pulse-section'
import type {
  ModelHistorySeries,
  ModelRanking,
  RankingMover,
  VendorRanking,
  VendorShareSeries,
} from '../types'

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

const TS = '2026-11-20T00:00:00Z'

const HISTORY: ModelHistorySeries = {
  points: [
    {
      ts: TS,
      label: 'Nov 20',
      model: 'gpt-5',
      vendor: 'OpenAI',
      tokens: 1000,
    },
  ],
  models: [{ name: 'gpt-5', vendor: 'OpenAI', total: 1000 }],
  buckets: 1,
}

const MODEL_ROWS: ModelRanking[] = [
  {
    rank: 1,
    previous_rank: 2,
    model_name: 'gpt-5',
    vendor: 'OpenAI',
    category: 'all',
    total_tokens: 1000,
    share: 0.6,
    growth_pct: 10,
  },
]

const VENDOR_SHARE: VendorShareSeries = {
  points: [
    { ts: TS, label: 'Nov 20', vendor: 'OpenAI', share: 0.6, tokens: 1000 },
  ],
  vendors: [{ name: 'OpenAI', total: 1000, share: 0.6 }],
  buckets: 1,
}

const VENDOR_ROWS: VendorRanking[] = [
  {
    rank: 1,
    vendor: 'OpenAI',
    total_tokens: 1000,
    share: 0.6,
    growth_pct: 5,
    models_count: 1,
    top_model: 'gpt-5',
  },
]

const MOVERS: RankingMover[] = [
  {
    model_name: 'gpt-5',
    vendor: 'OpenAI',
    rank_delta: 2,
    current_rank: 1,
    growth_pct: 10,
  },
]

async function renderWithRouter(ui: React.ReactNode) {
  const rootRoute = createRootRoute({ component: () => ui })
  const pricingRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/pricing',
  })
  const pricingModelRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/pricing/$modelId',
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([pricingRoute, pricingModelRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  return render(<RouterProvider router={router} />)
}

function renderRankingsCards() {
  return renderWithRouter(
    <>
      <ModelsSection history={HISTORY} rows={MODEL_ROWS} period='week' />
      <MarketShareSection
        history={VENDOR_SHARE}
        rows={VENDOR_ROWS}
        period='week'
      />
      <PulseSection movers={MOVERS} droppers={MOVERS} />
    </>
  )
}

function queryCardList(): HTMLElement[] {
  return [
    ...document.querySelectorAll<HTMLElement>('[data-slot="rankings-card"]'),
  ]
}

function expectUnifiedCardSurface(card: HTMLElement) {
  expect(card).toHaveClass(...CARD_SURFACE_CLASSES)
  expect(card.className).not.toMatch(/(^|\s)bg-card(\s|$|\/)/)
  expect(card.className).not.toContain('backdrop-blur')
  expect(card.className).not.toContain('transition-opacity')
  expect(card.className).not.toContain('hover:bg-')
  expect(card.className).not.toContain('rounded-lg')
}

afterEach(() => {
  document.body.removeAttribute('data-theme-card-surface')
})

describe('rankings card surfaces', () => {
  it('puts all four rankings cards on the shared card surface', async () => {
    const { container } = await renderRankingsCards()

    const cards = queryCardList()
    expect(cards).toHaveLength(4)
    for (const card of cards) expectUnifiedCardSurface(card)

    // 卡内分块分隔线同样是 hairline，而不是半透明的 `--border`。
    for (const divider of container.querySelectorAll<HTMLElement>(
      '.border-t'
    )) {
      expect(divider).toHaveClass('border-hairline')
    }
    for (const divider of container.querySelectorAll<HTMLElement>(
      '.border-b'
    )) {
      expect(divider).toHaveClass('border-hairline')
    }

    expect(screen.getByRole('heading', { name: 'Top Models' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Market Share' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Trending up' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Trending down' })).toBeVisible()
  })

  it('keeps both rankings charts on a transparent canvas', async () => {
    await renderRankingsCards()

    await waitFor(() => expect(chart).toHaveBeenCalled())
    for (const call of chart.mock.calls) {
      expect(call[0].spec.background).toBe('transparent')
    }
  })

  it('keeps the card class list unchanged across both card-opacity preferences', async () => {
    const classesFor = async (surface: 'opaque' | 'translucent') => {
      document.body.setAttribute('data-theme-card-surface', surface)
      const view = await renderRankingsCards()
      const classes = queryCardList().map((card) => card.className)
      view.unmount()
      return classes
    }

    expect(await classesFor('translucent')).toEqual(await classesFor('opaque'))
  })
})
