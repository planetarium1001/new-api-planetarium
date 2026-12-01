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
 * Canvas palette of the deep-space scene.
 *
 * The scene never hard-codes a colour: `styles/ambient.css` maps the `--pl-*`
 * palette onto the Planetarium surface tokens, and this module resolves those
 * custom properties into the `r,g,b` triples the painter composes with. All ten
 * flavours — and any future one — therefore paint their own ink without a single
 * per-flavor branch.
 *
 * Two slots are derived rather than declared:
 * - `void` is the *event horizon*: the background token darkened to ~16 %. On a
 *   dark flavor that is near black, on cream paper it is a warm charcoal disk —
 *   in both cases it reads as a hole rather than as a plastic circle.
 * - `light` mirrors the ambient engine's flag so the painter can composite with
 *   `multiply` on paper flavors instead of washing the page out with `screen`.
 *
 * The fallbacks below are only used before the stylesheet has been applied (first
 * outline frame, unit tests without CSS); they mirror the night flavor, exactly
 * like `lib/sky-palette.ts` does for the ambient layers.
 */
import {
  colorToRgb,
  type SkyRgb,
  type SkyTokenReader,
} from '../lib/sky-palette'

/** Resolved colours of the deep-space scene, as `r,g,b` triples. */
export interface DeepSpacePalette {
  /** Primary star tint. */
  star: SkyRgb
  /** Alternate star tint (a minority of stars and the cool nebula blobs). */
  starAlt: SkyRgb
  /** Primary ink: photon ring, inner disk, hot blur. */
  primary: SkyRgb
  /** Cool ink (`--chart-2`): outer disk bands and one nebula blob. */
  cool: SkyRgb
  /** Warm ink (`--chart-3`): the third nebula blob and the outer disk. */
  warm: SkyRgb
  /** Event-horizon shadow: the background token, darkened. */
  void: SkyRgb
  /** Light flavors composite with `multiply` instead of `screen`. */
  light: boolean
}

/** Custom properties the scene reads. Keep in sync with `styles/ambient.css`. */
export const DEEP_SPACE_TOKENS = {
  star: '--pl-star',
  starAlt: '--pl-star-alt',
  primary: '--pl-ink-1',
  cool: '--pl-ink-2',
  warm: '--pl-ink-3',
  background: '--background',
} as const

/** How much of the background survives in the event-horizon shadow. */
const VOID_DARKEN_FACTOR = 0.16

/** Last-resort palette: the night flavor, used only when no token resolves. */
export const DEEP_SPACE_FALLBACK: DeepSpacePalette = {
  star: '244,167,199',
  starAlt: '185,167,255',
  primary: '244,167,199',
  cool: '143,199,255',
  warm: '185,167,255',
  void: '4,5,9',
  light: false,
}

/** Normalise a token colour to `r,g,b`; swappable for tests. */
export type DeepSpaceColorResolver = (raw: string, fallback: SkyRgb) => SkyRgb

/** Parse an `r,g,b` triple back into numbers; `null` when it is not one. */
export function parseRgbTriple(
  triple: SkyRgb
): [number, number, number] | null {
  const channels = triple.split(',').map((part) => Number.parseFloat(part))
  if (
    channels.length !== 3 ||
    channels.some((value) => !Number.isFinite(value))
  ) {
    return null
  }
  return [
    Math.round(channels[0]),
    Math.round(channels[1]),
    Math.round(channels[2]),
  ]
}

/** Multiply an `r,g,b` triple towards black and round it back to integers. */
function scaleRgb(
  channels: readonly [number, number, number],
  factor: number
): SkyRgb {
  return channels.map((channel) => Math.round(channel * factor)).join(',')
}

/**
 * Darken an `r,g,b` triple towards black.
 *
 * Used for the event horizon only: the shadow must stay darker than every theme
 * surface in light *and* dark flavors, so it cannot be a theme token directly.
 */
export function darkenRgb(
  triple: SkyRgb,
  factor: number = VOID_DARKEN_FACTOR
): SkyRgb {
  const channels = parseRgbTriple(triple)
  if (!channels) return DEEP_SPACE_FALLBACK.void
  return scaleRgb(channels, factor)
}

