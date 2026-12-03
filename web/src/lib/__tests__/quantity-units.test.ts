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
 * Quantity-unit formatting (PRD ac-1, ac-2).
 *
 * One module owns the "large number" wording for the whole console: Chinese
 * 万/亿/万亿, English K/M/B/T, and the disabled system (the plain number with the
 * standard thousands grouping). The thresholds, the round-up promotion to the
 * next tier and the sign handling are the observable contract every page and
 * chart label relies on, so they are pinned here.
 */
import { describe, expect, it } from 'vitest'

import { toIntlLocale } from '@/i18n/languages'
import {
  formatCompactNumber,
  formatNumber,
  formatQuantity as formatQuantityFromFormat,
} from '@/lib/format'

import {
  formatQuantity,
  QUANTITY_LADDERS,
  resolveQuantityUnitSystem,
} from '../quantity-units'

describe('Chinese quantity units', () => {
  it('writes a value above ten thousand in 万 with two decimals', () => {
    expect(formatQuantity(12345, { locale: 'zh-CN', system: 'zh' })).toBe(
      '1.23万'
    )
  })

  it('promotes 万 to 亿 when rounding reaches the next tier', () => {
    expect(formatQuantity(99_999_999, { locale: 'zh-CN', system: 'zh' })).toBe(
      '1亿'
    )
  })

  it('keeps the thousands grouping below the first Chinese tier', () => {
    expect(formatQuantity(9999, { locale: 'zh-CN', system: 'zh' })).toBe(
      '9,999'
    )
  })

  it('writes a hundred-million-scale value in 亿', () => {
    expect(formatQuantity(123_456_789, { locale: 'zh-CN', system: 'zh' })).toBe(
      '1.23亿'
    )
  })

  it('reaches the 万亿 tier for values above one trillion', () => {
    expect(
      formatQuantity(1_234_567_890_123, { locale: 'zh-CN', system: 'zh' })
    ).toBe('1.23万亿')
  })

  it('keeps 万 as the last tier when the value exceeds 万亿', () => {
    // 10^13 has no larger Chinese unit, so the mantissa grows inside 万亿
    // instead of inventing a suffix.
    expect(
      formatQuantity(10_000_000_000_000, { locale: 'zh-CN', system: 'zh' })
    ).toBe('10万亿')
  })

  it('drops the trailing decimals of an exact tier value', () => {
    expect(formatQuantity(10_000, { locale: 'zh-CN', system: 'zh' })).toBe(
      '1万'
    )
  })
})

describe('English quantity units', () => {
  it('writes a value above one thousand in K with two decimals', () => {
    expect(formatQuantity(12_000, { locale: 'en', system: 'en' })).toBe('12K')
  })

  it('writes a million-scale value in M', () => {
    expect(formatQuantity(1_234_567, { locale: 'en', system: 'en' })).toBe(
      '1.23M'
    )
  })

  it('promotes K to M when rounding reaches the next tier', () => {
    expect(formatQuantity(999_999, { locale: 'en', system: 'en' })).toBe('1M')
  })

  it('keeps the plain number below one thousand', () => {
    expect(formatQuantity(999, { locale: 'en', system: 'en' })).toBe('999')
  })

  it('walks B and T for the two largest tiers', () => {
    expect(formatQuantity(2_500_000_000, { locale: 'en', system: 'en' })).toBe(
      '2.5B'
    )
    expect(
      formatQuantity(3_000_000_000_000, { locale: 'en', system: 'en' })
    ).toBe('3T')
  })

  it('keeps T as the last tier when the value exceeds one trillion', () => {
    expect(
      formatQuantity(1_000_000_000_000_000, { locale: 'en', system: 'en' })
    ).toBe('1,000T')
  })
})

describe('disabled quantity units', () => {
  it('writes the full number with two decimals and thousands grouping', () => {
    expect(formatQuantity(1234.567, { locale: 'en', system: 'off' })).toBe(
      '1,234.57'
    )
  })

  it('keeps a five-digit value complete instead of switching to a unit', () => {
    expect(formatQuantity(12345, { locale: 'en', system: 'off' })).toBe(
      '12,345'
    )
  })

  it('groups a large number with the requested locale separators', () => {
    expect(
      formatQuantity(2_497_294.63, { locale: 'zh-CN', system: 'off' })
    ).toBe('2,497,294.63')
  })
})

