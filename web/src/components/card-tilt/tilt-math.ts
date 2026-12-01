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
 * Geometry and spring of the neighbouring card tilt (design §B).
 *
 * Contract:
 * - the active field is the card rectangle grown by {@link TILT_REACH_PX}; the
 *   pointer does not have to be over the card, only near it;
 * - `falloff = 1 - clamp(distance / reach, 0, 1)`, where `distance` is the gap
 *   between the pointer and the card rectangle (0 inside the card);
 * - the direction is the pointer vector measured from the card centre, so a
 *   pointer above the card lifts its top edge towards the viewer;
 * - each axis is clamped to {@link TILT_MAX_DEGREES}, and the card returns with a
 *   critically damped spring ({@link TILT_STIFFNESS} / {@link TILT_DAMPING}).
 *
 * Everything here is a pure function or a deterministic integrator: no DOM, no
 * timers. The field that owns the DOM lives in `tilt-field.ts`.
 */

/** Distance from the card rectangle at which the tilt fades to zero. */
export const TILT_REACH_PX = 140
/** Maximum absolute rotation of a single axis, in degrees. */
export const TILT_MAX_DEGREES = 2
/** Spring stiffness of the release animation (critically damped with damping). */
export const TILT_STIFFNESS = 170
/** Spring damping; `2 * sqrt(stiffness)` ≈ 26 is critical damping. */
export const TILT_DAMPING = 26
/** Below this angle (degrees) and velocity the spring counts as at rest. */
export const TILT_SETTLE_ANGLE = 0.01
export const TILT_SETTLE_VELOCITY = 0.5
/** Media features that gate the effect; only fine pointers may tilt. */
export const TILT_CAPABILITY_QUERY = '(hover: hover) and (pointer: fine)'
export const TILT_REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

const MIN_DIRECTION_LENGTH = 0.001
const MIN_DELTA_MS = 0
const MAX_DELTA_MS = 64
const MAX_INTEGRATION_STEP = 1 / 120
const TILT_EPSILON = 0.005

/** Clamp `value` into the inclusive `[min, max]` band. */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

/** A card rectangle, in viewport coordinates. */
export interface TiltRect {
  left: number
  top: number
  width: number
  height: number
}

/**
 * Linear falloff of the tilt amplitude: 1 at the card, 0 at `reach` distance.
 */
export function tiltFalloff(
  distance: number,
  reach: number = TILT_REACH_PX
): number {
  if (!Number.isFinite(distance) || reach <= 0) return 0
  return 1 - clamp(distance / reach, 0, 1)
}

/**
 * Distance from `(x, y)` to the nearest point of the card rectangle.
 *
 * Inside the rectangle the distance is 0, which is what makes a pointer over the
 * card produce the strongest tilt.
 */
export function distanceToTiltRect(
  rect: TiltRect,
  x: number,
  y: number
): number {
  const right = rect.left + rect.width
  const bottom = rect.top + rect.height
  const deltaX = Math.max(rect.left - x, 0, x - right)
  const deltaY = Math.max(rect.top - y, 0, y - bottom)
  return Math.hypot(deltaX, deltaY)
}

/** Whether the pointer sits inside the rectangle grown by `reach`. */
export function isWithinTiltField(
  rect: TiltRect,
  x: number,
  y: number,
  reach: number = TILT_REACH_PX
): boolean {
  return distanceToTiltRect(rect, x, y) <= reach
}

export interface TiltTarget {
  /** Rotation around X in degrees; positive tips the bottom towards the viewer. */
  rotateX: number
  /** Rotation around Y in degrees; positive tips the left towards the viewer. */
  rotateY: number
  /** Amplitude of the field at the pointer position (0 … 1). */
  falloff: number
  /** `false` when the pointer sits outside the neighbouring field. */
  active: boolean
}

export const IDLE_TILT_TARGET: TiltTarget = {
  rotateX: 0,
  rotateY: 0,
  falloff: 0,
  active: false,
}

export interface TiltPointerInput {
  pointerX: number
  pointerY: number
  centerX: number
  centerY: number
  /** Distance to the card rectangle; drives the falloff. */
  distance: number
  reach?: number
  maxDegrees?: number
}

