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
 * Ten contracts live here, from design §1 / PRD ac-2 and the rc.7 theme
 * consistency revision (PRD ac-10 / ac-11 / ac-12), plus the four surface and
 * text contracts the rc.7 review added after the palette remap collapsed some
 * layers:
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
 *      read as the same colour;
 * 3. the semantic role colours — `--success`, `--warning`, `--info`,
 *    `--destructive` — stay ≥ 3:1 on the same card face, so a status pill is
 *    still recognisable as a shape and not only as its label (ac-10);
 * 4. `--info` and `--warning` stay ≥ 25 ΔE76 apart: "information" and
 *    "caution" must not collapse into one hue (ac-11);
 * 5. every flavor's `--primary` sits inside its family's HSL hue window
 *    (planetarium 320–350°, catppuccin 260–285°, tokyonight 205–235°,
 *    terracotta 10–35°), so a family keeps one identity across light/dark and
 *    a future edit cannot drift it into another family's hue (ac-12);
 * 6. the first-frame canvas in `index.html` and the theme picker's preview
 *    swatch agree with `--background`, so a retune cannot leave a stale copy
 *    that only shows up as a flash of the previous canvas on load;
 * 7. `--accent-foreground` clears 4.5:1 on `--accent`. Every dropdown / select /
 *    context-menu / menubar item paints `focus:bg-accent focus:text-accent-foreground`
 *    at 14px body size, so a wash that outruns its ink makes the focused row of
 *    every menu unreadable;
 * 8. `--hairline` stays ≥ 1.15:1 against both `--surface-2` and `--surface-3`.
 *    `border-hairline bg-surface-2` is the in-repo way to draw an inset plate;
 *    if the hairline collapses into the plate the outline silently disappears;
 * 9. the surface ladder runs one way: `--surface-2` sits closer to the card face
 *    (`--surface-1`) than `--surface-3`, and both sit on the same side of it.
 *    `--table-header` / `--table-header-hover` map onto those two steps, so a
 *    flipped pair makes a header hover darken while a row hover lightens;
 * 10. text stays readable on the inset plates: `--foreground` on `--surface-2`,
 *    and `--muted-foreground` on both `--surface-2` and `--surface-3`, clear
 *    4.5:1. The threshold is the WCAG AA body-text minimum, and the two
 *    Planetarium flavors (the reference pair this revision leaves alone) clear
 *    it at 5.06:1 and up, so no relaxation is needed.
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

/** Semantic role colours that must stay readable on the card face. */
const SEMANTIC_ROLES = ['--success', '--warning', '--info', '--destructive']

/** Minimum WCAG contrast between a semantic role colour and the card face. */
const MIN_ROLE_CONTRAST = 3

/** Minimum CIE76 distance between `--info` and `--warning`. */
const MIN_INFO_WARNING_DELTA_E = 25

/** WCAG AA body-text contrast between `--accent-foreground` and `--accent`. */
const MIN_ACCENT_CONTRAST = 4.5

/** Minimum contrast that keeps a hairline visible on the plate it outlines. */
const MIN_HAIRLINE_CONTRAST = 1.15

/** WCAG AA body-text contrast for text painted on the inset plates. */
const MIN_PLATE_TEXT_CONTRAST = 4.5

/** Inset plate steps, in ladder order: `--surface-2` then `--surface-3`. */
const SURFACE_STEPS = ['--surface-2', '--surface-3']

/**
 * Inclusive HSL hue window each family's `--primary` must stay inside.
 *
 * A family is one identity: both its light and its dark flavor live in the same
 * window, so switching family reads as a change of brand and a retune cannot
 * quietly move catppuccin purple into the terracotta clay range.
 */