describe('fraction digits', () => {
  it('honours a maximumFractionDigits override in the disabled system', () => {
    expect(
      formatQuantity(1234.567, {
        locale: 'en',
        system: 'off',
        maximumFractionDigits: 0,
      })
    ).toBe('1,235')
  })

  it('honours a maximumFractionDigits override inside a unit', () => {
    expect(
      formatQuantity(12_500, {
        locale: 'zh-CN',
        system: 'zh',
        maximumFractionDigits: 0,
      })
    ).toBe('1万')
  })
})

describe('signs and empty values', () => {
  it('keeps the minus sign in front of a unit', () => {
    expect(formatQuantity(-12345, { locale: 'zh-CN', system: 'zh' })).toBe(
      '-1.23万'
    )
    expect(formatQuantity(-1500, { locale: 'en', system: 'en' })).toBe('-1.5K')
  })

  it('keeps the minus sign on a plain number', () => {
    expect(formatQuantity(-9999, { locale: 'zh-CN', system: 'zh' })).toBe(
      '-9,999'
    )
  })

  it('writes zero as a plain zero', () => {
    expect(formatQuantity(0, { locale: 'zh-CN', system: 'zh' })).toBe('0')
    expect(formatQuantity(0, { locale: 'en', system: 'en' })).toBe('0')
  })

  it.each([null, undefined, Number.NaN, Number.POSITIVE_INFINITY])(
    'writes %s as a dash',
    (value) => {
      expect(formatQuantity(value, { locale: 'en', system: 'en' })).toBe('-')
    }
  )

  it('writes negative infinity as a dash', () => {
    expect(
      formatQuantity(Number.NEGATIVE_INFINITY, { locale: 'en', system: 'off' })
    ).toBe('-')
  })
})

describe('ladders', () => {
  it('exposes the documented Chinese and English tiers', () => {
    expect(QUANTITY_LADDERS.zh.map(([ratio]) => ratio)).toEqual([
      1e4, 1e8, 1e12,
    ])
    expect(QUANTITY_LADDERS.zh.map(([, suffix]) => suffix)).toEqual([
      '万',
      '亿',
      '万亿',
    ])
    expect(QUANTITY_LADDERS.en.map(([ratio]) => ratio)).toEqual([
      1e3, 1e6, 1e9, 1e12,
    ])
    expect(QUANTITY_LADDERS.en.map(([, suffix]) => suffix)).toEqual([
      'K',
      'M',
      'B',
      'T',
    ])
  })
})

describe('resolveQuantityUnitSystem', () => {
  it('passes explicit off / zh / en preferences through untouched', () => {
    expect(resolveQuantityUnitSystem('off', 'zh-CN')).toBe('off')
    expect(resolveQuantityUnitSystem('zh', 'en')).toBe('zh')
    expect(resolveQuantityUnitSystem('en', 'zh-CN')).toBe('en')
  })

  it.each(['zh', 'zh-CN', 'zh-TW', 'zh-Hant', 'zhCN', 'zhTW'])(
    'follows Chinese for the interface locale %s',
    (locale) => {
      expect(resolveQuantityUnitSystem('auto', locale)).toBe('zh')
    }
  )

  it.each(['en', 'fr', 'ja', 'ru', 'vi', 'en-US'])(
    'follows English for the interface locale %s',
    (locale) => {
      expect(resolveQuantityUnitSystem('auto', locale)).toBe('en')
    }
  )

  it.each([undefined, null, '', 'not a locale'])(
    'falls back to English for the unusable locale %s',
    (locale) => {
      expect(resolveQuantityUnitSystem('auto', locale)).toBe('en')
    }
  )

  it('resolves the converted interface codes the hook passes in', () => {
    // The hook converts `zhCN`/`zhTW` through `toIntlLocale` once, so these are
    // the exact values the formatter sees in the running app.
    expect(resolveQuantityUnitSystem('auto', toIntlLocale('zhCN'))).toBe('zh')
    expect(resolveQuantityUnitSystem('auto', toIntlLocale('zhTW'))).toBe('zh')
    expect(resolveQuantityUnitSystem('auto', toIntlLocale('fr'))).toBe('en')
    expect(
      resolveQuantityUnitSystem('auto', toIntlLocale('not a language'))
    ).toBe('en')
  })
})

describe('public format entry', () => {
  it('re-exports the single quantity formatter from @/lib/format', () => {
    expect(formatQuantityFromFormat).toBe(formatQuantity)
  })

  it('leaves the existing number helpers untouched', () => {
    expect(formatNumber(1234.5, 'en')).toBe('1,234.5')
    expect(formatCompactNumber(1_234_567, 'en')).toBe('1.2M')
  })
})
