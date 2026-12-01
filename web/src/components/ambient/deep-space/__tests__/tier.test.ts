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
 * PRD ac-7 / ac-14: the black hole has three device tiers and no jump between
 * them.
 *
 * The scene is a pure function of the box, so the whole contract is asserted here
 * without a canvas: the discrete classification, the ±48px transition band, the
 * continuity of the anchor across both breakpoints, and the three viewports the
 * user actually reported on (a phone, an iPad portrait and a laptop).
 */
import { describe, expect, it } from 'vitest'

import { MOBILE_MAX_WIDTH, TABLET_MAX_WIDTH } from '../../lib/ambient-motion'
import {
  AMBIENT_MOBILE_QUERY,
  AMBIENT_TABLET_QUERY,
} from '../../use-ambient-motion'
import {
  BLACK_HOLE_MAX_RADIUS_PX,
  BLACK_HOLE_MIN_RADIUS_PX,
  DEEP_SPACE_BRAND_BREAKPOINT,
  DEEP_SPACE_BRAND_SINGLE_COLUMN,
  DEEP_SPACE_BRAND_TRANSITION_SPAN_PX,
  DEEP_SPACE_BRAND_TWO_COLUMN,
  DEEP_SPACE_SCOPED_ANCHOR,
  DEEP_SPACE_SCOPED_RADIUS_RATIO,
  DEEP_SPACE_SOFT_ANCHOR,
  DEEP_SPACE_TIERS,
  DEEP_SPACE_TIER_BREAKPOINTS,
  DEEP_SPACE_TIER_TRANSITION_SPAN_PX,
  deepSpaceAnchorAt,
  deepSpaceBrandTargetAt,
  deepSpaceTargetAt,
  deepSpaceTierBlendAt,
  deepSpaceTierForWidth,
  placeBlackHole,
  radiusRatioByTier,
  type DeepSpaceTier,
} from '../deep-space-field'

/** The desktop box the hero table is quoted against. */
const REPORTED_BOX = { width: 1440, height: 900 }

/** The three viewports the report was about, plus their expected tier. */
const REPORTED_VIEWPORTS: {
  width: number
  height: number
  tier: DeepSpaceTier
}[] = [
  { width: 390, height: 844, tier: 'compact' },
  { width: 820, height: 1180, tier: 'medium' },
  { width: 1440, height: 900, tier: 'wide' },
]

/** Read the transition band at a width, failing loudly when there is none. */
function blendAt(width: number) {
  const blend = deepSpaceTierBlendAt(width)
  if (!blend) throw new Error(`expected a transition band at ${width}px`)
  return blend
}

describe('device tier classification', () => {
  it('splits the viewport width at 768 and 1200 px', () => {
    expect(DEEP_SPACE_TIER_BREAKPOINTS).toEqual({ compact: 768, wide: 1200 })
    expect(deepSpaceTierForWidth(320)).toBe('compact')
    expect(deepSpaceTierForWidth(390)).toBe('compact')
    expect(deepSpaceTierForWidth(767)).toBe('compact')
    expect(deepSpaceTierForWidth(768)).toBe('medium')
    expect(deepSpaceTierForWidth(820)).toBe('medium')
    expect(deepSpaceTierForWidth(1024)).toBe('medium')
    expect(deepSpaceTierForWidth(1199)).toBe('medium')
    expect(deepSpaceTierForWidth(1200)).toBe('wide')
    expect(deepSpaceTierForWidth(1440)).toBe('wide')
    expect(deepSpaceTierForWidth(5120)).toBe('wide')
  })

  it('treats a missing or negative width as the narrowest tier', () => {
    expect(deepSpaceTierForWidth(Number.NaN)).toBe('compact')
    expect(deepSpaceTierForWidth(Number.POSITIVE_INFINITY)).toBe('wide')
    expect(deepSpaceTierForWidth(-10)).toBe('compact')
    expect(deepSpaceTierForWidth(0)).toBe('compact')
  })

  it('uses the same boundaries as the media queries the scene listens to', () => {
    // The tier table is authored in min-width breakpoints, the queries in
    // max-width ones: 767/1199 must stay `breakpoint - 1`.
    expect(MOBILE_MAX_WIDTH).toBe(DEEP_SPACE_TIER_BREAKPOINTS.compact - 1)
    expect(TABLET_MAX_WIDTH).toBe(DEEP_SPACE_TIER_BREAKPOINTS.wide - 1)
    expect(AMBIENT_MOBILE_QUERY).toBe(`(max-width: ${MOBILE_MAX_WIDTH}px)`)
    expect(AMBIENT_TABLET_QUERY).toBe(`(max-width: ${TABLET_MAX_WIDTH}px)`)
  })
})

