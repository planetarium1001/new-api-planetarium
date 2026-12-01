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
 * Canvas palette of the ambient engine.
 *
 * The engine never hard-codes a colour: `ambient.css` maps `--pl-star`,
 * `--pl-star-alt` and `--pl-ink-1…3` onto the application surface tokens
 * (`--star-tint`, `--primary`, `--chart-2`, `--chart-3`, …), and this module
 * resolves those custom properties to the `r,g,b` triple the particle layers
 * paint with. Because tokens are authored in `oklch()` / `color-mix()`, the raw
 * value is normalised through a 2d context first (a canvas `fillStyle` round
 * trip yields `#rrggbb` or `rgb(…)`), so every flavour renders with its own ink.
 *
 * The fallbacks below are only used before the stylesheet has been applied
 * (first outline frame, unit tests without CSS); they mirror the night flavor so
 * a missing token never paints pure black or an unstyled magenta.
 */
/** `r,g,b` triple the layers interpolate into `rgba()` strings. */
export type SkyRgb = string

export interface SkyPalette {
  /** Primary star tint. */
  star: SkyRgb
  /** Alternate star tint (a minority of stars and specks). */
  starAlt: SkyRgb
  /** Hairline ink of the constellation links and nodes. */
  constellation: SkyRgb
  /**
   * Opacity of the star-dust canvas in this flavor (light flavors dim it to
   * 0.52). The constellation layer compensates so line art keeps its weight
   * instead of fading with the particles.
   */
  dustOpacity: number
  /** Ink bloom colours, indexed by `AmbientGlow.color` / mote colour. */
  ink: readonly [SkyRgb, SkyRgb, SkyRgb]
  /** Light flavors dim the ink layer and composite it with `multiply`. */
  light: boolean
}

/** Resolved value of a single token; exposed for tests and diagnostics. */
export type SkyTokenReader = (property: string) => string

/** Normalise a token colour to `r,g,b`; swappable for tests. */
export type SkyColorResolver = (raw: string, fallback: SkyRgb) => SkyRgb

/** Produces the palette for the active flavor; read once per theme change. */
export type SkyPaletteSource = () => SkyPalette

/** Custom properties the engine reads. Keep in sync with `src/styles/ambient.css`. */
export const SKY_PALETTE_TOKENS = {
  star: '--pl-star',
  starAlt: '--pl-star-alt',
  constellation: '--pl-const-color',
  dustOpacity: '--pl-dust-opacity',
  ink: ['--pl-ink-1', '--pl-ink-2', '--pl-ink-3'],
} as const

/** Last-resort palette: night flavor inks, used only when no token resolves. */
export const SKY_PALETTE_FALLBACK: SkyPalette = {
  star: '244,167,199',
  starAlt: '185,167,255',
  constellation: '177,156,182',
  dustOpacity: 1,
  ink: ['244,167,199', '143,199,255', '185,167,255'],
  light: false,
}

function parseHexColor(value: string): SkyRgb | null {
  if (!/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(value)) return null
  return [
    Number.parseInt(value.slice(1, 3), 16),
    Number.parseInt(value.slice(3, 5), 16),
    Number.parseInt(value.slice(5, 7), 16),
  ].join(',')
}

/**
 * Parse only `rgb()` / `rgba()`.
 *
 * A modern browser may normalise a `color-mix()` token to `oklab(…)` (Chrome
 * does for `color-mix(in oklab, …)`), whose first three numbers are lightness
 * and chroma axes — not device RGB channels. Treating them as channels painted
 * the constellations almost black, so that value must be resolved by painting
 * instead (see {@link sampleProbeColor}).
 */
