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
 * Character layout of the landing headline.
 *
 * The hero renders the slogan one character per element so that each glyph can
 * react to the pointer (near-distance displacement + glow) and so the two
 * closing characters can carry the animated ink gradient. Splitting is
 * returning-plain data, which keeps the JSX and the tests trivial.
 */

export type TitlePunctuation = 'comma' | 'end' | null

export interface TitleChar {
  /** Stable key: the slogan is static, so its character position is stable. */
  id: string
  value: string
  /** Carries the animated ink gradient. */
  accent: boolean
  punctuation: TitlePunctuation
}

export interface TitleLine {
  id: string
  chars: TitleChar[]
}

export interface TitleLayout {
  /** Whitespace-free text used as the accessible name of the heading. */
  text: string
  /** Rendered lines; Latin slogans stay on a single line. */
  lines: TitleLine[]
  /** True when the headline is split into two balanced CJK lines. */
  split: boolean
}

const CJK_PATTERN = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/
const WHITESPACE_PATTERN = /\s+/g
const COMMA = '，'
const FULL_STOP = '。'
const ACCENT_TAIL = 2

function punctuationOf(value: string): TitlePunctuation {
  if (value === COMMA) return 'comma'
  if (value === FULL_STOP) return 'end'
  return null
}

/**
 * Build the per-character layout for a slogan.
 *
 * CJK slogans are balanced across two lines and their last two characters
 * (before the full stop) take the gradient ink, mirroring the approved mockup.
 * Latin slogans stay on one line without accent glyphs: wrapping them at the
 * midpoint would break words and the gradient would land on arbitrary letters.
 */
export function buildTitleLayout(raw: string): TitleLayout {
  const normalized = raw.trim().replace(WHITESPACE_PATTERN, ' ')
  const isCjk = CJK_PATTERN.test(normalized)
  // CJK slogans carry no word spaces; Latin ones must keep them, otherwise the
  // accessible name and the glyphs would run the words together.
  const values = [
    ...(isCjk ? normalized.replace(WHITESPACE_PATTERN, '') : normalized),
  ]
  const text = isCjk ? values.join('') : normalized
  if (values.length === 0) {
    return { text, lines: [], split: false }
  }

  const accentFrom = isCjk ? values.length - ACCENT_TAIL - 1 : values.length
  const toChar = (value: string, index: number): TitleChar => ({
    id: `landing-title-char-${index}`,
    value,
    accent: index >= accentFrom && index < values.length - 1,
    punctuation: isCjk ? punctuationOf(value) : null,
  })

  if (!isCjk) {
    return {
      text,
      lines: [{ id: 'landing-title-line-1', chars: values.map(toChar) }],
      split: false,
    }
  }

  const half = Math.ceil(values.length / 2)
  return {
    text,
    lines: [
      { id: 'landing-title-line-1', chars: values.slice(0, half).map(toChar) },
      {
        id: 'landing-title-line-2',
        chars: values
          .slice(half)
          .map((value, index) => toChar(value, half + index)),
      },
    ],
    split: true,
  }
}
