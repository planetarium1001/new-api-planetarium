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
 * `useNumberUnits(scope)` (PRD ac-2, ac-3, ac-4).
 *
 * The hook is the single place where the interface language code is converted
 * into a BCP-47 locale (`project/intl-locale`) and where a scope preference
 * becomes a concrete unit system. These tests pin the defaults of both scopes,
 * the language switch, the forced systems and the independence of the two
 * scopes.
 */
import { act, cleanup, renderHook } from '@testing-library/react'
import i18n from 'i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { useNumberUnits, type NumberUnitsScope } from '@/hooks/use-number-units'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'

function renderUnits(scope: NumberUnitsScope) {
  return renderHook(() => useNumberUnits(scope), {
    wrapper: ({ children }) => (
      <ThemeProvider>
        <ThemeCustomizationProvider>{children}</ThemeCustomizationProvider>
      </ThemeProvider>
    ),
  })
}

beforeAll(() => {
  // The shared test instance only ships English; register the two Chinese
  // bundles so `changeLanguage` resolves them instead of falling back.
  i18n.addResourceBundle('zhCN', 'translation', {}, true, true)
  i18n.addResourceBundle('zhTW', 'translation', {}, true, true)
})

beforeEach(() => {
  localStorage.clear()
})

afterEach(async () => {
  cleanup()
  localStorage.clear()
  await act(() => i18n.changeLanguage('en'))
})

describe('workbench scope', () => {
  it('follows the English interface with K/M units by default', async () => {
    await act(() => i18n.changeLanguage('en'))
    const { result } = renderUnits('workbench')

    expect(result.current.enabled).toBe(true)
    expect(result.current.system).toBe('en')
    expect(result.current.locale).toBe('en')
    expect(result.current.formatQuantity(1200)).toBe('1.2K')
  })

  it('follows the Chinese interface with 万 units after a language switch', async () => {
    await act(() => i18n.changeLanguage('en'))
    const { result } = renderUnits('workbench')
    expect(result.current.formatQuantity(12_000)).toBe('12K')

    await act(() => i18n.changeLanguage('zhCN'))

    expect(result.current.system).toBe('zh')
    expect(result.current.locale).toBe('zh-CN')
    expect(result.current.formatQuantity(12_000)).toBe('1.2万')
  })

  it('converts the interface language code through toIntlLocale for zhTW', async () => {
    await act(() => i18n.changeLanguage('zhTW'))
    const { result } = renderUnits('workbench')

    // `zhTW` is not a BCP-47 tag: the hook must expose the converted locale and
    // must never let the raw interface code reach an `Intl` constructor.
    expect(result.current.locale).toBe('zh-TW')
    expect(result.current.system).toBe('zh')
  })

  it('disables units when the workbench preference is off', () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsWorkbench, 'off')
    const { result } = renderUnits('workbench')

    expect(result.current.enabled).toBe(false)
    expect(result.current.system).toBe('off')
    expect(result.current.formatQuantity(2_497_294.63)).toBe('2,497,294.63')
  })

  it('forced Chinese units win over an English interface', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsWorkbench, 'zh')
    await act(() => i18n.changeLanguage('en'))
    const { result } = renderUnits('workbench')

    expect(result.current.system).toBe('zh')
    expect(result.current.formatQuantity(1.2e9)).toBe('12亿')
  })

  it('forced English units win over a Chinese interface', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsWorkbench, 'en')
    await act(() => i18n.changeLanguage('zhCN'))
    const { result } = renderUnits('workbench')

    expect(result.current.system).toBe('en')
    expect(result.current.formatQuantity(1_200_000)).toBe('1.2M')
  })
})

describe('dashboard scope', () => {
  it('keeps the plain number with thousands grouping by default', async () => {
    await act(() => i18n.changeLanguage('zhCN'))
    const { result } = renderUnits('dashboard')

    // PRD ac-4: the data dashboard never switches to a unit until the user asks.
    expect(result.current.enabled).toBe(false)
    expect(result.current.system).toBe('off')
    expect(result.current.formatQuantity(2_497_294.63)).toBe('2,497,294.63')
  })

  it('uses Chinese units once the dashboard preference opts in', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsDashboard, 'zh')
    await act(() => i18n.changeLanguage('en'))
    const { result } = renderUnits('dashboard')

    expect(result.current.enabled).toBe(true)
    expect(result.current.system).toBe('zh')
    expect(result.current.formatQuantity(12_345)).toBe('1.23万')
  })

  it('keeps the workbench and the dashboard on their own systems', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsDashboard, 'zh')
    await act(() => i18n.changeLanguage('en'))

    const workbench = renderUnits('workbench')
    const dashboard = renderUnits('dashboard')

    expect(workbench.result.current.formatQuantity(12_345)).toBe('12.35K')
    expect(dashboard.result.current.formatQuantity(12_345)).toBe('1.23万')
  })
})

describe('formatter contract', () => {
  it('writes a dash for unusable values', () => {
    const { result } = renderUnits('workbench')

    expect(result.current.formatQuantity(null)).toBe('-')
    expect(result.current.formatQuantity(Number.NaN)).toBe('-')
  })

  it('forwards a maximumFractionDigits override to the formatter', () => {
    const { result } = renderUnits('dashboard')

    expect(
      result.current.formatQuantity(1234.567, { maximumFractionDigits: 0 })
    ).toBe('1,235')
  })

  it('keeps the formatter identity stable while the preference and locale do not change', () => {
    const { result, rerender } = renderUnits('workbench')
    const first = result.current.formatQuantity

    rerender()

    expect(result.current.formatQuantity).toBe(first)
  })
})
