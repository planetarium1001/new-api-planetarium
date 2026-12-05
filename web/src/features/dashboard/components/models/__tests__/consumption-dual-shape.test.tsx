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
 * Card-head pill groups of the consumption-distribution card (U12 / ac-12).
 *
 * The head always carries two groups: the multi-select subject pills
 * (`Amount` / `Tokens`) and the original shape pills (`Bar Chart` / `Area
 * Chart`). The shape is one card-local switch shared by both subjects — two
 * translucent areas or two side-by-side bars — and it never disappears when the
 * dual subject opens, so the head keeps its size. Each group gives its two pills
 * one literal min-width, whose copy is centred, so pressing a pill or switching
 * subjects moves nothing.
 *
 * The dual subject's subject key is not part of the head any more (2026-12-05
 * revision): it moved into the legend slot above the canvas. This file pins its
 * static contract (ac-2) — a list of names, no buttons, no `aria-pressed`, no new
 * focus target, no `Models` group, and no name clash with the two head groups.
 */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SEGMENTED_TRACK_CLASS } from '@/components/ui/segmented-control'

import { ConsumptionDistributionChart } from '../consumption-distribution-chart'
import {
  makeModelUsageRows,
  renderWithDashboardProviders,
} from './dashboard-test-utils'

interface ChartSpecFixture {
  type?: string
  data?: Array<{ id?: string; values?: Array<Record<string, unknown>> }>
  series?: Array<{
    id?: string
    type?: string
    yField?: string
    xField?: string | string[]
    stack?: boolean
    bar?: {
      style?: {
        fill?: string
        fillOpacity?: number
        cornerRadius?: unknown
      }
    }
    area?: { style?: { fillOpacity?: number } }
  }>
  yField?: string
  legends?: { visible?: boolean }
  color?: unknown
}

