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
 * Cross-page number-unit invariants (U06 / ac-16).
 *
 * The workbench and the data dashboard each own one number-unit preference.
 * These tests mount both real surfaces under the same theme providers and prove
 * the two scopes never leak into each other: switching the workbench to Chinese
 * units leaves the dashboard on its closed default, and switching the dashboard
 * leaves the workbench on "follow the language". A saved value still reads back
 * after a remount; the closed state writes full grouped numbers with no unit
 * suffix, and an enabled scope follows its selected unit system.
 */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { useThemeCustomization } from '@/context/theme-customization-provider'
import { getUserQuotaDates } from '@/features/dashboard/api'
import type { QuotaDataItem } from '@/features/dashboard/types'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'

import {
  MODEL_USAGE_TOKEN_TOTAL,
  makeModelUsageRows,
  setDashboardNumberUnits,
} from '../components/models/__tests__/dashboard-test-utils'
import { LogStatCards } from '../components/models/log-stat-cards'
import {
  registerChineseTestLanguages,
  renderWithOverviewProviders,
  resetOverviewTestState,
  setWorkbenchNumberUnits,
  switchTestLanguage,
} from '../components/overview/__tests__/test-utils'
import { KpiGrid } from '../components/overview/kpi-grid'
import { getTodayStartTimestamp } from '../components/overview/lib/overview-data'

vi.mock('@/features/dashboard/api', () => ({ getUserQuotaDates: vi.fn() }))

const noop = () => undefined
const TODAY = getTodayStartTimestamp()
const WORKBENCH_REQUESTS = 12_000
const WORKBENCH_TOKENS = 1_234_567
const DASHBOARD_TOKENS_OFF = MODEL_USAGE_TOKEN_TOTAL.toLocaleString('en-US')

/** One workbench day row: 12,000 requests and 1,234,567 Tokens today. */
function workbenchRows(): QuotaDataItem[] {
  return [
    {
      created_at: TODAY + 60,
      model_name: 'model-a',
      count: WORKBENCH_REQUESTS,
      quota: 250_000,
      token_used: WORKBENCH_TOKENS,
      cache_read_tokens: 0,
      cache_creation_tokens: 0,
    },
  ]
}

/** Both real pages, mounted under the same providers and stored preferences. */
function dashboardPages() {
  return (
    <>
      <KpiGrid
        items={workbenchRows()}
        usageLoading={false}
        usageError={false}
        onUsageRetry={noop}
        successRate={99}
        perfLoading={false}
        perfError={false}
        onPerfRetry={noop}
        balance={500_000}
        usedQuota={100_000}
        requestCount={2_400_000}
        accountReady
      />
      <LogStatCards />
    </>
  )
}

/** Changes one scope at a time through the provider, like the theme sheet. */
function UnitScopeControls() {
  const { setNumberUnitsWorkbench, setNumberUnitsDashboard } =
    useThemeCustomization()

  return (
    <div>
      <button type='button' onClick={() => setNumberUnitsWorkbench('zh')}>
        Use Chinese workbench units
      </button>
      <button type='button' onClick={() => setNumberUnitsDashboard('zh')}>
        Use Chinese dashboard units
      </button>
      <button type='button' onClick={() => setNumberUnitsDashboard('en')}>
        Use English dashboard units
      </button>
    </div>
  )
}

function workbenchTile(label: string): HTMLElement {
  return screen.getByRole('group', { name: label })
}

function dashboardCard(title: string): HTMLElement {
  return screen.getByRole('group', { name: title })
}

function renderPages(ui: ReactNode = dashboardPages()) {
  return renderWithOverviewProviders(ui)
}

beforeAll(() => {
  registerChineseTestLanguages()
})

beforeEach(() => {
  resetOverviewTestState()
  vi.mocked(getUserQuotaDates).mockResolvedValue({
    success: true,
    data: makeModelUsageRows(),
  } as never)
})

afterEach(async () => {
  resetOverviewTestState()
  await switchTestLanguage('en')
})

