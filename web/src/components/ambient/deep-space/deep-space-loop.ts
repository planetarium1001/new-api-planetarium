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
 * Lifecycle of one deep-space canvas.
 *
 * The loop owns everything the painter must not know about: the box
 * measurement, the DPR-capped backing store, the resize debounce, the
 * `visibilitychange` pause, the eased pointer sample and the single
 * `requestAnimationFrame` chain. It is deliberately free of React so the whole
 * lifecycle can be driven by a fake frame clock in the unit suite.
 *
 * Hard rules (design §3, PRD ac-9/ac-10):
 * - `prefers-reduced-motion` and high-contrast visitors paint **one** resting
 *   frame and schedule **zero** frames.
 * - `document.hidden` stops the chain and repaints the resting frame on the way
 *   out, exactly like the ambient engine.
 * - device pixel ratio is capped at 2; resize is debounced; pointer listeners are
 *   `passive` and only exist for a fine pointer on the interactive rendition.
 * - the flavor observer re-reads the palette on `html.class` /
 *   `body[data-theme-*]` mutations and repaints the resting frame while paused,
 *   so a flavor switch never leaves the previous ink behind.
 * - `destroy()` cancels the frame, disconnects both observers, removes every
 *   listener and releases the cached layer.
 */
import {
  clampNumber,
  deepSpaceTuning,
  easePointer,
  normalizePointer,
  placeBlackHole,
  type DeepSpaceIntensity,
  type DeepSpacePlacement,
  type DeepSpacePoint,
  type DeepSpaceTier,
} from './deep-space-field'
import { DeepSpacePainter, RESTING_TIME_MS } from './deep-space-painter'
import { readDeepSpacePaletteFromDocument } from './deep-space-palette'

/** Frame cadence of the full rendition (public pages, auth page). */
export const DEEP_SPACE_FULL_CADENCE_FPS = 30
/** Frame cadence of the softened console rendition. */
export const DEEP_SPACE_SOFT_CADENCE_FPS = 24
/**
 * Cadence the scene drops to once the pointer has rested: the disk keeps turning
 * and the stars keep twinkling, but nobody is dragging them, so a third of the
 * frames is free.
 */
export const DEEP_SPACE_IDLE_CADENCE_FPS = 20
/** Idle time (ms) before {@link DEEP_SPACE_IDLE_CADENCE_FPS} takes over. */
export const DEEP_SPACE_IDLE_SLOWDOWN_MS = 8000
/** Resize debounce, matching the ambient engine. */
export const DEEP_SPACE_RESIZE_DEBOUNCE_MS = 160
/** Attributes a flavor switch mutates (`html.class`, `body[data-theme-*]`). */
const THEME_ATTRIBUTES = [
  'class',
  'data-theme-family',
  'data-theme-flavor',
] as const
const MIN_DELTA_MS = 8
const MAX_DELTA_MS = 64
const MIN_CADENCE_FPS = 1
const MAX_CADENCE_FPS = 120

/** Frame interval of a rendition, clamped to a sane range. */
export function deepSpaceCadenceFps(intensity: DeepSpaceIntensity): number {
  if (intensity === 'soft') return DEEP_SPACE_SOFT_CADENCE_FPS
  return DEEP_SPACE_FULL_CADENCE_FPS
}

/** Clamp a cadence to a sane frame interval in milliseconds. */
export function deepSpaceFrameInterval(cadenceFps: number): number {
  const clamped = clampNumber(
    Number.isFinite(cadenceFps) ? cadenceFps : DEEP_SPACE_FULL_CADENCE_FPS,
    MIN_CADENCE_FPS,
    MAX_CADENCE_FPS
  )
  return 1000 / clamped
}

/** Measured box of a scene, in CSS pixels. */
export interface DeepSpaceBox {
  width: number
  height: number
  left: number
  top: number
}

/**
 * Measure the box a scene paints into.
 *
 * The container itself is the measured node in both renditions: it is the fixed
 * layer for the viewport scene and the positioned wrapper for the scoped one, so
 * its border box is exactly the area the canvas fills. Reading the element rather
 * than `window.inner*` matters — a desktop scrollbar makes the two differ, and a
 * backing store one scrollbar wider than its CSS box draws stretched stars.
 *
 * Fallbacks: a scoped wrapper that has not been laid out yet stays 1×1 (the
 * `ResizeObserver` reports the real box on the next resize), and an unscoped
 * scene without a layout — jsdom, or a detached render — falls back to the window
 * so the tests and the first outline frame still get a real size.
 */
