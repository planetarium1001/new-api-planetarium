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
 * 模型图表卡的表面契约（U02 / ac-4）。
 *
 * 图表卡必须是「标准卡片面 + 透明画布」：卡片面只消费 `bg-surface-1`
 * （= `--card-face`，由 `body[data-theme-card-surface]` 在 opaque/translucent
 * 两档间单点驱动），画布继续由 VChart 的 `background: 'transparent'` 透出卡面。
 * 因此这里锁三件事：
 * 1. 卡片根节点的 class 包含 `bg-surface-1 border-hairline rounded-card border`，
 *    且绝不出现 `bg-card`、`backdrop-blur`、`hover:bg-*`、`transition-opacity`；
 * 2. 切档位只改 body 属性、不改 class 列表（组件不按档位拼 class）；
 * 3. 卡头 tab 条复用 `components/ui/segmented-control` 的 SEGMENTED_* 表面，
 *    不再手写 `bg-muted/60` + `bg-background` 分段；选中指示只有胶囊底，
 *    没有下划线/规则（ac-10）。
 */
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ConsumptionDistributionChart } from '../consumption-distribution-chart'
import { ModelCharts } from '../model-charts'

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

function renderModelCharts() {
  return render(<ModelCharts data={[]} loading={false} />)
}

function renderConsumptionChart() {
  return render(<ConsumptionDistributionChart data={[]} loading={false} />)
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

afterEach(() => {
  document.body.removeAttribute('data-theme-card-surface')
})

describe('model chart card surfaces', () => {
  it('draws the model call analytics card on the shared card surface', async () => {
    const { container } = renderModelCharts()

    const cards = queryChartCards(container)
    expect(cards).toHaveLength(1)
    expectUnifiedCardSurface(cards[0])

    // 头部用 hairline 分隔线，与卡片边框同一层，不落回 --border。
    expect(cards[0].firstElementChild).toHaveClass(
      'border-hairline',
      'border-b'
    )

    // 画布始终透明：VChart 只认 rgb/transparent，颜色必须由卡面 token 提供。
    await waitFor(() => expect(chart).toHaveBeenCalled())
    for (const call of chart.mock.calls) {
      expect(call[0].spec.background).toBe('transparent')
    }
  })

  it('draws the quota distribution card on the same surface', async () => {
    const { container } = renderConsumptionChart()

    const cards = queryChartCards(container)
    expect(cards).toHaveLength(1)
    expectUnifiedCardSurface(cards[0])
    expect(cards[0].firstElementChild).toHaveClass(
      'border-hairline',
      'border-b'
    )

    await waitFor(() => expect(chart).toHaveBeenCalled())
    for (const call of chart.mock.calls) {
      expect(call[0].spec.background).toBe('transparent')
    }
  })

  it('keeps the card class list unchanged across both card-opacity preferences', () => {
    const classesFor = (surface: 'opaque' | 'translucent') => {
      document.body.setAttribute('data-theme-card-surface', surface)
      const view = renderModelCharts()
      const classes = queryChartCards(view.container).map(
        (card) => card.className
      )
      view.unmount()
      return classes
    }

    // 档位由 token 切换，class 列表必须完全一致：任何按档位拼 `bg-card/xx`
    // 或透明度档位的实现都会在这里暴露。
    expect(classesFor('translucent')).toEqual(classesFor('opaque'))
  })

  it('raises the analytics tabs on the shared capsule with no second indicator', async () => {
    const user = userEvent.setup()
    const { container } = renderModelCharts()

    const trend = screen.getByRole('button', { name: 'Call Trend' })
    const proportion = screen.getByRole('button', {
      name: 'Call Count Distribution',
    })

    const track = trend.parentElement
    expect(track).not.toBeNull()
    expect(track).toHaveClass(
      'bg-surface-3',
      'border-hairline',
      'h-8',
      'rounded-lg',
      'p-[3px]'
    )
    expect(track?.className).not.toContain('bg-muted/60')

    expect(trend).toHaveAttribute('aria-pressed', 'true')
    expect(trend).toHaveAttribute('data-segmented-active', 'true')
    expect(trend.className).toContain('bg-surface-1')
    // 选中指示只有胶囊：下划线/规则已在本次删除，卡头 tab 条不得再叠第二套信号。
    expect(trend.querySelector('[class*="bg-primary"]')).toBeNull()
    expect(trend.querySelector('[class*="h-[1.5px]"]')).toBeNull()
    expect(proportion).toHaveAttribute('aria-pressed', 'false')
    expect(proportion).not.toHaveAttribute('data-segmented-active')
    expect(proportion.className).not.toContain('bg-background')

    await user.click(proportion)

    expect(proportion).toHaveAttribute('aria-pressed', 'true')
    expect(proportion).toHaveAttribute('data-segmented-active', 'true')
    expect(trend).toHaveAttribute('aria-pressed', 'false')
    expect(trend).not.toHaveAttribute('data-segmented-active')

    // 旧的手写分段表面不再出现在卡片里。
    expect(container.innerHTML).not.toContain('bg-muted/60')
    expect(container.innerHTML).not.toContain('bg-background text-foreground')
  })

  it('raises the distribution tabs on the shared capsule with no second indicator', async () => {
    const user = userEvent.setup()
    renderConsumptionChart()

    const bar = screen.getByRole('button', { name: 'Bar Chart' })
    const area = screen.getByRole('button', { name: 'Area Chart' })

    expect(bar.parentElement).toHaveClass(
      'bg-surface-3',
      'border-hairline',
      'h-8',
      'rounded-lg'
    )
    expect(bar).toHaveAttribute('aria-pressed', 'true')
    expect(area).toHaveAttribute('aria-pressed', 'false')
    expect(bar.querySelector('[class*="bg-primary"]')).toBeNull()
    expect(bar.querySelector('[class*="h-[1.5px]"]')).toBeNull()

    await user.click(area)

    expect(area).toHaveAttribute('aria-pressed', 'true')
    expect(area).toHaveAttribute('data-segmented-active', 'true')
    expect(bar).toHaveAttribute('aria-pressed', 'false')
  })
})
