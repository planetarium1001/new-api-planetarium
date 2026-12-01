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
 * Radial-gradient sprites shared by both canvas layers.
 *
 * Painting a gradient per particle would be far too slow; the backdrop bakes a
 * handful of soft sprites once per palette change and blades them with
 * `drawImage`.
 */

export const SPRITE_SIZE = 128
export const GLOW_SIZE = 96
/** Below this alpha a particle is invisible on every flavour; skip it. */
export const ALPHA_EPSILON = 0.004

export type SpriteStop = readonly [offset: number, color: string]

export function spriteGradient(
  size: number,
  stops: readonly SpriteStop[]
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) return null
  const gradient = context.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  )
  for (const [offset, color] of stops) {
    gradient.addColorStop(offset, color)
  }
  context.fillStyle = gradient
  context.fillRect(0, 0, size, size)
  return canvas
}

/** Bloom sprite for ink drops and ambient glows. */
export function inkSprite(rgb: string): HTMLCanvasElement | null {
  return spriteGradient(SPRITE_SIZE, [
    [0, `rgba(${rgb},0.92)`],
    [0.24, `rgba(${rgb},0.5)`],
    [0.56, `rgba(${rgb},0.16)`],
    [1, `rgba(${rgb},0)`],
  ])
}

/** Soft halo behind the brightest stars. */
export function starHaloSprite(rgb: string): HTMLCanvasElement | null {
  return spriteGradient(GLOW_SIZE, [
    [0, `rgba(${rgb},0.6)`],
    [0.3, `rgba(${rgb},0.16)`],
    [1, `rgba(${rgb},0)`],
  ])
}