export function measureDeepSpaceBox(
  target: HTMLElement | null,
  scoped: boolean
): DeepSpaceBox {
  const rect = target?.getBoundingClientRect()
  if (rect && rect.width > 0 && rect.height > 0) {
    return {
      width: rect.width,
      height: rect.height,
      left: rect.left,
      top: rect.top,
    }
  }
  if (scoped || typeof window === 'undefined') {
    return { width: 1, height: 1, left: 0, top: 0 }
  }
  return {
    width: Math.max(1, window.innerWidth),
    height: Math.max(1, window.innerHeight),
    left: 0,
    top: 0,
  }
}

/** Construction inputs of a loop. */
export interface DeepSpaceLoopOptions {
  canvas: HTMLCanvasElement
  /** Measured element of a scoped scene; ignored for the viewport rendition. */
  container: HTMLElement | null
  intensity: DeepSpaceIntensity
  /** Fill the container instead of the viewport. */
  scoped: boolean
  /** Device tier: the compact one gets the phone particle budget. */
  tier: DeepSpaceTier
  /** Which layout the scene dresses; defaults to the hero placement. */
  placement?: DeepSpacePlacement
  /** Paint a single resting frame and never animate. */
  reducedMotion: boolean
  /** Fine hovering pointer: only then is the scene interactive. */
  finePointer: boolean
  /** High contrast: static star field, no decoration. */
  plain: boolean
  /** Deterministic seed of the star field. */
  seed?: number
  /** Palette source; defaults to the live document. */
  palette?: () => ReturnType<typeof readDeepSpacePaletteFromDocument>
}

/**
 * One canvas, one frame chain.
 *
 * Instances are created by `useDeepSpace` after the canvas exists and destroyed
 * on unmount; nothing here reads React state.
 */
export class DeepSpaceLoop {
  private readonly painter: DeepSpacePainter
  private readonly container: HTMLElement | null
  private readonly scoped: boolean
  private readonly placement: DeepSpacePlacement
  private readonly intensity: DeepSpaceIntensity
  private readonly themeObserver: MutationObserver | null
  private readonly resizeObserver: ResizeObserver | null
  private readonly onResizeEvent = (): void => this.handleResize()
  private readonly onVisibilityEvent = (): void => this.applyMotionState()
  private readonly onScrollEvent = (): void => this.measure()
  private readonly onPointerMoveEvent = (event: PointerEvent): void =>
    this.handlePointerMove(event)
  private box: DeepSpaceBox
  private frameInterval: number
  private readonly idleFrameInterval = deepSpaceFrameInterval(
    DEEP_SPACE_IDLE_CADENCE_FPS
  )
  private lastActivityAt: number | null = null
  private pointerTarget: DeepSpacePoint = { x: 0, y: 0 }
  private pointer: DeepSpacePoint = { x: 0, y: 0 }
  private pointerSeen = false
  private pointerBound = false
  private finePointer: boolean
  private reducedMotion: boolean
  private tier: DeepSpaceTier
  private plain: boolean
  private frameHandle = 0
  private lastRenderedAt: number | null = null
  private resizeTimer: ReturnType<typeof setTimeout> | null = null
  private running = false
  private desired = false
  private destroyed = false

