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
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DistributionPanel } from '../distribution-panel'
import { KpiGrid } from '../kpi-grid'
import { OverviewDashboard } from '../overview-dashboard'
import { PerformanceRail } from '../performance-rail'
import { RecentRequestsPanel } from '../recent-requests-panel'
import { ServiceStatusPanel } from '../service-status-panel'
import { TrendPanel } from '../trend-panel'
import {
  makeUsageLog,
  mockOverviewApi,
  renderWithOverviewProviders,
  resetOverviewTestState,
} from './test-utils'

vi.mock('@visactor/react-vchart', () => ({
  VChart: () => <div data-testid='vchart' />,
}))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

const noop = () => undefined

function emptyKpiProps() {
  return {
    items: [],
    usageLoading: false,
    usageError: false,
    onUsageRetry: noop,
    successRate: 99.2,
    perfLoading: false,
    perfError: false,
    onPerfRetry: noop,
    balance: 500000,
    usedQuota: 100000,
    requestCount: 12,
    accountReady: true,
  }
}

describe('overview panel loading states', () => {
  it('renders skeletons for the KPI cards while the account and usage load', async () => {
    const { result } = await renderWithOverviewProviders(
      <KpiGrid
        {...emptyKpiProps()}
        items={[]}
        usageLoading
        accountReady={false}
      />
    )

    expect(
      screen.getByRole('group', { name: 'Account balance' })
    ).toHaveAttribute('aria-busy', 'true')
    expect(
      screen.getByRole('group', { name: "Today's usage" })
    ).toHaveAttribute('aria-busy', 'true')
    expect(
      result.container.querySelectorAll('[data-slot="skeleton"]').length
    ).toBe(3)
  })

  it('renders a skeleton in every data panel instead of an empty chart', async () => {
    await renderWithOverviewProviders(
      <>
        <TrendPanel
          items={[]}
          loading
          error={false}
          onRetry={noop}
          granularity='hour'
          onGranularityChange={noop}
          breakdown='model'
          onBreakdownChange={noop}
        />
        <DistributionPanel items={[]} loading error={false} onRetry={noop} />
        <RecentRequestsPanel items={[]} loading error={false} onRetry={noop} />
      </>
    )

    expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBe(
      5 + 4 + 5
    )
    expect(screen.queryByTestId('vchart')).not.toBeInTheDocument()
  })

  it('shows the checking state in the service panel while status loads', async () => {
    await renderWithOverviewProviders(
      <ServiceStatusPanel
        status={null}
        statusLoading
        statusError={false}
        uptimeEnabled={false}
        uptimeLoading={false}
        uptimeGroups={[]}
      />
    )

    expect(screen.getByText('Checking service')).toBeVisible()
  })
})

describe('overview performance rail', () => {
  it('never reports a peak below the live last-minute rate', async () => {
    await renderWithOverviewProviders(
      <PerformanceRail
        items={[]}
        usageLoading={false}
        usageError={false}
        onUsageRetry={noop}
        summary={null}
        perfLoading={false}
        perfError={false}
        onPerfRetry={noop}
        logStats={{ quota: 0, rpm: 42, tpm: 9000 }}
      />
    )

    const rail = screen.getByRole('region', { name: 'Performance' })
    expect(within(rail).getByText('42')).toBeVisible()
    expect(within(rail).getByText('9,000')).toBeVisible()
    expect(within(rail).getByText('Live: 42/min')).toBeVisible()
  })

  it('shows a dash instead of a fabricated cache ratio without token counters', async () => {
    await renderWithOverviewProviders(
      <PerformanceRail
        items={[]}
        usageLoading={false}
        usageError={false}
        onUsageRetry={noop}
        summary={null}
        perfLoading={false}
        perfError={false}
        onPerfRetry={noop}
        logStats={null}
      />
    )

    const rail = screen.getByRole('region', { name: 'Performance' })
    const cacheCell = within(rail)
      .getByText('Cache hit rate')
      .closest('div')?.parentElement
    expect(cacheCell).toHaveTextContent('No data')
  })
})

