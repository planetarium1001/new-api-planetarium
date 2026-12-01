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
import {
  CONSTELLATIONS,
  CONSTELLATION_LIMITS,
  constellationPlacements,
  type ConstellationPlacement,
  type ConstellationShape,
} from './constellations'
/**
 * Constellation layer of the star-dust canvas.
 *
 * Painted below the stars on the same canvas, so the backdrop keeps two canvas
 * layers and one loop. Interaction uses the pointer sample the engine already
 * produces — no extra listener, no DOM style write, no React render:
 *
 * - **parallax** — each group drifts against the pointer by its own depth;
 * - **proximity highlight** — the group whose node is closest to the pointer
 *   gets brighter lines, larger halos and a soft push away from the cursor.
 *
 * Hard budget: three groups, six links and 17 nodes per canvas; every frame
 * writes only canvas state (stroke/fill style is set once per palette change),
 * so drawing allocates nothing. `interactive = false` (coarse pointer / reduced
 * motion) keeps the groups perfectly still and ignores the pointer.
 */
import type { PointerSnapshot } from './pointer-field'
import { SKY_PALETTE_FALLBACK } from './sky-palette'

const TAU = Math.PI * 2
const FRAME_MS = 16.7
/** Heat easing per frame; the highlight settles in ~8 frames. */
const HEAT_EASING = 0.18
/** Slow drift / breathe rates of the resting groups (radians per ms). */
const DRIFT_RATE = 0.00011
const BREATHE_RATE = 0.0009
const DRIFT_RATIO_X = 0.004
const DRIFT_RATIO_Y = 0.005
const LINE_REST_ALPHA = 0.3
const LINE_HEAT_ALPHA = 0.5
const NODE_REST_ALPHA = 0.68
const HALO_REST_ALPHA = 0.085
const HALO_HEAT_ALPHA = 0.12

const SHAPES_BY_ID = new Map<string, ConstellationShape>(
  CONSTELLATIONS.map((shape) => [shape.id, shape])
)

export interface ConstellationFrameInput {
  /** Pointer sample in canvas coordinates, or null for the resting frame. */
  pointer: PointerSnapshot | null
  /** Frame delta in milliseconds. */
  step: number
  /** The engine is animating (false for the resting frame). */
  moving: boolean
}

export class SkyConstellationLayer {
  private placements: ConstellationPlacement[] = []
  private shapes: ConstellationShape[] = []
  private heat: number[] = []
  private width = 1
  private height = 1
  private time = 0
  /** `rgb(r,g,b)` of the constellation ink; built once per palette change. */
  private stroke = `rgb(${SKY_PALETTE_FALLBACK.constellation})`
  private interactive = true
  /** Light flavors dim the whole canvas; this keeps line art at full weight. */
  private opacityCompensation = 1

  /** Change the palette (theme flavor switch); no per-frame work. */
  setPalette(rgb: string): void {
    this.stroke = `rgb(${rgb})`
  }

  /** Coarse pointers and reduced motion keep the groups still. */
  setInteractive(interactive: boolean): void {
    this.interactive = interactive
  }

  /**
   * Offset the canvas opacity of the flavor: `.pl-dust` is painted at
   * `--pl-dust-opacity` (0.52 on light flavors), which would otherwise halve the
   * weight of the links. Clamped so a misconfigured token cannot blow up.
   */
  setOpacityCompensation(factor: number): void {
    if (!Number.isFinite(factor)) return
    this.opacityCompensation = Math.min(3, Math.max(1, factor))
  }

  /** Re-place the groups for a new canvas box. */
  resize(width: number, height: number): void {
    this.width = width
    this.height = height
    const rem =
      typeof window === 'undefined'
        ? 16
        : Number.parseFloat(
            getComputedStyle(document.documentElement).fontSize || '16'
          ) || 16
    this.placements = constellationPlacements(width, height, rem)
    this.shapes = this.placements.map(
      (placement) => SHAPES_BY_ID.get(placement.id) ?? CONSTELLATIONS[0]
    )
    this.heat = this.placements.map(() => 0)
    this.time = 0
  }

  destroy(): void {
    this.placements = []
    this.shapes = []
    this.heat = []
  }