describe('tier transition band', () => {
  it('fills the 96px before each breakpoint and nothing else', () => {
    // Half-open band `[breakpoint - 96, breakpoint)`: the breakpoint itself already
    // belongs to the next tier, which is what puts 768px on the tablet anchor.
    expect(DEEP_SPACE_TIER_TRANSITION_SPAN_PX).toBe(96)
    expect(deepSpaceTierBlendAt(671)).toBeNull()
    expect(deepSpaceTierBlendAt(672)).not.toBeNull()
    expect(deepSpaceTierBlendAt(767)).not.toBeNull()
    expect(deepSpaceTierBlendAt(768)).toBeNull()
    expect(deepSpaceTierBlendAt(1103)).toBeNull()
    expect(deepSpaceTierBlendAt(1104)).not.toBeNull()
    expect(deepSpaceTierBlendAt(1199)).not.toBeNull()
    expect(deepSpaceTierBlendAt(1200)).toBeNull()
  })

  it('interpolates the two tiers that meet at the breakpoint', () => {
    expect(blendAt(672)).toEqual({ from: 'compact', to: 'medium', ratio: 0 })
    expect(blendAt(720).ratio).toBeCloseTo(0.5)
    expect(blendAt(767).ratio).toBeCloseTo(95 / 96)
    expect(blendAt(1104)).toEqual({ from: 'medium', to: 'wide', ratio: 0 })
    expect(blendAt(1199).ratio).toBeCloseTo(95 / 96)
  })
})

describe('tier continuity', () => {
  it('never steps the anchor by more than 1 % of the height at a breakpoint', () => {
    // PRD ac-7: the 0.0.6 boolean produced a ~210px jump at 768px.
    for (const height of [844, 900, 1180]) {
      for (const [before, after] of [
        [767, 768],
        [1199, 1200],
      ] as const) {
        const left = placeBlackHole({
          width: before,
          height,
          intensity: 'full',
        })
        const right = placeBlackHole({
          width: after,
          height,
          intensity: 'full',
        })

        expect(Math.abs(right.y - left.y)).toBeLessThanOrEqual(height * 0.01)
        expect(Math.abs(right.x - left.x)).toBeLessThanOrEqual(height * 0.01)
        // The radius moves by a fraction of a pixel, because only its ratio moves.
        expect(Math.abs(right.radius - left.radius)).toBeLessThanOrEqual(1)
      }
    }
  })

  it('moves the anchor monotonically and smoothly through the first band', () => {
    // The discrete tables are 0.32H apart; one px of viewport width may only move
    // a 96th of that, which is what makes the crossing invisible.
    const perPixel = 0.32 / DEEP_SPACE_TIER_TRANSITION_SPAN_PX + 1e-9
    let previous = deepSpaceAnchorAt(671).y
    expect(previous).toBeCloseTo(DEEP_SPACE_TIERS.compact.y)
    for (let width = 672; width <= 767; width += 1) {
      const current = deepSpaceAnchorAt(width).y
      expect(current).toBeGreaterThanOrEqual(previous)
      expect(current - previous).toBeLessThanOrEqual(perPixel)
      previous = current
    }
    // 767 is 98.9 % of the way to the tablet anchor, and 768 is the anchor.
    expect(deepSpaceAnchorAt(767).y).toBeCloseTo(DEEP_SPACE_TIERS.medium.y, 1)
    expect(deepSpaceAnchorAt(768).y).toBeCloseTo(DEEP_SPACE_TIERS.medium.y)
  })

  it('moves the anchor monotonically and smoothly through the second band', () => {
    const perPixel = 0.18 / DEEP_SPACE_TIER_TRANSITION_SPAN_PX + 1e-9
    let previous = deepSpaceAnchorAt(1103).y
    expect(previous).toBeCloseTo(DEEP_SPACE_TIERS.medium.y)
    for (let width = 1104; width <= 1199; width += 1) {
      const current = deepSpaceAnchorAt(width).y
      // The anchor rises from the tablet value to the desktop one.
      expect(current).toBeLessThanOrEqual(previous)
      expect(previous - current).toBeLessThanOrEqual(perPixel)
      previous = current
    }
    expect(deepSpaceAnchorAt(1199).y).toBeCloseTo(DEEP_SPACE_TIERS.wide.y, 1)
    expect(deepSpaceAnchorAt(1200).y).toBeCloseTo(DEEP_SPACE_TIERS.wide.y)
  })
})

