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
 * PRD ac-8: the physical features of the shadow.
 *
 * The 0.0.6 hole was one filled circle with a hairline on its edge, which is why
 * it read as a plain black disk. 0.0.7 adds a photon ring, a shell glow, a limb
 * rim and the lensed secondary image of the far side of the disc; this suite pins
 * the geometry and the opacity ceilings of all four, so the look cannot drift
 * back to "a glowing disk with a hole in it" without a failing test.
 */
import { describe, expect, it } from 'vitest'

import {
  ACCRETION_BEAMING_CONTRAST,
  ACCRETION_BEAMING_FLOOR,
  ACCRETION_HOT_ANGLE,
  BLACK_HOLE_MAX_RADIUS_PX,
  BLACK_HOLE_MIN_RADIUS_PX,
  HORIZON_LIMB_ALPHA,
  HORIZON_LIMB_INNER_RATIO,
  PHOTON_RING_ALPHA,
  PHOTON_RING_MIN_WIDTH_PX,
  PHOTON_RING_RATIO,
  PHOTON_RING_WIDTH_RATIO,
  SECONDARY_ARC_ALPHA,
  SECONDARY_ARC_APEX_RATIO,
  SECONDARY_ARC_CENTRE_ANGLE,
  SECONDARY_ARC_MIN_WIDTH_PX,
  SECONDARY_ARC_SPAN_RADIANS,
  SHELL_GLOW_ALPHA,
  SHELL_GLOW_INNER_RATIO,
  SHELL_GLOW_OUTER_RATIO,
  SHELL_GLOW_RATIO,
  TAU,
  accretionBeamAlpha,
  accretionBeamWeight,
  accretionBeaming,
  photonRingBrightness,
  photonRingWidth,
  secondaryArcGeometry,
} from '../deep-space-field'

/** Horizon radii of the three reported viewports (see `tier.test.ts`). */
const REPORTED_RADII = [33.54, 69.7, 94.5]

/** A horizon big enough that no ceiling is met by the clamp. */
const HOLE = { x: 400, y: 300, radius: 100 }

describe('photon ring', () => {
  it('sits outside the horizon at 1.02–1.08 radii', () => {
    expect(PHOTON_RING_RATIO).toBeGreaterThan(1)
    expect(PHOTON_RING_RATIO).toBeGreaterThanOrEqual(1.02)
    expect(PHOTON_RING_RATIO).toBeLessThanOrEqual(1.08)
    // A ring *on* the edge (the 0.0.6 hairline) is not a structure of its own.
    expect(PHOTON_RING_RATIO).toBeGreaterThan(HORIZON_LIMB_INNER_RATIO)
  })

  it('strokes below 3 % of the horizon on every reported viewport', () => {
    expect(PHOTON_RING_WIDTH_RATIO).toBeLessThan(0.03)
    expect(photonRingWidth(100)).toBeCloseTo(1.8)
    for (const radius of REPORTED_RADII) {
      expect(photonRingWidth(radius)).toBeLessThan(radius * 0.03)
    }
    // Above the device-pixel floor the stroke is the plain 1.8 % of the horizon.
    for (const radius of REPORTED_RADII.filter((value) => value >= 50)) {
      expect(photonRingWidth(radius)).toBeCloseTo(radius * 0.018)
    }
  })

  it('keeps a device-pixel floor on a small horizon', () => {
    // A 22px shadow would otherwise get a 0.4px stroke, which the rasteriser
    // would drop; the floor is a legibility floor, not a geometry change.
    expect(photonRingWidth(22)).toBe(PHOTON_RING_MIN_WIDTH_PX)
    expect(photonRingWidth(1)).toBe(PHOTON_RING_MIN_WIDTH_PX)
    // The floor itself is bounded by PRD ac-8: 0.8px was `0.036r` at the 22px
    // minimum horizon, so it is 0.6px now (still 1.2 device pixels at DPR 2).
    expect(PHOTON_RING_MIN_WIDTH_PX).toBeCloseTo(0.6)
  })

  it('keeps the stroke under 3 % of every horizon the painter can draw', () => {
    // PRD ac-8 is a ratio bound, not a device-pixel one: the painter floors the
    // radius at 22px and ceilings it at 150px, and the stroke must stay `<0.03r`
    // across that whole range.
    expect(PHOTON_RING_MIN_WIDTH_PX / BLACK_HOLE_MIN_RADIUS_PX).toBeLessThan(
      0.03
    )
    for (
      let radius = BLACK_HOLE_MIN_RADIUS_PX;
      radius <= BLACK_HOLE_MAX_RADIUS_PX;
      radius += 1
    ) {
      expect(photonRingWidth(radius)).toBeLessThanOrEqual(radius * 0.03)
    }
  })

  it('beams the ring so one side is brighter than the other', () => {
    const hot = photonRingBrightness(ACCRETION_HOT_ANGLE)
    const cold = photonRingBrightness(ACCRETION_HOT_ANGLE + Math.PI)
    const side = photonRingBrightness(ACCRETION_HOT_ANGLE + Math.PI / 2)

    expect(hot).toBeCloseTo(1)
    expect(cold).toBeCloseTo(0.2)
    expect(side).toBeGreaterThan(cold)
    expect(side).toBeLessThan(hot)
    // The ring closes: the receding side is dim, never invisible.
    expect(cold).toBeGreaterThan(0)
  })

  it('keeps the ring brightness monotone around the circle', () => {
    const offsets = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI]
    const weights = offsets.map((offset) =>
      photonRingBrightness(ACCRETION_HOT_ANGLE + offset)
    )

    for (let index = 1; index < weights.length; index += 1) {
      expect(weights[index]).toBeLessThan(weights[index - 1])
    }
    expect(PHOTON_RING_ALPHA).toBeGreaterThan(0)
    expect(PHOTON_RING_ALPHA).toBeLessThanOrEqual(1)
  })
})