describe('cross-page number-unit scope isolation', () => {
  it('leaves the dashboard closed when the workbench switches to Chinese units', async () => {
    const user = userEvent.setup()
    await renderPages(
      <>
        <UnitScopeControls />
        {dashboardPages()}
      </>
    )

    expect(await screen.findByText(DASHBOARD_TOKENS_OFF)).toBeVisible()
    expect(
      within(workbenchTile("Today's requests")).getByTitle('12K')
    ).toBeVisible()

    await user.click(
      screen.getByRole('button', { name: 'Use Chinese workbench units' })
    )

    expect(
      within(workbenchTile("Today's requests")).getByTitle('1.2万')
    ).toBeVisible()
    const tokens = within(dashboardCard('Total Tokens'))
    expect(tokens.getByText(DASHBOARD_TOKENS_OFF)).toBeVisible()
    expect(tokens.queryByText(/万/)).toBeNull()
  })

  it('leaves the workbench following the language when the dashboard switches units', async () => {
    const user = userEvent.setup()
    await renderPages(
      <>
        <UnitScopeControls />
        {dashboardPages()}
      </>
    )
    expect(await screen.findByText(DASHBOARD_TOKENS_OFF)).toBeVisible()

    await user.click(
      screen.getByRole('button', { name: 'Use Chinese dashboard units' })
    )

    expect(await screen.findByText('259.73万')).toBeVisible()
    expect(
      within(workbenchTile("Today's requests")).getByTitle('12K')
    ).toBeVisible()
    expect(screen.queryByText('1.2万')).toBeNull()
  })
})

describe('cross-page number-unit persistence', () => {
  it('keeps both saved scopes after a remount', async () => {
    const user = userEvent.setup()
    const first = await renderPages(
      <>
        <UnitScopeControls />
        {dashboardPages()}
      </>
    )
    expect(await screen.findByText(DASHBOARD_TOKENS_OFF)).toBeVisible()

    await user.click(
      screen.getByRole('button', { name: 'Use Chinese workbench units' })
    )
    await user.click(
      screen.getByRole('button', { name: 'Use English dashboard units' })
    )

    expect(await screen.findByText('2.6M')).toBeVisible()
    expect(
      within(workbenchTile("Today's requests")).getByTitle('1.2万')
    ).toBeVisible()
    expect(
      window.localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)
    ).toBe('zh')
    expect(
      window.localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)
    ).toBe('en')

    first.result.unmount()

    await renderPages(dashboardPages())

    expect(await screen.findByText('2.6M')).toBeVisible()
    expect(
      within(workbenchTile("Today's requests")).getByTitle('1.2万')
    ).toBeVisible()
  })
})

describe('cross-page number-unit state', () => {
  it('writes full grouped numbers with no unit suffix while both scopes are off', async () => {
    setWorkbenchNumberUnits('off')
    await renderPages(dashboardPages())

    const requests = within(workbenchTile("Today's requests")).getByTitle(
      '12,000'
    )
    expect(requests.textContent).toBe('12,000')
    expect(requests.textContent).not.toMatch(/[万亿KMBT]$/)

    const tokens = await within(dashboardCard('Total Tokens')).findByText(
      DASHBOARD_TOKENS_OFF
    )
    expect(tokens.textContent).toBe(DASHBOARD_TOKENS_OFF)
    expect(tokens.textContent).not.toMatch(/[万亿KMBT]$/)
  })

  it('follows the saved unit system for each enabled scope', async () => {
    setDashboardNumberUnits('en')
    setWorkbenchNumberUnits('zh')
    await renderPages(dashboardPages())

    expect(await screen.findByText('2.6M')).toBeVisible()
    expect(
      within(workbenchTile("Today's requests")).getByTitle('1.2万')
    ).toBeVisible()
    expect(
      within(dashboardCard('Total Count')).getByText('13.35K')
    ).toBeVisible()
  })

  it('follows a Chinese interface on the workbench without opening the dashboard', async () => {
    await switchTestLanguage('zhCN')
    await renderPages(dashboardPages())

    expect(
      within(workbenchTile("Today's requests")).getByTitle('1.2万')
    ).toBeVisible()
    const tokens = await within(dashboardCard('Total Tokens')).findByText(
      DASHBOARD_TOKENS_OFF
    )
    expect(tokens.textContent).toBe(DASHBOARD_TOKENS_OFF)
  })
})
