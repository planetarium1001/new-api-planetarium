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
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useThemeCustomization } from '@/context/theme-customization-provider'
import { toIntlLocale } from '@/i18n/languages'
import {
  formatQuantity as formatQuantityValue,
  resolveQuantityUnitSystem,
  type QuantityUnitSystem,
} from '@/lib/quantity-units'

/**
 * Which page's number-unit preference to read.
 *
 * - `workbench` — `/dashboard/overview` (i18n `Workbench`); defaults to `auto`.
 * - `dashboard` — the model / flow / user pages (i18n `Dashboard`); defaults to
 *   `off`.
 */
export type NumberUnitsScope = 'workbench' | 'dashboard'

export type NumberUnitsFormatterOptions = {
  maximumFractionDigits?: number
}

/**
 * Format a count in this scope's unit system. Always bind the locale the hook
 * resolved — a component must never build its own `Intl` formatter.
 */
export type NumberUnitsFormatter = (
  value: number | null | undefined,
  options?: NumberUnitsFormatterOptions
) => string

export type NumberUnits = {
  /** False while the scope is on the plain number (`system: 'off'`). */
  enabled: boolean
  system: QuantityUnitSystem
  /** Converted BCP-47 locale (`zh-CN` / `zh-TW` / `en` / …). */
  locale: string | undefined
  /** Scope-bound formatter: the locale and system are already applied. */
  formatQuantity: NumberUnitsFormatter
}

/**
 * Number-unit formatting for one console scope (design §1, PRD ac-2/ac-4).
 *
 * The interface language code (`zhCN` / `zhTW`) is converted to a BCP-47 locale
 * exactly once, here, so no component has to know that `zhCN` is not a valid
 * `Intl` tag. The resolved system and formatter are memoised on the scope
 * preference and the locale, so a language switch re-renders every number and
 * an unrelated preference change does not.
 */
export function useNumberUnits(scope: NumberUnitsScope): NumberUnits {
  const { customization } = useThemeCustomization()
  const { i18n } = useTranslation()

  const preference =
    scope === 'workbench'
      ? customization.numberUnitsWorkbench
      : customization.numberUnitsDashboard
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  return useMemo(() => {
    const system = resolveQuantityUnitSystem(preference, locale)
    return {
      enabled: system !== 'off',
      system,
      locale,
      formatQuantity: (value, options) =>
        formatQuantityValue(value, {
          locale,
          system,
          maximumFractionDigits: options?.maximumFractionDigits,
        }),
    }
  }, [preference, locale])
}
