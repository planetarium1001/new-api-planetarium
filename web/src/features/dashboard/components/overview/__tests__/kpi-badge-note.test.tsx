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
 * Chip vs. footnote on the KPI row (PRD 20261205-03 ac-1).
 *
 * "Today's requests" pairs today's figure with the account's lifetime request
 * count. Both used to carry a "Since midnight" footnote, so the tile read as a
 * contradiction: a today-only footnote under a lifetime chip. The chip stays,
 * the footnote goes — and only on that tile, because "Today's usage" is a
 * today-only figure that still needs its window spelled out.
 */
import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import type { QuotaDataItem } from '@/features/dashboard/types'

import { KpiGrid } from '../kpi-grid'
import { getTodayStartTimestamp } from '../lib/overview-data'
import {
  renderWithOverviewProviders,
  resetOverviewTestState,
} from './test-utils'

const noop = () => undefined
const TODAY = getTodayStartTimestamp()

function todayRow(): QuotaDataItem {
  return {
    created_at: TODAY + 60,
    model_name: 'model-a',
    count: 1200,
    quota: 250_000,
    token_used: 1_234_567,
    cache_read_tokens: 0,
    cache_creation_tokens: 0,
  }
}

async function renderKpi(): Promise<void> {
  await renderWithOverviewProviders(
    <KpiGrid
      items={[todayRow()]}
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
  )
}

/** One labelled KPI tile; the row marks each tile as a named group. */
function tile(label: string): HTMLElement {
  return screen.getByRole('group', { name: label })
}

beforeEach(() => {
  resetOverviewTestState()
})

describe('KPI chip and footnote', () => {
  it("keeps the lifetime request chip on today's requests", async () => {
    await renderKpi()

    expect(
      within(tile("Today's requests")).getByText('Total requests: 2.4M')
    ).toBeVisible()
  })

  it("drops the 'Since midnight' footnote from today's requests", async () => {
    await renderKpi()

    expect(
      within(tile("Today's requests")).queryByText('Since midnight')
    ).toBeNull()
  })

  it("keeps the 'Since midnight' footnote on today's usage", async () => {
    await renderKpi()

    expect(
      within(tile("Today's usage")).getByText('Since midnight')
    ).toBeVisible()
  })
})