function parseRgbColor(value: string): SkyRgb | null {
  if (!/^rgba?\(/i.test(value)) return null
  const channels = value.match(/\d+(?:\.\d+)?/g)
  if (!channels || channels.length < 3) return null
  return channels
    .slice(0, 3)
    .map((channel: string) => Math.round(Number(channel)))
    .join(',')
}

/**
 * Resolve whatever colour the context ended up holding by painting one pixel.
 *
 * The token may be authored in any CSS colour space; `fillStyle` already paints
 * it, so `getImageData` yields the final sRGB value instead of the raw
 * `oklab()`/`color()` string. Tests pass a stub context without pixel access
 * and keep using the parsed value.
 */
function sampleProbeColor(
  probe: CanvasRenderingContext2D,
  fallback: SkyRgb
): SkyRgb {
  const canvas = probe.canvas
  if (
    !canvas ||
    typeof probe.getImageData !== 'function' ||
    typeof probe.fillRect !== 'function' ||
    typeof probe.clearRect !== 'function'
  ) {
    return fallback
  }
  try {
    probe.clearRect(0, 0, 1, 1)
    probe.fillRect(0, 0, 1, 1)
    const pixel = probe.getImageData(0, 0, 1, 1).data
    if (!pixel || pixel[3] === 0) return fallback
    return `${pixel[0]},${pixel[1]},${pixel[2]}`
  } catch {
    return fallback
  }
}

/**
 * Convert a theme colour token to `r,g,b`.
 *
 * `fillStyle` is assigned twice: the first assignment resets the context so a
 * value the browser cannot parse keeps the neutral seed instead of the previous
 * token's colour. Tokens authored with `color-mix()` and relative colour spaces
 * are resolved by the context, so the result is always paintable.
 */
export function colorToRgb(
  raw: string,
  fallback: SkyRgb,
  probe: CanvasRenderingContext2D | null = createColorProbe()
): SkyRgb {
  if (!raw) return fallback
  if (!probe) return parseHexColor(raw) ?? parseRgbColor(raw) ?? fallback
  try {
    probe.fillStyle = '#000'
    probe.fillStyle = raw
    const resolved = String(probe.fillStyle)
    const parsed = parseHexColor(resolved) ?? parseRgbColor(resolved)
    if (parsed) return parsed
    // `resolved` is a modern colour syntax (oklab/oklch/color/…): sample the
    // pixel the context would paint rather than misreading its components.
    return sampleProbeColor(probe, fallback)
  } catch {
    return fallback
  }
}

function createColorProbe(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  return document.createElement('canvas').getContext('2d')
}

/** Parse the canvas opacity token; the stylesheet always defines it. */
function readDustOpacity(raw: string): number {
  const value = Number.parseFloat(raw)
  if (!Number.isFinite(value)) return SKY_PALETTE_FALLBACK.dustOpacity
  return Math.min(1, Math.max(0.2, value))
}

/**
 * Read a palette from a token reader (computed style, in practice).
 *
 * `resolve` defaults to {@link colorToRgb}; tests inject an identity resolver to
 * assert which token feeds which layer without a canvas implementation.
 */
export function readSkyPalette(
  readToken: SkyTokenReader,
  light: boolean,
  resolve: SkyColorResolver = colorToRgb
): SkyPalette {
  const [ink1Token, ink2Token, ink3Token] = SKY_PALETTE_TOKENS.ink
  return {
    star: resolve(
      readToken(SKY_PALETTE_TOKENS.star),
      SKY_PALETTE_FALLBACK.star
    ),
    starAlt: resolve(
      readToken(SKY_PALETTE_TOKENS.starAlt),
      SKY_PALETTE_FALLBACK.starAlt
    ),
    constellation: resolve(
      readToken(SKY_PALETTE_TOKENS.constellation),
      SKY_PALETTE_FALLBACK.constellation
    ),
    dustOpacity: readDustOpacity(readToken(SKY_PALETTE_TOKENS.dustOpacity)),
    ink: [
      resolve(readToken(ink1Token), SKY_PALETTE_FALLBACK.ink[0]),
      resolve(readToken(ink2Token), SKY_PALETTE_FALLBACK.ink[1]),
      resolve(readToken(ink3Token), SKY_PALETTE_FALLBACK.ink[2]),
    ],
    light,
  }
}

/**
 * Read the palette of the live document.
 *
 * The flavor tokens live on `<html>` (`html[data-theme-flavor='…']`), so the
 * document element is the measured node; the light flag mirrors the `.dark`
 * class the theme provider keeps in sync.
 */
export function readSkyPaletteFromDocument(
  root: HTMLElement | null = typeof document === 'undefined'
    ? null
    : document.documentElement
): SkyPalette {
  if (!root) return SKY_PALETTE_FALLBACK
  const styles = getComputedStyle(root)
  const light = !root.classList.contains('dark')
  const probe = createColorProbe()
  return readSkyPalette(
    (property: string) => styles.getPropertyValue(property).trim(),
    light,
    (raw: string, fallback: SkyRgb) => colorToRgb(raw, fallback, probe)
  )
}
