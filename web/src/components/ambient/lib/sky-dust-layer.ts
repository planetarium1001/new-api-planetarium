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
 * Star-dust canvas layer.
 *
 * Three populations share one canvas, painted back to front: the constellations
 * (shared geometry, pointer parallax + proximity highlight), bright stars (at
 * most 132) with parallax, a soft repulsion around the cursor and a slow upward
 * drift, and a finer, dimmer speck layer that adds grain without competing with
 * the content. Rendered at device pixel ratio, capped at 2.
 */
import type { PointerSnapshot } from './pointer-field'
import { SkyConstellationLayer } from './sky-constellation-layer'
import {
  clampDensity,
  seedSpecks,
  seedStars,
  type Speck,
  type Star,
} from './sky-field'
import { SKY_PALETTE_FALLBACK } from './sky-palette'
import { ALPHA_EPSILON, starHaloSprite } from './sky-sprite'

const TAU = Math.PI * 2
/** Device pixel ratio ceiling of the dust layer (performance budget). */
export const DPR_MAX = 2
const FRAME_MS = 16.7
const STAR_PUSH_RADIUS = 196
const SPECK_PUSH_RADIUS = 145

export interface SkyDustLayerOptions {
  /** Particle density multiplier (1 = landing budget, 0.6 on phones). */
  density?: number
}

export class SkyDustLayer {
  private readonly canvas: HTMLCanvasElement
  private readonly context: CanvasRenderingContext2D | null
  private readonly constellations = new SkyConstellationLayer()
  private constellationFrame = {
    pointer: null as PointerSnapshot | null,
    step: 16.7,
    moving: false,
  }
  private width = 1
  private height = 1
  private stars: Star[] = []
  private specks: Speck[] = []
  private sprites: HTMLCanvasElement[] = []
  private starRgb = SKY_PALETTE_FALLBACK.star
  private starAltRgb = SKY_PALETTE_FALLBACK.starAlt
  private lastDraw = 0
  private density: number

  constructor(canvas: HTMLCanvasElement, options: SkyDustLayerOptions = {}) {
    this.canvas = canvas
    this.context = canvas.getContext('2d')
    this.density = clampDensity(options.density ?? 1)
  }

  get ready(): boolean {
    return this.context !== null
  }

  setPalette(
    starRgb: string,
    starAltRgb: string,
    constellationRgb: string,
    dustOpacity = 1
  ): void {
    this.starRgb = starRgb
    this.starAltRgb = starAltRgb
    this.constellations.setPalette(constellationRgb)
    this.constellations.setOpacityCompensation(1 / dustOpacity)
    this.sprites = [starRgb, starAltRgb].flatMap((rgb) => {
      const sprite = starHaloSprite(rgb)
      return sprite ? [sprite] : []
    })
  }

  /** Change the density multiplier; the caller re-seeds with `resize()`. */
  setDensity(density: number): void {
    this.density = clampDensity(density)
  }

