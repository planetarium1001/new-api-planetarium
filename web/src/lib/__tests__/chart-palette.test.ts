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
 * Chart palette contract (PRD ac-2).
 *
 * jsdom cannot cascade `html[data-theme-flavor]` blocks or resolve `var()`, so
 * the stylesheet is parsed instead of rendered. The colour *quality* rules
 * (WCAG contrast on the card face, ΔE76 between neighbour slots) live in
 * `scripts/check-theme-flavors.mjs`, which is the gate PRD ac-2 calls; this
 * suite locks the structure the two sides share:
 *
 * - eight `--chart-N` slots per flavor, plain hex, `--chart-1` == `--primary`;
 * - `--chart-2` keeps equalling the flavor's third preview swatch, so the theme
 *   picker preview and the first two series cannot drift apart;
 * - `:root` carries the exact `CHART_PALETTE_FALLBACK` list and the Tailwind
 *   outlet exposes all eight slots.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  CHART_PALETTE_FALLBACK,
  CHART_PALETTE_TOKENS,
  getChartColor,
  getChartPalette,
} from '@/lib/colors'
import { THEME_FLAVORS } from '@/lib/theme-customization'

const STYLES_DIR = path.resolve(process.cwd(), 'src/styles')
const HEX_COLOR = /^#[0-9a-f]{6}$/

function readStyle(file: string): string {
  return readFileSync(path.join(STYLES_DIR, file), 'utf8')
}

/** Strip comments so a commented-out declaration cannot satisfy a contract. */
function stripComments(css: string): string {
  return css.replaceAll(/\/\*[\s\S]*?\*\//g, '')
}

interface CssBlock {
  selectors: string[]
  declarations: Map<string, string>
}

/** Parse the flat rules of the token sheets (they contain no nesting). */
function parseBlocks(css: string): CssBlock[] {
  const blocks: CssBlock[] = []
  const pattern = /([^{}]+)\{([^{}]*)\}/g
  let match = pattern.exec(css)
  while (match) {
    const declarations = new Map<string, string>()
    for (const chunk of match[2].split(';')) {
      const separator = chunk.indexOf(':')
      if (separator === -1) continue
      const property = chunk.slice(0, separator).trim()
      if (!property.startsWith('--')) continue
      declarations.set(
        property,
        chunk
          .slice(separator + 1)
          .trim()
          .replaceAll(/\s+/g, ' ')
      )
    }
    blocks.push({
      selectors: match[1]
        .split(',')
        .map((selector) => selector.trim())
        .filter(Boolean),
      declarations,
    })
    match = pattern.exec(css)
  }
  return blocks
}

const presetsBlocks = parseBlocks(stripComments(readStyle('theme-presets.css')))
const themeCss = stripComments(readStyle('theme.css'))

/** Merge every block targeting one flavor; later declarations win. */
function flavorDeclarations(flavor: string): Map<string, string> {
  const merged = new Map<string, string>()
  for (const block of presetsBlocks) {
    const targetsFlavor = block.selectors.some((selector) =>
      selector.includes(`data-theme-flavor='${flavor}'`)
    )
    if (!targetsFlavor) continue
    for (const [property, value] of block.declarations) {
      merged.set(property, value)
    }
  }
  return merged
}

const FLAVOR_NAMES = THEME_FLAVORS.map((flavor) => flavor.value)

describe('chart palette tokens', () => {
  it('declares one token per palette slot, in drawing order', () => {
    expect(CHART_PALETTE_TOKENS).toEqual([
      '--chart-1',
      '--chart-2',
      '--chart-3',
      '--chart-4',
      '--chart-5',
      '--chart-6',
      '--chart-7',
      '--chart-8',
    ])
  })

  it('keeps the fallback palette aligned with the token count', () => {
    expect(CHART_PALETTE_FALLBACK).toHaveLength(CHART_PALETTE_TOKENS.length)
  })

  it('keeps every fallback entry a distinct hex colour', () => {
    for (const color of CHART_PALETTE_FALLBACK) {
      expect(color).toMatch(HEX_COLOR)
    }
    expect(new Set(CHART_PALETTE_FALLBACK).size).toBe(
      CHART_PALETTE_FALLBACK.length
    )
  })

  it('resolves eight colours, falling back while no token is readable', () => {
    // jsdom resolves no custom properties, which is exactly the SSR/first-paint
    // path the fallback list exists for.
    const palette = getChartPalette()

    expect(palette).toHaveLength(CHART_PALETTE_TOKENS.length)
    expect(palette).toEqual([...CHART_PALETTE_FALLBACK])
  })

  it('cycles the palette when a chart asks for more colours than slots', () => {
    const palette = getChartPalette()

    expect(getChartColor(0)).toBe(palette[0])
    expect(getChartColor(palette.length - 1)).toBe(palette.at(-1))
    expect(getChartColor(palette.length)).toBe(palette[0])
  })
})

describe('flavor chart palettes', () => {
  it('covers all twelve flavors', () => {
    expect(FLAVOR_NAMES).toHaveLength(12)
  })

  it.each(FLAVOR_NAMES)(
    '%s declares all eight chart slots as hex',
    (flavor) => {
      const declarations = flavorDeclarations(flavor)

      for (const token of CHART_PALETTE_TOKENS) {
        const value = declarations.get(token)
        expect(value, `${flavor} ${token}`).toBeDefined()
        expect(value ?? '', `${flavor} ${token}`).toMatch(HEX_COLOR)
      }
    }
  )

  it.each(FLAVOR_NAMES)(
    '%s starts the series on its primary colour',
    (flavor) => {
      const declarations = flavorDeclarations(flavor)

      expect(declarations.get('--chart-1'), flavor).toBe(
        declarations.get('--primary')
      )
    }
  )

  it.each(FLAVOR_NAMES)('%s keeps chart-2 on its preview swatch', (flavor) => {
    const definition = THEME_FLAVORS.find(
      (candidate) => candidate.value === flavor
    )
    const declarations = flavorDeclarations(flavor)

    expect(declarations.get('--chart-2'), flavor).toBe(definition?.swatches[2])
  })
})

describe('chart palette defaults', () => {
  it('mirrors the fallback list on :root', () => {
    const rootBlock = parseBlocks(themeCss).find((block) =>
      block.selectors.includes(':root')
    )

    for (const [index, token] of CHART_PALETTE_TOKENS.entries()) {
      expect(rootBlock?.declarations.get(token), `:root ${token}`).toBe(
        CHART_PALETTE_FALLBACK[index]
      )
    }
  })

  it('declares all eight slots on .dark as well', () => {
    const darkBlock = parseBlocks(themeCss).find((block) =>
      block.selectors.includes('.dark')
    )

    for (const token of CHART_PALETTE_TOKENS) {
      expect(darkBlock?.declarations.get(token), `.dark ${token}`).toMatch(
        HEX_COLOR
      )
    }
  })

  it('exposes every slot as a Tailwind colour', () => {
    for (const token of CHART_PALETTE_TOKENS) {
      expect(themeCss).toContain(`--color-${token.slice(2)}: var(${token});`)
    }
  })
})
