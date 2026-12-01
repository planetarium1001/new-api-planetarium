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
 * PRD ac-2: switching the theme flavor must re-read the tokens instead of
 * painting hard-coded canvas colours.
 *
 * The suite covers the three links of that chain: token → palette mapping, the
 * renderer re-reading the source on `refreshPalette()`, and the engine reacting
 * to `html.class` / `body[data-theme-*]` mutations (including repainting the
 * resting frame while the loop is paused).
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  DEEP_SPACE_FALLBACK,
  DEEP_SPACE_TOKENS,
  HORIZON_MAX_LUMINANCE,
  darkenRgb,
  horizonInk,
  readDeepSpacePalette,
  relativeLuminance,
  rgbaFromRgb,
} from '../deep-space/deep-space-palette'
import { AmbientMotion } from '../lib/ambient-motion'
import { MotionCoordinator } from '../lib/motion-coordinator'
import { SkyDustLayer } from '../lib/sky-dust-layer'
import { SkyInkLayer } from '../lib/sky-ink-layer'
import {
  colorToRgb,
  readSkyPalette,
  SKY_PALETTE_FALLBACK,
  type SkyPalette,
} from '../lib/sky-palette'
import { SkyRenderer } from '../lib/sky-renderer'
import { installCanvasStubHooks } from './test-support'

installCanvasStubHooks()

const PALETTE_A: SkyPalette = {
  star: '10,20,30',
  starAlt: '40,50,60',
  constellation: '45,55,65',
  dustOpacity: 1,
  ink: ['70,80,90', '100,110,120', '130,140,150'],
  light: false,
}

const PALETTE_B: SkyPalette = {
  star: '1,2,3',
  starAlt: '4,5,6',
  constellation: '46,47,48',
  dustOpacity: 0.52,
  ink: ['7,8,9', '10,11,12', '13,14,15'],
  light: true,
}

const engines: AmbientMotion[] = []

afterEach(() => {
  for (const engine of engines.splice(0)) engine.destroy()
  document.documentElement.className = ''
  document.body.removeAttribute('data-theme-family')
  document.body.removeAttribute('data-theme-flavor')
})

function readSource(file: string): string {
  // Resolve from the web package root: jsdom rewrites `import.meta.url` to the
  // page URL, so node's own resolution is used instead.
  return readFileSync(
    path.resolve(process.cwd(), 'src/components/ambient/lib', file),
    'utf8'
  )
}

function readDeepSpaceSource(file: string): string {
  return readFileSync(
    path.resolve(process.cwd(), 'src/components/ambient/deep-space', file),
    'utf8'
  )
}

function readStyleSheet(file: string): string {
  return readFileSync(path.resolve(process.cwd(), 'src/styles', file), 'utf8')
}

/**
 * Background triples of every flavour the stylesheet declares in hex.
 *
 * `:root` and a few flavours use `oklch()`; the brightest of those is plain white,
 * which `event horizon ink` adds explicitly below, so this list plus that one
 * covers every background the scene can be composited over.
 */
function readFlavorBackgrounds(): string[] {
  const backgrounds = new Set<string>()
  for (const sheet of ['theme.css', 'theme-presets.css']) {
    const source = readStyleSheet(sheet)
    for (const match of source.matchAll(
      /--background:\s*#([0-9a-f]{6})\s*;/gi
    )) {
      const hex = match[1]
      backgrounds.add(
        [0, 2, 4]
          .map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16))
          .join(',')
      )
    }
  }
  return [...backgrounds]
}

function createFakeRenderer() {
  return {
    ready: true,
    init: vi.fn(),
    refreshPalette: vi.fn(),
    resize: vi.fn(),
    frame: vi.fn(),
    drawStatic: vi.fn(),
    burst: vi.fn(),
    destroy: vi.fn(),
    setDensity: vi.fn(),
  }
}

function mountEngine(renderer: ReturnType<typeof createFakeRenderer>) {
  const engine = new AmbientMotion({
    dustCanvas: document.createElement('canvas'),
    inkCanvas: document.createElement('canvas'),
    renderer,
    reducedMotion: true,
    coordinator: new MotionCoordinator(),
  })
  engines.push(engine)
  engine.init()
  return engine
}

