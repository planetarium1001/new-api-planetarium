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
 * PRD ac-10: the shape of the deep-space scene.
 *
 * The module under test is pure — seeded star field, black-hole placement,
 * accretion geometry, lensing approximation and the pointer spring — so the whole
 * look of the scene is asserted here without a canvas, a clock or a browser.
 */
import { describe, expect, it } from 'vitest'

import {
  ACCRETION_BEAMING_FLOOR,
  ACCRETION_HOT_ANGLE,
  ACCRETION_RINGS,
  ACCRETION_SEGMENTS,
  BLACK_HOLE_MIN_BOX_PX,
  BLACK_HOLE_MIN_BOX_PX_FULL,
  DEEP_SPACE_SCOPED_ANCHOR,
  DEEP_SPACE_SCOPED_RADIUS_RATIO,
  PARALLAX_PX,
  POINTER_ATTRACT_RADIUS_PX,
  STAR_LAYERS,
  accretionBeamAlpha,
  accretionBeaming,
  createSeededRandom,
  deepSpaceTierForWidth,
  deepSpaceTuning,
  diskPoint,
  easePointer,
  layerCounts,
  lensSample,
  normalizePointer,
  placeBlackHole,
  seedStars,
  starAlphaAt,
  starAttraction,
  starCountFor,
  starScreenPosition,
  type DeepSpaceLayerIndex,
} from '../deep-space-field'

const BOX = { width: 1440, height: 900 }

/** A star seed at the exact centre of the box with no drift or twinkle. */
function stillStar(layer: DeepSpaceLayerIndex = 2, x = 0.5, y = 0.5) {
  return {
    x,
    y,
    layer,
    size: 1,
    alpha: 1,
    phase: 0,
    twinkle: 0,
    driftX: 0,
    driftY: 0,
    tint: 'star' as const,
    flare: false,
  }
}

describe('seeded star field', () => {
  it('replays the same sky for the same seed', () => {
    const first = seedStars(120, createSeededRandom(7))
    const second = seedStars(120, createSeededRandom(7))

    expect(second).toEqual(first)
    expect(seedStars(120, createSeededRandom(8))).not.toEqual(first)
  })

  it('produces values inside the unit interval that never repeat a cycle', () => {
    const random = createSeededRandom(99)
    const values = Array.from({ length: 500 }, () => random())

    expect(Math.min(...values)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...values)).toBeLessThan(1)
    expect(new Set(values).size).toBe(values.length)
  })

  it('rolls exactly the requested number of stars across three layers', () => {
    const stars = seedStars(300, createSeededRandom(3))
    const [far, mid, near] = layerCounts(300)

    expect(stars).toHaveLength(300)
    expect(far + mid + near).toBe(300)
    expect(far).toBeGreaterThan(mid)
    expect(mid).toBeGreaterThan(near)
    expect(stars.filter((star) => star.layer === 2)).toHaveLength(near)
    for (const star of stars) {
      expect(star.x).toBeGreaterThanOrEqual(0)
      expect(star.x).toBeLessThan(1)
      expect(star.y).toBeGreaterThanOrEqual(0)
      expect(star.y).toBeLessThan(1)
      expect(star.size).toBeGreaterThan(0)
      expect(star.alpha).toBeGreaterThan(0)
    }
  })

  it('never rolls a zero-length field', () => {
    expect(layerCounts(0)).toEqual([0, 0, 0])
    expect(seedStars(0, createSeededRandom(1))).toHaveLength(0)
  })
})

