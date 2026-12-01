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
 * App-wide ambient engine.
 *
 * One instance drives the star-dust and ink canvases of the shared backdrop
 * (`AmbientBackground`): it owns the single `requestAnimationFrame` loop, the
 * pointer field, the resize debounce, the visibility pause and the theme
 * observer. The landing hero keeps its own richer engine while it is mounted;
 * both register with the {@link MotionCoordinator}, so the document never runs
 * two backdrop loops at once.
 *
 * Hard rules encoded here (design §A, PRD ac-2…ac-4):
 * - `prefers-reduced-motion`: paint the resting frame once, schedule zero rAF.
 * - `document.hidden`: stop the loop, repaint the resting frame on the way out.
 * - app cadence 30fps (landing stays at the display cadence); a pointer that
 *   rests for {@link IDLE_SLOWDOWN_MS} drops the loop to {@link IDLE_CADENCE_FPS}.
 * - flavor change (`html.class`, `body[data-theme-family|flavor]`) re-reads the
 *   palette instead of hard-coding canvas colours.
 * - the canvas box follows the viewport, or the element passed as
 *   `viewportTarget` (the auth brand panel), so both renditions share the engine.
 * - resize / box resize re-measures both layers.
 */
import type { AmbientRenderer } from './ambient-renderer'
import {
  motionCoordinator,
  type MotionCoordinator,
  type MotionRunner,
} from './motion-coordinator'
import { PointerField, type PointerSnapshot } from './pointer-field'
import { SkyRenderer } from './sky-renderer'

/** Frame cadence of the in-app backdrop; the landing page keeps the display rate. */
export const APP_CADENCE_FPS = 30
/** Frame cadence of the landing hero backdrop (unchanged from the home page). */
export const LANDING_CADENCE_FPS = 60
/**
 * Cadence the in-app backdrop drops to once the pointer has rested: the star
 * field keeps twinkling, but nobody is dragging the constellations around.
 */
export const IDLE_CADENCE_FPS = 20
/** Idle time (ms) before {@link IDLE_CADENCE_FPS} takes over. */
export const IDLE_SLOWDOWN_MS = 8000
/** Phone density multiplier: the same engine, fewer particles. */
export const MOBILE_DENSITY = 0.6
/** Viewports up to this width (inclusive) count as phones for the density budget. */
export const MOBILE_MAX_WIDTH = 767
/**
 * Viewports up to this width (inclusive) count as tablets.
 *
 * The deep-space scene classifies its three device tiers with this pair of maxima
 * (`--max-width` media queries) instead of the `min-width` breakpoints of its tier
 * table; `tier.test.ts` keeps the two spellings of the same boundary in step.
 */
export const TABLET_MAX_WIDTH = 1199

const MIN_DELTA_MS = 8
const MAX_DELTA_MS = 64
const RESIZE_DEBOUNCE_MS = 160
const MIN_CADENCE_FPS = 1
const MAX_CADENCE_FPS = 120
/** Keep the framed pointer glow from being rewritten for sub-pixel moves (px). */
const GLOW_EPSILON_PX = 1.5
const THEME_ATTRIBUTES = ['class', 'data-theme-family', 'data-theme-flavor']

/** Frame payload handed to `onFrame` subscribers (hero title bridge). */
export interface AmbientFrame {
  /** rAF timestamp of the frame. */
  now: number
  /** Clamped frame delta in milliseconds. */
  deltaMs: number
  /** Pointer sample of this frame. */
  pointer: PointerSnapshot
}

export type AmbientFrameListener = (frame: AmbientFrame) => void

/** Canvas coordinate box of one backdrop (the viewport or a scoped panel). */
export interface AmbientViewport {
  width: number
  height: number
  /** Client-space offset of the box origin. */
  left: number
  top: number
}

