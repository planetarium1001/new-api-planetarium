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
 * Ink-wash canvas layer.
 *
 * Rendered at half resolution: the blooms are soft enough that the reduced
 * sampling is invisible, and filling half the pixels keeps the layer cheap.
 * Two kinds of marks live here — ambient colour glows that breathe on their
 * own, and drop motes emitted along the pointer trail plus on press.
 */
import { planInkTrail, type InkDrop } from './ink-trail'
import type { PointerSnapshot } from './pointer-field'
import { AMBIENT_GLOWS } from './sky-field'
import { ALPHA_EPSILON, inkSprite } from './sky-sprite'

/** The ink canvas renders at half resolution (performance budget). */
export const INK_SCALE = 0.5
const MOTE_LIMIT = 76
const INK_DIM_LIGHT = 0.84
const POINTER_GLOW_FADE_MS = 5600

interface Mote {
  x: number
  y: number
  vx: number
  vy: number
  radiusStart: number
  radiusEnd: number
  alpha: number
  age: number
  duration: number
  color: number
}

/** Resting blooms painted whenever the engine is paused. */
const STATIC_GLOWS: readonly (readonly [
  number,
  number,
  number,
  number,
  number,
])[] = [
  [0.58, 0.34, 0.2, 0, 0.065],
  [0.8, 0.66, 0.17, 2, 0.052],
  [0.9, 0.29, 0.13, 1, 0.048],
  [0.68, 0.79, 0.14, 1, 0.04],
]