describe('the reported viewports', () => {
  it.each(REPORTED_VIEWPORTS)(
    'keeps the $tier horizon visible inside $width×$height',
    (viewport) => {
      const { width, height, tier } = viewport
      const table = DEEP_SPACE_TIERS[tier]
      const hole = placeBlackHole({ width, height, intensity: 'full' })

      expect(deepSpaceTierForWidth(width)).toBe(tier)
      expect(hole.visible).toBe(true)
      expect(hole.x).toBeCloseTo(width * table.x)
      expect(hole.y).toBeCloseTo(height * table.y)
      expect(hole.radius).toBeCloseTo(Math.min(width, height) * table.full)
      expect(hole.radius).toBeGreaterThanOrEqual(BLACK_HOLE_MIN_RADIUS_PX)
      expect(hole.radius).toBeLessThanOrEqual(BLACK_HOLE_MAX_RADIUS_PX)
      // The shadow never leaves the box the scene paints into (ac-7).
      expect(hole.x - hole.radius).toBeGreaterThanOrEqual(0)
      expect(hole.x + hole.radius).toBeLessThanOrEqual(width)
      expect(hole.y - hole.radius).toBeGreaterThanOrEqual(0)
      expect(hole.y + hole.radius).toBeLessThanOrEqual(height)
    }
  )

  it('drops the tablet horizon below the fold centre (the reported bug)', () => {
    const hole = placeBlackHole({ width: 820, height: 1180, intensity: 'full' })

    // The 768–1199 band used to take the desktop anchor (0.44H), which is what
    // made the hole sit "too high" on a tablet; ac-14 asks for at least 0.60H.
    expect(hole.y / 1180).toBeGreaterThanOrEqual(0.6)
    expect(DEEP_SPACE_TIERS.medium.y).toBeGreaterThanOrEqual(0.6)
  })

  it('gives 768×1024 (iPad portrait) the tablet anchor', () => {
    // The width the report is about: a centred transition band used to leave it at
    // 0.46H, i.e. 0.02H from the old desktop anchor, so the complaint survived.
    const hole = placeBlackHole({ width: 768, height: 1024, intensity: 'full' })

    expect(hole.y / 1024).toBeGreaterThanOrEqual(0.6)
    expect(hole.y / 1024).toBeLessThanOrEqual(0.64)
    expect(hole.x / 768).toBeCloseTo(DEEP_SPACE_TIERS.medium.x)
    expect(hole.radius).toBeCloseTo(768 * DEEP_SPACE_TIERS.medium.full)
  })

  it('keeps the wide horizon right of 0.68 of the width', () => {
    const hole = placeBlackHole({ width: 1440, height: 900, intensity: 'full' })

    expect(hole.x / 1440).toBeGreaterThanOrEqual(0.68)
    expect(DEEP_SPACE_TIERS.wide.x).toBeGreaterThanOrEqual(0.68)
  })

  it('keeps the phone horizon above the single content column', () => {
    const hole = placeBlackHole({ width: 390, height: 844, intensity: 'full' })

    expect(hole.y / 844).toBeCloseTo(0.3)
    expect(hole.y / 844).toBeLessThan(DEEP_SPACE_TIERS.medium.y)
  })
})

