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
import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import { DashboardPageShell } from '@/features/dashboard'
import { DashboardSectionTabs } from '@/features/dashboard/components/section-tabs'

import { OverviewDashboard } from '../overview-dashboard'
import {
  createTestQueryClient,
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
  setOverviewUser()
})

afterEach(() => {
  resetOverviewTestState()
})

describe('overview daily-state structure', () => {
  it('renders the page head, four KPIs, performance band and the main panels', async () => {
    const logs = Array.from({ length: 5 }, (_, index) =>
      makeUsageLog({
        id: index + 1,
        request_id: `req-${index + 1}`,
        created_at: Math.floor(Date.now() / 1000) - index * 60,
      })
    )
    mockOverviewApi({
      usage: makeUsageRows(),
      recentLogs: logs,
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
    })

    await renderWithOverviewProviders(<OverviewDashboard />)

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: /Planetarium/,
    })
    expect(heading).toBeVisible()

    // v5 page-head order: kicker → serif greeting → date · service state. The
    // kicker is a paragraph, not a second heading, so the greeting stays the
    // only h1 on the page.
    const header = document.querySelector(
      '[data-slot="overview-header"]'
    ) as HTMLElement
    expect(header).not.toBeNull()
    expect(within(header).getByText('Overview')).toBeInTheDocument()
    expect(header).toContainElement(heading)
    expect(header.querySelector('h1')).toBe(heading)
    expect(await screen.findByText('Service operational')).toBeVisible()
    // The range control filters data, so it stays a pressed-button group (no
    // tablist on the workbench). Its one selected indicator is the shared
    // raised capsule — track plus pill, with no rule drawn under the pill.
    const rangeSwitch = screen.getByRole('group', { name: 'Time range' })
    expect(rangeSwitch).toHaveClass(
      'h-8',
      'bg-surface-3',
      'rounded-lg',
      'p-[3px]'
    )
    const oneDay = within(rangeSwitch).getByRole('button', { name: '1 Day' })
    expect(oneDay).toHaveAttribute('aria-pressed', 'true')
    expect(oneDay).toHaveAttribute('data-segmented-active', 'true')
    expect(oneDay.className).toContain('bg-surface-1')
    expect(oneDay.querySelector('[class*="bg-primary"]')).toBeNull()
    expect(oneDay.querySelector('[class*="h-[1.5px]"]')).toBeNull()

    expect(within(header).getByRole('status')).toHaveTextContent(
      'Service operational'
    )

    // Workbench block order: greeting → welcome/account + shortcuts → API base
    // address → usage overview → performance band → charts. The first screen has
    // to answer "what is my balance, how do I call the API" before it shows a
    // chart. 星枢 0.0.3 removed the four-card entry row that used to sit between
    // the address bar and the KPI row.
    const welcome = document.querySelector(
      '[data-slot="overview-welcome"]'
    ) as HTMLElement
    const quickActions = document.querySelector(
      '[data-slot="overview-quick-actions"]'
    ) as HTMLElement
    const apiBase = document.querySelector(
      '[data-slot="overview-api-base"]'
    ) as HTMLElement
    const kpiGrid = document.querySelector(
      '[data-slot="overview-kpi-grid"]'
    ) as HTMLElement
    const performanceRail = document.querySelector(
      '[data-slot="overview-performance-rail"]'
    ) as HTMLElement
    const firstChartPanel = document.querySelector(
      '[data-slot="overview-panel"]'
    ) as HTMLElement
    const ordered = [
      header,
      welcome,
      quickActions,
      apiBase,
      kpiGrid,
      performanceRail,
      firstChartPanel,
    ]
    for (const block of ordered) {
      expect(block).toBeInstanceOf(HTMLElement)
    }
    for (let index = 1; index < ordered.length; index += 1) {
      const previous = ordered[index - 1]
      const current = ordered[index]
      expect(
        previous.compareDocumentPosition(current) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        `${previous.dataset.slot} renders before ${current.dataset.slot}`
      ).toBeTruthy()
    }

    // The retired entry row (Playground / Data dashboard / Logs / Model square)
    // is gone for good: neither the row nor its cards may come back.
    expect(
      document.querySelector('[data-slot="overview-feature-entries"]')
    ).toBeNull()
    expect(
      document.querySelectorAll('[data-slot="overview-feature-entry"]')
    ).toHaveLength(0)

    // The balance, the auto-refresh state and the shortcuts share the account
    // card; the API address is on the page for every account, not only inside
    // the first-run guide.
    expect(within(welcome).getByRole('status')).toHaveTextContent(
      'Auto refresh'
    )
    expect(
      within(quickActions).getByRole('button', { name: 'Recharge' })
    ).toHaveAttribute('href', '/wallet')
    expect(within(apiBase).getByText(window.location.origin)).toBeVisible()

    for (const name of [
      'Account balance',
      "Today's usage",
      "Today's requests",
      'Success rate',
    ]) {
      expect(screen.getByRole('group', { name })).toBeInTheDocument()
    }

    const rail = screen.getByRole('region', { name: 'Performance' })
    for (const label of [
      'Average latency',
      'Peak RPM',
      'Peak TPM',
      'Cache hit rate',
    ]) {
      expect(within(rail).getByText(label)).toBeVisible()
    }
    expect(within(rail).getByText('1.20s')).toBeVisible()
    // The band is four tiles on the same card anatomy as the KPI row: the band
    // itself is only the labelled grid.
    const railTiles = within(rail).getAllByRole('article')
    expect(railTiles).toHaveLength(4)
    for (const tile of railTiles) {
      expect(tile.className).toContain('rounded-card')
      expect(tile.className).toContain('bg-surface-1')
    }

    expect(
      await screen.findByRole('heading', { name: 'Usage trend' })
    ).toBeVisible()
    expect(
      await screen.findByRole('heading', { name: 'Model distribution' })
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Recent requests' })
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Service status' })
    ).toBeVisible()
    expect(screen.getByText('API gateway')).toBeVisible()

    // Trend chart is lazily loaded; once the theme manager is ready it mounts
    // inside a labelled `role=img` box (the VChart canvas has no text
    // alternative of its own).
    expect(await screen.findByTestId('vchart')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Usage trend/ })).toBeInTheDocument()

    // The trend card head carries three filters — granularity, breakdown and
    // chart type — all as pressed-button groups. The chart-type switch is a data
    // filter, not a view switch: the workbench still renders no tablist.
    const trendSection = screen
      .getByRole('heading', { name: 'Usage trend' })
      .closest('section') as HTMLElement
    const trendActions = trendSection.querySelector(
      '[data-slot="panel-actions"]'
    ) as HTMLElement
    expect(trendActions).toBeInstanceOf(HTMLElement)
    const trendGroups = within(trendActions).getAllByRole('group')
    expect(
      trendGroups.map((group) => group.getAttribute('aria-label'))
    ).toEqual(['Granularity', 'Breakdown', 'Chart type'])
    for (const group of trendGroups) {
      for (const option of within(group).getAllByRole('button')) {
        expect(option).toHaveAttribute('aria-pressed')
      }
    }
    expect(within(trendActions).queryByRole('tablist')).toBeNull()

    // Donut: v5 ring size, and the centre value is a 13px, width-capped
    // headline so a compact total can never spill over the ring.
    const donut = screen.getByRole('img', { name: /Model distribution/ })
    expect(donut.className).toContain('size-[132px]')
    const total = donut.querySelector('strong') as HTMLElement
    expect(total).toHaveTextContent('7K')
    expect(total.className).toContain('text-[13px]')
    expect(total.className).toContain('max-w-[76px]')
    expect(total.className).toContain('tabular-nums')

    // Recent requests: the five rows plus the header row.
    expect(screen.getAllByRole('row')).toHaveLength(6)
    expect(screen.getByRole('link', { name: /All logs/ })).toHaveAttribute(
      'href',
      '/usage-logs'
    )

    // Distribution: top models + the "Other" fold and its note.
    const distribution = screen
      .getByRole('heading', { name: 'Model distribution' })
      .closest('section') as HTMLElement
    expect(within(distribution).getByText('2 models called')).toBeVisible()
    expect(within(distribution).getByText('gpt-5-mini')).toBeVisible()
    expect(within(distribution).getByText('claude-sonnet')).toBeVisible()

    // Established accounts never see the first-run block.
    expect(screen.queryByText('Get started')).not.toBeInTheDocument()
  })

  it('offers the one-year range and marks the pressed span', async () => {
    const user = userEvent.setup()
    mockOverviewApi({
      usage: makeUsageRows(),
      recentLogs: [makeUsageLog()],
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
    })

    await renderWithOverviewProviders(<OverviewDashboard />)
    await screen.findByRole('heading', { name: 'Usage trend' })

    // The workbench offers the same four unified spans as every other picker
    // (PRD ac-3), in ascending order.
    const rangeSwitch = screen.getByRole('group', { name: 'Time range' })
    expect(
      within(rangeSwitch)
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual(['1 Day', '7 Days', '30 Days', '1 Year'])

    const oneYear = within(rangeSwitch).getByRole('button', { name: '1 Year' })
    expect(oneYear).toHaveAttribute('aria-pressed', 'false')

    await user.click(oneYear)

    expect(oneYear).toHaveAttribute('aria-pressed', 'true')
    expect(
      within(rangeSwitch).getByRole('button', { name: '1 Day' })
    ).toHaveAttribute('aria-pressed', 'false')
  })

  it('keeps every card on the opaque surface stack without card glow or blur', async () => {
    mockOverviewApi({
      usage: makeUsageRows(),
      recentLogs: [makeUsageLog()],
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
    })

    await renderWithOverviewProviders(<OverviewDashboard />)
    await screen.findByRole('heading', { name: 'Usage trend' })

    // A card face is one opaque token plus a hairline: no translucent fill, no
    // backdrop blur, and no opacity utility that a hover or focus state could
    // swap in — the theme's card-opacity preference is the only thing allowed
    // to change the face, and it changes the token, not the class list.
    const expectStableFace = (className: string) => {
      expect(className).toContain('bg-surface-1')
      expect(className).toContain('border-hairline')
      expect(className).toContain('rounded-card')
      expect(className).not.toContain('backdrop-blur')
      expect(className).not.toMatch(/bg-card\/|bg-background\//)
      expect(className).not.toMatch(/hover:opacity|transition-opacity/)
      expect(className).not.toMatch(/hover:bg-/)
    }

    for (const slot of [
      'overview-panel',
      'overview-quick-actions',
      'overview-api-base',
      'stat-tile',
    ]) {
      const cards = document.querySelectorAll(`[data-slot="${slot}"]`)
      expect(cards.length, slot).toBeGreaterThan(0)
      for (const card of cards) {
        expectStableFace(card.className)
      }
    }

    // The welcome card is the page's single accent face (ac-6): the only
    // `bg-primary` surface, and it must not be a translucent card face.
    const accent = document.querySelector('[data-slot="overview-welcome"]')
    expect(accent).toBeInstanceOf(HTMLElement)
    expect(accent?.className).toContain('bg-primary')
    expect(accent?.className).toContain('rounded-card')

    for (const label of [
      'Account balance',
      "Today's usage",
      "Today's requests",
      'Success rate',
    ]) {
      expectStableFace(screen.getByRole('group', { name: label }).className)
    }
  })
})