describe('overview status chips', () => {
  it('paints the success and failure chips with the readable status inks', async () => {
    await renderWithOverviewProviders(
      <RecentRequestsPanel
        items={[
          makeUsageLog({ request_id: 'ok-1', type: 2 }),
          makeUsageLog({ request_id: 'failed-1', type: 5 }),
        ]}
        loading={false}
        error={false}
        onRetry={noop}
      />
    )

    const success = screen.getByText('Success')
    const failed = screen.getByText('Failed')
    // `--success-ink` / `--destructive-ink` are the flavor-tuned companions of
    // the 12% tint behind the chip: the raw role colours only clear 4.5:1 on
    // the dark flavors and failed on day/latte (a11y-audit P1-6).
    expect(success.className).toContain('bg-success/12')
    expect(success.className).toContain('text-success-ink')
    expect(failed.className).toContain('bg-destructive/12')
    expect(failed.className).toContain('text-destructive-ink')
    expect(success.className).toContain('text-[11px]')
  })
})

describe('overview panel empty states', () => {
  it('renders the empty state for trend, distribution and recent requests', async () => {
    await renderWithOverviewProviders(
      <>
        <TrendPanel
          items={[]}
          loading={false}
          error={false}
          onRetry={noop}
          granularity='hour'
          onGranularityChange={noop}
          breakdown='model'
          onBreakdownChange={noop}
        />
        <DistributionPanel
          items={[]}
          loading={false}
          error={false}
          onRetry={noop}
        />
        <RecentRequestsPanel
          items={[]}
          loading={false}
          error={false}
          onRetry={noop}
        />
      </>
    )

    expect(screen.getAllByText('No usage data yet')).toHaveLength(2)
    expect(screen.getByText('No recent requests')).toBeVisible()
  })

  it('shows the small no-data placeholder when a query failed in a KPI card', async () => {
    await renderWithOverviewProviders(
      <KpiGrid {...emptyKpiProps()} usageError successRate={null} perfError />
    )

    expect(
      within(screen.getByRole('group', { name: "Today's usage" })).getByText(
        'No data'
      )
    ).toBeVisible()
    expect(
      within(screen.getByRole('group', { name: 'Success rate' })).getByText(
        'No data'
      )
    ).toBeVisible()
    expect(
      screen.getByText('Some metrics are unavailable right now.')
    ).toBeVisible()
  })
})

describe('overview panel error states', () => {
  it('shows the error state with a retry that refetches the usage query', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    await renderWithOverviewProviders(
      <TrendPanel
        items={[]}
        loading={false}
        error
        onRetry={onRetry}
        granularity='hour'
        onGranularityChange={noop}
        breakdown='model'
        onBreakdownChange={noop}
      />
    )

    expect(screen.getByText('Oops! Something went wrong')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('keeps other panels rendered when only the usage query fails', async () => {
    resetOverviewTestState()
    mockOverviewApi({
      usageFailure: true,
      recentLogs: [makeUsageLog({ model_name: 'surviving-model' })],
      apiKeys: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
      perfSummary: { success_rate: 99.2, avg_latency_ms: 1200, avg_tps: 12 },
    })

    await renderWithOverviewProviders(<OverviewDashboard />)

    expect(
      await screen.findByRole('heading', { name: 'Usage trend' })
    ).toBeVisible()
    expect(screen.getByRole('group', { name: 'Success rate' })).toBeVisible()
    expect(await screen.findByText('99.20%')).toBeVisible()
    expect(await screen.findByText('surviving-model')).toBeVisible()
    // The failed usage panels each show their own error + retry.
    expect(
      screen.getByRole('heading', { name: 'Model distribution' })
    ).toBeVisible()
    expect(screen.getAllByText('Oops! Something went wrong').length).toBe(2)
  })

  it('shows the service panel unavailable state when status fails', async () => {
    await renderWithOverviewProviders(
      <ServiceStatusPanel
        status={null}
        statusLoading={false}
        statusError
        uptimeEnabled={false}
        uptimeLoading={false}
        uptimeGroups={[]}
      />
    )

    expect(screen.getByText('Unavailable')).toBeVisible()
  })
})
