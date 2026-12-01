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
 * Speed-controlled ink trail.
 *
 * The ink canvas does not drop a mark every frame: marks are placed along the
 * distance the pointer travelled, and the gap between marks is a function of
 * pointer speed. Slow, careful movement leaves small dense drops; a fast swipe
 * spreads larger, fainter ones. Spacing is expressed as a ratio of the ink
 * canvas base (half the shorter viewport edge), so the 3.2 %–13 % band reads as
 * 14.4–58.5 ink px on a 1440×900 viewport.
 */

export interface InkPoint {
  x: number
  y: number
}

export interface InkDrop {
  x: number
  y: number
  radiusStart: number
  radiusEnd: number
  alpha: number
  duration: number
}

export interface InkTrailPlan {
  drops: InkDrop[]
  /** Distance travelled since the last mark, carried into the next frame. */
  distance: number
  spacing: number
  speed: number
}

export interface InkTrailInput {
  /** Base of the half-resolution ink canvas: `min(width, height)`. */
  base: number
  from: InkPoint
  to: InkPoint
  /** Distance carried over from the previous frame. */
  distance: number
  /** Smoothed pointer speed in CSS px per millisecond. */
  speed: number
  random?: () => number
}

export const INK_TRAIL_LIMITS = {
  /** Safety valve so a pointer teleport cannot paint a whole ink band at once. */
  maxDropsPerFrame: 10,
  spacingMinRatio: 0.032,
  spacingMaxRatio: 0.13,
  speedFloor: 0.04,
  speedCeiling: 2.2,
  /** A jump longer than this share of `base` is treated as a re-entry. */
  jumpRatio: 0.8,
  durationMin: 3820,
  durationJitter: 2500,
} as const

function trailEase(speed: number): number {
  const span = INK_TRAIL_LIMITS.speedCeiling - INK_TRAIL_LIMITS.speedFloor
  const norm = Math.min(
    1,
    Math.max(0, (speed - INK_TRAIL_LIMITS.speedFloor) / span)
  )
  return norm ** 0.8
}

/** Gap between two ink drops for the current pointer speed. */
export function inkTrailSpacing(base: number, speed: number): number {
  const ease = trailEase(speed)
  return (
    base *
    (INK_TRAIL_LIMITS.spacingMinRatio +
      (INK_TRAIL_LIMITS.spacingMaxRatio - INK_TRAIL_LIMITS.spacingMinRatio) *
        ease)
  )
}

/**
 * Plan the drops for one frame of pointer movement.
 *
 * Returns the drops to spawn plus the distance carried to the next frame. A
 * teleport (larger than 80 % of the canvas base, e.g. leaving and re-entering
 * the window) resets the trail instead of drawing a connecting streak.
 */
export function planInkTrail(input: InkTrailInput): InkTrailPlan {
  const random = input.random ?? Math.random
  const base = input.base
  const ease = trailEase(input.speed)
  const spacing = inkTrailSpacing(base, input.speed)
  const deltaX = input.to.x - input.from.x
  const deltaY = input.to.y - input.from.y
  const moved = Math.hypot(deltaX, deltaY)

  if (moved < 0.01) {
    return { drops: [], distance: input.distance, spacing, speed: input.speed }
  }

  if (moved > base * INK_TRAIL_LIMITS.jumpRatio) {
    return { drops: [], distance: 0, spacing, speed: 0 }
  }

  const drops: InkDrop[] = []
  let walked = 0
  let carried = input.distance >= spacing ? spacing - 0.001 : input.distance

  while (drops.length < INK_TRAIL_LIMITS.maxDropsPerFrame) {
    const needed = spacing - carried
    if (moved - walked < needed) {
      carried += moved - walked
      break
    }
    walked += needed
    carried = 0

    const fraction = walked / moved
    const jitter = base * (0.005 - 0.002 * ease)
    const sizeJitter = 0.9 + random() * 0.2
    drops.push({
      x: input.from.x + deltaX * fraction + (random() - 0.5) * jitter,
      y: input.from.y + deltaY * fraction + (random() - 0.5) * jitter,
      radiusStart: base * (0.0045 + 0.004 * ease) * sizeJitter,
      radiusEnd: base * (0.016 + 0.029 * ease) * sizeJitter,
      alpha: (0.24 - 0.06 * ease) * (0.8 + random() * 0.4),
      duration:
        INK_TRAIL_LIMITS.durationMin +
        random() * INK_TRAIL_LIMITS.durationJitter,
    })
  }

  return { drops, distance: carried, spacing, speed: input.speed }
}
