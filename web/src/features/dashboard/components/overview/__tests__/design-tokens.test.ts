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
 * The static half of the dashboard visual/a11y fixes (fidelity-audit P0-1 and
 * a11y-audit P1-5/P1-6): jsdom cannot cascade `html[data-theme-flavor]` blocks
 * or compute `color-mix()`, so the stylesheet contracts are parsed instead of
 * rendered.
 *
 * - `--radius-card` is one fixed 14px value shared by the twelve flavors, and it
 *   must not be derived from `--radius` (a flavor or the radius preference may
 *   scale that one, which is what doubled the card corners to 28.8px).
 * - Every flavor declares the four status inks and they are mapped into
 *   Tailwind (`text-success-ink`, …) for the badge variants.
 * - No dashboard caption uses an alpha-diluted muted colour: `/60` on an 11px
 *   label measured 2.3–3.6:1 even though the solid token clears AA everywhere.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC_DIR = path.resolve(process.cwd(), 'src')
const STYLES_DIR = path.join(SRC_DIR, 'styles')
const DASHBOARD_DIR = path.join(SRC_DIR, 'features/dashboard')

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

const INK_TOKENS = [
  '--success-ink',
  '--warning-ink',
  '--info-ink',
  '--destructive-ink',
] as const

function readStyle(file: string): string {
  return readFileSync(path.join(STYLES_DIR, file), 'utf8')
}

function stripComments(css: string): string {
  return css.replaceAll(/\/\*[\s\S]*?\*\//g, '')
}

interface CssBlock {
  selectors: string[]
  declarations: Map<string, string>
}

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

/** The flavor a selector targets, e.g. `html[data-theme-flavor='latte']`. */
function flavorOf(selector: string): string | null {
  const match = selector.match(/data-theme-flavor='([a-z-]+)'/)
  return match?.[1] ?? null
}

/** Merge every block that targets a flavor, later declarations winning. */
function flavorDeclarations(
  blocks: CssBlock[],
  flavor: string
): Map<string, string> {
  const merged = new Map<string, string>()
  for (const block of blocks) {
    const targetsFlavor = block.selectors.some(
      (selector) => flavorOf(selector) === flavor
    )
    if (!targetsFlavor) continue
    for (const [property, value] of block.declarations) {
      merged.set(property, value)
    }
  }
  return merged
}

function listFiles(directory: string): string[] {
  const entries = readdirSync(directory, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...listFiles(full))
      continue
    }
    files.push(full)
  }
  return files
}

const themeCss = stripComments(readStyle('theme.css'))
const presetsCss = stripComments(readStyle('theme-presets.css'))
const presetsBlocks = parseBlocks(presetsCss)

describe('flavor coverage', () => {
  it('lists exactly the flavors the stylesheet declares', () => {
    // Drift guard: `FLAVORS` is a hand-written fixture, so a flavor added to
    // `theme-presets.css` without a line here would silently skip every
    // per-flavor contract below — the Terracotta pair did exactly that (ac-7).
    const declared = new Set(
      presetsBlocks.flatMap((block) =>
        block.selectors
          .map((selector) => flavorOf(selector))
          .filter((flavor): flavor is string => flavor !== null)
      )
    )
    const listed = new Set<string>(FLAVORS)

    const missing = [...declared].filter((flavor) => !listed.has(flavor)).sort()
    const extra = [...listed].filter((flavor) => !declared.has(flavor)).sort()

    expect(
      { missing, extra },
      `FLAVORS drifted from theme-presets.css — missing from FLAVORS: [${missing.join(', ')}]; not declared in theme-presets.css: [${extra.join(', ')}]`
    ).toEqual({ missing: [], extra: [] })
  })
})