describe('dashboard page frame', () => {
  function renderShell(
    activeSection: 'overview' | 'models' | 'flow',
    isAdmin: boolean
  ) {
    const client = createTestQueryClient()
    const onSectionChange = vi.fn()
    const tabs = (
      <DashboardSectionTabs
        activeSection={activeSection}
        isAdmin={isAdmin}
        onSectionChange={onSectionChange}
      />
    )
    const result = render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <DashboardPageShell activeSection={activeSection} sectionTabs={tabs}>
            <div>section content</div>
          </DashboardPageShell>
        </ThemeProvider>
      </QueryClientProvider>
    )
    return { ...result, onSectionChange }
  }

  it('keeps the page title row and the view switch on the dashboard views', async () => {
    const user = userEvent.setup()
    const { onSectionChange } = renderShell('models', true)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Model Call Analytics' })
    ).toBeVisible()
    // The workbench is its own sidebar destination, not a dashboard view.
    for (const name of ['Model Call Analytics', 'Flow', 'User Analytics']) {
      expect(screen.getByRole('tab', { name })).toBeVisible()
    }
    expect(
      screen.queryByRole('tab', { name: 'Workbench' })
    ).not.toBeInTheDocument()
    expect(screen.getByText('section content')).toBeVisible()

    await user.click(screen.getByRole('tab', { name: 'Flow' }))
    expect(onSectionChange).toHaveBeenCalledWith('flow')
  })

  it('renders the view switch as one raised track with one raised capsule', () => {
    renderShell('models', true)

    const tab = screen.getByRole('tab', { name: 'Model Call Analytics' })
    expect(tab).toHaveAttribute('aria-selected', 'true')
    expect(tab).toHaveAttribute('data-segmented-active', 'true')
    expect(tab.className).toContain('text-xs')
    expect(tab.className).toContain('rounded-md')
    expect(tab.className).toContain('bg-surface-1')

    const list = tab.closest('[role="tablist"]') as HTMLElement
    expect(list).toBeInstanceOf(HTMLElement)
    expect(list.className).toContain('h-8')
    expect(list.className).toContain('rounded-lg')
    expect(list.className).toContain('p-[3px]')

    // The capsule is the only selected indicator. This control is the one
    // segmented member built on `ui/tabs.tsx`, so its trigger has to keep both
    // of the primitive's selected layers zeroed: the `data-active` plate and
    // the `after:` underline. Neither a rule nor the tab underline may show up
    // inside the pill (ac-10).
    expect(tab.className).toContain('after:hidden')
    expect(tab.className).toContain('data-active:bg-transparent')
    expect(tab.className).toContain('dark:data-active:bg-transparent')
    expect(tab.querySelector('[class*="h-[1.5px]"]')).toBeNull()
    expect(tab.querySelector('[class*="bg-primary"]')).toBeNull()
  })

  it('keeps the tablist keyboard operable, with the capsule as the only marker', async () => {
    const user = userEvent.setup()
    const { onSectionChange } = renderShell('models', true)

    const current = screen.getByRole('tab', { name: 'Model Call Analytics' })
    current.focus()
    await user.keyboard('{ArrowRight}')

    // Roving focus moves to the next view without selecting it.
    const next = screen.getByRole('tab', { name: 'Flow' })
    expect(next).toHaveFocus()
    expect(next).toHaveAttribute('aria-selected', 'false')
    expect(onSectionChange).not.toHaveBeenCalled()

    await user.keyboard('{Enter}')
    expect(onSectionChange).toHaveBeenCalledWith('flow')
  })

  it('marks the view the URL selects as the active segment', () => {
    renderShell('flow', true)

    expect(screen.getByRole('tab', { name: 'Flow' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    expect(
      screen.getByRole('tab', { name: 'Model Call Analytics' })
    ).toHaveAttribute('aria-selected', 'false')
  })

  it('hides the admin-only user analytics tab for a normal account', () => {
    renderShell('models', false)

    expect(
      screen.getByRole('tab', { name: 'Model Call Analytics' })
    ).toBeVisible()
    expect(
      screen.queryByRole('tab', { name: 'User Analytics' })
    ).not.toBeInTheDocument()
  })

  it('keeps a single h1 on the workbench and renders no view switch', async () => {
    mockOverviewApi({
      usage: makeUsageRows(),
      recentLogs: [makeUsageLog()],
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
    })

    const onSectionChange = vi.fn()
    const tabs = (
      <DashboardSectionTabs
        activeSection='overview'
        isAdmin
        onSectionChange={onSectionChange}
      />
    )

    await renderWithOverviewProviders(
      <DashboardPageShell activeSection='overview' sectionTabs={tabs}>
        <OverviewDashboard />
      </DashboardPageShell>
    )

    const headings = await screen.findAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent(/Planetarium/)
    // The workbench is a sidebar entry of its own: the shell renders neither a
    // "Workbench" title row above the greeting nor a view switch beside it.
    expect(screen.queryByRole('heading', { name: 'Workbench' })).toBeNull()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByRole('tab')).toBeNull()
  })
})
