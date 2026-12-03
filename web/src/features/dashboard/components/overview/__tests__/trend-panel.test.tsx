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
 * Usage trend panel behaviour (PRD ac-4).
 *
 * The panel is where the two ac-4 halves meet: the chart-type switch (a pressed
 * button group, never a tablist) and the shared legend state machine. The tests
 * read the *chart contract* through the VChart spec instead of the canvas, and
 * query by role so the switch stays usable from the keyboard and by name.
 *
 * Fixture: three models — `gpt-5-mini` (5000 tokens), `claude-sonnet` (2000) and
 * `gemini-pro` (1000) — so the palette order is stable and a *partial* legend
 * selection (2 of 3) is reachable, which the "hide a visible series" rule needs.
 */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import type { QuotaDataItem } from '@/features/dashboard/types'
import { CHART_PALETTE_FALLBACK } from '@/lib/colors'
import { formatQuota } from '@/lib/format'

import { TrendPanel } from '../trend-panel'
import {
  makeUsageRows,
  registerChineseTestLanguages,
  renderWithOverviewProviders,
  resetOverviewTestState,
  setWorkbenchNumberUnits,
  switchTestLanguage,
} from './test-utils'

const chart = vi.hoisted(() =>
  vi.fn((_props: { spec: Record<string, unknown> }) => null)
)
vi.mock('@visactor/react-vchart', () => ({ VChart: chart }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

/** jsdom resolves the flavor tokens to nothing, so the hook uses this list. */
const PALETTE = CHART_PALETTE_FALLBACK
const GPT = 'gpt-5-mini'
const CLAUDE = 'claude-sonnet'
const GEMINI = 'gemini-pro'
const ALL_MODELS = [GPT, CLAUDE, GEMINI]

const noop = () => undefined

/** Normalise a hex through the same css pipeline jsdom uses for inline styles. */
function cssColor(hex: string): string {
  const probe = document.createElement('span')
  probe.style.backgroundColor = hex
  return probe.style.backgroundColor
}

/** Three models, ranked by tokens: gpt-5-mini > claude-sonnet > gemini-pro. */
function threeModelRows(): QuotaDataItem[] {
  const now = Math.floor(Date.now() / 1000)
  return [
    ...makeUsageRows(now),
    {
      created_at: now - 3600,
      model_name: GEMINI,
      count: 5,
      quota: 100,
      token_used: 1000,
      cache_read_tokens: 0,
      cache_creation_tokens: 0,
    },
  ]
}

function lastSpec(): Record<string, unknown> | undefined {
  return chart.mock.calls.at(-1)?.[0].spec
}

async function specWhere(
  predicate: (spec: Record<string, unknown>) => boolean
): Promise<Record<string, unknown>> {
  await waitFor(() => {
    const spec = lastSpec()
    expect(spec).toBeDefined()
    expect(predicate(spec as Record<string, unknown>)).toBe(true)
  })
  return lastSpec() as Record<string, unknown>
}

/** The visible series of the ordinal colour scale, without its scale options. */
function colorScale(spec: Record<string, unknown>): {
  domain: string[]
  range: string[]
} {
  const scale = spec.color as { domain: string[]; range: string[] }
  return { domain: scale.domain, range: scale.range }
}

async function renderPanel(
  overrides: Partial<ComponentProps<typeof TrendPanel>> = {}
) {
  return renderWithOverviewProviders(
    <TrendPanel
      items={threeModelRows()}
      loading={false}
      error={false}
      onRetry={noop}
      granularity='hour'
      onGranularityChange={noop}
      breakdown='model'
      onBreakdownChange={noop}
      {...overrides}
    />
  )
}

/** The legend chip of one series, queried by its accessible name. */
function legendChip(name: string): HTMLElement {
  return within(screen.getByRole('group', { name: 'Series' })).getByRole(
    'button',
    { name }
  )
}

beforeAll(() => {
  registerChineseTestLanguages()
})

beforeEach(() => {
  resetOverviewTestState()
  chart.mockClear()
})

afterEach(async () => {
  await switchTestLanguage('en')
})

describe('usage trend number units', () => {
  /** One combined token series: 28,000 tokens over a single hourly bucket. */
  function tokenRows(): QuotaDataItem[] {
    const now = Math.floor(Date.now() / 1000)
    return [
      {
        created_at: now - 3600,
        model_name: GPT,
        count: 10,
        quota: 100,
        token_used: 28_000,
        cache_read_tokens: 0,
        cache_creation_tokens: 0,
      },
    ]
  }

  /** One combined quota series with no token counters, so quota is measured. */
  function quotaRows(): QuotaDataItem[] {
    const now = Math.floor(Date.now() / 1000)
    return [
      {
        created_at: now - 3600,
        model_name: GPT,
        count: 10,
        quota: 500_000,
        token_used: 0,
        cache_read_tokens: 0,
        cache_creation_tokens: 0,
      },
    ]
  }

  async function renderTotals(items: QuotaDataItem[]) {
    await renderWithOverviewProviders(
      <TrendPanel
        items={items}
        loading={false}
        error={false}
        onRetry={noop}
        granularity='hour'
        onGranularityChange={noop}
        breakdown='total'
        onBreakdownChange={noop}
      />
    )
    return specWhere((candidate) => Array.isArray(candidate.axes))
  }

  /** The left-axis tick label for one datum value. */
  function axisLabel(spec: Record<string, unknown>, value: number): string {
    const axes = spec.axes as {
      label: { formatMethod: (input: string) => string }
    }[]
    return axes[0].label.formatMethod(String(value))
  }

  it('writes the token total and axis in English units while the interface speaks English', async () => {
    const spec = await renderTotals(tokenRows())

    expect(screen.getByText(/Total tokens: 28K/)).toBeVisible()
    expect(axisLabel(spec, 28_000)).toBe('28K')
  })

  it('follows a Chinese interface with 万 units in the total and the axis', async () => {
    await switchTestLanguage('zhCN')
    const spec = await renderTotals(tokenRows())

    expect(screen.getByText(/Total tokens: 2.8万/)).toBeVisible()
    expect(axisLabel(spec, 28_000)).toBe('2.8万')
  })

  it('writes the full number with thousands separators when units are off', async () => {
    setWorkbenchNumberUnits('off')
    const spec = await renderTotals(tokenRows())

    expect(screen.getByText(/Total tokens: 28,000/)).toBeVisible()
    expect(axisLabel(spec, 28_000)).toBe('28,000')
  })

  it('keeps a quota trend on formatQuota when the interface units are Chinese', async () => {
    setWorkbenchNumberUnits('zh')
    const spec = await renderTotals(quotaRows())

    expect(screen.getByText(/Total quota:/)).toHaveTextContent(
      `Total quota: ${formatQuota(500_000)}`
    )
    expect(axisLabel(spec, 500_000)).toBe(formatQuota(500_000))
  })
})

describe('usage trend chart type switch', () => {
  it('draws the area reading by default with both options pressed-addressable', async () => {
    await renderPanel()

    const spec = await specWhere((candidate) => candidate.type === 'area')
    expect(spec.stack).toBe(true)
    expect(spec.animation).toBe(false)

    const control = screen.getByRole('group', { name: 'Chart type' })
    const area = within(control).getByRole('button', { name: 'Area Chart' })
    const bar = within(control).getByRole('button', { name: 'Bar Chart' })
    expect(area).toHaveAttribute('aria-pressed', 'true')
    expect(bar).toHaveAttribute('aria-pressed', 'false')
    // The options carry a leading glyph (AreaChart / BarChart3) that stays out
    // of the accessible name: the label already names the reading.
    const glyph = area.querySelector('svg') as SVGElement
    expect(glyph).not.toBeNull()
    expect(glyph.getAttribute('aria-hidden')).toBe('true')
    // Filters the reading, it does not switch views: no tablist, no tabs.
    expect(within(control).queryByRole('tab')).toBeNull()
  })

  it('switches to the stacked bar reading when the reader picks bars', async () => {
    const user = userEvent.setup()
    await renderPanel()
    await specWhere((candidate) => candidate.type === 'area')

    const control = screen.getByRole('group', { name: 'Chart type' })
    await user.click(within(control).getByRole('button', { name: 'Bar Chart' }))

    const spec = await specWhere((candidate) => candidate.type === 'bar')
    expect(spec.stack).toBe(true)
    expect(spec.animation).toBe(false)
    expect(spec.bar).toBeDefined()
    // The area branch's empty marks must not leak into the bar reading.
    expect(spec.area).toBeUndefined()
    expect(spec.point).toBeUndefined()
    expect(
      within(control).getByRole('button', { name: 'Bar Chart' })
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      within(control).getByRole('button', { name: 'Area Chart' })
    ).toHaveAttribute('aria-pressed', 'false')
    // The text alternative names the reading that is actually drawn.
    expect(
      screen
        .getByRole('img', { name: /Usage trend/ })
        .getAttribute('aria-label')
    ).toContain('Bar Chart')
  })

  it('hands the reading to the page when the page controls it', async () => {
    const user = userEvent.setup()
    const onChartTypeChange = vi.fn()
    await renderPanel({ chartType: 'area', onChartTypeChange })
    await specWhere((candidate) => candidate.type === 'area')

    await user.click(screen.getByRole('button', { name: 'Bar Chart' }))

    expect(onChartTypeChange).toHaveBeenCalledWith('bar')
    // The workbench owns the state: a controlled panel must not also switch.
    expect(lastSpec()?.type).toBe('area')
  })
})

describe('usage trend legend', () => {
  it('lists one toggle per series with its palette colour', async () => {
    await renderPanel()
    await specWhere((candidate) => candidate.type === 'area')

    const legend = screen.getByRole('group', { name: 'Series' })
    const chips = within(legend).getAllByRole('button')
    expect(chips.map((chip) => chip.textContent)).toEqual(ALL_MODELS)
    for (const chip of chips) {
      expect(chip).toHaveAttribute('aria-pressed', 'true')
    }

    const swatches = chips.map(
      (chip) => chip.querySelector('span[aria-hidden="true"]') as HTMLElement
    )
    expect(swatches[0].style.backgroundColor).toBe(cssColor(PALETTE[0]))
    expect(swatches[1].style.backgroundColor).toBe(cssColor(PALETTE[1]))
    expect(swatches[2].style.backgroundColor).toBe(cssColor(PALETTE[2]))
  })

  it('shows only the clicked series while everything was visible', async () => {
    const user = userEvent.setup()
    await renderPanel()
    await specWhere((candidate) => candidate.type === 'area')

    await user.click(legendChip(CLAUDE))

    const spec = await specWhere(
      (candidate) => colorScale(candidate).domain.length === 1
    )
    // The surviving series keeps the palette slot it had in the full list.
    expect(colorScale(spec)).toEqual({
      domain: [CLAUDE],
      range: [PALETTE[1]],
    })
    expect(legendChip(GPT)).toHaveAttribute('aria-pressed', 'false')
    expect(legendChip(GEMINI)).toHaveAttribute('aria-pressed', 'false')
  })

  it('adds a hidden series back on the next click', async () => {
    const user = userEvent.setup()
    await renderPanel()
    await specWhere((candidate) => candidate.type === 'area')

    await user.click(legendChip(CLAUDE))
    await specWhere((candidate) => colorScale(candidate).domain.length === 1)
    await user.click(legendChip(GEMINI))

    const spec = await specWhere(
      (candidate) => colorScale(candidate).domain.length === 2
    )
    expect(colorScale(spec)).toEqual({
      domain: [CLAUDE, GEMINI],
      range: [PALETTE[1], PALETTE[2]],
    })
    expect(legendChip(GEMINI)).toHaveAttribute('aria-pressed', 'true')
  })

  it('hides a visible series when part of the legend is already hidden', async () => {
    const user = userEvent.setup()
    await renderPanel()
    await specWhere((candidate) => candidate.type === 'area')

    await user.click(legendChip(GPT))
    await specWhere((candidate) => colorScale(candidate).domain.length === 1)
    await user.click(legendChip(CLAUDE))
    await specWhere((candidate) => colorScale(candidate).domain.length === 2)
    await user.click(legendChip(GPT))

    const spec = await specWhere(
      (candidate) => colorScale(candidate).domain.length === 1
    )
    expect(colorScale(spec)).toEqual({
      domain: [CLAUDE],
      range: [PALETTE[1]],
    })
  })

  it('returns to every series when the last visible one is hidden', async () => {
    const user = userEvent.setup()
    await renderPanel()
    await specWhere((candidate) => candidate.type === 'area')

    await user.click(legendChip(GPT))
    await specWhere((candidate) => colorScale(candidate).domain.length === 1)
    await user.click(legendChip(GPT))

    const spec = await specWhere(
      (candidate) => colorScale(candidate).domain.length === ALL_MODELS.length
    )
    expect(colorScale(spec).domain).toEqual(ALL_MODELS)
    expect(legendChip(GPT)).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps the selection while the chart reading changes', async () => {
    const user = userEvent.setup()
    await renderPanel()
    await specWhere((candidate) => candidate.type === 'area')

    await user.click(legendChip(CLAUDE))
    await specWhere((candidate) => colorScale(candidate).domain.length === 1)

    await user.click(screen.getByRole('button', { name: 'Bar Chart' }))

    const spec = await specWhere((candidate) => candidate.type === 'bar')
    expect(colorScale(spec)).toEqual({
      domain: [CLAUDE],
      range: [PALETTE[1]],
    })
  })

  it('toggles from the keyboard and announces the new state', async () => {
    const user = userEvent.setup()
    await renderPanel()
    await specWhere((candidate) => candidate.type === 'area')

    legendChip(GPT).focus()
    await user.keyboard('{Enter}')
    await specWhere((candidate) => colorScale(candidate).domain.length === 1)
    expect(legendChip(GPT)).toHaveAttribute('aria-pressed', 'true')
    expect(legendChip(CLAUDE)).toHaveAttribute('aria-pressed', 'false')

    // Second press hides the last visible series, which returns to "show all".
    await user.keyboard(' ')
    await specWhere(
      (candidate) => colorScale(candidate).domain.length === ALL_MODELS.length
    )
    expect(colorScale(lastSpec() as Record<string, unknown>).domain).toEqual(
      ALL_MODELS
    )
    expect(legendChip(CLAUDE)).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps the legend out of the chart text alternative', async () => {
    await renderPanel()
    await specWhere((candidate) => candidate.type === 'area')

    const legend = screen.getByRole('group', { name: 'Series' })
    const plot = screen.getByRole('img', { name: /Usage trend/ })
    // `role='img'` flattens its subtree, so the toggle buttons must stay
    // outside of it or assistive tech would lose them.
    expect(plot.contains(legend)).toBe(false)
    expect(within(plot).queryByRole('button')).toBeNull()
    expect(plot.getAttribute('aria-label')).toContain('Area Chart')
  })

  it('renders no legend for the combined single-series view', async () => {
    await renderPanel({ breakdown: 'total' })

    const spec = await specWhere(
      (candidate) => colorScale(candidate).domain.length === 1
    )
    expect(colorScale(spec).domain).toEqual(['Total'])
    expect(screen.queryByRole('group', { name: 'Series' })).toBeNull()
  })

  it('renders no legend while the panel is loading', async () => {
    await renderPanel({ loading: true })

    expect(screen.queryByRole('group', { name: 'Series' })).toBeNull()
    expect(chart).not.toHaveBeenCalled()
  })
})

describe('usage trend panel frame', () => {
  it('keeps the legend on the fixed chart budget so the card does not grow', async () => {
    await renderPanel()
    const plot = await screen.findByRole('img', { name: /Usage trend/ })

    const frame = plot.parentElement as HTMLElement
    expect(frame.className).toContain('h-56')
    expect(frame.className).toContain('sm:h-64')
    expect(frame.className).toContain('flex-col')
    expect(plot.className).toContain('flex-1')
    expect(plot.className).toContain('min-h-0')
  })

  it('keeps the card-head filters as wrappable pressed-button groups', async () => {
    await renderPanel()
    await specWhere((candidate) => candidate.type === 'area')

    const actions = document.querySelector(
      '[data-slot="panel-actions"]'
    ) as HTMLElement
    expect(actions).toBeInstanceOf(HTMLElement)
    // Three groups on a 1440px card head and on a phone: they wrap (never
    // overflow) because the header allows it.
    expect(actions.className).toContain('flex-wrap')

    const groups = within(actions).getAllByRole('group')
    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual([
      'Granularity',
      'Breakdown',
      'Chart type',
    ])
    for (const group of groups) {
      for (const option of within(group).getAllByRole('button')) {
        expect(option).toHaveAttribute('aria-pressed')
      }
    }
    expect(within(actions).queryByRole('tablist')).toBeNull()
  })
})
