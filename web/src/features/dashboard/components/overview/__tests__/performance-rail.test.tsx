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
 * Workbench quantity units on the performance rail (PRD ac-3 / ac-7).
 *
 * Both peak rates and the live last-minute figures are counts: they follow the
 * workbench number-unit preference in the tile value *and* in the note, so one
 * card never mixes "100K" with "9,000". Latency and the cache-hit percentage
 * are not quantities and stay as they were.
 *
 * The two hourly buckets are stated so the derived peaks are exact: 6,000
 * requests and 6,000,000 tokens in one hour are 100 RPM and 100,000 TPM.
 */
import { screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import type { QuotaDataItem } from '@/features/dashboard/types'

import { getTodayStartTimestamp } from '../lib/overview-data'
import { PerformanceRail } from '../performance-rail'
import {
  registerChineseTestLanguages,
  renderWithOverviewProviders,
  resetOverviewTestState,
  setWorkbenchNumberUnits,
  switchTestLanguage,
} from './test-utils'

const noop = () => undefined
const TODAY = getTodayStartTimestamp()

function peakRows(): QuotaDataItem[] {
  return [
    {
      created_at: TODAY + 60,
      model_name: 'model-a',
      count: 6000,
      quota: 500_000,
      token_used: 6_000_000,
      cache_read_tokens: 0,
      cache_creation_tokens: 0,
    },
  ]
}

async function renderRail(items: QuotaDataItem[] = peakRows()) {
  return renderWithOverviewProviders(
    <PerformanceRail
      items={items}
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
}

function rail(): HTMLElement {
  return screen.getByRole('region', { name: 'Performance' })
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

describe('performance rail number units', () => {
  it('writes peak and live rates in English units while the interface speaks English', async () => {
    await renderRail()

    expect(within(rail()).getByTitle('100')).toBeVisible()
    expect(within(rail()).getByTitle('100K')).toBeVisible()
    expect(within(rail()).getByText('Live: 42/min')).toBeVisible()
    expect(within(rail()).getByText('Live: 9K/min')).toBeVisible()
  })

  it('follows a Chinese interface with 万 units for the token rate', async () => {
    await switchTestLanguage('zhCN')
    await renderRail()

    expect(within(rail()).getByTitle('10万')).toBeVisible()
    // 9,000 stays a full number below the 万 threshold, still grouped.
    expect(within(rail()).getByText('Live: 9,000/min')).toBeVisible()
  })

  it('writes the full number with thousands separators when units are off', async () => {
    setWorkbenchNumberUnits('off')
    await renderRail()

    expect(within(rail()).getByTitle('100,000')).toBeVisible()
    expect(within(rail()).getByText('Live: 9,000/min')).toBeVisible()
  })

  it('uses forced Chinese units under an English interface', async () => {
    setWorkbenchNumberUnits('zh')
    await renderRail()

    expect(within(rail()).getByTitle('10万')).toBeVisible()
    expect(within(rail()).getByText('Live: 9,000/min')).toBeVisible()
  })

  it('keeps the cache-hit share a percentage instead of a quantity', async () => {
    setWorkbenchNumberUnits('zh')
    const [row] = peakRows()
    await renderRail([{ ...row, cache_read_tokens: 600_000 }])

    // 600,000 of 6,000,000 tokens is 10%: the share is still written by
    // `formatNumber` + `%`, never by the 万/亿 ladder.
    expect(within(rail()).getByText('10%')).toBeVisible()
    expect(within(rail()).queryByText(/万%/)).toBeNull()
  })
})
