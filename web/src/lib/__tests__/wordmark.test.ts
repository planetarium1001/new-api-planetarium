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
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { THEME_FAMILIES, THEME_FLAVORS } from '../theme-customization'

/**
 * PRD ac-5 (wordmark half): the brand name ships one typography contract —
 * `--font-wordmark` (the UI sans face, `var(--font-body)`, so the auth panel,
 * the theme sheet and the site footer's brand line render the same family),
 * the `--wordmark-*` metrics and the `.theme-wordmark` utility that consumes
 * them — while the shared `--font-serif` and the hero display scale stay
 * untouched.
 *
 * The stylesheet is a static contract, so the suite parses it instead of
 * rendering: jsdom never loads `src/styles/*.css`, a class name alone proves
 * nothing, and a missing token would silently drop the wordmark to the browser
 * default serif.
 *
 * The second half keeps the theme rename wired end to end: both Planetarium
 * flavor blocks exist in the presets sheet with their own appearance, and the
 * first-paint table in `index.html` lists every family, flavor and canvas
 * colour of `theme-customization.ts`.
 */
const WEB_ROOT = process.cwd()
const themeCss = readFileSync(
  path.join(WEB_ROOT, 'src/styles/theme.css'),
  'utf8'
)
const presetsCss = readFileSync(
  path.join(WEB_ROOT, 'src/styles/theme-presets.css'),
  'utf8'
)
const indexHtml = readFileSync(path.join(WEB_ROOT, 'index.html'), 'utf8')

/** Strip comments so a doc block can never satisfy a token assertion. */
function stripComments(css: string): string {
  return css.replaceAll(/\/\*[\s\S]*?\*\//g, '')
}

/** Value of one custom property, whitespace collapsed. */
function token(css: string, name: string): string {
  const match = stripComments(css).match(new RegExp(`${name}:\\s*([^;]+);`))
  return match?.[1]?.replaceAll(/\s+/g, ' ').trim() ?? ''
}

/** Body of the first `.selector { … }` rule, comments stripped. */
function rule(css: string, selector: string): string {
  const bare = stripComments(css)
  const start = bare.indexOf(`${selector} {`)
  if (start === -1) return ''
  return bare.slice(start, bare.indexOf('}', start))
}

/** One `var NAME = { … }` table of the `index.html` first-paint script. */
function firstPaintTable(name: string): string {
  const start = indexHtml.indexOf(`var ${name} = {`)
  if (start === -1) return ''
  return indexHtml.slice(start, indexHtml.indexOf('}', start))
}

describe('wordmark font token', () => {
  it('uses the UI sans face shared with the footer brand line', () => {
    // 0.0.8 rework: the brand name must match the footer copyright line, so the
    // token resolves through the body sans chain instead of a serif wordmark.
    expect(token(themeCss, '--font-wordmark')).toBe('var(--font-body)')
    expect(token(themeCss, '--font-body')).toBe('var(--font-ui-sans)')
    expect(token(themeCss, '--font-ui-sans')).toBe('sans-serif')
  })

  it('leaves the shared serif stack and the hero face Songti-first', () => {
    // ac-5: the wordmark has its own token, so the ten `font-serif` call
    // sites and the display title keep their Songti-first stack.
    const serif = token(themeCss, '--font-serif')

    expect(serif.startsWith("'Songti SC'")).toBe(true)
    expect(serif).toContain("'Lora Variable'")
    expect(serif).not.toBe(token(themeCss, '--font-wordmark'))
    expect(token(themeCss, '--display-title-font')).toBe('var(--font-serif)')
  })
})

describe('wordmark metrics', () => {
  it('pins a 600 weight, 0.02em tracking and a single-line box', () => {
    // 600 on the UI sans face, a near-neutral 0.02em tracking so the `·` in
    // "Planetarium · 星枢" does not scatter, and a single-line box.
    expect(token(themeCss, '--wordmark-weight')).toBe('600')
    expect(token(themeCss, '--wordmark-letter-spacing')).toBe('0.02em')
    expect(token(themeCss, '--wordmark-line-height')).toBe('1')
  })
})

describe('.theme-wordmark utility', () => {
  const wordmark = rule(themeCss, '.theme-wordmark')

  it('reads the wordmark tokens instead of hard-coding a stack', () => {
    expect(wordmark).toContain('font-family: var(--font-wordmark);')
    expect(wordmark).toContain('font-weight: var(--wordmark-weight);')
    expect(wordmark).toContain(
      'letter-spacing: var(--wordmark-letter-spacing);'
    )
    expect(wordmark).toContain('line-height: var(--wordmark-line-height);')
  })

  it('never fakes a missing semibold cut with synthetic bold', () => {
    expect(wordmark).toContain('font-synthesis-weight: none;')
    expect(wordmark).toContain('font-kerning: normal;')
  })
})

describe('Planetarium flavor blocks', () => {
  it('gives the day flavor its light appearance', () => {
    const day = rule(presetsCss, "html[data-theme-flavor='planetarium-day']")

    expect(day).toContain('color-scheme: light;')
    expect(day).toContain('--background: #f6f3ec;')
    expect(day).toContain('--primary: #c23a7c;')
  })

  it('gives the night flavor its dark appearance', () => {
    const night = rule(
      presetsCss,
      "html[data-theme-flavor='planetarium-night']"
    )

    expect(night).toContain('color-scheme: dark;')
    expect(night).toContain('--background: #0b0f1a;')
    expect(night).toContain('--primary: #f4a7c7;')
  })
})

describe('first-paint theme table', () => {
  it('lists every family, flavor and canvas colour of the theme catalog', () => {
    const families = firstPaintTable('FAMILIES')
    const flavors = firstPaintTable('FLAVORS')
    const canvas = firstPaintTable('CANVAS')

    for (const family of THEME_FAMILIES) {
      expect(families).toContain(`${family.value}: [`)
    }
    for (const flavor of THEME_FLAVORS) {
      expect(flavors).toContain(flavor.value)
      expect(canvas).toContain(flavor.value)
    }
  })

  it('defaults the first paint to the Planetarium family', () => {
    // The head script and `theme-customization.ts` must agree, otherwise a
    // first-time visitor flashes the wrong family before React boots.
    expect(indexHtml).toContain("? record.family : 'planetarium'")
    expect(firstPaintTable('FAMILIES')).toContain(
      "planetarium: ['planetarium-day', 'planetarium-night']"
    )
  })
})
