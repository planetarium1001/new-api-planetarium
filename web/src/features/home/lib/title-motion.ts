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
 * Pointer-reactive headline glyphs.
 *
 * Each character drifts a couple of pixels away from the cursor with a springy
 * ease and gains a soft glow as the cursor comes close; the closing characters
 * additionally start their ink gradient flow once the cursor is near (see
 * `is-near` in landing.css). Inline transforms are only written while a
 * character is actually moving, so a resting headline carries no extra style.
 */
import type { PointerSnapshot } from '@/components/ambient/lib/pointer-field'

const CHAR_SELECTOR = '[data-landing-char]'
const NEAR_CLASS = 'is-near'
const GLOW_PROPERTY = '--pl-ch-glow'
const NEAR_RADIUS_MIN = 150
const NEAR_RADIUS_MAX = 240
const NEAR_RADIUS_RATIO = 0.14
const NEAR_EXPONENT = 2.2
const SHIFT_X = 4.2
const SHIFT_Y = 3.6
const LIFT_Y = 1.2
const GLOW_SCALE = 1.1
const REST_EPSILON = 0.03
const GLOW_EPSILON = 0.02
const FRAME_MS = 16.7

interface CharState {
  offsetX: number
  offsetY: number
  glow: number
}

export class TitleMotion {
  private title: HTMLElement | null = null
  private chars: HTMLElement[] = []
  private centers: { x: number; y: number }[] = []
  private states: CharState[] = []

  setTitle(title: HTMLElement | null): void {
    this.title = title
    this.chars = title
      ? [...title.querySelectorAll<HTMLElement>(CHAR_SELECTOR)]
      : []
    this.states = this.chars.map(() => ({ offsetX: 0, offsetY: 0, glow: 0 }))
    this.measure()
  }

  /** Recompute glyph centres; call after layout changes (resize, font swap). */
  measure(): void {
    const title = this.title
    if (!title || this.chars.length === 0) {
      this.centers = []
      return
    }
    const origin = title.getBoundingClientRect()
    this.centers = this.chars.map((char) => ({
      x: origin.left + char.offsetLeft + char.offsetWidth / 2,
      y: origin.top + char.offsetTop + char.offsetHeight / 2,
    }))
  }

  frame(pointer: PointerSnapshot, deltaMs: number): void {
    const title = this.title
    if (!title || this.chars.length === 0) return
    const radius = Math.max(
      NEAR_RADIUS_MIN,
      Math.min(NEAR_RADIUS_MAX, window.innerWidth * NEAR_RADIUS_RATIO)
    )
    const ease = 1 - 0.8 ** (deltaMs / FRAME_MS)
    let near = false

    for (let index = 0; index < this.chars.length; index += 1) {
      const char = this.chars[index]
      const state = this.states[index]
      const center = this.centers[index] ?? { x: pointer.ex, y: pointer.ey }
      const dx = center.x - pointer.ex
      const dy = center.y - pointer.ey
      const distanceSquared = dx * dx + dy * dy
      const distance = Math.sqrt(distanceSquared)
      const force =
        distanceSquared < radius * radius
          ? (1 - distance / radius) ** NEAR_EXPONENT
          : 0
      if (force > 0) near = true
      const targetX = force > 0 ? (dx / (distance || 1)) * force * SHIFT_X : 0
      const targetY =
        force > 0
          ? (dy / (distance || 1)) * force * SHIFT_Y - force * LIFT_Y
          : 0

      state.offsetX += (targetX - state.offsetX) * ease
      state.offsetY += (targetY - state.offsetY) * ease
      if (
        Math.abs(state.offsetX) > REST_EPSILON ||
        Math.abs(state.offsetY) > REST_EPSILON
      ) {
        char.style.transform = `translate3d(${state.offsetX.toFixed(2)}px,${state.offsetY.toFixed(2)}px,0)`
      } else if (char.style.transform) {
        char.style.transform = ''
        state.offsetX = 0
        state.offsetY = 0
      }

      const glow = force * GLOW_SCALE
      if (Math.abs(glow - state.glow) > GLOW_EPSILON) {
        state.glow = glow
        char.style.setProperty(GLOW_PROPERTY, glow.toFixed(2))
      }
    }

    title.classList.toggle(NEAR_CLASS, near)
  }

  /** Return the headline to its resting state (used when motion stops). */
  rest(): void {
    for (const char of this.chars) {
      char.style.transform = ''
      char.style.setProperty(GLOW_PROPERTY, '0')
    }
    this.states = this.chars.map(() => ({ offsetX: 0, offsetY: 0, glow: 0 }))
    this.title?.classList.remove(NEAR_CLASS)
  }
}