const chart = vi.hoisted(() =>
  vi.fn((_props: { spec: ChartSpecFixture }) => null)
)
vi.mock('@visactor/react-vchart', () => ({ VChart: chart }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

/** The spec of the latest `VChart` render. */
function lastSpec(): ChartSpecFixture {
  const call = chart.mock.calls.at(-1)
  if (!call) throw new Error('the chart was never rendered')
  return call[0].spec
}

/** Series `[id, type]` pairs of the dual spec, in paint order. */
function seriesShapes(): Array<[string | undefined, string | undefined]> {
  return (lastSpec().series ?? []).map((series) => [series.id, series.type])
}

function metricGroup(): HTMLElement {
  return screen.getByRole('group', { name: 'Value metric' })
}

function shapeGroup(): HTMLElement {
  return screen.getByRole('group', { name: 'Bar shape' })
}

function metricPill(name: 'Amount' | 'Tokens'): HTMLElement {
  return within(metricGroup()).getByRole('button', { name })
}

function shapePill(name: 'Bar Chart' | 'Area Chart'): HTMLElement {
  return within(shapeGroup()).getByRole('button', { name })
}

/** Height and surface of the pill track that owns `button`. */
function trackOf(button: HTMLElement): HTMLElement {
  const track = button.parentElement
  if (!track) throw new Error('the pill has no track')
  return track
}

/** The legend slot between the card head and the canvas. */
function legendSlot(): HTMLElement {
  const node = document.querySelector<HTMLElement>(
    '[data-slot="chart-legend-slot"]'
  )
  if (!node) throw new Error('the card has no legend slot')
  return node
}

/** The static dual-subject legend that sits in the legend slot. */
function dualSubjectKey(): HTMLElement {
  const node = document.querySelector<HTMLElement>(
    '[data-slot="consumption-dual-key"]'
  )
  if (!node) throw new Error('the dual subject legend is not rendered')
  return node
}

const SEGMENTED_TRACK_CLASSES = SEGMENTED_TRACK_CLASS.split(' ')

/**
 * Widths of the two card-head groups (PRD ac-12): the subject pills share one
 * literal minimum width (narrowed to 3.25rem) so they stay symmetrical and short;
 * the shape pills follow the overview card's content-sized capsules and carry no
 * minimum width at all. The spacing between two pills comes from the track
 * `gap-1`, not from the pill padding.
 */
const METRIC_WIDTH_CLASS = 'min-w-[3.25rem]'

/** The dual subject opens by pressing the second pill from the amount default. */
async function enterDualSubject(user: ReturnType<typeof userEvent.setup>) {
  await user.click(metricPill('Tokens'))
  await waitFor(() => expect(lastSpec().type).toBe('common'))
}

afterEach(() => {
  window.localStorage.clear()
})

describe('consumption distribution card-head pill groups', () => {
  it('shows the bar/area shape pills on the single subject too, at a fixed width', async () => {
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    // Subject pills: Amount pressed, Tokens not.
    const metricPills = within(metricGroup()).getAllByRole('button')
    expect(metricPills.map((pill) => pill.textContent)).toEqual([
      'Amount',
      'Tokens',
    ])
    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'true')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'false')

    // Shape pills: always present, even with one subject; bar is the default.
    const shape = shapeGroup()
    const shapePills = within(shape).getAllByRole('button')
    expect(shapePills.map((pill) => pill.textContent)).toEqual([
      'Bar Chart',
      'Area Chart',
    ])
    expect(shapePill('Bar Chart')).toHaveAttribute('aria-pressed', 'true')
    expect(shapePill('Area Chart')).toHaveAttribute('aria-pressed', 'false')

    // Equal width inside each group, centred copy, one shared track surface.
    for (const pill of metricPills) {
      expect(pill).toHaveClass(
        METRIC_WIDTH_CLASS,
        'justify-center',
        // The narrowed pill keeps its copy clear of the edges without using
        // padding to fake the gap between two pills.
        'px-1.5'
      )
    }
    for (const pill of shapePills) {
      // Shape pills match the overview card's usage-trend switcher: content-sized
      // capsule with centred copy and no fixed minimum width.
      expect(pill).toHaveClass('justify-center')
      expect(pill.className).not.toMatch(/min-w-\[/)
    }
    // One visible slot between two pills, so a pressed pill's 1px ring never
    // touches the ring of its neighbour when both subjects are selected.
    expect(trackOf(metricPill('Amount'))).toHaveClass(
      ...SEGMENTED_TRACK_CLASSES,
      'gap-1'
    )
    expect(trackOf(shapePill('Bar Chart'))).toHaveClass(
      ...SEGMENTED_TRACK_CLASSES,
      'gap-1'
    )

    expect(lastSpec().type).toBe('bar')
    expect(lastSpec().yField).toBe('Usage')
  })

  it('keeps both groups and their widths when the dual subject opens', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    const metricClasses = within(metricGroup())
      .getAllByRole('button')
      .map((pill) => pill.className)
    const shapeClasses = within(shapeGroup())
      .getAllByRole('button')
      .map((pill) => pill.className)

    await enterDualSubject(user)

    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'true')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'true')
    // The shape group did not move or shrink: same pills, same classes.
    expect(
      within(metricGroup())
        .getAllByRole('button')
        .map((pill) => pill.className)
    ).toEqual(metricClasses)
    expect(
      within(shapeGroup())
        .getAllByRole('button')
        .map((pill) => pill.className)
    ).toEqual(shapeClasses)
    expect(shapePill('Bar Chart')).toHaveAttribute('aria-pressed', 'true')
    expect(shapePill('Area Chart')).toHaveAttribute('aria-pressed', 'false')

    // The dual subject is two bars, both in the subject colours.
    expect(seriesShapes()).toEqual([
      ['consumption-amount', 'bar'],
      ['consumption-tokens', 'bar'],
    ])
    const series = lastSpec().series ?? []
    for (const entry of series) {
      // Solid, rounded bars: side by side, so no fill needs to show through,
      // and the 6px top corners match the card's stacked bars.
      expect(entry.bar?.style?.fillOpacity).toBe(1)
      expect(entry.bar?.style?.cornerRadius).toEqual([6, 6, 0, 0])
      expect(entry.xField).toEqual(['Time', 'Subject'])
      expect(entry.stack).toBe(false)
      expect(entry.area).toBeUndefined()
    }
    // Each subject takes its own palette slot.
    expect(series.map((entry) => entry.bar?.style?.fill)).toEqual(
      lastSpec().color
    )
  })

  it('switches the dual subject to two translucent areas when Area Chart is pressed', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())
    await enterDualSubject(user)

    await user.click(shapePill('Area Chart'))

    await waitFor(() =>
      expect(seriesShapes()).toEqual([
        ['consumption-amount', 'area'],
        ['consumption-tokens', 'area'],
      ])
    )
    expect(shapePill('Area Chart')).toHaveAttribute('aria-pressed', 'true')
    expect(shapePill('Bar Chart')).toHaveAttribute('aria-pressed', 'false')
    for (const entry of lastSpec().series ?? []) {
      expect(entry.area?.style?.fillOpacity).toBe(0.08)
      expect(entry.bar).toBeUndefined()
      expect(entry.stack).toBe(false)
    }
    // The two subject colours survive the shape switch.
    expect((lastSpec().series ?? []).map((entry) => entry.id)).toEqual([
      'consumption-amount',
      'consumption-tokens',
    ])
  })

  it('keeps the single-subject bar/area switch and the model legend', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await user.click(shapePill('Area Chart'))

    await waitFor(() => expect(lastSpec().type).toBe('area'))
    expect(lastSpec().yField).toBe('Usage')
    expect(lastSpec().legends?.visible).toBe(false)
    expect(screen.getByRole('group', { name: 'Models' })).toBeInTheDocument()
  })

  it('returns to the single subject with its shape choice and the model legend', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await enterDualSubject(user)
    await user.click(shapePill('Area Chart'))
    await waitFor(() => expect(lastSpec().type).toBe('common'))
    expect(screen.queryByRole('group', { name: 'Models' })).toBeNull()

    // Unpressing the amount pill leaves the Token subject alone; the shape
    // choice stays where it is.
    await user.click(metricPill('Amount'))

    await waitFor(() => expect(lastSpec().yField).toBe('Tokens'))
    expect(lastSpec().type).toBe('area')
    expect(shapePill('Area Chart')).toHaveAttribute('aria-pressed', 'true')
    expect(shapeGroup()).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Models' })).toBeInTheDocument()
  })

  it('never clears the only pressed subject pill', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    // Amount is the only pressed pill: pressing it again keeps it pressed.
    await user.click(metricPill('Amount'))
    expect(metricPill('Amount')).toHaveAttribute('aria-pressed', 'true')
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'false')
    expect(lastSpec().yField).toBe('Usage')

    // Token-only: pressing Tokens again keeps it pressed.
    await enterDualSubject(user)
    await user.click(metricPill('Amount'))
    await waitFor(() => expect(lastSpec().yField).toBe('Tokens'))
    await user.click(metricPill('Tokens'))
    expect(metricPill('Tokens')).toHaveAttribute('aria-pressed', 'true')
    expect(lastSpec().yField).toBe('Tokens')
  })

  it('renders the dual subject legend as a static list in the legend slot when both pills are pressed', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await enterDualSubject(user)

    const key = await waitFor(() => dualSubjectKey())
    // It lives in the slot above the canvas, next to where the model legend
    // renders in the single subject.
    expect(legendSlot()).toContainElement(key)
    expect(within(key).getAllByRole('listitem')).toHaveLength(2)
    expect(within(key).getByText('Amount')).toBeInTheDocument()
    expect(within(key).getByText('Tokens')).toBeInTheDocument()
    // Static explanation: no filter chips, no pressed state, no focus target.
    expect(within(key).queryAllByRole('button')).toHaveLength(0)
    expect(key.querySelectorAll('[aria-pressed]')).toHaveLength(0)
    expect(
      key.querySelectorAll('button, a, input, select, textarea, [tabindex]')
    ).toHaveLength(0)
    expect(key).not.toHaveAttribute('tabindex')
  })

  it('names the dual subject legend without reusing the card-head group names when both pills are pressed', async () => {
    const user = userEvent.setup()
    renderWithDashboardProviders(
      <ConsumptionDistributionChart data={makeModelUsageRows()} />
    )
    await waitFor(() => expect(chart).toHaveBeenCalled())

    await enterDualSubject(user)

    const key = await waitFor(() => dualSubjectKey())
    expect(within(legendSlot()).getByRole('list', { name: 'Series' })).toBe(key)
    // The card-head groups keep their names, each still resolved exactly once.
    expect(screen.getAllByRole('group', { name: 'Value metric' })).toHaveLength(
      1
    )
    expect(screen.getAllByRole('group', { name: 'Bar shape' })).toHaveLength(1)
    // The dual subject has no model filter, so nothing is named `Models`.
    expect(screen.queryByRole('group', { name: 'Models' })).toBeNull()
    expect(screen.queryByRole('list', { name: 'Models' })).toBeNull()
  })
})
