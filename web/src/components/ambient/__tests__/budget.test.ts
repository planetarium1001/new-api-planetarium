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
 * PRD ac-4 / ac-6: the performance budget of the shared backdrop.
 *
 * Stars ≤132, dust ≤150, constellations ≤3 groups / 14 segments / 17 nodes,
 * device pixel ratio ≤2, half-resolution ink canvas, 30fps app cadence with a
 * 20fps idle cadence, phone density 0.6 and the visibility pause.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  DEEP_SPACE_DPR_MAX,
  DEEP_SPACE_TUNING,
  MOBILE_STAR_BUDGET_MAX,
  SOFT_STAR_BUDGET_MAX,
  STAR_BUDGET_MAX,
  STAR_COUNT_MIN,
  STAR_FIELD_MIN_BOX_PX,
  deepSpaceTuning,
  starCountFor,
} from '../deep-space/deep-space-field'
import {
  DEEP_SPACE_FULL_CADENCE_FPS,
  DEEP_SPACE_IDLE_CADENCE_FPS,
  DEEP_SPACE_IDLE_SLOWDOWN_MS,
  DEEP_SPACE_SOFT_CADENCE_FPS,
  deepSpaceCadenceFps,
  deepSpaceFrameInterval,
} from '../deep-space/deep-space-loop'
import {
  APP_CADENCE_FPS,
  IDLE_CADENCE_FPS,
  IDLE_SLOWDOWN_MS,
  MOBILE_DENSITY,
  MOBILE_MAX_WIDTH,
} from '../lib/ambient-motion'
import {
  CONSTELLATION_LIMITS,
  CONSTELLATIONS,
  constellationPlacements,
} from '../lib/constellations'
import { DPR_MAX, SkyDustLayer } from '../lib/sky-dust-layer'
import {
  seedSpecks,
  seedStars,
  SPECK_COUNT_MAX,
  STAR_COUNT_MAX,
} from '../lib/sky-field'
import { INK_SCALE, SkyInkLayer } from '../lib/sky-ink-layer'
import {
  ambientDensityFor,
  AMBIENT_FINE_POINTER_QUERY,
  AMBIENT_MOBILE_QUERY,
  AMBIENT_REDUCED_MOTION_QUERY,
} from '../use-ambient-motion'
import {
  createStubCanvasContext,
  installCanvasStubHooks,
  resetDocumentHidden,
} from './test-support'

installCanvasStubHooks()

afterEach(() => {
  resetDocumentHidden()
  vi.unstubAllGlobals()
})

describe('particle budget', () => {
  it('keeps the star layer at or below 132 particles on a 5K viewport', () => {
    expect(STAR_COUNT_MAX).toBe(132)
    expect(seedStars(5120, 2880).length).toBeLessThanOrEqual(132)
    expect(seedStars(5120, 2880, Math.random, 0.6).length).toBeLessThanOrEqual(
      132
    )
  })

  it('keeps the dust layer at or below 150 particles on a 5K viewport', () => {
    expect(SPECK_COUNT_MAX).toBe(150)
    expect(seedSpecks(5120, 2880).length).toBeLessThanOrEqual(150)
  })
})

describe('constellation budget', () => {
  it('keeps three groups of 14 segments and 17 nodes', () => {
    expect(CONSTELLATIONS).toHaveLength(CONSTELLATION_LIMITS.shapes)

    let segments = 0
    let nodes = 0
    for (const shape of CONSTELLATIONS) {
      segments += shape.segments.length
      nodes += shape.nodes.length
    }
    expect(segments).toBe(CONSTELLATION_LIMITS.segments)
    expect(nodes).toBe(CONSTELLATION_LIMITS.nodes)
  })

  it('places every group inside a full-viewport canvas', () => {
    for (const placement of constellationPlacements(1440, 900)) {
      expect(placement.x).toBeGreaterThanOrEqual(0)
      expect(placement.y).toBeGreaterThanOrEqual(0)
      expect(placement.x + placement.width).toBeLessThanOrEqual(1440)
      expect(placement.y + placement.height).toBeLessThanOrEqual(900)
    }
  })

  it('drops the groups on a canvas too short to hold them', () => {
    // The collapsed auth brand bar is ~56px tall.
    expect(constellationPlacements(390, 56)).toHaveLength(0)
  })

  it('drops the third group on a phone viewport', () => {
    const ids = constellationPlacements(390, 844).map((group) => group.id)
    expect(ids).toEqual(['pl-const-a', 'pl-const-b'])
  })
})

