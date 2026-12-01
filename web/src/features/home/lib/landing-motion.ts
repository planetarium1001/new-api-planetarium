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
 * Landing motion engine: one requestAnimationFrame loop for every animated
 * layer of the single-screen home page.
 *
 * The loop owns the pointer state, the headline glyphs and the two canvas
 * layers, so a single `stop()` freezes the whole page. It also paints the
 * resting frame, which is what `prefers-reduced-motion: reduce` visitors see:
 * the hook never calls `start()` for them.
 */
import {
  motionCoordinator,
  type MotionRunner,
} from '@/components/ambient/lib/motion-coordinator'
import {
  PointerField,
  type PointerSnapshot,
} from '@/components/ambient/lib/pointer-field'
import { SkyRenderer } from '@/components/ambient/lib/sky-renderer'

import { TitleMotion } from './title-motion'

export interface LandingMotionOptions {
  /** Element carrying the parallax custom properties. */
  hero: HTMLElement
  title: HTMLElement | null
  dustCanvas: HTMLCanvasElement
  inkCanvas: HTMLCanvasElement
  /** Fine hovering pointer: only then do the constellations follow the cursor. */
  interactive?: boolean
}

const RESIZE_DEBOUNCE_MS = 160
const MEASURE_DEBOUNCE_MS = 120
const MIN_DELTA_MS = 8
const MAX_DELTA_MS = 64
const THEME_ATTRIBUTES = ['class', 'data-theme-family', 'data-theme-flavor']

export class LandingMotion implements MotionRunner {
  private readonly hero: HTMLElement
  private readonly pointer: PointerField
  private readonly sky: SkyRenderer
  private readonly titleMotion: TitleMotion
  private readonly themeObserver: MutationObserver | null
  private readonly unregisterRunner: () => void
  private frameHandle = 0
  private running = false
  private lastFrame = 0
  private inViewport = true
  private resizeTimer: ReturnType<typeof setTimeout> | null = null
  private measureTimer: ReturnType<typeof setTimeout> | null = null
  /** The caller asked for motion (page visible, gesture not preferred off). */
  private desired = false
  /** The shared coordinator lets this engine own the backdrop loop. */
  private enabled = true

  constructor(options: LandingMotionOptions) {
    this.hero = options.hero
    this.pointer = new PointerField(window.innerWidth, window.innerHeight)
    this.sky = new SkyRenderer(options.dustCanvas, options.inkCanvas, {
      interactive: options.interactive ?? true,
    })
    this.titleMotion = new TitleMotion()
    this.titleMotion.setTitle(options.title)
    this.themeObserver =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => this.handleThemeChange())
    this.themeObserver?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: THEME_ATTRIBUTES,
    })
    this.themeObserver?.observe(document.body, {
      attributes: true,
      attributeFilter: THEME_ATTRIBUTES,
    })
    // One backdrop loop per document: this engine takes over from the layout
    // ambient engine while the home route is mounted, and hands it back on
    // unmount instead of letting both canvases animate.
    this.unregisterRunner = motionCoordinator.register(this)
  }

  /** Seed the canvases and paint the resting frame. Safe to call once. */
  init(): void {
    this.sky.init(window.innerWidth, window.innerHeight)
  }

  get isRunning(): boolean {
    return this.running
  }

  start(): void {
    this.desired = true
    this.applyLoopState()
  }

  stop(): void {
    this.desired = false
    this.applyLoopState()
  }

  /** Coordinator hook: the newest engine owns the single backdrop loop. */
  setMotionEnabled(enabled: boolean): void {
    this.enabled = enabled
    this.applyLoopState()
  }

  /** Touch-first devices keep the constellation groups still. */
  setInteractive(interactive: boolean): void {
    this.sky.setInteractive(interactive)
  }

  destroy(): void {
    this.desired = false
    this.applyLoopState()
    this.unregisterRunner()
    this.themeObserver?.disconnect()
    if (this.resizeTimer) clearTimeout(this.resizeTimer)
    if (this.measureTimer) clearTimeout(this.measureTimer)
    this.sky.destroy()
  }

  /** Play/pause from the current flags; leaving the loop paints the rest frame. */
  private applyLoopState(): void {
    const shouldRun =
      this.desired && this.enabled && !document.hidden && this.inViewport
    if (shouldRun) {
      if (this.running) return
      this.running = true
      this.lastFrame = performance.now()
      this.frameHandle = requestAnimationFrame(this.tick)
      return
    }
    this.running = false
    if (this.frameHandle) {
      cancelAnimationFrame(this.frameHandle)
      this.frameHandle = 0
    }
    this.titleMotion.rest()
    this.resetParallax()
    this.sky.drawStatic(performance.now())
  }

  handlePointerMove(event: PointerEvent): void {
    this.pointer.move(event.clientX, event.clientY, performance.now())
  }

  handlePointerDown(event: PointerEvent): void {
    if (!this.running) return
    this.sky.burst(event.clientX, event.clientY)
  }

  handleResize(): void {
    if (this.resizeTimer) clearTimeout(this.resizeTimer)
    this.resizeTimer = setTimeout(() => {
      this.resizeTimer = null
      this.sky.resize(window.innerWidth, window.innerHeight)
      this.titleMotion.measure()
    }, RESIZE_DEBOUNCE_MS)
  }

  handleScroll(): void {
    if (this.measureTimer) clearTimeout(this.measureTimer)
    this.measureTimer = setTimeout(() => {
      this.measureTimer = null
      this.titleMotion.measure()
    }, MEASURE_DEBOUNCE_MS)
  }

  handleVisibilityChange(): void {
    this.applyLoopState()
  }

  /** Pause while the hero is scrolled out of the viewport (mobile only). */
  setInViewport(inViewport: boolean): void {
    this.inViewport = inViewport
    this.applyLoopState()
  }

  private handleThemeChange(): void {
    this.sky.refreshPalette()
    if (!this.running) this.sky.drawStatic(performance.now())
  }

  private tick = (now: number): void => {
    if (!this.running) return
    const deltaMs = Math.min(
      MAX_DELTA_MS,
      Math.max(MIN_DELTA_MS, now - this.lastFrame)
    )
    this.lastFrame = now
    this.pointer.advance(now, deltaMs, window.innerWidth, window.innerHeight)
    const pointer = this.pointer.snapshot()
    this.applyParallax(pointer)
    this.titleMotion.frame(pointer, deltaMs)
    this.sky.frame(now, deltaMs, pointer)
    this.frameHandle = requestAnimationFrame(this.tick)
  }

  private applyParallax(pointer: PointerSnapshot): void {
    const nx = Math.max(
      -1,
      Math.min(1, (pointer.ex / window.innerWidth - 0.5) * 2)
    )
    const ny = Math.max(
      -1,
      Math.min(1, (pointer.ey / window.innerHeight - 0.5) * 2)
    )
    this.hero.style.setProperty('--pl-mx', nx.toFixed(3))
    this.hero.style.setProperty('--pl-my', ny.toFixed(3))
  }

  private resetParallax(): void {
    this.hero.style.setProperty('--pl-mx', '0')
    this.hero.style.setProperty('--pl-my', '0')
  }
}
