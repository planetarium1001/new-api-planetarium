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
 * PRD ac-6: the pure geometry and spring of the neighbouring card tilt.
 *
 * A card tilts when the pointer enters the rectangle grown by `reach` (140px);
 * the amplitude falls off linearly with the distance to that rectangle, the
 * direction comes from the pointer vector against the card centre, and each axis
 * is clamped to 2°. These rules are pure functions so the contract can be
 * asserted without a browser.
 */
import { describe, expect, it } from 'vitest'

import {
  TILT_DAMPING,
  TILT_MAX_DEGREES,
  TILT_REACH_PX,
  TILT_STIFFNESS,
  TiltSpring,
  clamp,
  distanceToTiltRect,
  isWithinTiltField,
  tiltFalloff,
  tiltTargetForRect,
  tiltTargetFromPointer,
  type TiltRect,
} from '../tilt-math'

/** 200×120 card at (100,100): centre (200,160). */
const RECT: TiltRect = { left: 100, top: 100, width: 200, height: 120 }

describe('tilt constants', () => {
  it('matches the design contract', () => {
    expect(TILT_REACH_PX).toBe(140)
    expect(TILT_MAX_DEGREES).toBe(2)
    expect(TILT_STIFFNESS).toBe(170)
    expect(TILT_DAMPING).toBe(26)
  })
})