describe('card radius token', () => {
  it('routes --radius-card through a flavor-scoped --card-radius', () => {
    // `@theme inline` bakes the utility; the indirection keeps `rounded-card`
    // overridable by one flavor family without touching call sites.
    expect(themeCss).toContain('--radius-card: var(--card-radius);')
    expect(themeCss).toContain('--card-radius: 0.875rem;')
    expect(themeCss).toContain('--card-radius: 1.25rem;')
    // Derived from `--radius`, the value would scale with the flavor's radius
    // and with `data-theme-radius`, which is exactly the 28.8px regression.
    expect(themeCss).not.toMatch(/--radius-card:\s*calc\(/)
  })

  it('uses rounded-card on every dashboard card face', () => {
    // Every workbench card draws its face in one of these modules, so a new
    // card that re-declares its own radius fails here instead of drifting.
    const cardFaces = [
      'components/ui/stat-tile.tsx',
      'components/overview/overview-panel.tsx',
      'components/ui/panel-wrapper.tsx',
      'components/overview/welcome-account-card.tsx',
      'components/overview/api-base-url-bar.tsx',
    ]
    for (const file of cardFaces) {
      const source = readFileSync(path.join(DASHBOARD_DIR, file), 'utf8')
      expect(source, file).toContain('rounded-card')
    }
  })
})

describe('status ink tokens', () => {
  it('maps the four inks into Tailwind colours', () => {
    for (const token of INK_TOKENS) {
      const name = token.replace('--', '')
      expect(themeCss, name).toContain(`--color-${name}: var(${token});`)
    }
  })

  it('declares every ink on :root and .dark', () => {
    for (const token of INK_TOKENS) {
      expect(themeCss).toMatch(new RegExp(`:root[^{]*\\{[^}]*${token}:`, 'g'))
      expect(themeCss).toMatch(new RegExp(`\\.dark\\s*\\{[^}]*${token}:`, 'g'))
    }
  })

  it.each(FLAVORS)('%s tunes all four status inks', (flavor) => {
    const declarations = flavorDeclarations(presetsBlocks, flavor)
    for (const token of INK_TOKENS) {
      const value = declarations.get(token)
      expect(value, `${flavor} ${token}`).toBeTruthy()
      // Opaque role colour or an opaque mix of two opaque colours.
      expect(value ?? '', `${flavor} ${token}`).not.toContain('transparent')
    }
  })
})

describe('dashboard contrast hygiene', () => {
  it('keeps every dashboard caption on the solid muted token', () => {
    const violations: string[] = []
    for (const file of listFiles(path.join(DASHBOARD_DIR, 'components'))) {
      if (!file.endsWith('.tsx')) continue
      const source = readFileSync(file, 'utf8')
      if (/text-muted-foreground\/\d/.test(source)) {
        violations.push(path.relative(SRC_DIR, file))
      }
    }
    expect(violations).toEqual([])
  })
})

describe('chart corner radius tokens', () => {
  it('routes the pricing throughput bars through the chart radius fallback', () => {
    // The last chart that still passed a raw resolved token into `cornerRadius`
    // (and omitted the attribute entirely while it was unmeasured): that paints
    // one frame of square bars and then jumps, which is the ac-11 first-frame
    // defect. It has to use the same helper as the dashboard charts.
    const source = readFileSync(
      path.join(
        SRC_DIR,
        'features/pricing/components/model-details-charts.tsx'
      ),
      'utf8'
    )

    expect(source).toContain('chartBarCornerRadiusPx(')
    expect(source).not.toMatch(/barRadius\s*==\s*null/)
    expect(source).not.toContain('cornerRadius: barRadius }')
  })

  it('never derives a chart radius from --card-radius', () => {
    // The Terracotta family sets `--card-radius` to 20px. A chart bar or pie
    // sector rounded with that value reads as a capsule / blob (the 0.0.7
    // trend-chart defect was already visible at 12.8px), so the chart radii go
    // through `chartBarCornerRadiusPx` / `chartPieCornerRadiusPx`, which halve
    // and clamp `--radius-md` instead.
    const chartSources = [
      'lib/theme-radius.ts',
      'features/dashboard/lib/chart-marks.ts',
      'features/dashboard/lib/charts.ts',
      'features/dashboard/components/overview/lib/overview-chart.ts',
      'features/dashboard/components/overview/trend-chart.tsx',
    ]

    for (const file of chartSources) {
      const source = readFileSync(path.join(SRC_DIR, file), 'utf8')
      expect(source, file).not.toContain('card-radius')
    }
  })
})
