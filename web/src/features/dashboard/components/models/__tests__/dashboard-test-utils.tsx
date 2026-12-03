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
 * Shared fixtures for the model-analytics number/unit tests (U05 / ac-8, ac-9).
 *
 * The dashboard number units live in the theme-customisation provider, so every
 * test states the saved preference first and then renders inside the real
 * providers — the same path a returning visitor takes. The fixture totals are
 * picked so that one row set reads differently in all three modes:
 * `13,345` / `13.35K` / `1.33万` and `2,597,294` / `2.6M` / `259.73万`.
 */
import { render, type RenderResult } from '@testing-library/react'
import type { ReactNode } from 'react'

import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import type { QuotaDataItem } from '@/features/dashboard/types'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'

/** The four dashboard number-unit preferences the theme sheet offers. */
export type DashboardNumberUnitsPreference = 'off' | 'auto' | 'zh' | 'en'

/** Request total `13,345`, token total `2,597,294`, quota total `3,000,000`. */
export const MODEL_USAGE_COUNT_TOTAL = 13_345
export const MODEL_USAGE_TOKEN_TOTAL = 2_597_294
export const MODEL_USAGE_QUOTA_TOTAL = 3_000_000

/** Two models over two hourly buckets; model-a outranks model-b. */
export function makeModelUsageRows(): QuotaDataItem[] {
  const start = new Date('2025-12-31T20:00:00').getTime() / 1000
  return [
    {
      created_at: start,
      model_name: 'model-a',
      username: 'alice',
      count: 12_345,
      quota: 1_000_000,
      token_used: 2_497_294,
    },
    {
      created_at: start + 3600,
      model_name: 'model-b',
      username: 'alice',
      count: 1_000,
      quota: 2_000_000,
      token_used: 100_000,
    },
  ]
}

/**
 * Persist a dashboard number-unit preference before rendering.
 *
 * The provider reads each preference once on mount (there is no storage event
 * listener), so a test states the preference first — exactly like a returning
 * visitor with a saved setting. `off` is the default and is never stored.
 */
export function setDashboardNumberUnits(
  preference: DashboardNumberUnitsPreference
): void {
  if (preference === 'off') {
    window.localStorage.removeItem(THEME_STORAGE_KEYS.numberUnitsDashboard)
    return
  }
  window.localStorage.setItem(
    THEME_STORAGE_KEYS.numberUnitsDashboard,
    preference
  )
}

/** Render inside the real theme providers the dashboard runs under. */
export function renderWithDashboardProviders(ui: ReactNode): RenderResult {
  return render(
    <ThemeProvider>
      <ThemeCustomizationProvider>{ui}</ThemeCustomizationProvider>
    </ThemeProvider>
  )
}