describe('soft and scoped tables', () => {
  it('keeps the softened console anchor and tiers its radius', () => {
    expect(DEEP_SPACE_SOFT_ANCHOR).toEqual({ x: 0.78, y: 0.28 })
    expect(radiusRatioByTier('soft', 'compact', false)).toBe(0.066)
    expect(radiusRatioByTier('soft', 'medium', false)).toBe(0.074)
    expect(radiusRatioByTier('soft', 'wide', false)).toBe(0.078)
    // The console hole is always smaller than the hero one of the same tier.
    for (const tier of ['compact', 'medium', 'wide'] as const) {
      expect(radiusRatioByTier('soft', tier, false)).toBeLessThan(
        radiusRatioByTier('full', tier, false)
      )
    }
    for (const width of [390, 820, 1440]) {
      expect(deepSpaceTargetAt(width, 'soft', false).anchor).toEqual(
        DEEP_SPACE_SOFT_ANCHOR
      )
    }
  })

  it('keeps the scoped column table from 0.0.6', () => {
    expect(DEEP_SPACE_SCOPED_ANCHOR).toEqual({ x: 0.6, y: 0.26 })
    expect(DEEP_SPACE_SCOPED_RADIUS_RATIO).toBe(0.085)
    for (const width of [390, 820, 1440]) {
      const target = deepSpaceTargetAt(width, 'full', true)

      expect(target.anchor).toEqual(DEEP_SPACE_SCOPED_ANCHOR)
      expect(target.radiusRatio).toBe(DEEP_SPACE_SCOPED_RADIUS_RATIO)
    }
  })

  it('keeps every tier ratio inside the documented range', () => {
    for (const intensity of ['full', 'soft'] as const) {
      const ratios = (['compact', 'medium', 'wide'] as const).map((tier) =>
        radiusRatioByTier(intensity, tier, false)
      )

      expect(ratios[0]).toBeLessThan(ratios[2])
      expect(ratios[1]).toBeLessThan(ratios[2])
      expect(ratios.every((ratio) => ratio > 0 && ratio < 0.2)).toBe(true)
    }
  })
})

