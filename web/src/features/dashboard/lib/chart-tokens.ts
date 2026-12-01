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
 * Theme-token colours the dashboard charts need but the flavor palette does not
 * carry: the translucent "cut-out" ring drawn around a hovered/selected mark.
 *
 * Chart libraries paint into a canvas, so a spec can only hold a colour string
 * they can parse — `var(--card-face)` and `color-mix()` are not paintable. The
 * token is therefore read from the document element (which carries both the
 * light/dark class and the flavor attributes) and turned into `rgba()` here,
 * which is the same value `color-mix(in oklab, var(--card-face) 60%,
 * transparent)` resolves to in CSS.
 */

/** Ring opacity: enough to separate two stacked marks, no hard edge. */
export const CHART_SURFACE_STROKE_ALPHA = 0.6

/**
 * Card face of the `:root` fallback, mirroring `--card-face` in `theme.css`.
 * Only used when there is no document to measure (SSR, unit tests).
 */
const CARD_FACE_FALLBACK = '#ffffff'

/** Token read from the document element; empty when there is no document. */
function readThemeToken(token: string): string {
  if (typeof document === 'undefined') return ''
  return getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim()
}

interface RgbChannels {
  red: number
  green: number
  blue: number
}

/** `#rgb`, `#rrggbb`, `rgb()` and `rgba()` — the shapes tokens resolve to. */
function parseRgbChannels(color: string): RgbChannels | undefined {
  const value = color.trim()
  if (!value) return undefined

  if (value.startsWith('#')) {
    const hex = value.slice(1)
    if (hex.length === 3) {
      const [red, green, blue] = [...hex]
      return {
        red: Number.parseInt(`${red}${red}`, 16),
        green: Number.parseInt(`${green}${green}`, 16),
        blue: Number.parseInt(`${blue}${blue}`, 16),
      }
    }
    if (hex.length === 6 && /^[0-9a-f]{6}$/i.test(hex)) {
      const parsed = Number.parseInt(hex, 16)
      return {
        red: (parsed >> 16) & 255,
        green: (parsed >> 8) & 255,
        blue: parsed & 255,
      }
    }
    return undefined
  }

  const functional = value.match(/^rgba?\(([^)]+)\)$/i)
  if (!functional) return undefined
  const channels = functional[1].split(/[\s,/]+/).filter(Boolean)
  if (channels.length < 3) return undefined
  const parsed = channels.slice(0, 3).map((channel) => Number(channel))
  if (parsed.some((channel) => !Number.isFinite(channel))) return undefined
  return { red: parsed[0], green: parsed[1], blue: parsed[2] }
}

/**
 * Re-paint an opaque or translucent colour with a fixed alpha.
 *
 * Returns `undefined` for colours a canvas cannot decompose (unresolved
 * `oklch()`/`color-mix()` strings), so callers can fall back explicitly.
 */
export function withAlpha(color: string, alpha: number): string | undefined {
  const channels = parseRgbChannels(color)
  if (!channels) return undefined
  const { red, green, blue } = channels
  return `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(2)})`
}

/**
 * Stroke colour of a hovered/selected chart mark.
 *
 * A translucent card face reads as a gap carved out of the mark in every
 * flavor, light or dark, which is what the pie/bar hover states want. It
 * replaces the hard-coded black stroke the specs used to carry.
 */
export function resolveChartSurfaceStroke(
  alpha = CHART_SURFACE_STROKE_ALPHA
): string {
  const cardFace = readThemeToken('--card-face') || CARD_FACE_FALLBACK
  return (
    withAlpha(cardFace, alpha) ??
    withAlpha(CARD_FACE_FALLBACK, alpha) ??
    `rgba(255, 255, 255, ${alpha})`
  )
}