describe('shell glow', () => {
  it('rings the shadow at 1.16 radii under 12 % opacity', () => {
    expect(SHELL_GLOW_RATIO).toBeCloseTo(1.16)
    expect(SHELL_GLOW_ALPHA).toBeGreaterThan(0)
    expect(SHELL_GLOW_ALPHA).toBeLessThanOrEqual(0.12)
  })

  it('starts outside the horizon and fades outwards', () => {
    expect(SHELL_GLOW_INNER_RATIO).toBeGreaterThan(1)
    expect(SHELL_GLOW_INNER_RATIO).toBeLessThan(SHELL_GLOW_RATIO)
    expect(SHELL_GLOW_RATIO).toBeLessThan(SHELL_GLOW_OUTER_RATIO)
  })
})

describe('horizon limb', () => {
  it('rims the horizon from 0.86r to its edge under 8 % opacity', () => {
    expect(HORIZON_LIMB_INNER_RATIO).toBeCloseTo(0.86)
    expect(HORIZON_LIMB_INNER_RATIO).toBeLessThan(1)
    expect(HORIZON_LIMB_ALPHA).toBeGreaterThan(0)
    expect(HORIZON_LIMB_ALPHA).toBeLessThanOrEqual(0.08)
  })
})

describe('lensed secondary image', () => {
  it('lifts the far side of the disc 1.1–1.6 radii above the horizon centre', () => {
    const arc = secondaryArcGeometry(HOLE)
    const ratio = arc.apexDistance / HOLE.radius

    expect(ratio).toBeCloseTo(SECONDARY_ARC_APEX_RATIO)
    expect(ratio).toBeGreaterThanOrEqual(1.1)
    expect(ratio).toBeLessThanOrEqual(1.6)
    // "Above the horizon": the arc has to clear the shadow edge entirely.
    expect(arc.apexDistance).toBeGreaterThan(HOLE.radius)
  })

  it('only spans the top of the shadow', () => {
    const arc = secondaryArcGeometry(HOLE)
    const half = arc.spanRadians / 2

    expect(arc.spanRadians).toBeCloseTo(1.4)
    expect(arc.spanRadians).toBeGreaterThan(1)
    expect(arc.spanRadians).toBeLessThan(Math.PI)
    expect(arc.centreAngle).toBeCloseTo(-Math.PI / 2)
    // Every painted angle stays in the upper half of the canvas (`y` grows
    // downwards, so the top of the ring is where `sin` of the angle is negative):
    // the lens lifts the far side of the disc there instead of hiding it behind
    // the near side.
    for (const offset of [-half, -half / 2, 0, half / 2, half]) {
      expect(Math.sin(arc.centreAngle + offset)).toBeLessThan(0)
    }
  })

  it('stays a faint structure, not a second disk', () => {
    const arc = secondaryArcGeometry(HOLE)

    expect(SECONDARY_ARC_ALPHA).toBeGreaterThan(0)
    // P2-2 (visual QA): 0.34 was one more hairline at 1:1, so the peak is 0.47 —
    // still a faint structure under the 0.5 ceiling, and still under the photon
    // ring, so the shadow cannot gain a bright rim.
    expect(arc.alpha).toBeGreaterThanOrEqual(0.45)
    expect(arc.alpha).toBeLessThanOrEqual(0.5)
    expect(arc.alpha).toBeLessThan(PHOTON_RING_ALPHA)
    expect(SECONDARY_ARC_CENTRE_ANGLE).toBeCloseTo(-Math.PI / 2)
  })

  it('keeps the arc stroke wide enough to rasterise on a small horizon', () => {
    // 0.03r alone is 0.66–1.02px across the 22–34px horizon range; the floor is a
    // legibility floor, not a geometry change (the apex ratio is untouched).
    expect(SECONDARY_ARC_MIN_WIDTH_PX).toBeGreaterThanOrEqual(1)
    expect(SECONDARY_ARC_MIN_WIDTH_PX).toBeLessThan(
      BLACK_HOLE_MIN_RADIUS_PX * 0.06
    )
  })

  it('collapses when the horizon has no radius', () => {
    for (const radius of [0, -10]) {
      const arc = secondaryArcGeometry({ ...HOLE, radius })

      expect(arc.apexDistance).toBe(0)
      expect(arc.spanRadians).toBeCloseTo(SECONDARY_ARC_SPAN_RADIANS)
    }
  })

  it('scales with the horizon', () => {
    const small = secondaryArcGeometry({ ...HOLE, radius: 50 })
    const large = secondaryArcGeometry({ ...HOLE, radius: 100 })

    expect(large.apexDistance).toBeCloseTo(small.apexDistance * 2)
  })
})

