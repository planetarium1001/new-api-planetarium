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
 * Layering contract for the terracotta-day flavor (PRD ac-10 / ac-11).
 *
 * jsdom cannot cascade `html[data-theme-flavor]` blocks or resolve `var()`, so
 * the stylesheet is parsed instead of rendered — the same approach
 * `chart-palette.test.ts` takes. Cross-flavor colour quality (contrast, ΔE76,
 * family hue) lives in `scripts/check-theme-flavors.mjs`; this suite locks the
 * surface hierarchy of one flavor, where the PRD wants a visible stack:
 *
 * - `--card` sits measurably above `--background` (≥ 1.10:1);
 * - `--surface-2` and `--surface-3` step *up* from the canvas instead of
 *   inverting the stack, and `--surface-2` stays nearer the card face than
 *   `--surface-3`, so `--table-header` (`--surface-2`) and its hover
 *   (`--surface-3`) walk in one direction;
 * - `--muted` is a distinct wash rather than a copy of the canvas;
 * - `--accent` and `--secondary` stay ≥ 6 ΔE76 apart, so the two hover
 *   washes do not read as the same tone;
 * - `--muted-foreground` keeps body-text contrast on the card face (≥ 4.5:1).
 *
 * Every failure message carries the measured value, so a broken rule names the
 * number to retune instead of only the rule itself.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const STYLES_DIR = path.resolve(process.cwd(), 'src/styles')
const FLAVOR = 'terracotta-day'
const HEX_COLOR = /^#[0-9a-f]{6}$/

/** Minimum contrast between the canvas and the card face raised above it. */
const MIN_CARD_LIFT = 1.1
/** Minimum CIE76 distance between `--accent` and `--secondary`. */
const MIN_ACCENT_SECONDARY_DELTA_E = 6
/** WCAG AA body-text contrast for `--muted-foreground` on the card face. */
const MIN_MUTED_FOREGROUND_CONTRAST = 4.5

type Rgb = [number, number, number]

interface HexColor {
  hex: string
  rgb: Rgb
}

interface CssBlock {
  selectors: string[]
  declarations: Map<string, string>
}

/** The terracotta-day tokens this suite measures, resolved to hex. */
interface Layers {
  background: HexColor
  card: HexColor
  surface2: HexColor
  surface3: HexColor
  muted: HexColor
  accent: HexColor
  secondary: HexColor
  mutedForeground: HexColor
  cardFace: HexColor
}

/** Strip comments so a commented-out declaration cannot satisfy a contract. */
function stripComments(css: string): string {
  return css.replaceAll(/\/\*[\s\S]*?\*\//g, '')
}

/** Parse the flat rules of the token sheet (it contains no nesting). */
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

const presetsSheet = readFileSync(
  path.join(STYLES_DIR, 'theme-presets.css'),
  'utf8'
)
const presetsBlocks = parseBlocks(stripComments(presetsSheet))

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

/** Follow `var()` indirections until a literal value shows up. */
function resolveValue(
  declarations: Map<string, string>,
  token: string,
  depth = 0
): string | null {
  const value = declarations.get(token)
  if (value === undefined) return null
  const indirect = /^var\((--[a-z0-9-]+)\)$/i.exec(value)
  if (!indirect) return value
  if (depth > 4) return null
  return resolveValue(declarations, indirect[1], depth + 1)
}

function resolveHex(
  declarations: Map<string, string>,
  token: string
): HexColor | null {
  const value = resolveValue(declarations, token)
  if (!value) return null
  const hex = value.trim().toLowerCase()
  return HEX_COLOR.test(hex) ? { hex, rgb: hexToRgb(hex) } : null
}

/** Resolve a required token, naming it when it is missing. */
function requireHex(
  declarations: Map<string, string>,
  token: string
): HexColor {
  const resolved = resolveHex(declarations, token)
  if (resolved) return resolved
  throw new Error(
    `${FLAVOR}: ${token} must resolve to a plain hex colour, got ` +
      `"${declarations.get(token) ?? 'nothing'}"`
  )
}

/** Read the terracotta-day layering tokens as hex colours. */
function readLayers(): Layers {
  const declarations = flavorDeclarations(FLAVOR)
  return {
    background: requireHex(declarations, '--background'),
    card: requireHex(declarations, '--card'),
    surface2: requireHex(declarations, '--surface-2'),
    surface3: requireHex(declarations, '--surface-3'),
    muted: requireHex(declarations, '--muted'),
    accent: requireHex(declarations, '--accent'),
    secondary: requireHex(declarations, '--secondary'),
    mutedForeground: requireHex(declarations, '--muted-foreground'),
    cardFace: requireHex(declarations, '--surface-1'),
  }
}

function hexToRgb(hex: string): Rgb {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ]
}