/** Measure the box a backdrop paints into; no viewport target = full window. */
export function measureAmbientViewport(
  target: HTMLElement | null
): AmbientViewport {
  if (!target) {
    return {
      width: Math.max(1, window.innerWidth),
      height: Math.max(1, window.innerHeight),
      left: 0,
      top: 0,
    }
  }
  const rect = target.getBoundingClientRect()
  return {
    width: Math.max(1, rect.width),
    height: Math.max(1, rect.height),
    left: rect.left,
    top: rect.top,
  }
}

export interface AmbientMotionOptions {
  dustCanvas: HTMLCanvasElement
  inkCanvas: HTMLCanvasElement
  /** Target frame rate; defaults to {@link APP_CADENCE_FPS}. */
  cadenceFps?: number
  /** Particle density multiplier; defaults to 1. */
  density?: number
  /** `prefers-reduced-motion: reduce` for the current visitor. */
  reducedMotion?: boolean
  /** Element that receives the pointer-glow custom properties. */
  glowTarget?: HTMLElement | null
  /**
   * Element that owns the canvas box. Omit for the viewport-sized app/landing
   * backdrop; pass the panel element for a scoped backdrop (the auth page).
   */
  viewportTarget?: HTMLElement | null
  /** Pointer interaction of the constellation layer; defaults to `true`. */
  interactive?: boolean
  /** Palette/density aware canvas renderer; defaults to {@link SkyRenderer}. */
  renderer?: AmbientRenderer
  /** Loop coordinator; defaults to the process-wide singleton. */
  coordinator?: MotionCoordinator
}

/** Clamp a cadence to a sane frame interval in milliseconds. */
export function cadenceIntervalMs(cadenceFps: number): number {
  const clamped = Math.min(
    MAX_CADENCE_FPS,
    Math.max(MIN_CADENCE_FPS, Number.isFinite(cadenceFps) ? cadenceFps : 60)
  )
  return 1000 / clamped
}

export class AmbientMotion implements MotionRunner {
  private readonly renderer: AmbientRenderer
  private readonly pointer: PointerField
  private readonly coordinator: MotionCoordinator
  private readonly unregisterRunner: () => void
  private readonly themeObserver: MutationObserver | null
  private readonly glowTarget: HTMLElement | null
  private readonly viewportTarget: HTMLElement | null
  private readonly listeners = new Set<AmbientFrameListener>()
  private readonly onResizeEvent = (): void => this.handleResize()
  private readonly onVisibilityEvent = (): void => this.applyMotionState()
  private readonly onPointerMoveEvent = (event: PointerEvent): void =>
    this.handlePointerMove(event)
  private readonly onPointerDownEvent = (event: PointerEvent): void =>
    this.handlePointerDown(event)
  private readonly onScrollEvent = (): void => {
    this.viewport = measureAmbientViewport(this.viewportTarget)
  }
  private readonly resizeObserver: ResizeObserver | null
  private viewport: AmbientViewport
  private frameInterval: number
  private idleFrameInterval = cadenceIntervalMs(IDLE_CADENCE_FPS)
  private lastPointerSample = 0
  private lastActivityAt: number | null = null
  private glowX = Number.NaN
  private glowY = Number.NaN
  private frameHandle = 0
  private resizeTimer: ReturnType<typeof setTimeout> | null = null
  /** The caller wants motion (page visible, motion allowed by the visitor). */
  private desired = false
  /** The coordinator lets this runner own the loop. */
  private enabled = true
  private reducedMotion: boolean
  private running = false
  private lastRenderedAt: number | null = null
  private destroyed = false