describe('strengthened Doppler beaming', () => {
  it('keeps the 0.0.6 peak and trough of the raw weight', () => {
    // The painter still inks the normalized weight, so its extrema must not move.
    expect(accretionBeaming(ACCRETION_HOT_ANGLE)).toBeCloseTo(1)
    expect(accretionBeaming(ACCRETION_HOT_ANGLE + Math.PI)).toBeCloseTo(0)
    expect(accretionBeamWeight(ACCRETION_HOT_ANGLE)).toBeCloseTo(1)
    expect(accretionBeamWeight(ACCRETION_HOT_ANGLE + Math.PI)).toBeCloseTo(0)
  })

  it('narrows the bright side instead of just dimming the whole disk', () => {
    const side = ACCRETION_HOT_ANGLE + Math.PI / 2

    expect(ACCRETION_BEAMING_CONTRAST).toBeGreaterThan(1)
    expect(accretionBeamWeight(side)).toBeCloseTo(
      0.25 ** ACCRETION_BEAMING_CONTRAST
    )
    expect(accretionBeamWeight(side)).toBeLessThan(accretionBeaming(side))
    // Still monotone towards the hot side: no extra lobe, no ring.
    const offsets = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI]
    const weights = offsets.map((offset) =>
      accretionBeamWeight(ACCRETION_HOT_ANGLE + offset)
    )
    for (let index = 1; index < weights.length; index += 1) {
      expect(weights[index]).toBeLessThan(weights[index - 1])
    }
  })

  it('floors the receding side so the ring still closes', () => {
    expect(ACCRETION_BEAMING_FLOOR).toBeGreaterThan(0)
    // 0.0.6 faded the far half to a third of the near half; 0.0.7 is deeper.
    expect(ACCRETION_BEAMING_FLOOR).toBeLessThan(0.34)
    // P2-2 (visual QA): the 1:1 left/right gradient still read as flat, so the
    // exponent is 2.1 and the trough 0.12 — the quarter-turn side inks under 0.2
    // while the peak stays 1 (the ring still closes).
    expect(ACCRETION_BEAMING_CONTRAST).toBeGreaterThanOrEqual(2)
    expect(accretionBeamAlpha(ACCRETION_HOT_ANGLE + Math.PI / 2)).toBeLessThan(
      0.2
    )
    expect(accretionBeamAlpha(ACCRETION_HOT_ANGLE)).toBeCloseTo(1)
    expect(accretionBeamAlpha(ACCRETION_HOT_ANGLE + Math.PI)).toBeCloseTo(
      ACCRETION_BEAMING_FLOOR
    )
    for (let angle = 0; angle < TAU; angle += TAU / 32) {
      const alpha = accretionBeamAlpha(angle)

      expect(alpha).toBeGreaterThanOrEqual(ACCRETION_BEAMING_FLOOR)
      expect(alpha).toBeLessThanOrEqual(1)
    }
  })
})
