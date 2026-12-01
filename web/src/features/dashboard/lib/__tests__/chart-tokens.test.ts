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
 * Token-derived strokes for the dashboard charts (U07 / ac-5).
 *
 * The hover/selected outlines used to be opaque black. They are now the card
 * face at 60%, which means the helper has to turn a token value into a colour a
 * canvas can paint — or fall back to the documented `:root` value when there is
 * no document to measure (the jsdom case these tests run in).
 */
import { describe, expect, test } from 'vitest'

import { resolveChartSurfaceStroke, withAlpha } from '../chart-tokens'

describe('withAlpha', () => {
  test('turns a six-digit hex into an rgba string with the requested alpha', () => {
    expect(withAlpha('#3366cc', 0.4)).toBe('rgba(51, 102, 204, 0.40)')
  })

  test('expands a three-digit hex before applying the alpha', () => {
    expect(withAlpha('#abc', 0.5)).toBe('rgba(170, 187, 204, 0.50)')
  })

  test('re-paints rgb() and rgba() values instead of bailing out', () => {
    expect(withAlpha('rgb(1, 2, 3)', 0.25)).toBe('rgba(1, 2, 3, 0.25)')
    expect(withAlpha('rgba(4, 5, 6, 0.9)', 0.75)).toBe('rgba(4, 5, 6, 0.75)')
  })

  test('reports colours a canvas cannot decompose as undefined', () => {
    expect(withAlpha('', 0.5)).toBeUndefined()
    expect(withAlpha('oklch(0.72 0.18 250)', 0.5)).toBeUndefined()
    expect(withAlpha('color-mix(in oklab, #fff 60%, transparent)', 0.5)).toBe(
      undefined
    )
  })
})

describe('resolveChartSurfaceStroke', () => {
  test('falls back to the documented :root card face when no token is resolvable', () => {
    // jsdom does not load the theme stylesheets, so `--card-face` is empty.
    expect(resolveChartSurfaceStroke()).toBe('rgba(255, 255, 255, 0.60)')
  })

  test('never paints an opaque or black outline', () => {
    const stroke = resolveChartSurfaceStroke()

    expect(stroke).toMatch(/^rgba\(/)
    expect(stroke).not.toContain('black')
    expect(stroke).not.toContain('#000')
    const alpha = Number(stroke.slice(stroke.lastIndexOf(',') + 1, -1))
    expect(alpha).toBeGreaterThan(0)
    expect(alpha).toBeLessThan(1)
  })

  test('honours a custom alpha', () => {
    expect(resolveChartSurfaceStroke(0.3)).toBe('rgba(255, 255, 255, 0.30)')
  })
})