describe('canvas resolution budget', () => {
  it('caps the dust canvas device pixel ratio at 2', () => {
    vi.stubGlobal('devicePixelRatio', 3)
    const canvas = document.createElement('canvas')
    const layer = new SkyDustLayer(canvas)

    layer.resize(1440, 900)

    expect(DPR_MAX).toBe(2)
    expect(canvas.width).toBe(1440 * 2)
    expect(canvas.height).toBe(900 * 2)
  })

  it('renders the ink canvas at half resolution', () => {
    const canvas = document.createElement('canvas')
    const layer = new SkyInkLayer(canvas)

    layer.resize(1440, 900)

    expect(INK_SCALE).toBe(0.5)
    expect(canvas.width).toBe(720)
    expect(canvas.height).toBe(450)
  })
})

describe('cadence and density budgets', () => {
  it('ticks the app backdrop at 30fps', () => {
    expect(APP_CADENCE_FPS).toBe(30)
  })

  it('drops to a slower idle cadence once the pointer rests', () => {
    expect(IDLE_CADENCE_FPS).toBe(20)
    expect(IDLE_CADENCE_FPS).toBeLessThan(APP_CADENCE_FPS)
    expect(IDLE_SLOWDOWN_MS).toBeGreaterThan(1000)
  })

  it('drops the particle density to 0.6 on phones', () => {
    expect(MOBILE_DENSITY).toBe(0.6)
    expect(MOBILE_MAX_WIDTH).toBe(767)
    expect(ambientDensityFor(true)).toBe(0.6)
    expect(ambientDensityFor(false)).toBe(1)
  })

  it('queries the reduced-motion and phone media features', () => {
    expect(AMBIENT_REDUCED_MOTION_QUERY).toBe(
      '(prefers-reduced-motion: reduce)'
    )
    expect(AMBIENT_MOBILE_QUERY).toBe(`(max-width: ${MOBILE_MAX_WIDTH}px)`)
  })

  it('only accepts a fine hovering pointer for the constellation interaction', () => {
    expect(AMBIENT_FINE_POINTER_QUERY).toBe(
      '(hover: hover) and (pointer: fine)'
    )
  })
})

describe('layer lifecycle budget', () => {
  it('paints nothing after the layer is destroyed', () => {
    const fillSpy = vi.fn()
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => ({ ...createStubCanvasContext(), fill: fillSpy }),
    })
    const dust = new SkyDustLayer(document.createElement('canvas'))
    dust.resize(1440, 900)
    dust.draw(1000, null, false)
    expect(fillSpy).toHaveBeenCalled()

    fillSpy.mockClear()
    dust.destroy()
    dust.draw(1000, null, false)

    // A destroyed layer holds no particles, so a late frame is a no-op instead
    // of repainting a canvas nobody owns any more.
    expect(fillSpy).not.toHaveBeenCalled()
  })
})

/** Viewports the deep-space budget is asserted against. */
const DEEP_SPACE_VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 5120, height: 2880 },
  { width: 1024, height: 720 },
  { width: 390, height: 844 },
] as const

