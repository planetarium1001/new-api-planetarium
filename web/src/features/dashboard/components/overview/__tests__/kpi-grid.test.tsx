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
 * Workbench quantity units on the KPI row (PRD ac-3 / ac-7).
 *
 * The daily-state row mixes two kinds of figures: requests and tokens are
 * *quantities* and follow the workbench number-unit preference (default: follow
 * the interface language), while balance, today's usage and the used quota are
 * *money* and must keep `formatQuota` untouched by that preference.
 *
 * The fixtures are stated in the three magnitudes a reader actually meets
 * (thousands, millions, hundreds of millions) so the English K/M/B ladder and
 * the Chinese 万/亿 ladder are both non-trivial.
 */
import { screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import type { QuotaDataItem } from '@/features/dashboard/types'
import { formatQuota } from '@/lib/format'

import { KpiGrid } from '../kpi-grid'
import { getTodayStartTimestamp } from '../lib/overview-data'
import {
  registerChineseTestLanguages,
  renderWithOverviewProviders,
  resetOverviewTestState,
  setWorkbenchNumberUnits,
  switchTestLanguage,
} from './test-utils'

const noop = () => undefined
const TODAY = getTodayStartTimestamp()

function todayRow(overrides: Partial<QuotaDataItem> = {}): QuotaDataItem {
  return {
    created_at: TODAY + 60,
    model_name: 'model-a',
    count: 1200,
    quota: 250_000,
    token_used: 1_234_567,
    cache_read_tokens: 0,
    cache_creation_tokens: 0,
    ...overrides,
  }
}

interface RenderKpiOptions {
  items?: QuotaDataItem[]
  requestCount?: number
  balance?: number
  usedQuota?: number
}

async function renderKpi(options: RenderKpiOptions = {}) {
  return renderWithOverviewProviders(
    <KpiGrid
      items={options.items ?? [todayRow()]}
      usageLoading={false}
      usageError={false}
      onUsageRetry={noop}
      successRate={99}
      perfLoading={false}
      perfError={false}
      onPerfRetry={noop}
      balance={options.balance ?? 500_000}
      usedQuota={options.usedQuota ?? 100_000}
      requestCount={options.requestCount ?? 2_400_000}
      accountReady
    />
  )
}

/** One labelled KPI tile; the figure is exposed through its `title`. */
function tile(label: string): HTMLElement {
  return screen.getByRole('group', { name: label })
}

beforeAll(() => {
  registerChineseTestLanguages()
})

beforeEach(() => {
  resetOverviewTestState()
})

afterEach(async () => {
  resetOverviewTestState()
  await switchTestLanguage('en')
})

describe('kpi grid number units', () => {
  it('writes counts in English units while the interface speaks English', async () => {
    await renderKpi()

    expect(within(tile("Today's requests")).getByTitle('1.2K')).toBeVisible()
    expect(
      within(tile("Today's usage")).getByText('1.23M Tokens')
    ).toBeVisible()
    expect(
      within(tile("Today's requests")).getByText('Total requests: 2.4M')
    ).toBeVisible()
  })

  it('follows a Chinese interface with 万 and 亿 units', async () => {
    await switchTestLanguage('zhCN')
    await renderKpi({
      items: [todayRow({ count: 12_000, token_used: 123_456_789 })],
      requestCount: 240_000_000,
    })

    expect(within(tile("Today's requests")).getByTitle('1.2万')).toBeVisible()
    expect(
      within(tile("Today's usage")).getByText('1.23亿 Tokens')
    ).toBeVisible()
    expect(
      within(tile("Today's requests")).getByText('Total requests: 2.4亿')
    ).toBeVisible()
  })

  it('writes the full number with thousands separators when units are off', async () => {
    setWorkbenchNumberUnits('off')
    await renderKpi()

    expect(within(tile("Today's requests")).getByTitle('1,200')).toBeVisible()
    expect(
      within(tile("Today's usage")).getByText('1,234,567 Tokens')
    ).toBeVisible()
    expect(
      within(tile("Today's requests")).getByText('Total requests: 2,400,000')
    ).toBeVisible()
  })

  it('uses forced Chinese units under an English interface', async () => {
    setWorkbenchNumberUnits('zh')
    await renderKpi({
      items: [todayRow({ count: 12_000 })],
      requestCount: 2_400_000,
    })

    expect(within(tile("Today's requests")).getByTitle('1.2万')).toBeVisible()
    expect(
      within(tile("Today's requests")).getByText('Total requests: 240万')
    ).toBeVisible()
  })

  it('uses forced English units under a Chinese interface', async () => {
    setWorkbenchNumberUnits('en')
    await switchTestLanguage('zhCN')
    await renderKpi()

    expect(within(tile("Today's requests")).getByTitle('1.2K')).toBeVisible()
    expect(
      within(tile("Today's requests")).getByText('Total requests: 2.4M')
    ).toBeVisible()
  })

  it('re-renders already drawn counts when the interface language changes', async () => {
    await renderKpi({ items: [todayRow({ count: 12_000 })] })
    expect(within(tile("Today's requests")).getByTitle('12K')).toBeVisible()

    await switchTestLanguage('zhCN')

    expect(within(tile("Today's requests")).getByTitle('1.2万')).toBeVisible()
  })

  it('keeps money on formatQuota no matter which unit preference is active', async () => {
    setWorkbenchNumberUnits('zh')
    await renderKpi({ balance: 500_000, usedQuota: 100_000 })

    const balance = within(tile('Account balance'))
    expect(balance.getByTitle(formatQuota(500_000))).toBeVisible()
    expect(balance.getByText(`Used ${formatQuota(100_000)}`)).toBeVisible()
    expect(
      within(tile("Today's usage")).getByTitle(formatQuota(250_000))
    ).toBeVisible()
    // 500,000 would be "50万" if the amount went through the quantity ladder.
    expect(balance.queryByText('50万')).toBeNull()
  })
})