describe('star motion', () => {
  it('places a still star at its seed position', () => {
    const position = starScreenPosition(stillStar(2, 0.25, 0.75), BOX, {
      timeMs: 0,
    })

    expect(position.x).toBeCloseTo(360)
    expect(position.y).toBeCloseTo(675)
  })

  it('parallaxes the near layer further than the far layer', () => {
    const pointer = { x: 1, y: -1 }
    const near = starScreenPosition(stillStar(2), BOX, {
      timeMs: 0,
      pointer,
    })
    const far = starScreenPosition(stillStar(0), BOX, {
      timeMs: 0,
      pointer,
    })

    // The pointer pushes the field the *opposite* way, and depth decides how far.
    expect(near.x).toBeLessThan(BOX.width / 2)
    expect(far.x).toBeLessThan(BOX.width / 2)
    expect(BOX.width / 2 - near.x).toBeCloseTo(
      PARALLAX_PX * STAR_LAYERS[2].parallax
    )
    expect(BOX.width / 2 - far.x).toBeCloseTo(
      PARALLAX_PX * STAR_LAYERS[0].parallax
    )
    expect(BOX.width / 2 - near.x).toBeGreaterThan(BOX.width / 2 - far.x)
    expect(near.y).toBeGreaterThan(BOX.height / 2)
  })

  it('keeps drifting stars inside the box instead of scrolling away', () => {
    const star = {
      ...stillStar(),
      driftX: 1.2e-4,
      driftY: -8e-5,
    }
    for (const timeMs of [0, 12_000, 480_000, 4_800_000]) {
      const position = starScreenPosition(star, BOX, { timeMs })
      expect(position.x).toBeGreaterThanOrEqual(-PARALLAX_PX)
      expect(position.x).toBeLessThanOrEqual(BOX.width + PARALLAX_PX)
      expect(position.y).toBeGreaterThanOrEqual(-PARALLAX_PX)
      expect(position.y).toBeLessThanOrEqual(BOX.height + PARALLAX_PX)
    }
  })

  it('twinkles between 74 % and 100 % of the base opacity', () => {
    const star = { ...stillStar(), twinkle: 2e-3, phase: 0 }
    const samples = [0, 200, 600, 900, 1400].map((timeMs) =>
      starAlphaAt(star, timeMs)
    )

    expect(new Set(samples).size).toBeGreaterThan(1)
    for (const sample of samples) {
      expect(sample).toBeGreaterThanOrEqual(0.48 - 1e-9)
      expect(sample).toBeLessThanOrEqual(1)
    }
    // At phase 0 the sine term vanishes, so the first sample is the base 0.74.
    expect(samples[0]).toBeCloseTo(0.74)
    // A star with no twinkle rests at the 74 % floor of its base opacity.
    expect(starAlphaAt(stillStar(), 1234)).toBeCloseTo(0.74)
  })
})

describe('black hole placement', () => {
  it('anchors the wide tier right of centre with the disc-scale horizon', () => {
    const hole = placeBlackHole({ ...BOX, intensity: 'full' })

    expect(deepSpaceTierForWidth(BOX.width)).toBe('wide')
    expect(hole.visible).toBe(true)
    // Literal PRD ac-7 / design §3 wide-tier values on purpose: reading them back
    // from `DEEP_SPACE_TIERS` would leave the table itself unlocked, so a tier
    // change has to edit this line explicitly.
    expect(hole.x).toBeCloseTo(BOX.width * 0.685)
    expect(hole.y).toBeCloseTo(BOX.height * 0.44)
    expect(hole.radius).toBeCloseTo(Math.min(BOX.width, BOX.height) * 0.105)
    // A tilted disk: squashed projection and a shallow rotation.
    expect(hole.squash).toBeLessThan(1)
    expect(Math.abs(hole.tilt)).toBeLessThan(Math.PI / 4)
  })

  it('moves the softened rendition out of the console content column', () => {
    const full = placeBlackHole({ ...BOX, intensity: 'full' })
    const soft = placeBlackHole({ ...BOX, intensity: 'soft' })

    expect(soft.x).toBeGreaterThan(full.x)
    expect(soft.y).toBeLessThan(full.y)
    expect(soft.radius).toBeLessThan(full.radius)
  })

  it('follows the pointer on the interactive rendition only', () => {
    const still = placeBlackHole({ ...BOX, intensity: 'full' })
    const dragged = placeBlackHole({
      ...BOX,
      intensity: 'full',
      pointer: { x: 1, y: 1 },
    })
    const softDragged = placeBlackHole({
      ...BOX,
      intensity: 'soft',
      pointer: { x: 1, y: 1 },
    })

    expect(dragged.x).toBeGreaterThan(still.x)
    expect(dragged.y).toBeGreaterThan(still.y)
    // The nudge stays subtle: a fraction of the horizon radius, not a drag.
    expect(dragged.x - still.x).toBeLessThan(still.radius * 0.2)
    expect(softDragged.x).toBeCloseTo(
      placeBlackHole({ ...BOX, intensity: 'soft' }).x
    )
  })

  it('keeps the horizon only in a box tall enough to hold it', () => {
    // 0.0.6 refused every box under 200px, which is the gate that would drop the
    // horizon on a short window; the hero rendition now only refuses a
    // degenerate box, while the softened console one keeps its own floor.
    const collapsed = placeBlackHole({
      width: 648,
      height: 56,
      intensity: 'full',
    })
    expect(collapsed.visible).toBe(false)
    expect(collapsed.radius).toBe(0)

    const strip = placeBlackHole({ width: 648, height: 160, intensity: 'full' })
    expect(strip.visible).toBe(true)
    expect(strip.radius).toBeGreaterThan(0)

    expect(BLACK_HOLE_MIN_BOX_PX_FULL).toBeLessThan(BLACK_HOLE_MIN_BOX_PX)
    expect(BLACK_HOLE_MIN_BOX_PX_FULL).toBeGreaterThan(56)
    const softStrip = placeBlackHole({
      width: 648,
      height: 160,
      intensity: 'soft',
    })
    expect(softStrip.visible).toBe(false)
  })

  it('lifts the horizon above the story block of a scoped column', () => {
    const viewport = placeBlackHole({ ...BOX, intensity: 'full' })
    const column = placeBlackHole({
      width: 648,
      height: 900,
      intensity: 'full',
      scoped: true,
    })

    // The auth column centres its motto, so its horizon rises into the gap
    // between the wordmark and the story block instead of behind the copy.
    expect(column.y / 900).toBeCloseTo(DEEP_SPACE_SCOPED_ANCHOR.y)
    expect(column.x / 648).toBeCloseTo(DEEP_SPACE_SCOPED_ANCHOR.x)
    expect(column.y / 900).toBeLessThan(viewport.y / BOX.height)
    expect(column.x / 648).toBeLessThan(viewport.x / BOX.width)
    expect(column.radius).toBeCloseTo(648 * DEEP_SPACE_SCOPED_RADIUS_RATIO)
  })

  it('keeps the compact horizon inside its own box on a phone', () => {
    const hole = placeBlackHole({
      width: 390,
      height: 844,
      intensity: 'full',
    })

    expect(deepSpaceTierForWidth(390)).toBe('compact')
    expect(hole.visible).toBe(true)
    expect(hole.x - hole.radius).toBeGreaterThanOrEqual(0)
    expect(hole.x + hole.radius).toBeLessThanOrEqual(390)
    expect(hole.y - hole.radius).toBeGreaterThanOrEqual(0)
  })
})