  resize(width: number, height: number): void {
    this.width = width
    this.height = height
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX)
    this.canvas.width = Math.max(1, Math.round(width * dpr))
    this.canvas.height = Math.max(1, Math.round(height * dpr))
    this.context?.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.stars = seedStars(width, height, Math.random, this.density)
    this.specks = seedSpecks(width, height, Math.random, this.density)
    this.constellations.resize(width, height)
    this.lastDraw = 0
  }

  /** Coarse-pointer / reduced-motion visitors keep the groups still. */
  setInteractive(interactive: boolean): void {
    this.constellations.setInteractive(interactive)
  }

  destroy(): void {
    this.stars = []
    this.specks = []
    this.sprites = []
    this.constellations.destroy()
  }

  /**
   * Paint one frame. `pointer` is null for the resting frame, which also skips
   * the drift so a paused page is bit-identical between repaints.
   */
  draw(now: number, pointer: PointerSnapshot | null, moving: boolean): void {
    const context = this.context
    if (!context) return
    const cursorX = pointer?.ex ?? this.width * 0.56
    const cursorY = pointer?.ey ?? this.height * 0.46
    const nx = cursorX / this.width - 0.5
    const ny = cursorY / this.height - 0.5
    const step = this.lastDraw ? Math.min(48, now - this.lastDraw) : FRAME_MS
    context.clearRect(0, 0, this.width, this.height)
    const constellationFrame = this.constellationFrame
    constellationFrame.pointer = moving ? pointer : null
    constellationFrame.step = step
    constellationFrame.moving = moving
    this.constellations.draw(context, constellationFrame)
    this.drawSpecks(context, cursorX, cursorY, nx, ny, step, moving)
    this.drawStars(context, cursorX, cursorY, nx, ny, step, moving)
    this.lastDraw = now
  }

  private drawSpecks(
    context: CanvasRenderingContext2D,
    cursorX: number,
    cursorY: number,
    nx: number,
    ny: number,
    step: number,
    moving: boolean
  ): void {
    for (const speck of this.specks) {
      if (moving) {
        speck.ph += speck.sp * step
        speck.x += speck.vx
        speck.y += speck.vy
        if (speck.y < -3) {
          speck.y = this.height + 3
          speck.x = Math.random() * this.width
        }
        if (speck.x < -3) speck.x = this.width + 3
        else if (speck.x > this.width + 3) speck.x = -3
      }
      let px = -nx * 15 * speck.z
      let py = -ny * 11 * speck.z
      const dx = speck.x + px - cursorX
      const dy = speck.y + py - cursorY
      const distanceSquared = dx * dx + dy * dy
      const pushed = distanceSquared < SPECK_PUSH_RADIUS ** 2
      if (pushed && distanceSquared > 1) {
        const distance = Math.sqrt(distanceSquared)
        const push = (1 - distance / SPECK_PUSH_RADIUS) * 3.4
        px += (dx / distance) * push
        py += (dy / distance) * push
      }
      let alpha = speck.a * (0.7 + 0.3 * Math.sin(speck.ph))
      if (pushed) alpha = Math.min(0.32, alpha * 1.6)
      if (alpha <= ALPHA_EPSILON) continue
      context.beginPath()
      context.arc(speck.x + px, speck.y + py, speck.r, 0, TAU)
      context.fillStyle = `rgba(${speck.alt ? this.starAltRgb : this.starRgb},${alpha.toFixed(3)})`
      context.fill()
    }
  }

  private drawStars(
    context: CanvasRenderingContext2D,
    cursorX: number,
    cursorY: number,
    nx: number,
    ny: number,
    step: number,
    moving: boolean
  ): void {
    for (const star of this.stars) {
      if (moving) {
        star.ph += star.sp * step
        star.x += star.vx * 0.9
        star.y += star.vy
        if (star.y < -4) {
          star.y = this.height + 4
          star.x = Math.random() * this.width
        }
        if (star.x < -4) star.x = this.width + 4
        else if (star.x > this.width + 4) star.x = -4
      }
      let px = -nx * 30 * star.z
      let py = -ny * 21 * star.z
      const dx = star.x + px - cursorX
      const dy = star.y + py - cursorY
      const distanceSquared = dx * dx + dy * dy
      let push = 0
      if (distanceSquared < STAR_PUSH_RADIUS ** 2 && distanceSquared > 1) {
        const distance = Math.sqrt(distanceSquared)
        push = (1 - distance / STAR_PUSH_RADIUS) * 7.8
        px += (dx / distance) * push
        py += (dy / distance) * push
      }
      let alpha = star.a * (0.68 + 0.32 * Math.sin(star.ph))
      if (push > 0.3) alpha = Math.min(0.96, alpha * 1.55)
      if (alpha <= ALPHA_EPSILON) continue
      const halo = this.sprites[star.alt ? 1 : 0]
      if (star.big && halo) {
        const radius = star.r * 11
        context.globalAlpha = Math.min(0.62, alpha * 0.62)
        context.drawImage(
          halo,
          star.x + px - radius,
          star.y + py - radius,
          radius * 2,
          radius * 2
        )
        context.globalAlpha = 1
      }
      context.beginPath()
      context.arc(star.x + px, star.y + py, star.r, 0, TAU)
      context.fillStyle = `rgba(${star.alt ? this.starAltRgb : this.starRgb},${alpha.toFixed(3)})`
      context.fill()
    }
  }
}
