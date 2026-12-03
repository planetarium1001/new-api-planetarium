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
 * Model-analytics defaults dialog (U05 / PRD ac-12, ac-13).
 *
 * The dialog already owns the default time range, granularity and charts; it
 * now also owns the default consumption-distribution subject (amount / Token /
 * both). The choice is returned through the same `DashboardChartPreferences`
 * record the dashboard persists, so it lands in
 * `dashboard_models_chart_preferences` without a second storage key.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_DASHBOARD_CHART_PREFERENCES } from '@/features/dashboard/constants'
import type { DashboardChartPreferences } from '@/features/dashboard/types'

import { ModelsChartPreferences } from '../models-chart-preferences'

// JSDOM does not implement the pointer-capture API used by the dialog.
const pointerCapture = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'setPointerCapture'
)

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
    configurable: true,
    value: () => undefined,
  })
})

afterEach(() => {
  if (pointerCapture) {
    Object.defineProperty(
      HTMLElement.prototype,
      'setPointerCapture',
      pointerCapture
    )
  } else {
    Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture')
  }
})

async function openPreferences(): Promise<HTMLElement> {
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Preferences' }))
  return screen.findByRole('dialog')
}

describe('model analytics defaults', () => {
  it('offers the amount / Token / both subjects as the default metric', async () => {
    const user = userEvent.setup()
    render(
      <ModelsChartPreferences
        preferences={DEFAULT_DASHBOARD_CHART_PREFERENCES}
        onPreferencesChange={vi.fn()}
      />
    )
    const dialog = await openPreferences()
    const metric = within(dialog).getByRole('combobox', {
      name: 'Value metric',
    })

    expect(metric).toBeInTheDocument()
    expect(metric).toHaveTextContent('Amount')

    // The card head is a two-pill multi-select, but the stored preference keeps
    // the third, derived dual state, so the defaults dialog still offers it.
    await user.click(metric)
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Amount',
      'Tokens',
      'Amount & tokens',
    ])
  })

  it('saves the chosen default subject with the rest of the preferences', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(
      <ModelsChartPreferences
        preferences={DEFAULT_DASHBOARD_CHART_PREFERENCES}
        onPreferencesChange={change}
      />
    )
    const dialog = await openPreferences()

    await user.click(
      within(dialog).getByRole('combobox', { name: 'Value metric' })
    )
    // The select popup portals to `document.body`, outside the dialog subtree.
    await user.click(await screen.findByRole('option', { name: 'Tokens' }))
    await user.click(
      within(dialog).getByRole('button', { name: 'Save Preferences' })
    )

    const saved = change.mock.calls[0]?.[0] as DashboardChartPreferences
    expect(saved.consumptionDistributionMetric).toBe('tokens')
    expect(saved.consumptionDistributionChart).toBe(
      DEFAULT_DASHBOARD_CHART_PREFERENCES.consumptionDistributionChart
    )
    expect(saved.modelAnalyticsChart).toBe(
      DEFAULT_DASHBOARD_CHART_PREFERENCES.modelAnalyticsChart
    )
  })

  it('shows the stored default subject when the dialog opens', async () => {
    render(
      <ModelsChartPreferences
        preferences={{
          ...DEFAULT_DASHBOARD_CHART_PREFERENCES,
          consumptionDistributionMetric: 'both',
        }}
        onPreferencesChange={vi.fn()}
      />
    )
    const dialog = await openPreferences()

    expect(
      within(dialog).getByRole('combobox', { name: 'Value metric' })
    ).toHaveTextContent('Amount & tokens')
  })
})
