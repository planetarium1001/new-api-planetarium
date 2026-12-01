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
 * @file Verify the theme token sheet: twelve flavors and their chart palettes.
 *
 * Two contracts live here, both from design §1 / PRD ac-2:
 *
 * 1. every Planetarium flavor exists in `theme-presets.css` (the original
 *    check — the PRD command used to be a `for` loop the workflow kernel cannot
 *    run, so it lives in a script);
 * 2. every flavor declares the eight `--chart-1…8` series colours, and they
 *    obey the palette rules:
 *    - plain hex (a chart hands them to a canvas, so `oklch()`/`color-mix()`
 *      would need a DOM round trip),
 *    - `--chart-1` byte-equal to `--primary`,
 *    - `--chart-2` equal to the flavor's third preview swatch in
 *      `src/lib/theme-customization.ts` (the surface the theme picker shows),
 *    - every slot ≥ 3:1 WCAG contrast against the card face `--surface-1`,
 *    - consecutive slots ≥ 20 ΔE76 apart, so two neighbouring series never
 *      read as the same colour.
 *
 * Failures name the flavor, the slot and the measured value, so the fix does not
 * need a bisect. Node builtins only — the remote devShell has `bun`, not `node`.
 *
 * Usage: node web/scripts/check-theme-flavors.mjs
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FLAVORS = [
  'planetarium-day',
  'planetarium-night',
  'latte',
  'frappe',
  'macchiato',
  'mocha',
  'day',
  'storm',
  'night',
  'moon',
  'terracotta-day',
  'terracotta-night',
]

/** Chart slots every flavor must declare, in drawing order. */
const CHART_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8]

/** Minimum WCAG contrast between a chart colour and the card face it sits on. */
const MIN_CONTRAST = 3

/** Minimum CIE76 distance between two neighbouring series colours. */
const MIN_DELTA_E = 20

const here = dirname(fileURLToPath(import.meta.url))
const presetsSheet = readCss(join(here, '../src/styles/theme-presets.css'))
const presetsBlocks = parseBlocks(stripComments(presetsSheet))
const previewSwatches = readPreviewSwatches(
  join(here, '../src/lib/theme-customization.ts')
)

const problems = []
/** Every measured value, for the success summary. */
const measurements = {
  minContrast: { value: Number.POSITIVE_INFINITY, label: '' },
  minDeltaE: { value: Number.POSITIVE_INFINITY, label: '' },
}

/* ── contract 1: the twelve flavor blocks exist ───────────────────────────── */

const missingFlavors = FLAVORS.filter(
  (flavor) => !presetsSheet.includes(`data-theme-flavor='${flavor}'`)
)
if (missingFlavors.length > 0) {
  problems.push(`missing theme flavor blocks: ${missingFlavors.join(', ')}`)
}

/* ── contract 2: the eight-slot chart palette ─────────────────────────────── */

let checkedColors = 0
let checkedPairs = 0

if (missingFlavors.length === 0) {
  for (const flavor of FLAVORS) {
    const declarations = flavorDeclarations(presetsBlocks, flavor)
    checkChartPalette(flavor, declarations)
  }
}

/* ── report ───────────────────────────────────────────────────────────────── */

if (problems.length > 0) {
  for (const problem of problems) console.error(`✗ ${problem}`)
  console.error(
    `theme-flavors: ${problems.length} problem(s) across ${FLAVORS.length} flavors`
  )
  process.exit(1)
}

const minContrast = measurements.minContrast
const minDeltaE = measurements.minDeltaE
console.log(
  `theme flavors ok: ${FLAVORS.length}/${FLAVORS.length}, ` +
    `${checkedColors} chart colors, ` +
    `min contrast ${minContrast.value.toFixed(2)}:1 (${minContrast.label}), ` +
    `min ΔE76 ${minDeltaE.value.toFixed(1)} (${minDeltaE.label})`
)

/* ── chart palette rules ──────────────────────────────────────────────────── */

function checkChartPalette(flavor, declarations) {
  const cardFace = resolveHex(declarations, '--surface-1')
  if (!cardFace) {
    problems.push(`${flavor}: cannot resolve the card face --surface-1`)
    return
  }

  const primary = (declarations.get('--primary') ?? '').trim()
  const swatch = previewSwatches.get(flavor)
  const colors = []

  for (const slot of CHART_SLOTS) {
    const token = `--chart-${slot}`
    const raw = declarations.get(token)
    if (raw === undefined) {
      problems.push(`${flavor}: missing ${token}`)
      continue
    }
    const hex = raw.trim().toLowerCase()
    if (!isHex(hex)) {
      problems.push(
        `${flavor}: ${token} must be a plain hex colour, got "${raw}"`
      )
      continue
    }
    const rgb = hexToRgb(hex)
    colors.push({ slot, token, hex, rgb })

    const ratio = contrastRatio(rgb, cardFace.rgb)
    checkedColors += 1
    recordMin(measurements.minContrast, ratio, `${flavor} ${token} ${hex}`)
    if (ratio < MIN_CONTRAST) {
      problems.push(
        `${flavor}: ${token} ${hex} has ${ratio.toFixed(2)}:1 contrast on the ` +
          `card face ${cardFace.hex} (needs ≥ ${MIN_CONTRAST}:1)`
      )
    }
  }

  if (colors[0]) {
    if (primary.toLowerCase() !== colors[0].hex) {
      problems.push(
        `${flavor}: --chart-1 ${colors[0].hex} must equal --primary ${primary}`
      )
    }
  }

  if (!swatch) {
    problems.push(
      `${flavor}: no preview swatches found in src/lib/theme-customization.ts ` +
        '(the --chart-2 contract needs THEME_FLAVORS)'
    )
  } else if (colors[1] && colors[1].hex !== swatch[2]) {
    problems.push(
      `${flavor}: --chart-2 ${colors[1].hex} must equal the preview swatch ` +
        `swatches[2] ${swatch[2]}`
    )
  }

  for (let index = 1; index < colors.length; index += 1) {
    const previous = colors[index - 1]
    const current = colors[index]
    if (current.slot !== previous.slot + 1) continue
    const distance = deltaE76(previous.rgb, current.rgb)
    checkedPairs += 1
    recordMin(
      measurements.minDeltaE,
      distance,
      `${flavor} chart-${previous.slot}→${current.slot}`
    )
    if (distance < MIN_DELTA_E) {
      problems.push(
        `${flavor}: chart-${previous.slot} ${previous.hex} and ` +
          `chart-${current.slot} ${current.hex} are only ${distance.toFixed(1)} ` +
          `ΔE76 apart (needs ≥ ${MIN_DELTA_E})`
      )
    }
  }
}

