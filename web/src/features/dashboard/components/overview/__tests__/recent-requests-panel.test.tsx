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
 * Workbench quantity units in the recent-requests table (PRD ac-3 / ac-7).
 *
 * The tokens column is a count: it follows the workbench number-unit preference
 * (default: follow the interface language) while the cell keeps the exact value
 * in its `title` so a compact reading is never the only copy of the number.
 * The duration and status columns are not quantities and are left alone.
 */
import { screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import type { UsageLog } from '@/features/usage-logs/data/schema'

import { RecentRequestsPanel } from '../recent-requests-panel'
import {
  makeUsageLog,
  registerChineseTestLanguages,
  renderWithOverviewProviders,
  resetOverviewTestState,
  setWorkbenchNumberUnits,
  switchTestLanguage,
} from './test-utils'

const noop = () => undefined

async function renderPanel(log: UsageLog = makeUsageLog()) {
  return renderWithOverviewProviders(
    <RecentRequestsPanel
      items={[log]}
      loading={false}
      error={false}
      onRetry={noop}
    />
  )
}

function tokenCell(fullValue: number): HTMLElement {
  return screen.getByTitle(String(fullValue))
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

describe('recent requests number units', () => {
  it('writes the token count in English units while the interface speaks English', async () => {
    // makeUsageLog: 1,000 prompt + 500 completion tokens.
    await renderPanel()

    const cell = tokenCell(1500)
    expect(cell).toHaveTextContent('1.5K')
    // The compact figure is a reading, not a replacement: the cell still
    // exposes the exact integer through its title.
    expect(cell).toHaveAttribute('title', '1500')
  })

  it('follows a Chinese interface with 万 units', async () => {
    await switchTestLanguage('zhCN')
    await renderPanel(
      makeUsageLog({ prompt_tokens: 15_000, completion_tokens: 0 })
    )

    expect(tokenCell(15_000)).toHaveTextContent('1.5万')
  })

  it('writes the full number with thousands separators when units are off', async () => {
    setWorkbenchNumberUnits('off')
    await renderPanel()

    expect(tokenCell(1500)).toHaveTextContent('1,500')
  })
})
