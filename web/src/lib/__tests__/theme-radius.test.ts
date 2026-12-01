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
 * Chart radius mapping of the theme tokens (PRD ac-11).
 *
 * The dashboard bars and pie sectors used to take the resolved `--radius-md`
 * token as-is. In the default theme that token is ~12.8px, which turned every
 * stacked segment into a capsule and left the pies' corners biting into their
 * pad gap. The chart-specific helpers halve and clamp it, and they return the
 * default-theme value when the token cannot be measured yet so the first frame
 * is already rounded instead of jumping from square corners.
 */
import { describe, expect, it } from 'vitest'

import { chartBarCornerRadiusPx, chartPieCornerRadiusPx } from '../theme-radius'

describe('chart bar corner radius', () => {
  it('falls back to 6px before the theme token has been measured', () => {
    // First paint of `useThemeRadiusPx`: no token yet. 6px is what the default
    // theme maps to, so the bars do not visibly change once the effect runs.
    expect(chartBarCornerRadiusPx()).toBe(6)
    expect(chartBarCornerRadiusPx(undefined)).toBe(6)
    // A NaN measurement must never reach the canvas as a NaN radius.
    expect(chartBarCornerRadiusPx(Number.NaN)).toBe(6)
  })

  it('halves the resolved --radius-md token', () => {
    // Default theme: --radius 1rem → --radius-md 12.8px → 6px bars.
    expect(chartBarCornerRadiusPx(12.8)).toBe(6)
    // The `xl` radius preference: --radius 1.6rem → --radius-md 20.8px.
    expect(chartBarCornerRadiusPx(20.8)).toBe(8)
  })

  it('clamps the bar radius to 3–8px', () => {
    // `--radius: 0rem` (radius "none") still leaves a 3px softening.
    expect(chartBarCornerRadiusPx(0)).toBe(3)
    expect(chartBarCornerRadiusPx(4)).toBe(3)
    // No theme value is allowed to bring the capsule back.
    expect(chartBarCornerRadiusPx(40)).toBe(8)
  })
})

describe('chart radius first-frame fallbacks', () => {
  it('never maps a missing token to a square corner', () => {
    // The throughput bars used to omit `cornerRadius` while the token was
    // unmeasured, which painted square bars for one frame and then jumped. A
    // consumer now always paints the helper's value, so a missing measurement
    // must never map to 0.
    for (const missing of [
      undefined,
      Number.NaN,
      Number.POSITIVE_INFINITY,
    ] as const) {
      expect(chartBarCornerRadiusPx(missing)).toBeGreaterThanOrEqual(3)
      expect(chartPieCornerRadiusPx(missing)).toBeGreaterThanOrEqual(2)
    }
  })
})

describe('chart pie corner radius', () => {
  it('falls back to 6px before the theme token has been measured', () => {
    expect(chartPieCornerRadiusPx()).toBe(6)
    expect(chartPieCornerRadiusPx(undefined)).toBe(6)
    expect(chartPieCornerRadiusPx(Number.NaN)).toBe(6)
  })

  it('clamps the sector radius to 2–6px so the 0.6 padAngle keeps its gap', () => {
    expect(chartPieCornerRadiusPx(0)).toBe(2)
    expect(chartPieCornerRadiusPx(6.4)).toBe(3)
    expect(chartPieCornerRadiusPx(12.8)).toBe(6)
    // The default-theme value is already the ceiling; larger themes stay there.
    expect(chartPieCornerRadiusPx(40)).toBe(6)
  })
})