function recordMin(record, value, label) {
  if (value < record.value) {
    record.value = value
    record.label = label
  }
}

/* ── theme sheet parsing ──────────────────────────────────────────────────── */

function readCss(file) {
  return readFileSync(file, 'utf8')
}

/** Strip comments so a commented-out declaration cannot satisfy a contract. */
function stripComments(css) {
  return css.replaceAll(/\/\*[\s\S]*?\*\//g, '')
}

/**
 * Parse the flat rules of a token sheet into `{ selectors, declarations }`.
 *
 * These sheets contain no nesting, which keeps this parser honest and tiny.
 */
function parseBlocks(css) {
  const blocks = []
  const pattern = /([^{}]+)\{([^{}]*)\}/g
  let match = pattern.exec(css)
  while (match) {
    const declarations = new Map()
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

/** Merge every block targeting one flavor; later declarations win. */
function flavorDeclarations(blocks, flavor) {
  const merged = new Map()
  for (const block of blocks) {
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
function resolveValue(declarations, token, depth = 0) {
  const value = declarations.get(token)
  if (value === undefined) return null
  const indirect = /^var\((--[a-z0-9-]+)\)$/i.exec(value)
  if (!indirect) return value
  if (depth > 4) return null
  return resolveValue(declarations, indirect[1], depth + 1)
}

function resolveHex(declarations, token) {
  const value = resolveValue(declarations, token)
  if (!value) return null
  const hex = value.trim().toLowerCase()
  return isHex(hex) ? { hex, rgb: hexToRgb(hex) } : null
}

/**
 * Read the twelve preview swatch triples from the theme metadata module.
 *
 * The chart sheet is the only place the CSS contract lives, but `--chart-2` is
 * defined as "the flavor's alternate preview swatch", which is authored in
 * TypeScript. Importing the module is not possible from a plain script, so the
 * `THEME_FLAVORS` literal is scanned — it is a static data list, and the scan is
 * scoped to that array so the families/presets above cannot be picked up.
 */
function readPreviewSwatches(file) {
  const source = readFileSync(file, 'utf8')
  const start = source.indexOf('export const THEME_FLAVORS')
  const end = source.indexOf('export const DEFAULT_THEME_FAMILY')
  const scope = start === -1 || end === -1 ? '' : source.slice(start, end)
  const swatches = new Map()
  const pattern =
    /value:\s*'([a-z0-9-]+)',[\s\S]*?swatches:\s*\[\s*'(#[0-9a-f]{6})',\s*'(#[0-9a-f]{6})',\s*'(#[0-9a-f]{6})'\s*\]/gi
  let match = pattern.exec(scope)
  while (match) {
    swatches.set(match[1], [match[2], match[3], match[4]].map(lower))
    match = pattern.exec(scope)
  }
  return swatches
}

function lower(value) {
  return value.toLowerCase()
}

/* ── colour maths ─────────────────────────────────────────────────────────── */

function isHex(value) {
  return /^#[0-9a-f]{6}$/.test(value)
}

function hexToRgb(hex) {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ]
}

function linearChannel(channel) {
  const value = channel / 255
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function relativeLuminance(rgb) {
  const [red, green, blue] = rgb.map(linearChannel)
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/** WCAG 2.x contrast ratio between two opaque colours. */
function contrastRatio(a, b) {
  const first = relativeLuminance(a)
  const second = relativeLuminance(b)
  const lighter = Math.max(first, second)
  const darker = Math.min(first, second)
  return (lighter + 0.05) / (darker + 0.05)
}

/** Convert sRGB to CIE L*a*b* (D65), the space CIE76 distances live in. */
function rgbToLab(rgb) {
  const [red, green, blue] = rgb.map(linearChannel)
  const x = red * 0.4124564 + green * 0.3575761 + blue * 0.1804375
  const y = red * 0.2126729 + green * 0.7151522 + blue * 0.072175
  const z = red * 0.0193339 + green * 0.119192 + blue * 0.9503041

  const pivot = (value) =>
    value > 216 / 24389
      ? Math.cbrt(value)
      : ((24389 / 27) * value) / 116 + 16 / 116

  const fx = pivot(x / 0.95047)
  const fy = pivot(y)
  const fz = pivot(z / 1.08883)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** CIE76 colour distance between two opaque colours. */
function deltaE76(a, b) {
  const [l1, a1, b1] = rgbToLab(a)
  const [l2, a2, b2] = rgbToLab(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}