describe('tilt falloff', () => {
  it('is 1 at the card edge and 0 at the edge of the neighbouring field', () => {
    expect(tiltFalloff(0)).toBe(1)
    expect(tiltFalloff(70)).toBeCloseTo(0.5, 6)
    expect(tiltFalloff(140)).toBe(0)
    expect(tiltFalloff(400)).toBe(0)
  })

  it('never exceeds the 0..1 band for negative or huge distances', () => {
    expect(tiltFalloff(-20)).toBe(1)
    expect(tiltFalloff(Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe('distance to the neighbouring field', () => {
  it('is 0 while the pointer is inside the card rectangle', () => {
    expect(distanceToTiltRect(RECT, 200, 160)).toBe(0)
    expect(distanceToTiltRect(RECT, 100, 100)).toBe(0)
  })

  it('measures the gap to the closest edge outside the card', () => {
    expect(distanceToTiltRect(RECT, 200, 40)).toBe(60)
    expect(distanceToTiltRect(RECT, 20, 160)).toBe(80)
    expect(distanceToTiltRect(RECT, 360, 300)).toBeCloseTo(
      Math.hypot(60, 80),
      6
    )
  })

  it('activates only inside the 140px neighbouring field', () => {
    expect(isWithinTiltField(RECT, 200, 160)).toBe(true)
    expect(isWithinTiltField(RECT, 200, -40)).toBe(true)
    expect(isWithinTiltField(RECT, 200, -41)).toBe(false)
    expect(isWithinTiltField(RECT, 492, 400)).toBe(false)
  })
})

describe('tilt direction', () => {
  it('leans the card towards the pointer on each axis', () => {
    const above = tiltTargetForRect(RECT, 200, 40)
    const below = tiltTargetForRect(RECT, 200, 280)
    const right = tiltTargetForRect(RECT, 340, 160)
    const left = tiltTargetForRect(RECT, 60, 160)

    // Pointing up brings the top edge towards the viewer (negative rotateX),
    // pointing right brings the right edge forward (negative rotateY).
    expect(above.rotateX).toBeLessThan(0)
    expect(below.rotateX).toBeGreaterThan(0)
    expect(right.rotateY).toBeLessThan(0)
    expect(left.rotateY).toBeGreaterThan(0)
    expect(above.rotateY).toBeCloseTo(0, 6)
    expect(right.rotateX).toBeCloseTo(0, 6)
  })

  it('follows the pointer vector from the card centre, not the pointer axes', () => {
    const diagonal = tiltTargetForRect(RECT, 320, 40)

    expect(diagonal.rotateX).toBeLessThan(0)
    expect(diagonal.rotateY).toBeLessThan(0)
    expect(Math.abs(diagonal.rotateX)).toBeCloseTo(
      Math.abs(diagonal.rotateY),
      6
    )
  })

  it('grows as the pointer gets closer to the card', () => {
    const far = tiltTargetForRect(RECT, 200, -30)
    const near = tiltTargetForRect(RECT, 200, 60)

    expect(Math.abs(far.rotateX)).toBeLessThan(Math.abs(near.rotateX))
    expect(near.falloff).toBeGreaterThan(far.falloff)
  })

  it('caps each axis at 2 degrees even at the card centre', () => {
    for (const [x, y] of [
      [200, 160],
      [100, 100],
      [300, 220],
      [200, 100],
    ] as const) {
      const target = tiltTargetForRect(RECT, x, y)
      expect(Math.abs(target.rotateX)).toBeLessThanOrEqual(2)
      expect(Math.abs(target.rotateY)).toBeLessThanOrEqual(2)
    }
  })

  it('respects a smaller per-axis maximum', () => {
    const target = tiltTargetForRect(RECT, 200, 100, { maxDegrees: 1 })

    expect(Math.abs(target.rotateX)).toBeLessThanOrEqual(1)
  })

  it('is inactive outside the neighbouring field', () => {
    const target = tiltTargetForRect(RECT, 200, -60)

    expect(target.active).toBe(false)
    expect(target.rotateX).toBe(0)
    expect(target.rotateY).toBe(0)
    expect(target.falloff).toBe(0)
  })
})

describe('tilt target from an explicit centre', () => {
  it('returns a normalised direction without a DOM rectangle', () => {
    const target = tiltTargetFromPointer({
      pointerX: 200,
      pointerY: 60,
      centerX: 200,
      centerY: 160,
      distance: 100,
    })

    expect(target.falloff).toBeCloseTo(1 - 100 / 140, 6)
    expect(target.rotateX).toBeLessThan(0)
    expect(target.rotateY).toBeCloseTo(0, 6)
  })

  it('stays inactive beyond the reach', () => {
    const target = tiltTargetFromPointer({
      pointerX: 200,
      pointerY: -200,
      centerX: 200,
      centerY: 160,
      distance: 360,
    })

    expect(target.active).toBe(false)
    expect(target.falloff).toBe(0)
  })
})

describe('tilt spring', () => {
  it('starts at rest', () => {
    const spring = new TiltSpring()

    expect(spring.value).toBe(0)
    expect(spring.velocity).toBe(0)
    expect(spring.settled).toBe(true)
  })

  it('converges to the target within a second and settles', () => {
    const spring = new TiltSpring()
    for (let frame = 0; frame < 60; frame += 1) spring.step(2, 1000 / 60)

    expect(spring.value).toBeCloseTo(2, 1)
    expect(spring.settled).toBe(true)
  })

  it('returns to rest after the pointer leaves without overshooting', () => {
    const spring = new TiltSpring()
    spring.step(2, 16)
    let peak = Number.NEGATIVE_INFINITY
    for (let frame = 0; frame < 90; frame += 1) {
      spring.step(0, 1000 / 60)
      peak = Math.max(peak, Math.abs(spring.value))
    }

    expect(Math.abs(spring.value)).toBeLessThan(0.01)
    expect(spring.value).toBeGreaterThanOrEqual(-0.01)
    expect(peak).toBeLessThan(2.5)
    expect(spring.settled).toBe(true)
  })

  it('stays stable and bounded for a long frame delta', () => {
    const spring = new TiltSpring()
    for (let frame = 0; frame < 10; frame += 1) spring.step(2, 64)

    expect(Number.isFinite(spring.value)).toBe(true)
    expect(Math.abs(spring.value)).toBeLessThanOrEqual(2.2)
  })

  it('snaps to zero when reset', () => {
    const spring = new TiltSpring()
    spring.step(1.5, 16)
    spring.reset()

    expect(spring.value).toBe(0)
    expect(spring.velocity).toBe(0)
    expect(spring.settled).toBe(true)
  })

  it('is critically damped so it does not oscillate around the target', () => {
    const spring = new TiltSpring()
    let crossings = 0
    let previous = 0
    for (let frame = 0; frame < 120; frame += 1) {
      spring.step(1, 1000 / 60)
      if (
        previous !== 0 &&
        Math.sign(spring.value - 1) !== Math.sign(previous - 1)
      ) {
        crossings += 1
      }
      previous = spring.value
    }

    expect(crossings).toBeLessThanOrEqual(1)
  })
})

describe('clamp', () => {
  it('keeps a value inside the given band', () => {
    expect(clamp(5, 0, 2)).toBe(2)
    expect(clamp(-5, 0, 2)).toBe(0)
    expect(clamp(1, 0, 2)).toBe(1)
  })
})