/**
 * Ceiling of the horizon ink's relative luminance (PRD ac-8: below 2 %).
 *
 * The shadow has to read as a hole on cream paper *and* on a near-black canvas,
 * so it cannot be a theme token: it is the background darkened. 16 % of a cream
 * page is already below 2 %, but 16 % of the pure-white default background lands
 * at ~0.022, so {@link horizonInk} clamps against this ceiling and the contract
 * holds on every flavour instead of only on the darker ones.
 */
export const HORIZON_MAX_LUMINANCE = 0.02

/** Linearise one sRGB channel for the WCAG relative-luminance formula. */
function linearizeChannel(channel: number): number {
  const unit = channel / 255
  return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4
}

/**
 * Relative luminance (WCAG 2.x) of an `r,g,b` triple, in `[0, 1]`.
 *
 * A malformed triple reports `1` (white): callers treat "cannot read the ink" as
 * "assume the brightest value", never as "dark enough".
 */
export function relativeLuminance(triple: SkyRgb): number {
  const channels = parseRgbTriple(triple)
  if (!channels) return 1
  const [red, green, blue] = channels.map(linearizeChannel)
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/**
 * Event-horizon ink for a background triple (design §3 + PRD ac-8).
 *
 * Starts at the design share ({@link VOID_DARKEN_FACTOR}) and steps the share down
 * by 1 % only while the result is brighter than {@link HORIZON_MAX_LUMINANCE}: a
 * dark flavour keeps exactly the 0.0.6 ink, and a paper flavour lands on the
 * darkest shade still under the ceiling — never pure black, which would leave the
 * limb glow as the only thing separating the horizon from the page.
 */
export function horizonInk(triple: SkyRgb): SkyRgb {
  const channels = parseRgbTriple(triple)
  if (!channels) return DEEP_SPACE_FALLBACK.void
  let factor = VOID_DARKEN_FACTOR
  let ink = scaleRgb(channels, factor)
  while (factor > 0.02 && relativeLuminance(ink) >= HORIZON_MAX_LUMINANCE) {
    factor -= 0.01
    ink = scaleRgb(channels, factor)
  }
  return ink
}

/** Compose an `r,g,b` triple and an alpha into a canvas colour string. */
export function rgbaFromRgb(triple: SkyRgb, alpha: number): string {
  const clamped = Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 0
  return `rgba(${triple}, ${clamped.toFixed(3)})`
}

/** Read a palette from a token reader (computed style, in practice). */
export function readDeepSpacePalette(
  readToken: SkyTokenReader,
  light: boolean,
  resolve: DeepSpaceColorResolver = colorToRgb
): DeepSpacePalette {
  const background = readToken(DEEP_SPACE_TOKENS.background).trim()
  return {
    star: resolve(readToken(DEEP_SPACE_TOKENS.star), DEEP_SPACE_FALLBACK.star),
    starAlt: resolve(
      readToken(DEEP_SPACE_TOKENS.starAlt),
      DEEP_SPACE_FALLBACK.starAlt
    ),
    primary: resolve(
      readToken(DEEP_SPACE_TOKENS.primary),
      DEEP_SPACE_FALLBACK.primary
    ),
    cool: resolve(readToken(DEEP_SPACE_TOKENS.cool), DEEP_SPACE_FALLBACK.cool),
    warm: resolve(readToken(DEEP_SPACE_TOKENS.warm), DEEP_SPACE_FALLBACK.warm),
    // The horizon is the *live* background darkened; with no background token
    // (stylesheet not applied yet) the already-dark fallback is used as-is,
    // otherwise darkening it twice would crush it to pure black.
    void: background
      ? horizonInk(resolve(background, DEEP_SPACE_FALLBACK.void))
      : DEEP_SPACE_FALLBACK.void,
    light,
  }
}

/**
 * Read the palette of the live document.
 *
 * The flavor tokens live on `<html>` (`html[data-theme-flavor='…']`), so the
 * document element is the measured node; the light flag mirrors the `.dark`
 * class the theme provider keeps in sync — the same source the ambient engine
 * reads, so both backdrops always change flavor on the same mutation.
 */
export function readDeepSpacePaletteFromDocument(
  root: HTMLElement | null = typeof document === 'undefined'
    ? null
    : document.documentElement
): DeepSpacePalette {
  if (!root) return DEEP_SPACE_FALLBACK
  const styles = getComputedStyle(root)
  const light = !root.classList.contains('dark')
  return readDeepSpacePalette(
    (property: string) => styles.getPropertyValue(property).trim(),
    light
  )
}
