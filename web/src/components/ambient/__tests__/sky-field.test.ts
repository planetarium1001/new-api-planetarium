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
  clampDensity,
  DENSITY_MAX,
  DENSITY_MIN,
  galaxyBandPoint,
  seedSpecks,
  seedStars,
  speckCountForViewport,
  SPECK_COUNT_MAX,
  SPECK_COUNT_MIN,
  starCountForViewport,
  STAR_COUNT_MAX,
  STAR_COUNT_MIN,
} from '../lib/sky-field'

/** Deterministic 0..1 generator so seeding is reproducible in tests. */
function seededRandom(seed = 42): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

describe('star field budget', () => {
  it('never seeds more than 132 stars, even on a 5K viewport', () => {
    expect(starCountForViewport(5120, 2880)).toBe(STAR_COUNT_MAX)
    expect(seedStars(5120, 2880, seededRandom()).length).toBe(STAR_COUNT_MAX)
  })

  it('keeps a minimum star density on a phone viewport', () => {
    expect(starCountForViewport(390, 844)).toBe(STAR_COUNT_MIN)
    expect(seedStars(390, 844, seededRandom()).length).toBe(STAR_COUNT_MIN)
  })

  it('keeps the dust layer inside its own ceiling', () => {
    expect(speckCountForViewport(5120, 2880)).toBe(SPECK_COUNT_MAX)
    expect(speckCountForViewport(390, 844)).toBe(SPECK_COUNT_MIN)
    expect(seedSpecks(5120, 2880, seededRandom()).length).toBe(SPECK_COUNT_MAX)
  })

  it('seeds every star inside the viewport', () => {
    const width = 1440
    const height = 900
    for (const star of seedStars(width, height, seededRandom(7))) {
      expect(star.x).toBeGreaterThanOrEqual(0)
      expect(star.x).toBeLessThanOrEqual(width)
      expect(star.y).toBeGreaterThanOrEqual(0)
      expect(star.y).toBeLessThanOrEqual(height)
      expect(star.r).toBeGreaterThan(0)
      expect(star.a).toBeGreaterThan(0)
    }
  })

  it('samples galaxy band points inside the viewport', () => {
    const random = seededRandom(11)
    for (let index = 0; index < 30; index += 1) {
      const point = galaxyBandPoint(1440, 900, 0.11, random)
      expect(point.x).toBeGreaterThanOrEqual(0)
      expect(point.x).toBeLessThanOrEqual(1440)
      expect(point.y).toBeGreaterThanOrEqual(0)
      expect(point.y).toBeLessThanOrEqual(900)
    }
  })
})

describe('particle density multiplier', () => {
  it('reproduces the landing budget exactly when density is 1', () => {
    expect(starCountForViewport(390, 844, 1)).toBe(
      starCountForViewport(390, 844)
    )
    expect(speckCountForViewport(1440, 900, 1)).toBe(
      speckCountForViewport(1440, 900)
    )
  })

  it('halves the phone budget at the app density of 0.6', () => {
    const full = starCountForViewport(390, 844)
    const phone = starCountForViewport(390, 844, 0.6)

    expect(phone).toBeLessThan(full)
    expect(phone).toBe(Math.round(STAR_COUNT_MIN * 0.6))
    expect(seedStars(390, 844, seededRandom(3), 0.6).length).toBe(phone)
    expect(seedSpecks(390, 844, seededRandom(3), 0.6).length).toBe(
      Math.round(SPECK_COUNT_MIN * 0.6)
    )
  })

  it('never exceeds the hard particle ceiling at any density', () => {
    for (const density of [1, 0.6, 0.25]) {
      expect(starCountForViewport(5120, 2880, density)).toBeLessThanOrEqual(
        STAR_COUNT_MAX
      )
      expect(speckCountForViewport(5120, 2880, density)).toBeLessThanOrEqual(
        SPECK_COUNT_MAX
      )
    }
  })

  it('clamps an out-of-range or non-finite density into the supported band', () => {
    expect(clampDensity(0)).toBe(DENSITY_MIN)
    expect(clampDensity(4)).toBe(DENSITY_MAX)
    expect(clampDensity(Number.NaN)).toBe(DENSITY_MAX)
  })
})