  /** Paint one frame; `context` is the dust layer's 2d context. */
  draw(
    context: CanvasRenderingContext2D,
    input: ConstellationFrameInput
  ): void {
    const placements = this.placements
    if (placements.length === 0) return
    // Decorative layer: a context without the path API (partial test doubles,
    // exotic embeds) simply paints no constellations instead of throwing.
    if (
      typeof context.moveTo !== 'function' ||
      typeof context.stroke !== 'function'
    ) {
      return
    }

    const pointer = this.interactive ? input.pointer : null
    const moving = this.interactive && input.moving
    if (moving) this.time += input.step
    if (!moving) {
      // A resting frame must not keep a stale highlight or a mid-drift offset.
      this.heat.fill(0)
    }

    const nx = pointer ? pointer.ex / this.width - 0.5 : 0
    const ny = pointer ? pointer.ey / this.height - 0.5 : 0
    const radius = Math.min(
      CONSTELLATION_LIMITS.heatRadiusMax,
      Math.max(
        CONSTELLATION_LIMITS.heatRadiusMin,
        Math.min(this.width, this.height) * CONSTELLATION_LIMITS.heatRadiusRatio
      )
    )
    const ease = 1 - (1 - HEAT_EASING) ** (input.step / FRAME_MS)
    context.strokeStyle = this.stroke
    context.fillStyle = this.stroke
    context.lineCap = 'round'
    context.lineJoin = 'round'

    for (let index = 0; index < placements.length; index += 1) {
      const placement = placements[index]
      const shape = this.shapes[index]
      const driftX = moving
        ? Math.sin(this.time * DRIFT_RATE + placement.phase) *
          this.width *
          DRIFT_RATIO_X
        : 0
      const driftY = moving
        ? Math.cos(this.time * (DRIFT_RATE * 1.3) + placement.phase) *
          this.height *
          DRIFT_RATIO_Y
        : 0
      let offsetX =
        -nx * placement.depth * CONSTELLATION_LIMITS.parallaxX + driftX
      let offsetY =
        -ny * placement.depth * CONSTELLATION_LIMITS.parallaxY + driftY

      let heat = this.heat[index]
      if (pointer) {
        const centreX = placement.x + offsetX + placement.width / 2
        const centreY = placement.y + offsetY + placement.height / 2
        const centreDistance = Math.hypot(
          centreX - pointer.ex,
          centreY - pointer.ey
        )
        const nearest = this.nearestNodeDistance(shape, placement, pointer)
        const distance = Math.min(centreDistance, nearest)
        const target = distance < radius ? (1 - distance / radius) ** 1.6 : 0
        heat += (target - heat) * ease
        if (heat > 0.001) {
          const repel = heat * CONSTELLATION_LIMITS.repel
          const length = centreDistance || 1
          offsetX += ((centreX - pointer.ex) / length) * repel
          offsetY += ((centreY - pointer.ey) / length) * repel
        }
      } else {
        heat = 0
      }
      this.heat[index] = heat

      const breathe = moving
        ? 1 + 0.08 * Math.sin(this.time * BREATHE_RATE + placement.phase)
        : 1
      this.drawGroup(context, shape, placement, offsetX, offsetY, heat, breathe)
    }
  }

  private nearestNodeDistance(
    shape: ConstellationShape,
    placement: ConstellationPlacement,
    pointer: PointerSnapshot
  ): number {
    let nearestSquared = Number.POSITIVE_INFINITY
    for (const node of shape.nodes) {
      const dx = placement.x + node.x * placement.width - pointer.ex
      const dy = placement.y + node.y * placement.height - pointer.ey
      const squared = dx * dx + dy * dy
      if (squared < nearestSquared) nearestSquared = squared
    }
    return Math.sqrt(nearestSquared)
  }

  private drawGroup(
    context: CanvasRenderingContext2D,
    shape: ConstellationShape,
    placement: ConstellationPlacement,
    offsetX: number,
    offsetY: number,
    heat: number,
    breathe: number
  ): void {
    const originX = placement.x + offsetX
    const originY = placement.y + offsetY
    const scale = placement.width

    context.lineWidth = 0.7 + heat * 0.5
    context.globalAlpha = Math.min(
      1,
      placement.opacity *
        (LINE_REST_ALPHA + heat * LINE_HEAT_ALPHA) *
        breathe *
        this.opacityCompensation
    )
    context.beginPath()
    for (const segment of shape.segments) {
      context.moveTo(
        originX + segment.ax * scale,
        originY + segment.ay * placement.height
      )
      context.lineTo(
        originX + segment.bx * scale,
        originY + segment.by * placement.height
      )
    }
    context.stroke()

    const nodeScale = scale / shape.referenceWidth
    for (const node of shape.nodes) {
      const x = originX + node.x * scale
      const y = originY + node.y * placement.height
      context.globalAlpha = Math.min(
        1,
        placement.opacity *
          (HALO_REST_ALPHA + heat * HALO_HEAT_ALPHA) *
          breathe *
          this.opacityCompensation
      )
      context.beginPath()
      context.arc(
        x,
        y,
        Math.max(1, node.halo * nodeScale * (1 + heat * 0.6)),
        0,
        TAU
      )
      context.fill()
      context.globalAlpha = Math.min(
        1,
        placement.opacity *
          NODE_REST_ALPHA *
          (1 + heat * 0.3) *
          breathe *
          this.opacityCompensation
      )
      context.beginPath()
      context.arc(x, y, Math.max(0.5, node.node * nodeScale), 0, TAU)
      context.fill()
    }
    context.globalAlpha = 1
  }
}
