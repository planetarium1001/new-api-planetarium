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
 * Shared pointer state for the landing motion engine.
 *
 * One pointer sample feeds every animated layer: raw position drives the dust
 * parallax, the eased position drives the ink trail and title displacement, and
 * the smoothed speed selects the ink drop spacing. When the pointer has been
 * idle for a while the eased position drifts back towards the middle of the
 * viewport so the scenery keeps a gentle motion instead of freezing.
 */

export interface PointerSnapshot {
  /** Latest raw pointer position. */
  x: number
  y: number
  /** Eased pointer position used by most layers. */
  ex: number
  ey: number
  /** Smoothed pointer speed in CSS px per millisecond. */
  v: number
  /** Timestamp of the last pointer event (0 = never moved). */
  last: number
}

const HORIZONTAL_SEED = 0.56
const VERTICAL_SEED = 0.46
const IDLE_DRIFT_AFTER = 5000
const IDLE_DRIFT_RATE = 0.0016
const SPEED_DECAY_AFTER = 24
const SPEED_SMOOTHING = 0.62
const FRAME_MS = 16.7

export class PointerField {
  x: number
  y: number
  ex: number
  ey: number
  v = 0
  last = 0
  private rawX: number
  private rawY: number

  constructor(width: number, height: number) {
    this.x = width * HORIZONTAL_SEED
    this.y = height * VERTICAL_SEED
    this.ex = this.x
    this.ey = this.y
    this.rawX = this.x
    this.rawY = this.y
  }

  /** Feed one pointer event. */
  move(clientX: number, clientY: number, now: number): void {
    const delta = now - this.last
    if (delta > 0 && delta < 80) {
      const speed = Math.hypot(clientX - this.rawX, clientY - this.rawY) / delta
      this.v += (speed - this.v) * (1 - SPEED_SMOOTHING ** (delta / FRAME_MS))
    } else if (delta >= 80) {
      this.v = 0
    }
    this.rawX = clientX
    this.rawY = clientY
    this.x = clientX
    this.y = clientY
    this.last = now
  }

  /** Advance the eased position and speed decay by one frame. */
  advance(now: number, deltaMs: number, width: number, height: number): void {
    if (now - this.last > SPEED_DECAY_AFTER) {
      this.v *= 0.8 ** (deltaMs / FRAME_MS)
    }
    if (now - this.last > IDLE_DRIFT_AFTER) {
      const step = (IDLE_DRIFT_RATE * deltaMs) / FRAME_MS
      this.x += (width * HORIZONTAL_SEED - this.x) * step
      this.y += (height * VERTICAL_SEED - this.y) * step
    }
    const ease = 1 - 0.86 ** (deltaMs / FRAME_MS)
    this.ex += (this.x - this.ex) * ease
    this.ey += (this.y - this.ey) * ease
  }

  snapshot(): PointerSnapshot {
    return {
      x: this.x,
      y: this.y,
      ex: this.ex,
      ey: this.ey,
      v: this.v,
      last: this.last,
    }
  }
}
