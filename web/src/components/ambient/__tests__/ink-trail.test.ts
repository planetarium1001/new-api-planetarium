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
import { describe, expect, it } from 'vitest'

import {
  INK_TRAIL_LIMITS,
  inkTrailSpacing,
  planInkTrail,
} from '../lib/ink-trail'

/** Ink canvas base of a 1440×900 viewport at half resolution. */
const BASE = 450
/** Stub random that always returns the middle of the range. */
const MID_RANDOM = () => 0.5

describe('speed-controlled ink trail', () => {
  it('spaces marks 14.4–58.5 ink px apart on a 1440×900 viewport', () => {
    expect(inkTrailSpacing(BASE, 0)).toBeCloseTo(14.4, 5)
    expect(inkTrailSpacing(BASE, INK_TRAIL_LIMITS.speedCeiling)).toBeCloseTo(
      58.5,
      5
    )
  })

  it('caps a single frame at ten drops so a pointer teleport cannot flood the canvas', () => {
    const plan = planInkTrail({
      base: BASE,
      from: { x: 0, y: 0 },
      to: { x: 200, y: 0 },
      distance: inkTrailSpacing(BASE, 0),
      speed: 0,
      random: MID_RANDOM,
    })

    expect(plan.drops).toHaveLength(INK_TRAIL_LIMITS.maxDropsPerFrame)
  })

  it('leaves fewer, larger and fainter drops when the pointer is fast', () => {
    const slow = planInkTrail({
      base: BASE,
      from: { x: 0, y: 0 },
      to: { x: 200, y: 0 },
      distance: 0,
      speed: 0,
      random: MID_RANDOM,
    })
    const fast = planInkTrail({
      base: BASE,
      from: { x: 0, y: 0 },
      to: { x: 200, y: 0 },
      distance: 0,
      speed: INK_TRAIL_LIMITS.speedCeiling,
      random: MID_RANDOM,
    })

    expect(fast.drops.length).toBeLessThan(slow.drops.length)
    expect(fast.drops[0].radiusEnd).toBeGreaterThan(slow.drops[0].radiusEnd)
    expect(fast.drops[0].alpha).toBeLessThan(slow.drops[0].alpha)
  })

  it('restarts the trail instead of drawing a streak across a jump', () => {
    const plan = planInkTrail({
      base: BASE,
      from: { x: 0, y: 0 },
      to: { x: BASE, y: 0 },
      distance: 30,
      speed: 1,
      random: MID_RANDOM,
    })

    expect(plan.drops).toEqual([])
    expect(plan.distance).toBe(0)
  })

  it('carries the distance that did not fill a spacing gap into the next frame', () => {
    const plan = planInkTrail({
      base: BASE,
      from: { x: 0, y: 0 },
      to: { x: 5, y: 0 },
      distance: 0,
      speed: 0,
      random: MID_RANDOM,
    })

    expect(plan.drops).toEqual([])
    expect(plan.distance).toBeCloseTo(5, 5)
  })
})
