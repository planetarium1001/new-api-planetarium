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
 * Quantity-unit formatting (design §1).
 *
 * The console shows large request / token counts. Two unit systems are offered:
 * Chinese 万/亿/万亿 and English K/M/B/T, with the plain number below the first
 * tier. "Plain number" always keeps the standard thousands grouping — `9999`
 * reads as `9,999`, never `9.9千` — so a value can never look smaller than it is.
 *
 * This module is a pure function pair with no React and no i18next on purpose:
 * the caller injects the already-converted BCP-47 locale (see `toIntlLocale`),
 * which keeps the `project/intl-locale` rule satisfied at the single call site
 * (`hooks/use-number-units.ts`).
 */

/**
 * Unit system a value is written in.
 *
 * - `off` — the full number with the standard thousands grouping (`2,497,294.63`).
 * - `zh` — 万 (`1e4`) / 亿 (`1e8`) / 万亿 (`1e12`).
 * - `en` — K (`1e3`) / M (`1e6`) / B (`1e9`) / T (`1e12`).
 */
export type QuantityUnitSystem = 'off' | 'zh' | 'en'

/**
 * User preference for one scope. `auto` resolves against the interface
 * language; the other three are explicit.
 */
export type QuantityUnitPreference = 'off' | 'auto' | 'zh' | 'en'

/** One ladder tier: the ratio to the base unit and its suffix. */
export type QuantityLadderTier = readonly [ratio: number, suffix: string]

/** Ordered tiers of one unit system, smallest first. */
export type QuantityLadder = readonly QuantityLadderTier[]

/**
 * The advertised ladders. The first tier is also the unit threshold: below it
 * the plain number is written instead of a fraction such as `9.9千`.
 */
export const QUANTITY_LADDERS: {
  readonly zh: QuantityLadder
  readonly en: QuantityLadder
} = {
  zh: [
    [1e4, '万'],
    [1e8, '亿'],
    [1e12, '万亿'],
  ],
  en: [
    [1e3, 'K'],
    [1e6, 'M'],
    [1e9, 'B'],
    [1e12, 'T'],
  ],
}

/** Two decimals is the documented default for both tiers and mantissas. */
export const DEFAULT_QUANTITY_FRACTION_DIGITS = 2

export type FormatQuantityOptions = {
  /** Already-converted BCP-47 locale, e.g. the result of `toIntlLocale()`. */
  locale?: string
  system: QuantityUnitSystem
  /** Decimals for the mantissa and for the plain number (default 2). */
  maximumFractionDigits?: number
}

/**
 * Format a count in the requested unit system.
 *
 * - `null`, `NaN` and `±Infinity` write `-`, like the other formatters.
 * - A rounded mantissa that reaches the next tier's multiplier is promoted once
 *   (`99,999,999` → `1亿`, not `10,000万`).
 * - The sign stays in front of the unit (`-1.23万`) and never inside it.
 */
export function formatQuantity(
  value: number | null | undefined,
  options: FormatQuantityOptions
): string {
  if (value == null || !Number.isFinite(value)) return '-'

  const digits = normalizeFractionDigits(options.maximumFractionDigits)

  if (options.system === 'off') {
    return formatPlain(value, options.locale, digits)
  }

  const ladder = QUANTITY_LADDERS[options.system]
  const magnitude = Math.abs(value)
  const smallestRatio = ladder[0][0]

  if (magnitude < smallestRatio) {
    return formatPlain(value, options.locale, digits)
  }

  let index = ladder.length - 1
  while (index > 0 && magnitude < ladder[index][0]) {
    index -= 1
  }

  let mantissa = roundToDigits(magnitude / ladder[index][0], digits)
  while (
    index < ladder.length - 1 &&
    mantissa >= ladder[index + 1][0] / ladder[index][0]
  ) {
    index += 1
    mantissa = roundToDigits(magnitude / ladder[index][0], digits)
  }

  const sign = value < 0 ? '-' : ''
  return `${sign}${formatPlain(mantissa, options.locale, digits)}${ladder[index][1]}`
}

/**
 * Resolve a preference into the system a scope actually renders with.
 *
 * `auto` follows the *converted* interface locale: any `zh` tag (zh, zh-CN,
 * zh-TW, zh-Hant) means Chinese units, everything else — including an unusable
 * locale — means English units. There is no language ↔ unit round trip: the
 * preference stays `auto`, only this resolution is derived.
 */
export function resolveQuantityUnitSystem(
  preference: QuantityUnitPreference,
  intlLocale?: string | null
): QuantityUnitSystem {
  if (preference === 'off' || preference === 'zh' || preference === 'en') {
    return preference
  }
  return isChineseLocale(intlLocale) ? 'zh' : 'en'
}

function isChineseLocale(locale?: string | null): boolean {
  if (!locale) return false
  return locale.trim().toLowerCase().startsWith('zh')
}

function normalizeFractionDigits(digits?: number): number {
  if (digits == null || !Number.isFinite(digits) || digits < 0) {
    return DEFAULT_QUANTITY_FRACTION_DIGITS
  }
  return Math.min(Math.trunc(digits), 20)
}

function roundToDigits(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function formatPlain(
  value: number,
  locale: string | undefined,
  digits: number
): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: digits,
  }).format(value)
}
