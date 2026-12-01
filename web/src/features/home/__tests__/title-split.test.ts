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
import { describe, expect, it } from 'vitest'

import { buildTitleLayout } from '../lib/title-split'

describe('landing title layout', () => {
  it('splits a CJK slogan into two balanced lines and accents the closing pair', () => {
    const layout = buildTitleLayout('星散成流，汇而成枢。')

    expect(layout.split).toBe(true)
    expect(layout.text).toBe('星散成流，汇而成枢。')
    expect(
      layout.lines.map((line) => line.chars.map((char) => char.value).join(''))
    ).toEqual(['星散成流，', '汇而成枢。'])
    expect(
      layout.lines
        .flatMap((line) => line.chars)
        .filter((char) => char.accent)
        .map((char) => char.value)
    ).toEqual(['成', '枢'])
  })

  it('tags CJK punctuation so commas and the final stop can be tightened', () => {
    const chars = buildTitleLayout('星散成流，汇而成枢。').lines.flatMap(
      (line) => line.chars
    )

    expect(chars.find((char) => char.value === '，')?.punctuation).toBe('comma')
    expect(chars.find((char) => char.value === '。')?.punctuation).toBe('end')
    expect(chars[0].punctuation).toBeNull()
  })

  it('keeps a Latin slogan on a single line without accent glyphs', () => {
    const layout = buildTitleLayout(
      'Scattered stars become streams; gathered, they become the pivot.'
    )

    expect(layout.split).toBe(false)
    expect(layout.lines).toHaveLength(1)
    expect(layout.lines[0].chars.some((char) => char.accent)).toBe(false)
    expect(
      layout.lines[0].chars.every((char) => char.punctuation === null)
    ).toBe(true)
  })

  it('strips whitespace so the accessible name reads as one sentence', () => {
    expect(buildTitleLayout(' 星散成流， 汇而成枢。 ').text).toBe(
      '星散成流，汇而成枢。'
    )
  })

  it('returns an empty layout when there is no copy to render', () => {
    expect(buildTitleLayout('   ')).toEqual({
      text: '',
      lines: [],
      split: false,
    })
  })
})