  constructor(options: AmbientMotionOptions) {
    this.coordinator = options.coordinator ?? motionCoordinator
    this.reducedMotion = options.reducedMotion ?? false
    this.glowTarget = options.glowTarget ?? null
    this.viewportTarget = options.viewportTarget ?? null
    this.viewport = measureAmbientViewport(this.viewportTarget)
    this.frameInterval = cadenceIntervalMs(
      options.cadenceFps ?? APP_CADENCE_FPS
    )
    this.pointer = new PointerField(this.viewport.width, this.viewport.height)
    this.renderer =
      options.renderer ??
      new SkyRenderer(options.dustCanvas, options.inkCanvas, {
        density: options.density ?? 1,
        interactive: options.interactive ?? true,
      })
    this.renderer.setInteractive?.(options.interactive ?? true)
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
    window.addEventListener('resize', this.onResizeEvent, { passive: true })
    if (this.viewportTarget) {
      // A scoped backdrop (auth panel) resizes with its column, not the window.
      window.addEventListener('scroll', this.onScrollEvent, { passive: true })
    }
    this.resizeObserver =
      this.viewportTarget && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.handleResize())
        : null
    if (this.viewportTarget) this.resizeObserver?.observe(this.viewportTarget)
    window.addEventListener('pointermove', this.onPointerMoveEvent, {
      passive: true,
    })
    window.addEventListener('pointerdown', this.onPointerDownEvent, {
      passive: true,
    })
    document.addEventListener('visibilitychange', this.onVisibilityEvent)
    // Registered last: takes the loop over from any mounted landing engine.
    this.unregisterRunner = this.coordinator.register(this)
  }

  get isRunning(): boolean {
    return this.running
  }

  get isMotionEnabled(): boolean {
    return this.enabled
  }

  get prefersReducedMotion(): boolean {
    return this.reducedMotion
  }

  /** Seed the canvases and paint the resting frame. Safe to call once. */
  init(): void {
    this.viewport = measureAmbientViewport(this.viewportTarget)
    this.renderer.init(this.viewport.width, this.viewport.height)
  }

  /** Ask for the animation loop (page visible, motion allowed). */
  start(): void {
    this.desired = true
    this.applyMotionState()
  }

  /** Stop the loop and leave the resting frame painted. */
  stop(): void {
    this.desired = false
    this.applyMotionState()
  }

  /** Coordinator hook: only the newest engine may animate. */
  setMotionEnabled(enabled: boolean): void {
    this.enabled = enabled
    this.applyMotionState()
  }

  /** Follow the visitor preference; `true` also cancels a running loop. */
  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced
    this.applyMotionState()
  }

  /** Change the frame rate (app 30fps, landing display rate). */
  setCadence(cadenceFps: number): void {
    this.frameInterval = cadenceIntervalMs(cadenceFps)
  }

  /** Coarse pointers and reduced motion keep the constellation groups still. */
  setInteractive(interactive: boolean): void {
    this.renderer.setInteractive?.(interactive)
  }

  /** Re-seed the layers at a new density multiplier (phone 0.6). */
  setDensity(density: number): void {
    this.renderer.setDensity(density)
    this.renderer.resize(this.viewport.width, this.viewport.height)
  }

  /** Subscribe to every animated frame; returns the unsubscribe function. */
  onFrame(listener: AmbientFrameListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Latest pointer sample (hero title bridge reads it per frame). */
  pointerSnapshot(): PointerSnapshot {
    return this.pointer.snapshot()
  }

  handlePointerMove(event: PointerEvent): void {
    const point = this.toLocal(event.clientX, event.clientY)
    this.pointer.move(point.x, point.y, performance.now())
  }

  handlePointerDown(event: PointerEvent): void {
    if (!this.running || this.reducedMotion) return
    const point = this.toLocal(event.clientX, event.clientY)
    this.renderer.burst(point.x, point.y)
  }

  handleResize(): void {
    if (this.resizeTimer) clearTimeout(this.resizeTimer)
    this.resizeTimer = setTimeout(() => {
      this.resizeTimer = null
      if (this.destroyed) return
      this.viewport = measureAmbientViewport(this.viewportTarget)
      this.renderer.resize(this.viewport.width, this.viewport.height)
    }, RESIZE_DEBOUNCE_MS)
  }

  destroy(): void {
    this.destroyed = true
    this.desired = false
    this.enabled = false
    this.endLoop()
    this.listeners.clear()
    this.unregisterRunner()
    this.themeObserver?.disconnect()
    this.resizeObserver?.disconnect()
    if (this.resizeTimer) clearTimeout(this.resizeTimer)
    this.resizeTimer = null
    window.removeEventListener('resize', this.onResizeEvent)
    window.removeEventListener('scroll', this.onScrollEvent)
    window.removeEventListener('pointermove', this.onPointerMoveEvent)
    window.removeEventListener('pointerdown', this.onPointerDownEvent)
    document.removeEventListener('visibilitychange', this.onVisibilityEvent)
    this.renderer.destroy()
  }

  /** Play/pause the loop from the current flags; paint a resting frame on stop. */
  private applyMotionState(): void {
    if (this.destroyed) return
    const shouldRun =
      this.desired && this.enabled && !this.reducedMotion && !document.hidden
    if (shouldRun) {
      this.beginLoop()
      return
    }
    this.endLoop()
  }

  private beginLoop(): void {
    if (this.running) return
    this.running = true
    this.lastRenderedAt = null
    this.frameHandle = requestAnimationFrame(this.tick)
  }

  private endLoop(): void {
    const wasRunning = this.running
    this.running = false
    if (this.frameHandle) {
      cancelAnimationFrame(this.frameHandle)
      this.frameHandle = 0
    }
    if (wasRunning && !this.destroyed) {
      this.renderer.drawStatic(performance.now())
    }
  }

  private handleThemeChange(): void {
    if (this.destroyed) return
    this.renderer.refreshPalette()
    if (!this.running) {
      // A paused backdrop must still show the new flavour, otherwise reduced
      // motion and hidden-page visitors keep the previous palette forever.
      this.renderer.drawStatic(performance.now())
    }
  }

  /** Map a client-space sample into the canvas box of this backdrop. */
  private toLocal(clientX: number, clientY: number): { x: number; y: number } {
    return {
      x: clientX - this.viewport.left,
      y: clientY - this.viewport.top,
    }
  }

  private tick = (now: number): void => {
    if (!this.running) return
    if (this.lastActivityAt === null) this.lastActivityAt = now
    if (this.pointer.last !== this.lastPointerSample) {
      this.lastPointerSample = this.pointer.last
      this.lastActivityAt = now
    }
    const idle =
      this.lastActivityAt !== null &&
      now - this.lastActivityAt > IDLE_SLOWDOWN_MS
    const interval = idle ? this.idleFrameInterval : this.frameInterval
    if (this.lastRenderedAt !== null) {
      const elapsed = now - this.lastRenderedAt
      if (elapsed < interval - 0.5) {
        this.frameHandle = requestAnimationFrame(this.tick)
        return
      }
    }
    const previous = this.lastRenderedAt
    this.lastRenderedAt = now
    const deltaMs =
      previous === null
        ? interval
        : Math.min(MAX_DELTA_MS, Math.max(MIN_DELTA_MS, now - previous))
    this.pointer.advance(
      now,
      deltaMs,
      this.viewport.width,
      this.viewport.height
    )
    const pointer = this.pointer.snapshot()
    this.renderer.frame(now, deltaMs, pointer)
    this.writeGlowPointer(pointer)
    this.emitFrame({ now, deltaMs, pointer })
    this.frameHandle = requestAnimationFrame(this.tick)
  }

  private emitFrame(frame: AmbientFrame): void {
    for (const listener of this.listeners) listener(frame)
  }

  /**
   * Mirror the eased pointer into CSS custom properties so the background glow
   * (`--glow-a`, painted below every card) can follow the cursor without a
   * second canvas or a per-frame layout read.
   */
  private writeGlowPointer(pointer: PointerSnapshot): void {
    const target = this.glowTarget
    if (!target) return
    const x = pointer.ex
    const y = pointer.ey
    if (
      Math.abs(x - this.glowX) < GLOW_EPSILON_PX &&
      Math.abs(y - this.glowY) < GLOW_EPSILON_PX
    ) {
      return
    }
    this.glowX = x
    this.glowY = y
    target.style.setProperty('--pl-pointer-x', `${x.toFixed(1)}px`)
    target.style.setProperty('--pl-pointer-y', `${y.toFixed(1)}px`)
  }
}