function linearChannel(channel: number): number {
  const value = channel / 255
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function relativeLuminance(rgb: Rgb): number {
  const [red, green, blue] = rgb.map(linearChannel)
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/** WCAG 2.x contrast ratio between two opaque colours. */
function contrastRatio(a: Rgb, b: Rgb): number {
  const first = relativeLuminance(a)
  const second = relativeLuminance(b)
  const lighter = Math.max(first, second)
  const darker = Math.min(first, second)
  return (lighter + 0.05) / (darker + 0.05)
}

/** Convert sRGB to CIE L*a*b* (D65), the space CIE76 distances live in. */
function rgbToLab(rgb: Rgb): Rgb {
  const [red, green, blue] = rgb.map(linearChannel)
  const x = red * 0.4124564 + green * 0.3575761 + blue * 0.1804375
  const y = red * 0.2126729 + green * 0.7151522 + blue * 0.072175
  const z = red * 0.0193339 + green * 0.119192 + blue * 0.9503041

  const pivot = (value: number): number =>
    value > 216 / 24389
      ? Math.cbrt(value)
      : ((24389 / 27) * value) / 116 + 16 / 116

  const fx = pivot(x / 0.95047)
  const fy = pivot(y)
  const fz = pivot(z / 1.08883)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** CIE76 colour distance between two opaque colours. */
function deltaE76(a: Rgb, b: Rgb): number {
  const [l1, a1, b1] = rgbToLab(a)
  const [l2, a2, b2] = rgbToLab(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

describe('terracotta-day layering contract', () => {
  it('keeps the card face at least 1.10:1 above the canvas', () => {
    // Arrange
    const layers = readLayers()

    // Act
    const ratio = contrastRatio(layers.background.rgb, layers.card.rgb)

    // Assert
    expect(
      ratio,
      `--card ${layers.card.hex} on --background ` +
        `${layers.background.hex} measures ${ratio.toFixed(3)}:1 ` +
        `(needs ≥ ${MIN_CARD_LIFT}:1)`
    ).toBeGreaterThanOrEqual(MIN_CARD_LIFT)
  })

  it('lifts --surface-2 above the canvas luminance', () => {
    // Arrange
    const layers = readLayers()
    const canvas = relativeLuminance(layers.background.rgb)
    const surface = relativeLuminance(layers.surface2.rgb)

    // Assert
    expect(
      surface,
      `--surface-2 ${layers.surface2.hex} has relative luminance ` +
        `${surface.toFixed(4)}, --background ${layers.background.hex} has ` +
        `${canvas.toFixed(4)} (the surface must sit above the canvas)`
    ).toBeGreaterThan(canvas)
  })

  it('lifts --surface-3 above the canvas luminance', () => {
    // Arrange
    const layers = readLayers()
    const canvas = relativeLuminance(layers.background.rgb)
    const surface = relativeLuminance(layers.surface3.rgb)

    // Assert
    expect(
      surface,
      `--surface-3 ${layers.surface3.hex} has relative luminance ` +
        `${surface.toFixed(4)}, --background ${layers.background.hex} has ` +
        `${canvas.toFixed(4)} (the surface must sit above the canvas)`
    ).toBeGreaterThan(canvas)
  })

  it('keeps --surface-2 nearer the card face than --surface-3', () => {
    // Arrange
    const layers = readLayers()
    const cardLightness = rgbToLab(layers.cardFace.rgb)[0]
    const near = Math.abs(rgbToLab(layers.surface2.rgb)[0] - cardLightness)
    const far = Math.abs(rgbToLab(layers.surface3.rgb)[0] - cardLightness)

    // Assert
    expect(
      near,
      `--surface-2 ${layers.surface2.hex} is ${near.toFixed(2)} ΔL* from the ` +
        `card face ${layers.cardFace.hex} but --surface-3 ` +
        `${layers.surface3.hex} is ${far.toFixed(2)} — the ladder is inverted, ` +
        'so a table header would hover in the opposite direction to a row'
    ).toBeLessThan(far)
  })

  it('keeps --muted distinct from the canvas', () => {
    // Arrange
    const layers = readLayers()

    // Assert
    expect(
      layers.muted.hex,
      `--muted ${layers.muted.hex} duplicates --background ` +
        `${layers.background.hex} (the muted wash needs its own value)`
    ).not.toBe(layers.background.hex)
  })

  it('separates --accent from --secondary by at least 6 ΔE76', () => {
    // Arrange
    const layers = readLayers()

    // Act
    const distance = deltaE76(layers.accent.rgb, layers.secondary.rgb)

    // Assert
    expect(
      distance,
      `--accent ${layers.accent.hex} and --secondary ` +
        `${layers.secondary.hex} measure ${distance.toFixed(2)} ΔE76 ` +
        `(needs ≥ ${MIN_ACCENT_SECONDARY_DELTA_E})`
    ).toBeGreaterThanOrEqual(MIN_ACCENT_SECONDARY_DELTA_E)
  })

  it('keeps --muted-foreground readable on the card face at 4.5:1', () => {
    // Arrange
    const layers = readLayers()

    // Act
    const ratio = contrastRatio(layers.mutedForeground.rgb, layers.cardFace.rgb)

    // Assert
    expect(
      ratio,
      `--muted-foreground ${layers.mutedForeground.hex} on the card face ` +
        `${layers.cardFace.hex} measures ${ratio.toFixed(3)}:1 ` +
        `(needs ≥ ${MIN_MUTED_FOREGROUND_CONTRAST}:1)`
    ).toBeGreaterThanOrEqual(MIN_MUTED_FOREGROUND_CONTRAST)
  })
})
