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
 * Contract between the ambient motion engine and the canvas layers.
 *
 * `SkyRenderer` is the production implementation; the engine only needs this
 * interface, which keeps the frame/cadence/pause logic testable with a fake
 * renderer (no canvas backend required).
 */
import type { PointerSnapshot } from './pointer-field'

export interface AmbientRenderer {
  /** Both canvases acquired their 2d context. */
  readonly ready: boolean
  /** Seed the layers for a canvas box and paint the resting frame. */
  init(width: number, height: number): void
  /** Re-read the flavor tokens after a theme change. */
  refreshPalette(): void
  /** Re-measure the canvas box (and re-seed at the current density). */
  resize(width: number, height: number): void
  /** Advance the animated frame. */
  frame(now: number, deltaMs: number, pointer: PointerSnapshot): void
  /** Paint the resting frame (reduced motion, hidden page, paused loop). */
  drawStatic(now: number): void
  /** Ink burst at a viewport position (pointer press). */
  burst(x: number, y: number): void
  /** Release cached sprites and particle arrays. */
  destroy(): void
  /** Change the particle density multiplier (mobile runs at 0.6). */
  setDensity(density: number): void
  /** Toggle pointer-driven constellation motion (coarse pointers keep it still). */
  setInteractive?(interactive: boolean): void
}