const FAMILIES = [
  {
    name: 'planetarium',
    min: 320,
    max: 350,
    flavors: ['planetarium-day', 'planetarium-night'],
  },
  {
    name: 'catppuccin',
    min: 260,
    max: 285,
    flavors: ['latte', 'frappe', 'macchiato', 'mocha'],
  },
  {
    name: 'tokyonight',
    min: 205,
    max: 235,
    flavors: ['day', 'storm', 'night', 'moon'],
  },
  {
    name: 'terracotta',
    min: 10,
    max: 35,
    flavors: ['terracotta-day', 'terracotta-night'],
  },
]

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
  minRoleContrast: { value: Number.POSITIVE_INFINITY, label: '' },
  minRoleDeltaE: { value: Number.POSITIVE_INFINITY, label: '' },
  minHueMargin: { value: Number.POSITIVE_INFINITY, label: '' },
  minAccentContrast: { value: Number.POSITIVE_INFINITY, label: '' },
  minHairlineContrast: { value: Number.POSITIVE_INFINITY, label: '' },
  minPlateTextContrast: { value: Number.POSITIVE_INFINITY, label: '' },
  minLadderMargin: { value: Number.POSITIVE_INFINITY, label: '' },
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

/* ── contract 3: semantic role colours on the card face ───────────────────── */

let checkedRoles = 0

if (missingFlavors.length === 0) {
  for (const flavor of FLAVORS) {
    const declarations = flavorDeclarations(presetsBlocks, flavor)
    checkSemanticRoles(flavor, declarations)
  }
}

/* ── contract 4: --info and --warning stay distinguishable ────────────────── */

if (missingFlavors.length === 0) {
  for (const flavor of FLAVORS) {
    const declarations = flavorDeclarations(presetsBlocks, flavor)
    checkInfoWarningSeparation(flavor, declarations)
  }
}

/* ── contract 5: family identity (--primary hue window) ───────────────────── */

let checkedHues = 0

if (missingFlavors.length === 0) {
  checkFamilyHues()
}

/* ── contract 6: the first-frame canvas matches --background ──────────────── */

let checkedCanvases = 0

if (missingFlavors.length === 0) {
  checkCanvasParity()
}

/* ── contract 7: --accent-foreground on --accent ──────────────────────────── */

let checkedAccents = 0

if (missingFlavors.length === 0) {
  for (const flavor of FLAVORS) {
    const declarations = flavorDeclarations(presetsBlocks, flavor)
    checkAccentContrast(flavor, declarations)
  }
}

/* ── contract 8: the hairline stays visible on both inset plates ──────────── */

let checkedHairlines = 0

if (missingFlavors.length === 0) {
  for (const flavor of FLAVORS) {
    const declarations = flavorDeclarations(presetsBlocks, flavor)
    checkHairlineContrast(flavor, declarations)
  }
}

/* ── contract 9: the surface ladder runs one way from the card face ───────── */

let checkedLadders = 0

if (missingFlavors.length === 0) {
  for (const flavor of FLAVORS) {
    const declarations = flavorDeclarations(presetsBlocks, flavor)
    checkSurfaceLadder(flavor, declarations)
  }
}

/* ── contract 10: text stays readable on the inset plates ─────────────────── */

let checkedPlateTexts = 0