  constructor(options: DeepSpaceLoopOptions) {
    this.container = options.container
    this.scoped = options.scoped
    this.placement = options.placement ?? 'hero'
    this.intensity = options.intensity
    this.finePointer = options.finePointer
    this.reducedMotion = options.reducedMotion
    this.tier = options.tier
    this.plain = options.plain
    this.frameInterval = deepSpaceFrameInterval(
      deepSpaceCadenceFps(options.intensity)
    )
    this.box = measureDeepSpaceBox(this.container, this.scoped)
    this.painter = new DeepSpacePainter({
      canvas: options.canvas,
      intensity: options.intensity,
      palette: options.palette ?? readDeepSpacePaletteFromDocument,
      seed: options.seed,
      tier: options.tier,
      scoped: options.scoped,
      placement: this.placement,
      plain: options.plain,
    })
    this.painter.resize(
      this.box.width,
      this.box.height,
      this.devicePixelRatio()
    )
    this.publishHole()

    this.themeObserver =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => this.handleThemeChange())
    this.themeObserver?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [...THEME_ATTRIBUTES],
    })
    this.themeObserver?.observe(document.body, {
      attributes: true,
      attributeFilter: [...THEME_ATTRIBUTES],
    })
    this.resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => this.handleResize())
    this.resizeObserver?.observe(this.container ?? document.documentElement)
    window.addEventListener('resize', this.onResizeEvent, { passive: true })
    if (this.scoped) {
      window.addEventListener('scroll', this.onScrollEvent, { passive: true })
    }
    document.addEventListener('visibilitychange', this.onVisibilityEvent)
  }

  /** `false` when the canvas refused a 2d context; nothing is scheduled then. */
  get ready(): boolean {
    return this.painter.ready && !this.destroyed
  }

  /** Whether the frame chain is currently scheduled. */
  get isRunning(): boolean {
    return this.running
  }

  /** Particle count of the current field (diagnostics and the budget suite). */
  get particleCount(): number {
    return this.painter.particleCount
  }

  /** Ask for motion; the job only runs when motion is actually allowed. */
  start(): void {
    this.desired = true
    if (this.shouldAnimate()) this.beginLoop()
    else this.paintRestingFrame()
  }

  /** Stop the chain and leave the resting frame painted. */
  stop(): void {
    this.desired = false
    this.endLoop()
  }

  /** Follow the visitor preference; `true` cancels a running chain. */
  setReducedMotion(reduced: boolean): void {
    if (this.destroyed || this.reducedMotion === reduced) return
    this.reducedMotion = reduced
    this.applyMotionState()
  }

  /** Follow the device tier (the particle budget follows it). */
  setTier(tier: DeepSpaceTier): void {
    if (this.destroyed || this.tier === tier) return
    this.tier = tier
    this.painter.setTier(tier)
    if (!this.running) this.paintRestingFrame()
  }

  /** Follow the high-contrast preference: decoration off, chain stopped. */
  setPlain(plain: boolean): void {
    if (this.destroyed || this.plain === plain) return
    this.plain = plain
    this.painter.setPlain(plain)
    this.applyMotionState()
  }

  /** Follow the pointer capability (hover + fine pointer). */
  setInteractive(interactive: boolean): void {
    if (this.destroyed || this.finePointer === interactive) return
    this.finePointer = interactive
    this.syncPointerBinding()
    if (interactive) return
    this.pointerSeen = false
    this.pointer = { x: 0, y: 0 }
    this.pointerTarget = { x: 0, y: 0 }
  }

  /** Re-read the palette after a flavor change. */
  refreshPalette(): void {
    this.painter.refreshPalette()
    if (!this.running) this.paintRestingFrame()
  }

  /** Debounced re-measure (window resize, container resize, scoped scroll). */
  handleResize(): void {
    if (this.resizeTimer) clearTimeout(this.resizeTimer)
    this.resizeTimer = setTimeout(() => {
      this.resizeTimer = null
      if (this.destroyed) return
      this.measure()
      this.painter.resize(
        this.box.width,
        this.box.height,
        this.devicePixelRatio()
      )
      this.publishHole()
      if (!this.running) this.paintRestingFrame()
    }, DEEP_SPACE_RESIZE_DEBOUNCE_MS)
  }

  /** Cancel the chain, drop every listener and release the cached layer. */
  destroy(): void {
    this.destroyed = true
    this.desired = false
    this.endLoop()
    this.unbindPointer()
    this.themeObserver?.disconnect()
    this.resizeObserver?.disconnect()
    if (this.resizeTimer) clearTimeout(this.resizeTimer)
    this.resizeTimer = null
    window.removeEventListener('resize', this.onResizeEvent)
    window.removeEventListener('scroll', this.onScrollEvent)
    document.removeEventListener('visibilitychange', this.onVisibilityEvent)
    this.painter.destroy()
  }

  // ---------- loop ----------

  /** Motion is allowed at all: visible page, no reduce-motion, no contrast. */
  private shouldAnimate(): boolean {
    if (this.destroyed || !this.painter.ready) return false
    if (this.reducedMotion || this.plain) return false
    if (typeof document !== 'undefined' && document.hidden) return false
    return true
  }

  private applyMotionState(): void {
    if (this.destroyed) return
    if (this.desired && this.shouldAnimate()) {
      this.beginLoop()
      return
    }
    this.endLoop()
  }

  private beginLoop(): void {
    if (this.running) return
    this.running = true
    this.lastRenderedAt = null
    this.syncPointerBinding()
    this.frameHandle = requestAnimationFrame(this.tick)
  }

  private endLoop(): void {
    const wasRunning = this.running
    this.running = false
    if (this.frameHandle) {
      cancelAnimationFrame(this.frameHandle)
      this.frameHandle = 0
    }
    this.unbindPointer()
    if (wasRunning && !this.destroyed) this.paintRestingFrame()
  }

  private tick = (now: number): void => {
    if (!this.running) return
    // Stamp the activity clock from the frame timestamp: the idle window then
    // never mixes `performance.now()` with the rAF clock.
    const activityAt = this.lastActivityAt ?? now
    this.lastActivityAt = activityAt
    const idle = now - activityAt > DEEP_SPACE_IDLE_SLOWDOWN_MS
    const interval = idle ? this.idleFrameInterval : this.frameInterval
    const previous = this.lastRenderedAt
    if (previous !== null && now - previous < interval - 0.5) {
      this.frameHandle = requestAnimationFrame(this.tick)
      return
    }
    this.lastRenderedAt = now
    const deltaMs =
      previous === null
        ? interval
        : clampNumber(now - previous, MIN_DELTA_MS, MAX_DELTA_MS)
    this.pointer = easePointer(this.pointer, this.pointerTarget, deltaMs)
    this.painter.paint(now, this.pointerSeen ? this.pointer : null)
    this.frameHandle = requestAnimationFrame(this.tick)
  }

  /** Paint the static frame (reduced motion, hidden tab, high contrast). */
  private paintRestingFrame(): void {
    if (this.destroyed) return
    this.painter.paint(RESTING_TIME_MS, null)
  }

  // ---------- measurement and palette ----------

  private measure(): void {
    this.box = measureDeepSpaceBox(this.container, this.scoped)
  }

  /**
   * Publish the resting horizon on the container as `data-deep-space-hole="x,y,r"`
   * (CSS px, rounded). The delivery screenshots check the hole position
   * mechanically, and an attribute is the only way to read it off a rendered page;
   * the pointer follow is excluded because screenshots are taken at rest.
   */
  private publishHole(): void {
    const target = this.container
    if (!target) return
    const hole = placeBlackHole({
      width: this.box.width,
      height: this.box.height,
      intensity: this.intensity,
      scoped: this.scoped,
      placement: this.placement,
    })
    target.dataset.deepSpaceHole = [
      Math.round(hole.x),
      Math.round(hole.y),
      Math.round(hole.radius),
    ].join(',')
  }

  private devicePixelRatio(): number {
    if (typeof window === 'undefined') return 1
    return window.devicePixelRatio || 1
  }

  private handleThemeChange(): void {
    if (this.destroyed) return
    this.refreshPalette()
  }

  private handlePointerMove(event: PointerEvent): void {
    if (!this.running) return
    this.pointerTarget = normalizePointer(event.clientX, event.clientY, {
      left: this.box.left,
      top: this.box.top,
      width: this.box.width,
      height: this.box.height,
    })
    this.pointerSeen = true
    // The next frame re-stamps the activity clock from its own timestamp.
    this.lastActivityAt = null
  }

  /** Pointer listeners only exist for a fine pointer on the interactive rendition. */
  private pointerAllowed(): boolean {
    return deepSpaceTuning(this.intensity).interactive && this.finePointer
  }

  private syncPointerBinding(): void {
    if (this.running && this.pointerAllowed()) this.bindPointer()
    else this.unbindPointer()
  }

  private bindPointer(): void {
    if (this.pointerBound) return
    window.addEventListener('pointermove', this.onPointerMoveEvent, {
      passive: true,
    })
    this.pointerBound = true
  }

  private unbindPointer(): void {
    if (!this.pointerBound) return
    window.removeEventListener('pointermove', this.onPointerMoveEvent)
    this.pointerBound = false
  }
}