describe('sky palette resolution', () => {
  it('maps each canvas slot onto its own surface token', () => {
    const tokens: Record<string, string> = {
      '--pl-star': 'star-token',
      '--pl-star-alt': 'star-alt-token',
      '--pl-const-color': 'constellation-token',
      '--pl-dust-opacity': '0.52',
      '--pl-ink-1': 'ink-1-token',
      '--pl-ink-2': 'ink-2-token',
      '--pl-ink-3': 'ink-3-token',
    }
    const palette = readSkyPalette(
      (property) => tokens[property] ?? '',
      true,
      (raw, fallback) => (raw ? raw : fallback)
    )

    expect(palette).toEqual({
      star: 'star-token',
      starAlt: 'star-alt-token',
      constellation: 'constellation-token',
      dustOpacity: 0.52,
      ink: ['ink-1-token', 'ink-2-token', 'ink-3-token'],
      light: true,
    })
  })

  it('falls back to the night inks when a token is missing', () => {
    const palette = readSkyPalette(
      () => '',
      false,
      (raw, fallback) => (raw ? raw : fallback)
    )

    expect(palette).toEqual(SKY_PALETTE_FALLBACK)
  })

  it('normalises a color-mix token through the canvas probe', () => {
    const probe = {
      fillStyle: '#000000',
    } as { fillStyle: string }
    // A browser paints the probe with the resolved colour; emulate the two
    // steps the code performs (neutral seed, then the theme value).
    const context = new Proxy(probe, {
      set(target, property: string, value: string) {
        if (property === 'fillStyle') {
          target.fillStyle = value === '#000' ? '#000000' : '#0a141e'
        }
        return true
      },
    }) as unknown as CanvasRenderingContext2D

    expect(
      colorToRgb(
        'color-mix(in oklab, var(--primary) 50%, transparent)',
        '9,9,9',
        context
      )
    ).toBe('10,20,30')
    expect(colorToRgb('', '9,9,9', context)).toBe('9,9,9')
  })

  it('samples the painted pixel when a color-mix token resolves to oklab', () => {
    let fillStyle = '#000000'
    const context = {
      canvas: document.createElement('canvas'),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      getImageData: vi.fn(() => ({
        data: new Uint8ClampedArray([244, 167, 199, 255]),
      })),
    } as unknown as CanvasRenderingContext2D
    Object.defineProperty(context, 'fillStyle', {
      configurable: true,
      get: () => fillStyle,
      set: (value: string) => {
        // Chrome normalises color-mix() to oklab(); its first three numbers are
        // lightness/chroma axes, not RGB channels.
        fillStyle =
          value === '#000' ? '#000000' : 'oklab(0.722489 0.0324 -0.0266)'
      },
    })

    expect(
      colorToRgb('color-mix(in oklab, #f4a7c7 34%, #8e97ad)', '9,9,9', context)
    ).toBe('244,167,199')
  })
})

describe('SkyRenderer palette refresh', () => {
  it('reads the palette on init and again after refreshPalette()', () => {
    const dustSpy = vi.spyOn(SkyDustLayer.prototype, 'setPalette')
    const inkSpy = vi.spyOn(SkyInkLayer.prototype, 'setPalette')
    let palette = PALETTE_A
    const renderer = new SkyRenderer(
      document.createElement('canvas'),
      document.createElement('canvas'),
      { palette: () => palette }
    )

    renderer.init(1440, 900)
    expect(dustSpy).toHaveBeenLastCalledWith(
      PALETTE_A.star,
      PALETTE_A.starAlt,
      PALETTE_A.constellation,
      PALETTE_A.dustOpacity
    )
    expect(inkSpy).toHaveBeenLastCalledWith(PALETTE_A.ink, false)

    palette = PALETTE_B
    renderer.refreshPalette()
    expect(dustSpy).toHaveBeenLastCalledWith(
      PALETTE_B.star,
      PALETTE_B.starAlt,
      PALETTE_B.constellation,
      PALETTE_B.dustOpacity
    )
    expect(inkSpy).toHaveBeenLastCalledWith(PALETTE_B.ink, true)
  })

  it('repaints the resting frame when the flavor changes while paused', async () => {
    const renderer = createFakeRenderer()
    mountEngine(renderer)

    document.body.setAttribute('data-theme-flavor', 'latte')

    await vi.waitFor(() => expect(renderer.refreshPalette).toHaveBeenCalled())
    expect(renderer.drawStatic).toHaveBeenCalled()
    expect(renderer.frame).not.toHaveBeenCalled()
  })

  it('re-reads the palette when only the html theme class changes', async () => {
    const renderer = createFakeRenderer()
    mountEngine(renderer)
    expect(renderer.refreshPalette).not.toHaveBeenCalled()

    document.documentElement.classList.add('dark')

    await vi.waitFor(() =>
      expect(renderer.refreshPalette).toHaveBeenCalledTimes(1)
    )
  })
})