if (missingFlavors.length === 0) {
  for (const flavor of FLAVORS) {
    const declarations = flavorDeclarations(presetsBlocks, flavor)
    checkPlateText(flavor, declarations)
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
const minRoleContrast = measurements.minRoleContrast
const minRoleDeltaE = measurements.minRoleDeltaE
const minHueMargin = measurements.minHueMargin
const minAccentContrast = measurements.minAccentContrast
const minHairlineContrast = measurements.minHairlineContrast
const minPlateTextContrast = measurements.minPlateTextContrast
const minLadderMargin = measurements.minLadderMargin
console.log(
  `theme flavors ok: ${FLAVORS.length}/${FLAVORS.length}, ` +
    `${checkedColors} chart colors, ${checkedRoles} role colors, ` +
    `${checkedHues} primary hues, ${checkedCanvases} canvases, ` +
    `${checkedAccents} accent pairs, ${checkedHairlines} hairlines, ` +
    `${checkedLadders} surface ladders, ${checkedPlateTexts} plate texts, ` +
    `min contrast ${minContrast.value.toFixed(2)}:1 (${minContrast.label}), ` +
    `min ΔE76 ${minDeltaE.value.toFixed(1)} (${minDeltaE.label}), ` +
    `min role contrast ${minRoleContrast.value.toFixed(2)}:1 ` +
    `(${minRoleContrast.label}), ` +
    `min role ΔE76 ${minRoleDeltaE.value.toFixed(1)} (${minRoleDeltaE.label}), ` +
    `min hue margin ${minHueMargin.value.toFixed(1)}° (${minHueMargin.label}), ` +
    `min accent contrast ${minAccentContrast.value.toFixed(2)}:1 ` +
    `(${minAccentContrast.label}), ` +
    `min hairline contrast ${minHairlineContrast.value.toFixed(2)}:1 ` +
    `(${minHairlineContrast.label}), ` +
    `min plate text contrast ${minPlateTextContrast.value.toFixed(2)}:1 ` +
    `(${minPlateTextContrast.label}), ` +
    `min ladder margin ${minLadderMargin.value.toFixed(2)} ΔL* ` +
    `(${minLadderMargin.label})`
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

/* ── semantic role rules ──────────────────────────────────────────────────── */

function checkSemanticRoles(flavor, declarations) {
  const cardFace = resolveHex(declarations, '--surface-1')
  if (!cardFace) {
    problems.push(
      `${flavor}: cannot resolve the card face --surface-1, so the semantic ` +
        'roles cannot be measured'
    )
    return
  }

  for (const token of SEMANTIC_ROLES) {
    const role = resolveHex(declarations, token)
    if (!role) {
      problems.push(
        `${flavor}: cannot resolve ${token} to a hex colour, got ` +
          `"${declarations.get(token) ?? 'nothing'}"`
      )
      continue
    }
    const ratio = contrastRatio(role.rgb, cardFace.rgb)
    checkedRoles += 1
    recordMin(
      measurements.minRoleContrast,
      ratio,
      `${flavor} ${token} ${role.hex}`
    )
    if (ratio < MIN_ROLE_CONTRAST) {
      problems.push(
        `${flavor}: ${token} ${role.hex} has ${ratio.toFixed(2)}:1 contrast ` +
          `on the card face ${cardFace.hex} (needs ≥ ${MIN_ROLE_CONTRAST}:1)`
      )
    }
  }
}

function checkInfoWarningSeparation(flavor, declarations) {
  const info = resolveHex(declarations, '--info')
  const warning = resolveHex(declarations, '--warning')
  if (!info || !warning) {
    // checkSemanticRoles already named the unresolvable token.
    return
  }
  const distance = deltaE76(info.rgb, warning.rgb)
  recordMin(measurements.minRoleDeltaE, distance, `${flavor} --info↔--warning`)
  if (distance < MIN_INFO_WARNING_DELTA_E) {
    problems.push(
      `${flavor}: --info ${info.hex} and --warning ${warning.hex} are only ` +
        `${distance.toFixed(1)} ΔE76 apart (needs ≥ ${MIN_INFO_WARNING_DELTA_E})`
    )
  }
}

/* ── accent ink rules ─────────────────────────────────────────────────────── */

/**
 * `--accent` is the focus/hover wash of every menu item (`focus:bg-accent
 * focus:text-accent-foreground` in `components/ui/*-menu.tsx`), and the pair is
 * painted at 14px body size — the WCAG AA threshold for it is 4.5:1, not 3:1.
 */
function checkAccentContrast(flavor, declarations) {
  const accent = resolveHex(declarations, '--accent')
  const foreground = resolveHex(declarations, '--accent-foreground')
  if (!accent) {
    problems.push(
      `${flavor}: cannot resolve --accent to a colour, got ` +
        `"${declarations.get('--accent') ?? 'nothing'}"`
    )
    return
  }
  if (!foreground) {
    problems.push(
      `${flavor}: cannot resolve --accent-foreground to a colour, got ` +
        `"${declarations.get('--accent-foreground') ?? 'nothing'}"`
    )
    return
  }
  const ratio = contrastRatio(foreground.rgb, accent.rgb)
  checkedAccents += 1
  recordMin(
    measurements.minAccentContrast,
    ratio,
    `${flavor} --accent-foreground ${foreground.hex} on --accent ${accent.hex}`
  )
  if (ratio < MIN_ACCENT_CONTRAST) {
    problems.push(
      `${flavor}: --accent-foreground ${foreground.hex} has ` +
        `${ratio.toFixed(2)}:1 contrast on --accent ${accent.hex} ` +
        `(needs ≥ ${MIN_ACCENT_CONTRAST}:1)`
    )
  }
}

/* ── hairline rules ───────────────────────────────────────────────────────── */

/**
 * `border-hairline bg-surface-2` is the in-repo inset plate (~49 call sites), so
 * the hairline must stay visible against both plates it can be drawn on. A
 * hairline equal to the plate it outlines measures exactly 1.00:1 and the
 * outline is simply not there.
 */
function checkHairlineContrast(flavor, declarations) {
  const hairline = resolveHex(declarations, '--hairline')
  if (!hairline) {
    problems.push(
      `${flavor}: cannot resolve --hairline to a colour, got ` +
        `"${declarations.get('--hairline') ?? 'nothing'}"`
    )
    return
  }
  for (const token of SURFACE_STEPS) {
    const surface = resolveHex(declarations, token)
    if (!surface) {
      problems.push(
        `${flavor}: cannot resolve ${token} to a colour, got ` +
          `"${declarations.get(token) ?? 'nothing'}"`
      )
      continue
    }
    const ratio = contrastRatio(hairline.rgb, surface.rgb)
    checkedHairlines += 1
    recordMin(
      measurements.minHairlineContrast,
      ratio,
      `${flavor} --hairline ${hairline.hex} on ${token} ${surface.hex}`
    )
    if (ratio < MIN_HAIRLINE_CONTRAST) {
      problems.push(
        `${flavor}: --hairline ${hairline.hex} is only ${ratio.toFixed(2)}:1 ` +
          `against ${token} ${surface.hex} ` +
          `(needs ≥ ${MIN_HAIRLINE_CONTRAST}:1)`
      )
    }
  }
}

/* ── surface ladder rules ─────────────────────────────────────────────────── */

/**
 * `--table-header` is `--surface-2` and `--table-header-hover` is `--surface-3`
 * (`styles/theme.css`), so the two steps have to walk away from the card face in
 * one direction and by an increasing amount: step 2 nearer, step 3 further.
 *
 * The distances are CIE L* distances from the card face. CIE L* is a monotone
 * function of WCAG relative luminance, so ordering two same-side steps by |ΔL*|
 * orders them by |ΔY| identically — the rule reads the same in either space,
 * and L* is what a designer can compare by eye.
 */
function checkSurfaceLadder(flavor, declarations) {
  const cardFace = resolveHex(declarations, '--surface-1')
  if (!cardFace) {
    problems.push(
      `${flavor}: cannot resolve the card face --surface-1, so the surface ` +
        'ladder cannot be measured'
    )
    return
  }
  const steps = []
  for (const token of SURFACE_STEPS) {
    const surface = resolveHex(declarations, token)
    if (!surface) {
      problems.push(
        `${flavor}: cannot resolve ${token} to a colour, got ` +
          `"${declarations.get(token) ?? 'nothing'}"`
      )
      return
    }
    steps.push({
      token,
      hex: surface.hex,
      offset: lightness(surface.rgb) - lightness(cardFace.rgb),
    })
  }

  const [near, far] = steps
  if (Math.sign(near.offset) !== Math.sign(far.offset) || near.offset === 0) {
    problems.push(
      `${flavor}: ${near.token} ${near.hex} and ${far.token} ${far.hex} sit on ` +
        `opposite sides of the card face ${cardFace.hex} ` +
        `(ΔL* ${near.offset.toFixed(2)} / ${far.offset.toFixed(2)}); the two ` +
        'inset steps must walk the same way'
    )
    return
  }
  if (Math.abs(near.offset) >= Math.abs(far.offset)) {
    problems.push(
      `${flavor}: ${near.token} ${near.hex} is ${Math.abs(near.offset).toFixed(2)} ` +
        `ΔL* from the card face ${cardFace.hex} but ${far.token} ${far.hex} is ` +
        `only ${Math.abs(far.offset).toFixed(2)} — the ladder is inverted ` +
        '(--surface-2 must sit closer to the card face than --surface-3)'
    )
    return
  }

  checkedLadders += 1
  recordMin(
    measurements.minLadderMargin,
    Math.abs(far.offset) - Math.abs(near.offset),
    `${flavor} --surface-2 ${near.hex} / --surface-3 ${far.hex} from ${cardFace.hex}`
  )
}

/* ── plate text rules ─────────────────────────────────────────────────────── */

/**
 * Table headers paint `--surface-2` and the hovered header `--surface-3`, both
 * with body text on top; the inset plates (`bg-surface-2`) carry captions in
 * `--muted-foreground`. Both have to clear AA at 4.5:1.
 */
function checkPlateText(flavor, declarations) {
  const pairs = [{ ink: '--foreground', surfaces: ['--surface-2'] }]
  pairs.push({ ink: '--muted-foreground', surfaces: SURFACE_STEPS })

  for (const pair of pairs) {
    const ink = resolveHex(declarations, pair.ink)
    if (!ink) {
      problems.push(
        `${flavor}: cannot resolve ${pair.ink} to a colour, got ` +
          `"${declarations.get(pair.ink) ?? 'nothing'}"`
      )
      continue
    }
    for (const token of pair.surfaces) {
      const surface = resolveHex(declarations, token)
      if (!surface) {
        problems.push(
          `${flavor}: cannot resolve ${token} to a colour, got ` +
            `"${declarations.get(token) ?? 'nothing'}"`
        )
        continue
      }
      const ratio = contrastRatio(ink.rgb, surface.rgb)
      checkedPlateTexts += 1
      recordMin(
        measurements.minPlateTextContrast,
        ratio,
        `${flavor} ${pair.ink} ${ink.hex} on ${token} ${surface.hex}`
      )
      if (ratio < MIN_PLATE_TEXT_CONTRAST) {
        problems.push(
          `${flavor}: ${pair.ink} ${ink.hex} has ${ratio.toFixed(2)}:1 ` +
            `contrast on ${token} ${surface.hex} ` +
            `(needs ≥ ${MIN_PLATE_TEXT_CONTRAST}:1)`
        )
      }
    }
  }
}

/* ── family identity ──────────────────────────────────────────────────────── */

/**
 * The first frame paints `<meta name="theme-color">` from the `CANVAS` map that
 * `index.html` inlines before the CSS bundle loads, and the theme picker paints
 * each flavor card from `THEME_FLAVORS[].swatches[0]`. Both are hand-authored
 * copies of `--background`, so a retune can silently leave one behind and the
 * only symptom is a flash of the previous canvas on load. This contract keeps
 * the three copies byte-equal, which is what the comments in both files claim.
 */
function checkCanvasParity() {
  const inlineCanvases = readInlineCanvases(join(here, '../index.html'))

  for (const flavor of FLAVORS) {
    const declarations = flavorDeclarations(presetsBlocks, flavor)
    const background = resolveHex(declarations, '--background')
    if (!background) {
      problems.push(`${flavor}: cannot resolve --background`)
      continue
    }

    const swatch = previewSwatches.get(flavor)
    if (!swatch) {
      problems.push(
        `${flavor}: no preview swatches found for the canvas contract`
      )
      continue
    }
    if (swatch[0] !== background.hex) {
      problems.push(
        `${flavor}: THEME_FLAVORS swatches[0] ${swatch[0]} must equal ` +
          `--background ${background.hex}`
      )
    }

    const inline = inlineCanvases.get(flavor)
    if (inline === undefined) {
      problems.push(
        `${flavor}: web/index.html CANVAS has no entry (first frame would fall ` +
          'back to the default canvas)'
      )
      continue
    }
    checkedCanvases += 1
    if (inline !== background.hex) {
      problems.push(
        `${flavor}: web/index.html CANVAS ${inline} must equal --background ` +
          `${background.hex}`
      )
    }
  }
}

/**
 * Scan the inline `CANVAS` map out of `index.html`.
 *
 * The map is a literal in an inline `<script>`, so it is read as text: the
 * script cannot be imported, and the block is delimited by `var CANVAS = {` and
 * the first closing brace.
 */
function readInlineCanvases(file) {
  const source = readFileSync(file, 'utf8')
  const start = source.indexOf('var CANVAS = {')
  const end = start === -1 ? -1 : source.indexOf('}', start)
  const scope = start === -1 || end === -1 ? '' : source.slice(start, end)
  const canvases = new Map()
  const pattern = /'?([a-z][a-z0-9-]*)'?\s*:\s*'(#[0-9a-f]{6})'/gi
  let match = pattern.exec(scope)
  while (match) {
    canvases.set(match[1].toLowerCase(), match[2].toLowerCase())
    match = pattern.exec(scope)
  }
  return canvases
}

function checkFamilyHues() {
  const familyByFlavor = new Map()
  for (const family of FAMILIES) {
    for (const flavor of family.flavors) familyByFlavor.set(flavor, family)
  }

  const unassigned = FLAVORS.filter((flavor) => !familyByFlavor.has(flavor))
  if (unassigned.length > 0) {
    problems.push(
      `no family hue window defined for: ${unassigned.join(', ')} ` +
        '(add the flavor to FAMILIES)'
    )
  }

  for (const flavor of FLAVORS) {
    const family = familyByFlavor.get(flavor)
    if (!family) continue
    const declarations = flavorDeclarations(presetsBlocks, flavor)
    const primary = resolveHex(declarations, '--primary')
    if (!primary) {
      problems.push(
        `${flavor}: cannot resolve --primary to a hex colour, got ` +
          `"${declarations.get('--primary') ?? 'nothing'}"`
      )
      continue
    }
    const hue = hslHue(primary.rgb)
    if (hue === null) {
      problems.push(
        `${flavor}: --primary ${primary.hex} is achromatic, so it cannot sit ` +
          `in the ${family.name} window ${family.min}–${family.max}°`
      )
      continue
    }
    checkedHues += 1
    const margin = Math.min(hue - family.min, family.max - hue)
    recordMin(
      measurements.minHueMargin,
      margin,
      `${flavor} --primary ${primary.hex} at ${hue.toFixed(1)}° in ` +
        `${family.name} ${family.min}–${family.max}°`
    )
    if (margin < 0) {
      problems.push(
        `${flavor}: --primary ${primary.hex} sits at ${hue.toFixed(1)}°, ` +
          `outside the ${family.name} window ${family.min}–${family.max}° ` +
          `(${Math.abs(margin).toFixed(1)}° past the nearest edge)`
      )
    }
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

/**
 * Resolve one token to an opaque sRGB colour.
 *
 * `--accent` is authored as `color-mix(in oklab, var(--primary) N%, var(--card))`
 * so the wash stays derived from the flavor's own palette instead of drifting
 * into a hand-copied literal. Measuring that needs the same interpolation the
 * browser does, so this walks `var()` chains and `color-mix(in oklab, …)` and
 * returns the 8-bit sRGB colour the sheet actually paints.
 */
function resolveHex(declarations, token) {
  const value = declarations.get(token)
  if (value === undefined) return null
  return parseColor(declarations, value, 0)
}

/** Parse a colour expression (`#hex`, `var(--token)` or `color-mix(…)`). */
function parseColor(declarations, expression, depth) {
  if (depth > 6) return null
  const value = expression.trim()

  const hex = value.toLowerCase()
  if (isHex(hex)) return { hex, rgb: hexToRgb(hex) }

  const indirect = /^var\((--[a-z0-9-]+)\)$/i.exec(value)
  if (indirect) {
    const raw = declarations.get(indirect[1])
    return raw === undefined ? null : parseColor(declarations, raw, depth + 1)
  }

  const mix = /^color-mix\(\s*in oklab\s*,([\s\S]*)\)$/i.exec(value)
  if (!mix) return null
  const operands = splitTopLevel(mix[1])
  if (operands.length !== 2) return null

  const first = parseWeightedColor(declarations, operands[0], depth)
  const second = parseWeightedColor(declarations, operands[1], depth)
  if (!first || !second) return null

  // CSS Color 4 weight rules: a lone percentage implies the complement, and two
  // explicit ones are normalised, so the two weights always add up to 100%.
  const firstWeight = first.weight ?? 100 - (second.weight ?? 50)
  const secondWeight = second.weight ?? 100 - firstWeight
  const total = firstWeight + secondWeight
  const rgb = mixInOklab(
    first.color.rgb,
    total === 0 ? 0.5 : firstWeight / total,
    second.color.rgb
  )
  return { hex: rgbToHex(rgb), rgb }
}

/** Split one `color-mix()` operand into its colour and its optional weight. */
function parseWeightedColor(declarations, operand, depth) {
  const text = operand.trim()
  const weighted = /^([\s\S]+?)\s+([\d.]+)%$/.exec(text)
  const expression = weighted ? weighted[1].trim() : text
  const color = parseColor(declarations, expression, depth + 1)
  if (!color) return null
  return { color, weight: weighted ? Number(weighted[2]) : null }
}

/** Split on top-level commas so nested `color-mix()` operands survive. */
function splitTopLevel(text) {
  const parts = []
  let depth = 0
  let current = ''
  for (const character of text) {
    if (character === '(') depth += 1
    if (character === ')') depth -= 1
    if (character === ',' && depth === 0) {
      parts.push(current)
      current = ''
      continue
    }
    current += character
  }
  parts.push(current)
  return parts.map((part) => part.trim())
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

/**
 * HSL hue of an opaque colour in degrees, or `null` when the colour is
 * achromatic: grey has no hue, so no family window can hold it.
 */
function hslHue(rgb) {
  const [red, green, blue] = rgb.map((channel) => channel / 255)
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const delta = max - min
  if (delta === 0) return null
  let hue
  if (max === red) hue = ((green - blue) / delta) % 6
  else if (max === green) hue = (blue - red) / delta + 2
  else hue = (red - green) / delta + 4
  hue *= 60
  return hue < 0 ? hue + 360 : hue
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

/** CIE L* lightness of an opaque colour, the axis the surface ladder orders by. */
function lightness(rgb) {
  return rgbToLab(rgb)[0]
}

/** 8-bit sRGB back to a `#rrggbb` literal, the form the sheet is authored in. */
function rgbToHex(rgb) {
  return `#${rgb
    .map((channel) =>
      Math.max(0, Math.min(255, Math.round(channel)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`
}

/** Linear-light channel back to an 8-bit sRGB channel value. */
function encodeChannel(channel) {
  const value = Math.max(0, Math.min(1, channel))
  return (
    (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055) *
    255
  )
}

/** Convert sRGB to Oklab (the space `color-mix(in oklab, …)` interpolates in). */
function rgbToOklab(rgb) {
  const [red, green, blue] = rgb.map(linearChannel)
  const long = 0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue
  const medium = 0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue
  const short = 0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue
  const longRoot = Math.cbrt(long)
  const mediumRoot = Math.cbrt(medium)
  const shortRoot = Math.cbrt(short)
  return [
    0.2104542553 * longRoot +
      0.793617785 * mediumRoot -
      0.0040720468 * shortRoot,
    1.9779984951 * longRoot -
      2.428592205 * mediumRoot +
      0.4505937099 * shortRoot,
    0.0259040371 * longRoot +
      0.7827717662 * mediumRoot -
      0.808675766 * shortRoot,
  ]
}

/** Convert Oklab back to 8-bit sRGB. */
function oklabToRgb(lab) {
  const [lightnessAxis, aAxis, bAxis] = lab
  const longRoot = lightnessAxis + 0.3963377774 * aAxis + 0.2158037573 * bAxis
  const mediumRoot = lightnessAxis - 0.1055613458 * aAxis - 0.0638541728 * bAxis
  const shortRoot = lightnessAxis - 0.0894841775 * aAxis - 1.291485548 * bAxis
  const long = longRoot ** 3
  const medium = mediumRoot ** 3
  const short = shortRoot ** 3
  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ].map(encodeChannel)
}

/**
 * `color-mix(in oklab, a <weight>, b)`: interpolate the two Oklab triples and
 * round the result back into the 8-bit sRGB the browser will paint.
 */
function mixInOklab(firstRgb, firstWeight, secondRgb) {
  const first = rgbToOklab(firstRgb)
  const second = rgbToOklab(secondRgb)
  const mixed = first.map(
    (channel, index) =>
      channel * firstWeight + second[index] * (1 - firstWeight)
  )
  return oklabToRgb(mixed).map((channel) =>
    Math.max(0, Math.min(255, Math.round(channel)))
  )
}
