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
 * PRD ac-13 (token half): every one of the twelve flavors has an opaque surface
 * stack, the four explicitly authored flavors (the two Planetarium ones and the
 * two Terracotta ones) declare their own warm-paper / deep-space / clay values,
 * the other eight derive theirs from their existing palette without redefining
 * it, and no card-glow token ever appears.
 *
 * The stylesheets are static contracts, so the suite parses them instead of
 * rendering: jsdom cannot compute `color-mix()` or cascade `html[data-theme-*]`
 * selectors, and a browser assertion would silently pass on a wrong value.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC_DIR = path.resolve(process.cwd(), 'src')
const STYLES_DIR = path.join(SRC_DIR, 'styles')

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
] as const

const PLANETARIUM_FLAVORS: readonly string[] = [
  'planetarium-day',
  'planetarium-night',
]
/**
 * Flavors that author their own surface stack instead of joining the shared
 * derived selector group at the end of `theme-presets.css` — the Terracotta
 * pair is commented there as "authored explicitly (like the two Planetarium
 * flavors)". Everything else is derived.
 */
const EXPLICIT_SURFACE_FLAVORS: readonly string[] = [
  ...PLANETARIUM_FLAVORS,
  'terracotta-day',
  'terracotta-night',
]
const DERIVED_FLAVORS: readonly string[] = FLAVORS.filter(
  (flavor) => !EXPLICIT_SURFACE_FLAVORS.includes(flavor)
)

/** Opaque layer tokens every flavor must define. */
const SURFACE_TOKENS = [
  '--surface-1',
  '--surface-2',
  '--surface-3',
  '--hairline',
  '--hairline-strong',
  '--card-wash',
  '--on-rose',
] as const

/** Ambient/effect tokens (allowed to be translucent) every flavor must define. */
const EFFECT_TOKENS = [
  '--ambient-a',
  '--ambient-b',
  '--star-tint',
  '--star-opacity',
  '--glow-a',
] as const

/** Tokens the shared derived group may reference; their own palette is read-only. */
const DERIVABLE_TOKENS = [
  '--card',
  '--background',
  '--border',
  '--primary',
  '--primary-foreground',
  '--chart-2',
] as const

/** Original palette tokens the shared group must never redefine. */
const ORIGINAL_PALETTE_TOKENS = [
  '--background',
  '--foreground',
  '--card',
  '--card-foreground',
  '--popover',
  '--primary',
  '--primary-foreground',
  '--secondary',
  '--muted',
  '--muted-foreground',
  '--accent',
  '--destructive',
  '--success',
  '--warning',
  '--info',
  '--border',
  '--input',
  '--ring',
  '--chart-2',
  '--chart-3',
  '--chart-4',
  '--chart-5',
] as const

interface CssBlock {
  selectors: string[]
  declarations: Map<string, string>
  index: number
}

function readCss(file: string, directory: string = STYLES_DIR): string {
  return readFileSync(path.join(directory, file), 'utf8')
}

