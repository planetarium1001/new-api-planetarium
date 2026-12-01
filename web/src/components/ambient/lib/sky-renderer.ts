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
 * Coordinator for the two canvas layers of the ambient backdrop.
 *
 * It owns viewport sizing and palette resolution (theme tokens are read from the
 * computed style through {@link SkyPaletteSource} once per theme change, then
 * reused), and forwards the frame and resting-frame calls to the dust and ink
 * layers. The renderer never schedules frames itself: the motion engine drives
 * it, which keeps `prefers-reduced-motion` and page-hidden handling in one
 * place.
 *
 * Colours are never hard-coded here — `ambient.css` maps the `--pl-*` tokens to
 * the application surface tokens and the palette source resolves them.
 */
import type { AmbientRenderer } from './ambient-renderer'
import type { PointerSnapshot } from './pointer-field'
import { SkyDustLayer } from './sky-dust-layer'
import { SkyInkLayer } from './sky-ink-layer'
import {
  readSkyPaletteFromDocument,
  type SkyPalette,
  type SkyPaletteSource,
} from './sky-palette'

export interface SkyRendererOptions {
  /** Palette source; defaults to the live document tokens. */
  palette?: SkyPaletteSource
  /** Particle density multiplier (1 = landing budget, 0.6 on phones). */
  density?: number
  /**
   * Pointer interaction of the constellation layer (fine hovering pointers
   * only); defaults to `true` so direct renderer use stays animated.
   */
  interactive?: boolean
}

export class SkyRenderer implements AmbientRenderer {
  private readonly dust: SkyDustLayer
  private readonly ink: SkyInkLayer
  private readonly paletteSource: SkyPaletteSource

  constructor(
    dustCanvas: HTMLCanvasElement,
    inkCanvas: HTMLCanvasElement,
    options: SkyRendererOptions = {}
  ) {
    this.paletteSource = options.palette ?? readSkyPaletteFromDocument
    this.dust = new SkyDustLayer(dustCanvas, { density: options.density })
    this.ink = new SkyInkLayer(inkCanvas)
    this.dust.setInteractive(options.interactive ?? true)
  }

  get ready(): boolean {
    return this.dust.ready && this.ink.ready
  }

  /** Seed both layers and paint the resting frame. */
  init(width: number, height: number): void {
    if (!this.ready) return
    this.readPalette()
    this.resize(width, height)
  }

  /** Re-read the flavour tokens after a theme change. */
  refreshPalette(): void {
    if (!this.ready) return
    this.readPalette()
  }

  setDensity(density: number): void {
    this.dust.setDensity(density)
  }

  /** Coarse pointers and reduced motion keep the constellations still. */
  setInteractive(interactive: boolean): void {
    this.dust.setInteractive(interactive)
  }

  resize(width: number, height: number): void {
    if (!this.ready) return
    const boxWidth = Math.max(1, width)
    const boxHeight = Math.max(1, height)
    this.dust.resize(boxWidth, boxHeight)
    this.ink.resize(boxWidth, boxHeight)
    this.drawStatic(performance.now())
  }

  frame(now: number, deltaMs: number, pointer: PointerSnapshot): void {
    this.dust.draw(now, pointer, true)
    this.ink.frame(now, deltaMs, pointer)
  }

  drawStatic(now: number): void {
    if (!this.ready) return
    this.dust.draw(now, null, false)
    this.ink.drawStatic(now)
  }

  burst(x: number, y: number): void {
    this.ink.burst(x, y)
  }

  destroy(): void {
    this.dust.destroy()
    this.ink.destroy()
  }

  private readPalette(): void {
    const palette: SkyPalette = this.paletteSource()
    this.dust.setPalette(
      palette.star,
      palette.starAlt,
      palette.constellation,
      palette.dustOpacity
    )
    this.ink.setPalette(palette.ink, palette.light)
  }
}