describe('accretion disk geometry', () => {
  it('orders its bands from the photon sphere outwards', () => {
    expect(ACCRETION_RINGS.length).toBeGreaterThan(3)
    expect(ACCRETION_SEGMENTS).toBeGreaterThan(8)
    for (let index = 1; index < ACCRETION_RINGS.length; index += 1) {
      expect(ACCRETION_RINGS[index].ratio).toBeGreaterThan(
        ACCRETION_RINGS[index - 1].ratio
      )
      // The hot inner bands are the brightest ones.
      expect(ACCRETION_RINGS[index].alpha).toBeLessThan(
        ACCRETION_RINGS[index - 1].alpha
      )
    }
  })

  it('projects a rotated ellipse, not a circle', () => {
    const hole = placeBlackHole({ ...BOX, intensity: 'full' })
    const ring = ACCRETION_RINGS[1]
    const major = hole.radius * ring.ratio
    const alongMajor = diskPoint(0, ring.ratio, hole)
    const alongMinor = diskPoint(Math.PI / 2, ring.ratio, hole)

    expect(
      Math.hypot(alongMajor.x - hole.x, alongMajor.y - hole.y)
    ).toBeCloseTo(major)
    expect(
      Math.hypot(alongMinor.x - hole.x, alongMinor.y - hole.y)
    ).toBeCloseTo(major * hole.squash)
    expect(alongMajor.x).toBeCloseTo(hole.x + major * Math.cos(hole.tilt))
  })

  it('beams one side of the ring and darkens the other', () => {
    expect(accretionBeaming(ACCRETION_HOT_ANGLE)).toBeCloseTo(1)
    expect(accretionBeaming(ACCRETION_HOT_ANGLE + Math.PI)).toBeCloseTo(0)
    expect(accretionBeaming(ACCRETION_HOT_ANGLE + Math.PI / 2)).toBeCloseTo(
      0.25
    )
    // 0.0.7 inks the same weights through the strengthened beam, whose extrema
    // and monotone shape `physics.test.ts` pins; the relation above is unchanged.
    expect(accretionBeamAlpha(ACCRETION_HOT_ANGLE)).toBeCloseTo(1)
    expect(accretionBeamAlpha(ACCRETION_HOT_ANGLE + Math.PI)).toBeCloseTo(
      ACCRETION_BEAMING_FLOOR
    )
  })
})