/**
 * Target rotation for a pointer at a known distance from the card.
 *
 * The magnitude is `maxDegrees * falloff`, so the tilt is strongest while the
 * pointer is on the card and fades to nothing at the edge of the neighbouring
 * field. The direction is normalised from the pointer vector, which keeps the
 * card leaning towards the cursor on both axes at once.
 */
export function tiltTargetFromPointer(input: TiltPointerInput): TiltTarget {
  const reach = input.reach ?? TILT_REACH_PX
  const maxDegrees = Math.abs(input.maxDegrees ?? TILT_MAX_DEGREES)
  const falloff = tiltFalloff(input.distance, reach)
  if (falloff <= 0 || maxDegrees <= 0) return IDLE_TILT_TARGET

  const deltaX = input.pointerX - input.centerX
  const deltaY = input.pointerY - input.centerY
  const length = Math.hypot(deltaX, deltaY)
  const magnitude = maxDegrees * falloff
  if (length < MIN_DIRECTION_LENGTH) {
    // The vector is undefined at the exact centre: keep the amplitude but do not
    // invent a direction, so the card cannot snap to an axis.
    return { rotateX: 0, rotateY: 0, falloff, active: true }
  }
  const rotateX = clamp((deltaY / length) * magnitude, -maxDegrees, maxDegrees)
  const rotateY = clamp((-deltaX / length) * magnitude, -maxDegrees, maxDegrees)
  return { rotateX, rotateY, falloff, active: true }
}

/** Target rotation for a pointer against a card rectangle. */
export function tiltTargetForRect(
  rect: TiltRect,
  pointerX: number,
  pointerY: number,
  options: { reach?: number; maxDegrees?: number } = {}
): TiltTarget {
  const distance = distanceToTiltRect(rect, pointerX, pointerY)
  return tiltTargetFromPointer({
    pointerX,
    pointerY,
    centerX: rect.left + rect.width / 2,
    centerY: rect.top + rect.height / 2,
    distance,
    reach: options.reach,
    maxDegrees: options.maxDegrees,
  })
}

export interface TiltSpringOptions {
  stiffness?: number
  damping?: number
  settleAngle?: number
  settleVelocity?: number
}

/**
 * Critically damped spring used for one rotation axis.
 *
 * Integration is semi-implicit Euler with a fixed sub-step, so a dropped frame
 * (up to 64ms) can neither explode nor overshoot the target. `settled` is the
 * signal the field uses to stop the shared rAF loop once every card is at rest.
 */
export class TiltSpring {
  value = 0
  velocity = 0
  private target = 0
  private readonly stiffness: number
  private readonly damping: number
  private readonly settleAngle: number
  private readonly settleVelocity: number

  constructor(options: TiltSpringOptions = {}) {
    this.stiffness = options.stiffness ?? TILT_STIFFNESS
    this.damping = options.damping ?? TILT_DAMPING
    this.settleAngle = options.settleAngle ?? TILT_SETTLE_ANGLE
    this.settleVelocity = options.settleVelocity ?? TILT_SETTLE_VELOCITY
  }

  /** Advance towards `target` by one frame; returns the new value. */
  step(target: number, deltaMs: number): number {
    let remaining = clamp(deltaMs, MIN_DELTA_MS, MAX_DELTA_MS) / 1000
    const safeTarget = Number.isFinite(target) ? target : 0
    this.target = safeTarget
    while (remaining > 0) {
      const delta = Math.min(MAX_INTEGRATION_STEP, remaining)
      remaining -= delta
      const acceleration =
        this.stiffness * (safeTarget - this.value) -
        this.damping * this.velocity
      this.velocity += acceleration * delta
      this.value += this.velocity * delta
    }
    if (this.settled) this.snapTo()
    return this.value
  }

  /** Whether the spring is close enough to its target to stop the loop. */
  get settled(): boolean {
    return (
      Math.abs(this.velocity) < this.settleVelocity &&
      Math.abs(this.value - this.target) < this.settleAngle
    )
  }

  /** Snap back to the resting position and drop all momentum. */
  reset(): void {
    this.value = 0
    this.velocity = 0
    this.target = 0
  }

  private snapTo(): void {
    this.value = this.target
    this.velocity = 0
  }
}

/** True when a spring value is close enough to zero to skip the style write. */
export function isTiltAtRest(value: number): boolean {
  return Math.abs(value) < TILT_EPSILON
}