describe('no hard-coded canvas colours', () => {
  const sourceFiles = [
    'sky-dust-layer.ts',
    'sky-ink-layer.ts',
    'sky-renderer.ts',
    'ambient-motion.ts',
    'sky-constellation-layer.ts',
  ]

  it.each(sourceFiles)('%s contains no literal palette colour', (file) => {
    const source = readSource(file)

    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(source).not.toMatch(/\b(hsl|oklch)\(/)
    expect(source).not.toMatch(/rgba?\(\s*\d/)
  })

  it('keeps the emergency fallbacks in the palette module only', () => {
    expect(readSource('sky-palette.ts')).toMatch(/SKY_PALETTE_FALLBACK/)
  })
})

describe('deep space palette resolution', () => {
  it('maps each scene slot onto its own surface token', () => {
    const tokens: Record<string, string> = {
      [DEEP_SPACE_TOKENS.star]: 'star-token',
      [DEEP_SPACE_TOKENS.starAlt]: 'star-alt-token',
      [DEEP_SPACE_TOKENS.primary]: 'primary-token',
      [DEEP_SPACE_TOKENS.cool]: 'cool-token',
      [DEEP_SPACE_TOKENS.warm]: 'warm-token',
      [DEEP_SPACE_TOKENS.background]: '20,30,40',
    }
    const palette = readDeepSpacePalette(
      (property) => tokens[property] ?? '',
      true,
      (raw, fallback) => (raw ? raw : fallback)
    )

    expect(palette.star).toBe('star-token')
    expect(palette.starAlt).toBe('star-alt-token')
    expect(palette.primary).toBe('primary-token')
    expect(palette.cool).toBe('cool-token')
    expect(palette.warm).toBe('warm-token')
    expect(palette.light).toBe(true)
    // The event horizon is the background darkened, never a fixed black: it has
    // to read as a hole on cream paper *and* on a near-black canvas.
    expect(palette.void).toBe(horizonInk('20,30,40'))
    expect(palette.void).toBe(darkenRgb('20,30,40'))
    expect(palette.void).not.toBe('20,30,40')
  })

  it('reads the dark flag from the same source as the ambient engine', () => {
    const palette = readDeepSpacePalette(
      () => '',
      false,
      (raw, fallback) => (raw ? raw : fallback)
    )

    expect(palette).toEqual(DEEP_SPACE_FALLBACK)
  })

  it('darkens a triple to a warm black and degrades on a malformed value', () => {
    expect(darkenRgb('248,243,234')).toBe('40,39,37')
    expect(darkenRgb('248,243,234', 0)).toBe('0,0,0')
    // A missing token must not produce `rgb(NaN, …)`, which would make the
    // browser drop the whole `fillStyle` assignment.
    expect(darkenRgb('not-a-triple')).toBe(DEEP_SPACE_FALLBACK.void)
  })

  it('keeps the horizon under 2 % relative luminance on every flavour', () => {
    const backgrounds = readFlavorBackgrounds()

    expect(backgrounds.length).toBeGreaterThanOrEqual(8)
    // The pure-white `:root` background is the brightest case in the product, so
    // the list plus white is exhaustive.
    for (const background of [...backgrounds, '255,255,255']) {
      const ink = horizonInk(background)

      expect(relativeLuminance(ink)).toBeLessThan(HORIZON_MAX_LUMINANCE)
      // ...and never pure black: the hole is a body, not a hole punched in the DOM.
      expect(ink).not.toBe('0,0,0')
    }
  })

  it('keeps the design share on dark flavours and only clamps a bright one', () => {
    // A near-black canvas already lands far under the ceiling, so the ink is
    // exactly the 0.0.6 value; a white canvas overshoots it at 0.16 and is stepped
    // down by one point of the share.
    expect(horizonInk('11,15,26')).toBe(darkenRgb('11,15,26'))
    expect(horizonInk('255,255,255')).toBe(darkenRgb('255,255,255', 0.15))
    expect(horizonInk('255,255,255')).not.toBe(darkenRgb('255,255,255'))
    // Cream paper keeps its warmth instead of collapsing to a neutral grey.
    expect(horizonInk('246,243,236')).toBe('37,36,35')
    expect(horizonInk('not-a-triple')).toBe(DEEP_SPACE_FALLBACK.void)
  })

  it('measures relative luminance on the WCAG scale', () => {
    expect(relativeLuminance('0,0,0')).toBe(0)
    expect(relativeLuminance('255,255,255')).toBeCloseTo(1)
    // A malformed ink reports white, i.e. "assume the brightest value".
    expect(relativeLuminance('not-a-triple')).toBe(1)
    expect(relativeLuminance('18,52,86')).toBeGreaterThan(0)
    expect(relativeLuminance('18,52,86')).toBeLessThan(
      relativeLuminance('54,88,122')
    )
  })

  it('composes an rgba ink string with a clamped alpha', () => {
    expect(rgbaFromRgb('10,20,30', 0.5)).toBe('rgba(10,20,30, 0.500)')
    expect(rgbaFromRgb('10,20,30', 2)).toBe('rgba(10,20,30, 1.000)')
    expect(rgbaFromRgb('10,20,30', Number.NaN)).toBe('rgba(10,20,30, 0.000)')
  })
})

describe('no hard-coded deep-space colours', () => {
  const deepSpaceFiles = [
    'deep-space-field.ts',
    'deep-space-loop.ts',
    'deep-space-painter.ts',
    'deep-space-scene.tsx',
    'use-deep-space.ts',
  ]

  it.each(deepSpaceFiles)('%s contains no literal palette colour', (file) => {
    const source = readDeepSpaceSource(file)

    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(source).not.toMatch(/\b(hsl|oklch)\(/)
    expect(source).not.toMatch(/rgba?\(\s*\d/)
  })

  it('keeps the emergency fallbacks in the palette module only', () => {
    const palette = readDeepSpaceSource('deep-space-palette.ts')

    expect(palette).toMatch(/DEEP_SPACE_FALLBACK/)
    // The fallback block is the only place allowed to spell out a colour triple.
    expect(
      palette.match(/'(\d{1,3},\d{1,3},\d{1,3})'/g)?.length
    ).toBeGreaterThan(0)
  })
})