describe('deep space budget', () => {
  it('caps the full field at 900 particles on a 5K viewport', () => {
    expect(STAR_BUDGET_MAX).toBe(900)
    expect(
      starCountFor({ intensity: 'full', width: 5120, height: 2880 })
    ).toBeLessThanOrEqual(STAR_BUDGET_MAX)
    expect(
      starCountFor({ intensity: 'full', width: 5120, height: 2880 })
    ).toBeGreaterThan(0)
  })

  it('caps the softened console field at 320 particles', () => {
    expect(SOFT_STAR_BUDGET_MAX).toBe(320)
    for (const viewport of DEEP_SPACE_VIEWPORTS) {
      expect(
        starCountFor({ intensity: 'soft', ...viewport })
      ).toBeLessThanOrEqual(SOFT_STAR_BUDGET_MAX)
    }
  })

  it('caps every phone field at 260 particles', () => {
    expect(MOBILE_STAR_BUDGET_MAX).toBe(260)
    for (const intensity of ['full', 'soft'] as const) {
      for (const viewport of DEEP_SPACE_VIEWPORTS) {
        expect(
          starCountFor({ intensity, ...viewport, mobile: true })
        ).toBeLessThanOrEqual(MOBILE_STAR_BUDGET_MAX)
      }
    }
  })

  it('keeps a legible floor and a strictly lighter softened field', () => {
    expect(STAR_COUNT_MIN).toBeGreaterThan(0)
    for (const viewport of DEEP_SPACE_VIEWPORTS) {
      const full = starCountFor({ intensity: 'full', ...viewport })
      const soft = starCountFor({ intensity: 'soft', ...viewport })
      expect(full).toBeGreaterThanOrEqual(STAR_COUNT_MIN)
      expect(soft).toBeGreaterThanOrEqual(Math.min(STAR_COUNT_MIN, full))
      expect(soft).toBeLessThan(full)
      expect(
        starCountFor({ intensity: 'full', ...viewport, mobile: true })
      ).toBeLessThanOrEqual(full)
    }
  })

  it('separates the two renditions by the documented multipliers', () => {
    expect(deepSpaceTuning('full')).toEqual({
      density: 1,
      speed: 1,
      alpha: 1,
      interactive: true,
      decoration: 1,
    })
    // Design §3: soft = particles ×0.35, speed ×0.4, opacity ×0.6, no halo.
    expect(DEEP_SPACE_TUNING.soft.density).toBe(0.35)
    expect(DEEP_SPACE_TUNING.soft.speed).toBe(0.4)
    expect(DEEP_SPACE_TUNING.soft.alpha).toBe(0.6)
    expect(DEEP_SPACE_TUNING.soft.interactive).toBe(false)
  })

  it('runs the scene at 30fps full and 24fps softened', () => {
    expect(DEEP_SPACE_FULL_CADENCE_FPS).toBe(30)
    expect(DEEP_SPACE_SOFT_CADENCE_FPS).toBe(24)
    expect(deepSpaceCadenceFps('full')).toBe(30)
    expect(deepSpaceCadenceFps('soft')).toBe(24)
    // The console scene is deliberately slower than the full hero scene.
    expect(DEEP_SPACE_SOFT_CADENCE_FPS).toBeLessThan(
      DEEP_SPACE_FULL_CADENCE_FPS
    )
    expect(deepSpaceFrameInterval(0)).toBe(1000)
    expect(deepSpaceFrameInterval(1000)).toBe(1000 / 120)
  })

  it('drops to a slower idle cadence once the pointer rests', () => {
    expect(DEEP_SPACE_IDLE_CADENCE_FPS).toBe(20)
    expect(DEEP_SPACE_IDLE_CADENCE_FPS).toBeLessThan(
      DEEP_SPACE_SOFT_CADENCE_FPS
    )
    expect(DEEP_SPACE_IDLE_SLOWDOWN_MS).toBeGreaterThan(1000)
  })

  it('scales a collapsed strip down instead of inflating it', () => {
    // The auth brand column collapses to a ~56px bar below `lg`; the field must
    // stay a sprinkling of stars there, not a dense band.
    expect(STAR_FIELD_MIN_BOX_PX).toBeGreaterThan(56)
    const strip = starCountFor({ intensity: 'full', width: 648, height: 56 })
    const panel = starCountFor({ intensity: 'full', width: 648, height: 900 })
    expect(strip).toBeGreaterThan(0)
    expect(strip).toBeLessThan(STAR_COUNT_MIN)
    expect(strip).toBeLessThan(panel / 4)
  })

  it('caps the device pixel ratio of the scene canvas at 2', () => {
    expect(DEEP_SPACE_DPR_MAX).toBe(2)
    expect(DEEP_SPACE_DPR_MAX).toBe(DPR_MAX)
  })
})
