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
 * Deterministic field data for the star-dust canvas layer.
 *
 * Seeding is a pure function of the viewport size so the particle budget can be
 * asserted in tests without a browser: the dense "stars" layer never exceeds
 * `STAR_COUNT_MAX` (132) regardless of the viewport, which is the performance
 * budget of the landing background.
 */

/** Hard ceiling for the twinkling star layer. */
export const STAR_COUNT_MAX = 132
export const STAR_COUNT_MIN = 60
/** Hard ceiling for the finer, dimmer dust layer. */
export const SPECK_COUNT_MAX = 150
export const SPECK_COUNT_MIN = 70

const TAU = Math.PI * 2
const BAND_SHARE = 0.45
const BAND_SEED_ATTEMPTS = 12

export interface Star {
  x: number
  y: number
  z: number
  r: number
  a: number
  ph: number
  sp: number
  alt: boolean
  big: boolean
  vx: number
  vy: number
}

export interface Speck {
  x: number
  y: number
  z: number
  r: number
  a: number
  ph: number
  sp: number
  alt: boolean
  vx: number
  vy: number
}

/** Slowly breathing colour blob painted on the half-resolution ink canvas. */
export interface AmbientGlow {
  x: number
  y: number
  r: number
  a: number
  /** Index into the ink palette. */
  color: number
  ax: number
  ay: number
  sx: number
  sy: number
  ph: number
}

/** Fixed breathing blobs; positions are viewport ratios. */
export const AMBIENT_GLOWS: readonly AmbientGlow[] = [
  {
    x: 0.72,
    y: 0.28,
    r: 0.19,
    a: 0.085,
    color: 0,
    ax: 0.045,
    ay: 0.03,
    sx: 0.00021,
    sy: 0.00017,
    ph: 0.4,
  },
  {
    x: 0.87,
    y: 0.62,
    r: 0.25,
    a: 0.075,
    color: 2,
    ax: 0.038,
    ay: 0.04,
    sx: 0.00017,
    sy: 0.00023,
    ph: 2.1,
  },
  {
    x: 0.63,
    y: 0.8,
    r: 0.17,
    a: 0.08,
    color: 1,
    ax: 0.04,
    ay: 0.028,
    sx: 0.00025,
    sy: 0.00014,
    ph: 4.2,
  },
  {
    x: 0.95,
    y: 0.14,
    r: 0.15,
    a: 0.07,
    color: 0,
    ax: 0.028,
    ay: 0.04,
    sx: 0.0002,
    sy: 0.00026,
    ph: 1.2,
  },
  {
    x: 0.54,
    y: 0.16,
    r: 0.14,
    a: 0.055,
    color: 2,
    ax: 0.03,
    ay: 0.024,
    sx: 0.00015,
    sy: 0.0002,
    ph: 3.3,
  },
  {
    x: 0.82,
    y: 0.9,
    r: 0.18,
    a: 0.07,
    color: 1,
    ax: 0.028,
    ay: 0.032,
    sx: 0.00023,
    sy: 0.00019,
    ph: 5.1,
  },
  {
    x: 0.18,
    y: 0.9,
    r: 0.2,
    a: 0.06,
    color: 1,
    ax: 0.035,
    ay: 0.025,
    sx: 0.00018,
    sy: 0.00022,
    ph: 2.7,
  },
  {
    x: 0.94,
    y: 0.4,
    r: 0.14,
    a: 0.06,
    color: 0,
    ax: 0.024,
    ay: 0.03,
    sx: 0.00022,
    sy: 0.00016,
    ph: 6.0,
  },
]

export interface Point {
  x: number
  y: number
}

/**
 * Sample a point near the galaxy band axis (≈ -19°).
 *
 * The three-randoms offset clusters samples towards the axis, so the band reads
 * as a dusty ridge instead of a hard line; the axis runs from the upper left to
 * the lower right of the viewport.
 */