export class SkyInkLayer {
  private readonly canvas: HTMLCanvasElement
  private readonly context: CanvasRenderingContext2D | null
  private width = 1
  private height = 1
  private inkWidth = 1
  private inkHeight = 1
  private motes: Mote[] = []
  private sprites: HTMLCanvasElement[] = []
  private lightBackground = false
  private trailFrom = { x: 0, y: 0 }
  private trailDistance = 0

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.context = canvas.getContext('2d')
  }

  get ready(): boolean {
    return this.context !== null
  }

  setPalette(inkRgb: readonly string[], lightBackground: boolean): void {
    this.lightBackground = lightBackground
    this.sprites = inkRgb.flatMap((rgb) => {
      const sprite = inkSprite(rgb)
      return sprite ? [sprite] : []
    })
  }

  resize(width: number, height: number): void {
    this.width = width
    this.height = height
    this.inkWidth = Math.max(1, Math.round(width * INK_SCALE))
    this.inkHeight = Math.max(1, Math.round(height * INK_SCALE))
    this.canvas.width = this.inkWidth
    this.canvas.height = this.inkHeight
    this.motes = []
    this.resetTrail()
  }

  destroy(): void {
    this.motes = []
    this.sprites = []
  }

  frame(now: number, deltaMs: number, pointer: PointerSnapshot): void {
    const context = this.context
    if (!context) return
    const trail = this.planTrail(pointer)
    context.clearRect(0, 0, this.inkWidth, this.inkHeight)
    context.globalCompositeOperation = 'source-over'
    this.spawnDrops(trail.drops)
    this.drawAmbientGlows(now)
    this.drawMotes(deltaMs)
    this.drawPointerGlow(now, pointer)
    context.globalAlpha = 1
  }

  /** Paint the resting state: used before the engine starts and after it stops. */
  drawStatic(now: number): void {
    const context = this.context
    if (!context) return
    const base = Math.min(this.inkWidth, this.inkHeight)
    context.clearRect(0, 0, this.inkWidth, this.inkHeight)
    context.globalCompositeOperation = 'source-over'
    this.drawAmbientGlows(now)
    for (const [xRatio, yRatio, radius, color, alpha] of STATIC_GLOWS) {
      this.drawSprite(
        xRatio * this.inkWidth,
        yRatio * this.inkHeight,
        base * radius,
        color,
        alpha
      )
    }
    context.globalAlpha = 1
  }

  /** Six extra blooms around a pointer press. */
  burst(x: number, y: number): void {
    if (!this.context) return
    const scaleX = this.inkWidth / this.width
    const scaleY = this.inkHeight / this.height
    const base = Math.min(this.inkWidth, this.inkHeight)
    for (let index = 0; index < 6; index += 1) {
      this.pushMote({
        x: (x + (Math.random() - 0.5) * 34) * scaleX,
        y: (y + (Math.random() - 0.5) * 34) * scaleY,
        alpha: 0.26,
        duration: 3400 + Math.random() * 2600,
        radiusStart: base * 0.012,
        radiusEnd: base * (0.095 + Math.random() * 0.11),
      })
    }
  }

  private resetTrail(): void {
    // Same seed as the pointer field, scaled to the half-resolution canvas.
    this.trailFrom = { x: this.inkWidth * 0.56, y: this.inkHeight * 0.46 }
    this.trailDistance = 0
  }

  private planTrail(pointer: PointerSnapshot) {
    const to = {
      x: (pointer.ex * this.inkWidth) / this.width,
      y: (pointer.ey * this.inkHeight) / this.height,
    }
    const plan = planInkTrail({
      base: Math.min(this.inkWidth, this.inkHeight),
      from: this.trailFrom,
      to,
      distance: this.trailDistance,
      speed: pointer.v,
    })
    this.trailFrom = to
    this.trailDistance = plan.distance
    return plan
  }

  private spawnDrops(drops: InkDrop[]): void {
    for (const drop of drops) {
      this.pushMote({
        x: drop.x,
        y: drop.y,
        alpha: drop.alpha,
        duration: drop.duration,
        radiusStart: drop.radiusStart,
        radiusEnd: drop.radiusEnd,
      })
    }
  }

  private pushMote(input: {
    x: number
    y: number
    alpha: number
    duration: number
    radiusStart: number
    radiusEnd: number
  }): void {
    if (this.motes.length > MOTE_LIMIT) {
      this.motes.shift()
    }
    this.motes.push({
      x: input.x,
      y: input.y,
      vx: (Math.random() - 0.5) * 0.02,
      vy: -(0.004 + Math.random() * 0.018),
      radiusStart: input.radiusStart,
      radiusEnd: input.radiusEnd,
      alpha: input.alpha,
      age: 0,
      duration: input.duration,
      color: Math.floor(Math.random() * 3),
    })
  }

  private drawSprite(
    x: number,
    y: number,
    radius: number,
    color: number,
    alpha: number
  ): void {
    const context = this.context
    const sprite = this.sprites[color] ?? this.sprites[0]
    if (!context || !sprite) return
    context.globalAlpha = alpha
    context.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2)
  }

  private drawAmbientGlows(now: number): void {
    const base = Math.min(this.inkWidth, this.inkHeight)
    const dim = this.lightBackground ? INK_DIM_LIGHT : 1
    for (const glow of AMBIENT_GLOWS) {
      const x =
        (glow.x + Math.sin(now * glow.sx + glow.ph) * glow.ax) * this.inkWidth
      const y =
        (glow.y + Math.cos(now * glow.sy + glow.ph) * glow.ay) * this.inkHeight
      const radius = base * (glow.r + 0.012 * Math.sin(now * 0.0007 + glow.ph))
      const alpha = Math.max(
        0,
        glow.a * dim * (0.76 + 0.24 * Math.sin(now * 0.0011 + glow.ph))
      )
      this.drawSprite(x, y, radius, glow.color, alpha)
    }
  }

  private drawMotes(deltaMs: number): void {
    const alive: Mote[] = []
    const dim = this.lightBackground ? INK_DIM_LIGHT : 1
    for (const mote of this.motes) {
      mote.age += deltaMs
      if (mote.age >= mote.duration) continue
      alive.push(mote)
      const progress = mote.age / mote.duration
      const grow = 1 - (1 - Math.min(1, progress * 1.55)) ** 2.2
      const radius =
        mote.radiusStart + (mote.radiusEnd - mote.radiusStart) * grow
      const alpha =
        mote.alpha * dim * Math.min(1, mote.age / 190) * (1 - progress) ** 1.4
      if (alpha <= ALPHA_EPSILON) continue
      this.drawSprite(
        mote.x + mote.vx * mote.age * 0.06,
        mote.y + mote.vy * mote.age * 0.06,
        radius,
        mote.color,
        alpha
      )
    }
    this.motes = alive
  }

  private drawPointerGlow(now: number, pointer: PointerSnapshot): void {
    if (!pointer.last) return
    const fade = Math.max(0, 1 - (now - pointer.last) / POINTER_GLOW_FADE_MS)
    if (fade <= 0) return
    const x = (pointer.ex * this.inkWidth) / this.width
    const y = (pointer.ey * this.inkHeight) / this.height
    const base = Math.min(this.inkWidth, this.inkHeight)
    this.drawSprite(x, y, base * 0.31, 0, 0.09 * fade)
    this.drawSprite(x, y, base * 0.145, 1, 0.07 * fade)
    this.drawSprite(x, y, base * 0.06, 2, 0.24 * fade)
  }
}