describe('auth brand placement', () => {
  it('keeps the horizon inside the left 45 % column from 1024px', () => {
    for (const [width, height] of [
      [1024, 768],
      [1280, 800],
      [1440, 900],
      [1920, 1080],
    ] as const) {
      const hole = placeBlackHole({
        width,
        height,
        intensity: 'full',
        placement: 'brand',
      })

      expect(hole.visible).toBe(true)
      expect(hole.x / width).toBeCloseTo(DEEP_SPACE_BRAND_TWO_COLUMN.x)
      // The glass form panel starts at 45 % of the width: the horizon stays left
      // of that seam, so the brand column keeps its signboard.
      expect(hole.x + hole.radius).toBeLessThanOrEqual(width * 0.45)
      expect(hole.radius).toBeCloseTo(
        Math.min(width, height) * DEEP_SPACE_BRAND_TWO_COLUMN.radius
      )
    }
  })

  it('lifts the horizon above the single centred column below 1024px', () => {
    for (const [width, height] of [
      [390, 844],
      [820, 1180],
      // In-band widths (the band is `[896, 1024)`). The old suite stopped at 895,
      // one pixel *outside* it, so it passed without ever exercising the blend the
      // audit found broken: at 1015×1000 the lerped y put the horizon inside the
      // glass panel. These are the band's three quarters, against both a short and
      // a tall window.
      [900, 768],
      [900, 1024],
      [960, 768],
      [960, 1024],
      [1015, 768],
      [1015, 1024],
    ] as const) {
      const hole = placeBlackHole({
        width,
        height,
        intensity: 'full',
        placement: 'brand',
      })

      expect(hole.y / height).toBeCloseTo(DEEP_SPACE_BRAND_SINGLE_COLUMN.y)
      expect(hole.y - hole.radius).toBeGreaterThanOrEqual(0)
      // The form panel of the single-column layout starts around 0.24H.
      expect(hole.y + hole.radius).toBeLessThan(height * 0.24)
    }
  })

  it('steps into the brand column at 1024 without sliding its neighbours', () => {
    const before = placeBlackHole({
      width: 1023,
      height: 900,
      intensity: 'full',
      placement: 'brand',
    })
    const after = placeBlackHole({
      width: 1024,
      height: 900,
      intensity: 'full',
      placement: 'brand',
    })

    // x and the radius are continuous across the breakpoint (≤3 % of the width):
    // only y swaps, on the same frame the CSS `lg` layout flips from the single
    // centred column to the two-column split.
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1024 * 0.03)
    expect(Math.abs(after.x / 1024 - before.x / 1023)).toBeLessThanOrEqual(0.03)
    expect(
      Math.abs(after.radius - before.radius) / before.radius
    ).toBeLessThanOrEqual(0.03)
    expect(before.y / 900).toBeCloseTo(DEEP_SPACE_BRAND_SINGLE_COLUMN.y)
    expect(after.y / 900).toBeCloseTo(DEEP_SPACE_BRAND_TWO_COLUMN.y)
  })

  it('keeps the hole inside the 45 % brand column on both sides of 1024', () => {
    for (const width of [1023, 1024, 1025]) {
      for (const height of [768, 900, 1024]) {
        const hole = placeBlackHole({
          width,
          height,
          intensity: 'full',
          placement: 'brand',
        })

        expect(hole.x + hole.radius).toBeLessThanOrEqual(width * 0.45)
      }
    }
  })

  it('interpolates x and the radius through the 128px band before 1024', () => {
    const band =
      DEEP_SPACE_BRAND_BREAKPOINT - DEEP_SPACE_BRAND_TRANSITION_SPAN_PX

    expect(DEEP_SPACE_BRAND_TRANSITION_SPAN_PX).toBe(128)
    expect(deepSpaceBrandTargetAt(band - 1).anchor).toEqual({
      x: DEEP_SPACE_BRAND_SINGLE_COLUMN.x,
      y: DEEP_SPACE_BRAND_SINGLE_COLUMN.y,
    })
    // The band starts at the single-column bracket: x and radius have not moved.
    expect(deepSpaceBrandTargetAt(band).anchor.x).toBeCloseTo(
      DEEP_SPACE_BRAND_SINGLE_COLUMN.x
    )
    expect(deepSpaceBrandTargetAt(band).radiusRatio).toBeCloseTo(
      DEEP_SPACE_BRAND_SINGLE_COLUMN.radius
    )
    const left = placeBlackHole({
      width: 1015,
      height: 900,
      intensity: 'full',
      placement: 'brand',
    })
    const right = placeBlackHole({
      width: 1025,
      height: 900,
      intensity: 'full',
      placement: 'brand',
    })
    // Continuous across the breakpoint: less than 3 % of the width per 10px step.
    expect(Math.abs(left.x / 1015 - right.x / 1025)).toBeLessThanOrEqual(0.03)
    // ...and the breakpoint itself already carries the two-column anchor.
    const atBreakpoint = placeBlackHole({
      width: 1024,
      height: 900,
      intensity: 'full',
      placement: 'brand',
    })
    expect(atBreakpoint.x / 1024).toBeCloseTo(DEEP_SPACE_BRAND_TWO_COLUMN.x)
  })

  it('keeps the hero placement when none is asked for', () => {
    const implicit = placeBlackHole({ ...REPORTED_BOX, intensity: 'full' })
    const hero = placeBlackHole({
      ...REPORTED_BOX,
      intensity: 'full',
      placement: 'hero',
    })
    const brand = placeBlackHole({
      ...REPORTED_BOX,
      intensity: 'full',
      placement: 'brand',
    })

    expect(implicit).toEqual(hero)
    expect(brand).not.toEqual(hero)
  })

  it('ignores the tier table and the rendition for the brand bracket', () => {
    const narrow = deepSpaceBrandTargetAt(820)
    const wide = deepSpaceBrandTargetAt(1440)

    expect(narrow.anchor).toEqual({
      x: DEEP_SPACE_BRAND_SINGLE_COLUMN.x,
      y: DEEP_SPACE_BRAND_SINGLE_COLUMN.y,
    })
    expect(wide.anchor).toEqual({
      x: DEEP_SPACE_BRAND_TWO_COLUMN.x,
      y: DEEP_SPACE_BRAND_TWO_COLUMN.y,
    })
    // Soft and scoped auth renditions (no consumer today) get the same bracket.
    expect(deepSpaceTargetAt(1440, 'soft', false, 'brand')).toEqual(wide)
    expect(deepSpaceTargetAt(1440, 'full', true, 'brand')).toEqual(wide)
  })
})