export function galaxyBandPoint(
  width: number,
  height: number,
  spread: number,
  random: () => number = Math.random
): Point {
  const cx = width * 0.57
  const cy = height * 0.44
  const dx = 0.945
  const dy = -0.325
  const span = Math.hypot(width, height) * 0.62
  for (let attempt = 0; attempt < BAND_SEED_ATTEMPTS; attempt += 1) {
    const t = (random() * 2 - 1) * span
    const offset = (random() + random() + random() - 1.5) * spread * height
    const x = cx + dx * t - dy * offset
    const y = cy + dy * t + dx * offset
    if (x > 6 && x < width - 6 && y > 6 && y < height - 6) {
      return { x, y }
    }
  }
  return { x: random() * width, y: random() * height }
}

function samplePoint(
  width: number,
  height: number,
  spread: number,
  random: () => number
): Point {
  if (random() < BAND_SHARE) {
    return galaxyBandPoint(width, height, spread, random)
  }
  return { x: random() * width, y: random() * height }
}

/**
 * Particle density multiplier bounds.
 *
 * The app variant runs the same engine at `0.6` on phones (design §A: "移动端
 * density 0.6"), the landing page runs at full density. The multiplier scales
 * both the viewport-derived target and the per-viewport floor, so a small
 * screen never gets the desktop minimum.
 */
export const DENSITY_MIN = 0.1
export const DENSITY_MAX = 1

/** Clamp an arbitrary density multiplier into the supported range. */
export function clampDensity(density: number): number {
  if (!Number.isFinite(density)) return DENSITY_MAX
  return Math.min(DENSITY_MAX, Math.max(DENSITY_MIN, density))
}

function countForViewport(
  area: number,
  areaPerParticle: number,
  countMin: number,
  countMax: number,
  density: number
): number {
  const scale = clampDensity(density)
  const target = Math.round((area / areaPerParticle) * scale)
  return Math.min(countMax, Math.max(Math.round(countMin * scale), target))
}

/**
 * Star count for a viewport: density-based, clamped into the budget.
 *
 * `density` defaults to 1, which reproduces the landing-page budget exactly
 * (60…132 stars); the app variant passes 0.6 on phones.
 */
export function starCountForViewport(
  width: number,
  height: number,
  density = 1
): number {
  return countForViewport(
    width * height,
    10200,
    STAR_COUNT_MIN,
    STAR_COUNT_MAX,
    density
  )
}

/** Dust count for a viewport: denser than stars, with its own ceiling. */
export function speckCountForViewport(
  width: number,
  height: number,
  density = 1
): number {
  return countForViewport(
    width * height,
    9200,
    SPECK_COUNT_MIN,
    SPECK_COUNT_MAX,
    density
  )
}

export function seedStars(
  width: number,
  height: number,
  random: () => number = Math.random,
  density = 1
): Star[] {
  const count = starCountForViewport(width, height, density)
  const stars: Star[] = []
  for (let index = 0; index < count; index += 1) {
    const point = samplePoint(width, height, 0.11, random)
    stars.push({
      x: point.x,
      y: point.y,
      z: 0.2 + random() * 0.8,
      r: 0.45 + random() * 1.3,
      a: 0.17 + random() * 0.52,
      ph: random() * TAU,
      sp: 0.0012 + random() * 0.004,
      alt: random() < 0.26,
      big: random() < 0.085,
      vx: (random() - 0.5) * 0.03,
      vy: -(0.006 + random() * 0.04),
    })
  }
  return stars
}

export function seedSpecks(
  width: number,
  height: number,
  random: () => number = Math.random,
  density = 1
): Speck[] {
  const count = speckCountForViewport(width, height, density)
  const specks: Speck[] = []
  for (let index = 0; index < count; index += 1) {
    const point = samplePoint(width, height, 0.15, random)
    specks.push({
      x: point.x,
      y: point.y,
      z: 0.12 + random() * 0.5,
      r: 0.26 + random() * 0.62,
      a: 0.05 + random() * 0.1,
      ph: random() * TAU,
      sp: 0.0005 + random() * 0.0015,
      alt: random() < 0.3,
      vx: (random() - 0.5) * 0.012,
      vy: -(0.004 + random() * 0.014),
    })
  }
  return specks
}