/** Strip comments so commented-out rules cannot satisfy a contract. */
function stripComments(css: string): string {
  return css.replaceAll(/\/\*[\s\S]*?\*\//g, '')
}

/**
 * Parse flat CSS blocks into `{ selectors, declarations }`.
 *
 * The token sheets only contain flat rules (no nesting), which keeps this
 * parser honest and tiny.
 */
function parseBlocks(css: string): CssBlock[] {
  const blocks: CssBlock[] = []
  const pattern = /([^{}]+)\{([^{}]*)\}/g
  let match = pattern.exec(css)
  while (match) {
    const selectors = match[1]
      .split(',')
      .map((selector) => selector.trim())
      .filter(Boolean)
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
    blocks.push({ selectors, declarations, index: match.index })
    match = pattern.exec(css)
  }
  return blocks
}

function flavorOf(selector: string): string | null {
  const match = selector.match(/data-theme-flavor='([a-z-]+)'/)
  return match?.[1] ?? null
}

/** Merge the declarations a flavor would see, later blocks winning. */
function flavorDeclarations(
  blocks: CssBlock[],
  flavor: string
): Map<string, string> {
  const merged = new Map<string, string>()
  for (const block of blocks) {
    if (!block.selectors.some((selector) => flavorOf(selector) === flavor)) {
      continue
    }
    for (const [property, value] of block.declarations) {
      merged.set(property, value)
    }
  }
  return merged
}

/** A surface color must not carry any alpha channel. */
function isOpaqueColor(value: string): boolean {
  const normalized = value.toLowerCase()
  if (normalized.includes('transparent')) return false
  if (/rgba?\(|hsla?\(/.test(normalized)) return false
  if (/\/\s*[\d.]+%?/.test(normalized)) return false
  if (/#[0-9a-f]{4}(?![0-9a-f])|#[0-9a-f]{8}(?![0-9a-f])/.test(normalized)) {
    return false
  }
  return true
}

const themeCss = stripComments(readCss('theme.css'))
const presetsCss = stripComments(readCss('theme-presets.css'))
const ambientCss = stripComments(readCss('ambient.css'))
const cardTiltCss = stripComments(
  readCss('card-tilt.css', path.join(SRC_DIR, 'components/card-tilt'))
)
const presetsBlocks = parseBlocks(presetsCss)
const themeBlocks = parseBlocks(themeCss)

describe('surface token defaults', () => {
  it('declares every surface and effect token on :root and .dark', () => {
    const rootBlock = themeBlocks.find((block) =>
      block.selectors.includes(':root')
    )
    const darkBlock = themeBlocks.find((block) =>
      block.selectors.includes('.dark')
    )

    for (const token of [...SURFACE_TOKENS, ...EFFECT_TOKENS]) {
      expect(rootBlock?.declarations.has(token), `:root ${token}`).toBe(true)
      expect(darkBlock?.declarations.has(token), `.dark ${token}`).toBe(true)
    }
  })

  it('keeps the marketing layer opaque on :root and .dark', () => {
    const rootBlock = themeBlocks.find((block) =>
      block.selectors.includes(':root')
    )
    const darkBlock = themeBlocks.find((block) =>
      block.selectors.includes('.dark')
    )

    for (const token of SURFACE_TOKENS) {
      expect(
        isOpaqueColor(rootBlock?.declarations.get(token) ?? ''),
        `:root ${token}`
      ).toBe(true)
      expect(
        isOpaqueColor(darkBlock?.declarations.get(token) ?? ''),
        `.dark ${token}`
      ).toBe(true)
    }
  })

  it('maps the surface tokens into Tailwind colors', () => {
    for (const token of ['surface-2', 'surface-3', 'hairline']) {
      expect(themeCss).toContain(`--color-${token}: var(--${token});`)
    }
    // The card face is mapped through `--card-face` (not straight to the flavor
    // value) so the theme's card-opacity preference reaches every card with one
    // token and no second utility class.
    expect(themeCss).toContain('--color-surface-1: var(--card-face);')
    expect(themeCss).toContain(
      '--color-hairline-strong: var(--hairline-strong);'
    )
    expect(themeCss).toContain('--color-card-wash: var(--card-wash);')
    expect(themeCss).toContain('--color-on-rose: var(--on-rose);')
  })
})

describe('card face opacity preference', () => {
  it('keeps the solid flavor surface as the stylesheet default', () => {
    const rootBlock = themeBlocks.find((block) =>
      block.selectors.includes(':root')
    )

    // The declaration is the no-preference fallback (first paint, no JS). The
    // shipped preference default is `translucent`, which the provider writes on
    // `<body>` before the first card renders.
    expect(rootBlock?.declarations.get('--card-face')).toBe('var(--surface-1)')
  })

  it('pins the table face to the opaque flavor surface', () => {
    // PRD ac-8: a row of data must never let the starfield through, so the
    // table token is derived from `--surface-1` and never from `--card-face`.
    for (const selector of [':root', '.dark']) {
      const block = themeBlocks.find((entry) =>
        entry.selectors.includes(selector)
      )
      expect(block?.declarations.get('--table-row'), selector).toBe(
        'var(--surface-1)'
      )
      expect(block?.declarations.get('--table-row'), selector).not.toBe(
        'var(--card-face)'
      )
    }

    // And no rule may quietly re-derive it from the card-face preference: the
    // pinned columns paint `--table-row`, so a translucent value here would
    // break them (a 1–2px seam against the pinned cells).
    for (const block of [
      ...themeBlocks,
      ...presetsBlocks,
      ...parseBlocks(ambientCss),
    ]) {
      const value = block.declarations.get('--table-row')
      if (value === undefined) continue
      expect(value).not.toContain('--card-face')
    }
  })

  it('switches the same surface to a translucent wash on request', () => {
    const translucentBlock = themeBlocks.find((block) =>
      block.selectors.some((selector) =>
        selector.includes("data-theme-card-surface='translucent'")
      )
    )

    const value = translucentBlock?.declarations.get('--card-face') ?? ''
    // Same flavor surface, mixed with transparency: the palette still drives
    // the hue, and the alpha stays high enough to keep body text readable.
    expect(value).toContain('color-mix(')
    expect(value).toContain('var(--surface-1) 84%')
    expect(value).toContain('transparent')
  })

  it('does not tie the card face to any hover or interaction state', () => {
    // A single token, flipped by one attribute: no `:hover`, `:focus` or
    // `[data-tilt]` selector may change it, so rest and interaction agree.
    for (const block of [
      ...themeBlocks,
      ...presetsBlocks,
      ...parseBlocks(ambientCss),
    ]) {
      if (!block.declarations.has('--card-face')) continue
      for (const selector of block.selectors) {
        expect(selector).not.toMatch(/hover|focus|active|tilt/i)
      }
    }
  })
})

describe('flavor surface coverage', () => {
  it('lists exactly the flavors the stylesheet declares', () => {
    // Drift guard: `FLAVORS` is a hand-written fixture, and a flavor added to
    // `theme-presets.css` without a line here would silently skip every
    // per-flavor contract below (the Terracotta pair did exactly that).
    const declared = new Set(
      presetsBlocks.flatMap((block) =>
        block.selectors
          .map((selector) => flavorOf(selector))
          .filter((flavor): flavor is string => flavor !== null)
      )
    )

    expect([...declared].sort()).toEqual([...FLAVORS].sort())
  })

  it.each(FLAVORS)('%s defines every opaque surface token', (flavor) => {
    const declarations = flavorDeclarations(presetsBlocks, flavor)

    for (const token of SURFACE_TOKENS) {
      const value = declarations.get(token)
      expect(value, `${flavor} ${token}`).toBeTruthy()
      expect(isOpaqueColor(value ?? ''), `${flavor} ${token} = ${value}`).toBe(
        true
      )
    }
    for (const token of EFFECT_TOKENS) {
      expect(declarations.has(token), `${flavor} ${token}`).toBe(true)
    }
  })

  it.each(EXPLICIT_SURFACE_FLAVORS)(
    '%s declares its surface stack as authored opaque hex values',
    (flavor) => {
      const ownBlock = presetsBlocks.find((block) =>
        block.selectors.some((selector) => flavorOf(selector) === flavor)
      )
      for (const token of SURFACE_TOKENS) {
        expect(ownBlock?.declarations.get(token), `${flavor} ${token}`).toMatch(
          /^#[0-9a-f]{6}$/i
        )
      }
    }
  )

  it('keeps the Planetarium day stack warm and the night stack deep', () => {
    const day = flavorDeclarations(presetsBlocks, 'planetarium-day')
    const night = flavorDeclarations(presetsBlocks, 'planetarium-night')

    expect(day.get('--surface-1')).toBe('#ffffff')
    expect(night.get('--surface-1')).toBe('#121a29')
    expect(day.get('--star-tint')).toBe('#c23a7c')
    expect(night.get('--star-tint')).toBe('#f4a7c7')
    expect(day.get('--star-opacity')).toBe('0.52')
    expect(night.get('--star-opacity')).toBe('1')
  })
})

describe('derived flavors', () => {
  const sharedGroup = presetsBlocks.find(
    (block) =>
      block.selectors.some((selector) => flavorOf(selector) === 'latte') &&
      block.selectors.some((selector) => flavorOf(selector) === 'mocha')
  )

  it('covers all eight derived flavors with one shared selector group', () => {
    expect(sharedGroup).toBeDefined()
    const covered = sharedGroup?.selectors
      .map((selector) => flavorOf(selector))
      .filter((flavor): flavor is string => flavor !== null)

    expect(new Set(covered)).toEqual(new Set(DERIVED_FLAVORS))
  })

  it('never redefines an original palette token', () => {
    for (const token of ORIGINAL_PALETTE_TOKENS) {
      expect(sharedGroup?.declarations.has(token), token).toBe(false)
    }
  })

  it('derives every value from the existing palette only', () => {
    for (const [, value] of sharedGroup?.declarations ?? []) {
      const referenced = [...value.matchAll(/var\((--[a-z0-9-]+)\)/g)].map(
        (match) => match[1]
      )
      for (const token of referenced) {
        expect(DERIVABLE_TOKENS, `${value} references ${token}`).toContain(
          token
        )
      }
    }
  })

  it('sits after the palette blocks of the flavors it derives from', () => {
    // The group has to come after the palette block of every flavor it targets,
    // otherwise that palette block would win the cascade and the derived
    // surface stack would never apply. It targets only the derived flavors: the
    // explicitly authored families declare their own stack and are kept out of
    // this group by the set-equality case above, so where they sit is
    // irrelevant (the Terracotta blocks are appended after this group).
    const paletteBlockIndexes = presetsBlocks
      .filter(
        (block) =>
          block.declarations.has('--background') &&
          block.selectors.some((selector) => {
            const flavor = flavorOf(selector)
            return flavor !== null && DERIVED_FLAVORS.includes(flavor)
          })
      )
      .map((block) => block.index)

    expect(paletteBlockIndexes.length).toBe(DERIVED_FLAVORS.length)
    expect(sharedGroup?.index ?? 0).toBeGreaterThan(
      Math.max(...paletteBlockIndexes)
    )
  })

  it('keeps the dark non-Planetarium flavors at full star opacity', () => {
    for (const flavor of [
      'frappe',
      'macchiato',
      'mocha',
      'storm',
      'night',
      'moon',
    ]) {
      expect(
        flavorDeclarations(presetsBlocks, flavor).get('--star-opacity')
      ).toBe('1')
    }
  })
})

describe('card motion preference fallback', () => {
  it('flattens a card whenever the motion preference is off', () => {
    // The hook does not register while the preference is off; this rule is the
    // belt-and-braces layer for a card that still carries `data-card-tilt` from
    // an earlier mount. Two attribute selectors on purpose — it must outrank the
    // single-attribute base rule.
    const rule = cardTiltCss.match(
      /\[data-card-motion='off'\]\s*\[data-card-tilt\]\s*\{([^}]*)\}/
    )

    expect(rule).not.toBeNull()
    expect(rule?.[1]).toContain('transform: none')
    expect(rule?.[1]).toContain('will-change: auto')
  })

  it('is declared after the active-state rule so it wins the cascade', () => {
    const active = cardTiltCss.indexOf(
      "[data-card-tilt][data-tilt-active='true']"
    )
    const off = cardTiltCss.indexOf("[data-card-motion='off']")

    expect(active).toBeGreaterThanOrEqual(0)
    expect(off).toBeGreaterThan(active)
  })
})

describe('table surface wiring', () => {
  it('paints the table container from the opaque table token', () => {
    // Rows inherit the container face and the pinned cells paint `--table-row`:
    // if the container used the translucent-able card face (`bg-surface-1`), the
    // pinned columns would be the only opaque block and the body would let the
    // starfield through (PRD ac-8).
    const view = readFileSync(
      path.join(SRC_DIR, 'components/data-table/core/data-table-view.tsx'),
      'utf8'
    )

    expect(view).toContain('bg-(--table-row)')
    expect(view).not.toContain('bg-surface-1')
  })
})

describe('ambient token wiring', () => {
  it('maps the canvas palette onto the surface tokens', () => {
    const mapping = (token: string, source: string) =>
      new RegExp(`${token}:\\s*var\\(\\s*${source}`).test(ambientCss)

    expect(mapping('--pl-star', '--star-tint')).toBe(true)
    expect(mapping('--pl-star-alt', '--chart-3')).toBe(true)
    expect(mapping('--pl-ink-1', '--primary')).toBe(true)
    expect(mapping('--pl-ink-2', '--chart-2')).toBe(true)
    expect(mapping('--pl-ink-3', '--chart-3')).toBe(true)
    expect(mapping('--pl-dust-opacity', '--star-opacity')).toBe(true)
    expect(mapping('--pl-glow-a', '--glow-a')).toBe(true)
    expect(ambientCss).toMatch(/var\(\s*--ambient-a/)
    expect(ambientCss).toMatch(/var\(\s*--ambient-b/)
  })

  it('uses the glow token for the background pointer glow only', () => {
    expect(ambientCss).toContain('.pl-sky-glow')
    expect(ambientCss).toContain('var(--pl-glow-a)')
    expect(cardTiltCss.toLowerCase()).not.toContain('glow')
  })

  it('never declares a card glow token', () => {
    for (const css of [themeCss, presetsCss, ambientCss, cardTiltCss]) {
      expect(css.toLowerCase()).not.toContain('card-glow')
    }
  })
})

describe('pointer glow geometry and strength', () => {
  function glowRule(): string {
    const match = ambientCss.match(/\.pl-sky-glow\s*\{([^{}]*)\}/)
    return match?.[1] ?? ''
  }

  function tokenValue(token: string): string {
    return (
      ambientCss.match(new RegExp(`${token}:\\s*([^;]+);`))?.[1]?.trim() ?? ''
    )
  }

  it('sizes the glow to a small fraction of the viewport', () => {
    // 52vmax used to cover ~1/10 of the page and read as a spotlight; anything
    // up to 18vmax is acceptable, and 16vmax is the shipped value.
    const size = tokenValue('--pl-sky-glow-size')
    const vmax = Number.parseFloat(size)

    expect(size.endsWith('vmax')).toBe(true)
    expect(vmax).toBeLessThanOrEqual(18)
    expect(glowRule()).toContain('width: var(--pl-sky-glow-size);')
    expect(glowRule()).toContain('height: var(--pl-sky-glow-size);')
  })

  it('centres the glow on the pointer with the shared size token', () => {
    const rule = glowRule()

    expect(rule).toContain('var(--pl-sky-glow-size) / 2')
    expect(rule).not.toMatch(/\bvmax/i)
    expect(rule).not.toContain('52vmax')
  })

  it('dims the glow so the backdrop stays readable', () => {
    const opacity = Number.parseFloat(tokenValue('--pl-sky-glow-opacity'))

    expect(opacity).toBeGreaterThan(0)
    expect(opacity).toBeLessThanOrEqual(0.6)
    expect(glowRule()).toContain('opacity: var(--pl-sky-glow-opacity);')
  })

  it('keeps no oversized glow rule on phones', () => {
    expect(ambientCss).not.toMatch(/\.pl-sky-glow[^{}]*\{[^{}]*84vmax/s)
    expect(ambientCss).not.toMatch(/52vmax/)
  })

  it('rests the glow in place when reduced motion is requested', () => {
    const reducedMotion = ambientCss.match(
      /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/
    )?.[1]

    expect(reducedMotion).toBeTruthy()
    expect(reducedMotion).toContain('.pl-sky-glow')
    expect(reducedMotion).toContain('will-change: auto')
    // A static, centred glow: no pointer variable left in the transform.
    expect(reducedMotion).toContain('transform: translate(-50%, -50%)')
  })
})

/**
 * PRD ac-6: the login form sits on a translucent panel over the page-level
 * scene, so the panel tokens — not a per-flavor rule — are what keep labels and
 * inputs readable across the twelve flavors and both modes.
 */
describe('auth glass panel tokens', () => {
  const ambientBlocks = parseBlocks(ambientCss)

  /**
   * The sheet minus every `@media` wrapper.
   *
   * `parseBlocks` is a flat parser: it reads the inner rule of a media block as
   * a normal rule. The mode defaults must be read without those overrides, else
   * the high-contrast block would silently become the light/dark value.
   */
  function withoutMediaQueries(css: string): string {
    let kept = ''
    let index = 0
    while (index < css.length) {
      const start = css.indexOf('@media', index)
      if (start === -1) {
        kept += css.slice(index)
        break
      }
      kept += css.slice(index, start)
      const open = css.indexOf('{', start)
      if (open === -1) break
      let depth = 0
      let cursor = open
      for (; cursor < css.length; cursor += 1) {
        if (css[cursor] === '{') depth += 1
        else if (css[cursor] === '}') {
          depth -= 1
          if (depth === 0) break
        }
      }
      index = cursor + 1
    }
    return kept
  }

  const baseBlocks = parseBlocks(withoutMediaQueries(ambientCss))

  /** Declarations a mode selector sees; later blocks win, like the cascade. */
  function modeDeclarations(selector: string): Map<string, string> {
    const merged = new Map<string, string>()
    for (const block of baseBlocks) {
      if (!block.selectors.includes(selector)) continue
      for (const [property, value] of block.declarations) {
        merged.set(property, value)
      }
    }
    return merged
  }

  /**
   * Alpha of the panel fill, as a percentage of the flavor card surface.
   *
   * Anything below the floor lets the brightest part of the scene (photon ring,
   * disk) bleed into `--muted-foreground` and break AA on the field labels.
   */
  const MIN_FILL_PERCENT = 66

  function fillPercent(value: string | undefined): number {
    const match = (value ?? '').match(/var\(--surface-1\)\s+(\d+)%/)
    expect(match, `fill = ${value ?? '(missing)'}`).not.toBeNull()
    return Number(match?.[1])
  }

  /**
   * Geometry of one `--auth-glass-shadow` value.
   *
   * `0 <y>px <blur>px <spread>px color-mix(in oklab, var(--foreground) <α>%, …)`.
   * `reachPx` is what visual QA P2-4 is about: blur + spread is how far the drop
   * actually extends past the panel edge, so a large blur behind an equally large
   * negative spread is not a large shadow.
   */
  function shadowGeometry(value: string | undefined): {
    blurPx: number
    spreadPx: number
    reachPx: number
    inkPercent: number
  } {
    const match = (value ?? '').match(
      /^0\s+-?\d+px\s+(\d+)px\s+(-?\d+)px\s+color-mix\(in oklab, var\(--foreground\)\s+(\d+)%/
    )
    expect(match, `shadow = ${value ?? '(missing)'}`).not.toBeNull()
    const blurPx = Number(match?.[1])
    const spreadPx = Number(match?.[2])
    return {
      blurPx,
      spreadPx,
      reachPx: blurPx + spreadPx,
      inkPercent: Number(match?.[3]),
    }
  }

  it('declares every glass token on :root', () => {
    const root = modeDeclarations(':root')

    for (const token of [
      '--auth-glass-fill',
      '--auth-glass-border',
      '--auth-glass-shadow',
      '--auth-glass-pad',
      '--auth-glass-pad-lg',
      '--auth-glass-blur',
    ]) {
      expect(root.has(token), `:root ${token}`).toBe(true)
    }
  })

  it('keeps the fill translucent but above the contrast floor in both modes', () => {
    const light = fillPercent(
      modeDeclarations('html:not(.dark)').get('--auth-glass-fill')
    )
    const dark = fillPercent(modeDeclarations('.dark').get('--auth-glass-fill'))

    // Light flavors composite the scene over a cream panel, so they can carry
    // more of it; the dark flavors need a higher share of their own surface.
    expect(light).toBe(86)
    expect(dark).toBe(72)
    for (const percent of [light, dark]) {
      expect(percent).toBeGreaterThanOrEqual(MIN_FILL_PERCENT)
      // Still glass: the panel must show the scene behind it.
      expect(percent).toBeLessThan(100)
    }
  })

  it('derives the panel edge, shadow and padding from existing tokens', () => {
    const root = modeDeclarations(':root')

    expect(root.get('--auth-glass-border')).toBe('var(--hairline)')
    // Visual QA P2-4: 0.0.7 shipped a 60px blur behind a −32px trim (≈28px of
    // reach) at 24 %, which read as no shadow at all on the deep-space backdrop.
    // The trim is shallower and the ink a third of the foreground now; the dark
    // flavors override the geometry (see the next case).
    expect(root.get('--auth-glass-shadow')).toBe(
      '0 18px 56px -16px color-mix(in oklab, var(--foreground) 34%, transparent)'
    )
    expect(root.get('--auth-glass-pad')).toBe('1.25rem')
    expect(root.get('--auth-glass-pad-lg')).toBe('2rem')
    // Same value as Tailwind's `backdrop-blur-xl`, so the token never drifts
    // from the class the design lists and can still be switched off below.
    expect(root.get('--auth-glass-blur')).toBe('24px')
  })

  it('keeps the dark panel shadow a wider, shallower drop, not a harder ink', () => {
    const light = shadowGeometry(
      modeDeclarations(':root').get('--auth-glass-shadow')
    )
    const dark = shadowGeometry(
      modeDeclarations('.dark').get('--auth-glass-shadow')
    )

    // One themed ink, two drops: `--foreground` is dark ink in the light flavors
    // and a pale glow in the dark ones, so the dark depth comes from reach.
    expect(dark.inkPercent).toBe(light.inkPercent)
    for (const geometry of [light, dark]) {
      expect(geometry.inkPercent).toBeGreaterThanOrEqual(32)
      expect(geometry.inkPercent).toBeLessThanOrEqual(36)
      // A blur the negative spread cancels out is not a shadow: keep some reach.
      expect(geometry.reachPx).toBeGreaterThanOrEqual(30)
    }
    expect(dark.blurPx).toBeGreaterThan(60)
    expect(dark.blurPx).toBeGreaterThan(light.blurPx)
    expect(Math.abs(dark.spreadPx)).toBeLessThan(Math.abs(light.spreadPx))
    expect(dark.reachPx).toBeGreaterThan(light.reachPx)
  })

  it('turns the panel solid and drops the blur under prefers-contrast: more', () => {
    const highContrast =
      ambientCss.match(
        /@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}/
      )?.[1] ?? ''

    // Both mode selectors are listed so the override outranks `html:not(.dark)`
    // (same specificity, later in the sheet) as well as the `.dark` block.
    expect(highContrast).toContain(':root')
    expect(highContrast).toContain('html:not(.dark)')
    expect(fillPercent(highContrast)).toBe(96)
    expect(highContrast).toContain('--auth-glass-blur: 0px')
  })

  it('adds no backdrop selector for the panel', () => {
    // The glass is a content surface: the `.pl-*` backdrop selectors stay owned
    // by the backdrop layers that `shared-backdrop.test.ts` pins.
    for (const block of ambientBlocks) {
      if (!block.declarations.has('--auth-glass-fill')) continue
      for (const selector of block.selectors) {
        expect(selector).not.toContain('.pl-')
      }
    }
  })
})