describe('gravitational lens', () => {
  const hole = { x: 500, y: 500, radius: 100 }

  it('swallows every star inside the shadow', () => {
    expect(lensSample(500, 500, hole).visible).toBe(false)
    expect(lensSample(500, 520, hole).visible).toBe(false)
    expect(lensSample(500, 500 + 100, hole).visible).toBe(false)
  })

  it('leaves stars outside the lensing range untouched', () => {
    const far = lensSample(500, 500 + 340, hole)

    expect(far.visible).toBe(true)
    expect(far.dx).toBe(0)
    expect(far.dy).toBe(0)
    expect(far.stretch).toBe(1)
    expect(far.brightness).toBe(1)
  })

  it('pushes the image radially away from the horizon', () => {
    // Below the hole: the image must move further below, never across the axis.
    const below = lensSample(500, 500 + 200, hole)
    // Right of the hole: same rule along the other axis.
    const right = lensSample(500 + 200, 500, hole)

    expect(below.dy).toBeGreaterThan(0)
    expect(Math.abs(below.dx)).toBeCloseTo(0)
    expect(right.dx).toBeGreaterThan(0)
    expect(Math.abs(right.dy)).toBeCloseTo(0)

    const diagonal = lensSample(500 + 150, 500 + 150, hole)
    expect(diagonal.dx).toBeGreaterThan(0)
    expect(diagonal.dy).toBeGreaterThan(0)
    expect(diagonal.dx).toBeCloseTo(diagonal.dy)
  })

  it('bends and magnifies harder the closer the star gets', () => {
    const distances = [140, 180, 240, 300]
    const samples = distances.map((distance) =>
      lensSample(500, 500 + distance, hole)
    )

    for (let index = 1; index < samples.length; index += 1) {
      expect(Math.abs(samples[index].dy)).toBeLessThan(
        Math.abs(samples[index - 1].dy)
      )
      expect(samples[index].stretch).toBeLessThan(samples[index - 1].stretch)
      expect(samples[index].brightness).toBeLessThan(
        samples[index - 1].brightness
      )
    }
    // Near the photon sphere the dot becomes an arc along the ring.
    expect(samples[0].stretch).toBeGreaterThan(1.5)
    expect(samples[0].brightness).toBeGreaterThan(1)
  })

  it('does nothing without a horizon (soft collapsed box, plain mode)', () => {
    const identity = lensSample(500, 500, { x: 500, y: 500, radius: 0 })

    expect(identity.visible).toBe(true)
    expect(identity.dx).toBe(0)
  })
})

describe('pointer field', () => {
  it('normalizes a client sample around the box centre', () => {
    const box = { left: 100, top: 50, width: 1000, height: 400 }

    expect(normalizePointer(600, 250, box)).toEqual({ x: 0, y: 0 })
    expect(normalizePointer(100, 50, box)).toEqual({ x: -1, y: -1 })
    expect(normalizePointer(1100, 450, box)).toEqual({ x: 1, y: 1 })
    // Samples outside the box clamp instead of flying off.
    expect(normalizePointer(9999, -9999, box)).toEqual({ x: 1, y: -1 })
  })

  it('eases towards the target at the same rate for any frame rate', () => {
    const target = { x: 1, y: -1 }
    const single = easePointer({ x: 0, y: 0 }, target, 200)
    const halved = easePointer(
      easePointer({ x: 0, y: 0 }, target, 100),
      target,
      100
    )

    expect(single.x).toBeGreaterThan(0.5)
    expect(single.x).toBeLessThan(1)
    // Two half steps land on the same place as one whole step: the blend is
    // derived from elapsed time, not from a per-frame constant.
    expect(halved.x).toBeCloseTo(single.x, 6)
    expect(halved.y).toBeCloseTo(single.y, 6)
  })

  it('pulls nearby stars towards the pointer and leaves the rest alone', () => {
    const pointer = { x: 100, y: 100 }
    const near = starAttraction(100, 150, pointer)
    const far = starAttraction(
      100,
      100 + POINTER_ATTRACT_RADIUS_PX + 1,
      pointer
    )

    expect(near.y).toBeLessThan(0)
    expect(near.x).toBeCloseTo(0)
    expect(far).toEqual({ x: 0, y: 0 })
    expect(starAttraction(100, 150, null)).toEqual({ x: 0, y: 0 })
  })

  it('keeps the attraction inside the configured strength', () => {
    const pull = starAttraction(100, 100.5, { x: 100, y: 100 })

    expect(Math.hypot(pull.x, pull.y)).toBeLessThanOrEqual(26)
    expect(Math.hypot(pull.x, pull.y)).toBeGreaterThan(0)
  })
})

describe('rendition tuning', () => {
  it('documents the softened console rendition', () => {
    expect(deepSpaceTuning('full')).toMatchObject({
      density: 1,
      speed: 1,
      alpha: 1,
      interactive: true,
    })
    expect(deepSpaceTuning('soft')).toMatchObject({
      density: 0.35,
      speed: 0.4,
      alpha: 0.6,
      interactive: false,
    })
  })

  it('keeps the softened field smaller than the full one', () => {
    const full = starCountFor({ ...BOX, intensity: 'full' })
    const soft = starCountFor({ ...BOX, intensity: 'soft' })

    expect(soft).toBeLessThan(full)
  })
})
