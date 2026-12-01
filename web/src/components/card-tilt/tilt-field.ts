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
 * Global registry and frame loop of the neighbouring card tilt.
 *
 * One pointer sample, one `requestAnimationFrame` loop and one batching pass over
 * every registered card. The pointer listeners never read layout: rectangles are
 * cached, and every re-read is batched at the start of a frame. Four events
 * invalidate the cache immediately — a scroll (capture, so inner scrollers are
 * covered too), a window resize, a visibility resume and a card's own
 * `ResizeObserver`. On top of that a card can *move without resizing* (an async
 * panel above it grows, a filter re-flows the grid, a tab swap changes the page)
 * and no event announces it. While the pointer is inside the document the field
 * therefore re-reads the rectangles at most once per
 * {@link TILT_RECT_VALIDATION_MS}; the same interval throttles the
 * `ResizeObserver(document.body)` hint, so a layout shift under a still pointer
 * still asks for one validation pass without turning a layout animation into a
 * layout-read storm.
 *
 * Each frame writes two CSS custom properties (`--tilt-rx`, `--tilt-ry`) and
 * nothing else, so the tilt is compositor-only and cannot shift the layout or
 * steal a click.
 *
 * The loop stops as soon as every spring is at rest, zeroes the cards when the
 * pointer leaves the window, the window loses focus, the pointer is cancelled or
 * the tab is hidden. Registration is explicit: only cards that called
 * `register()` (through `useCardTilt`) ever tilt, so table rows, sidebar items
 * and list rows can never be affected by a global selector.
 */
import {
  IDLE_TILT_TARGET,
  TILT_MAX_DEGREES,
  TILT_REACH_PX,
  TiltSpring,
  clamp,
  isTiltAtRest,
  tiltTargetForRect,
  type TiltRect,
  type TiltTarget,
} from './tilt-math'

/**
 * Upper bound of registered cards.
 *
 * The design budget is "约 24 张卡" per page: every registered card costs one
 * rect cache and two springs, and the frame loop has to stay under 1ms.
 */
export const MAX_TILT_CARDS = 24

const FIRST_FRAME_MS = 1000 / 60
const MIN_FRAME_DELTA_MS = 1
const MAX_FRAME_DELTA_MS = 64
const WRITE_EPSILON_DEG = 0.005
/**
 * Minimum gap between two speculative rectangle validation passes.
 *
 * Hard invalidations (scroll, resize, visibility, a card's own resize) always
 * re-read on the next frame; this interval only bounds the "nothing announced a
 * move, but the card may have been pushed" refresh. 250ms recovers inside a
 * quarter second — faster than a pointer can travel to the stale edge — while
 * keeping the field at no more than one layout-read batch per window.
 */
export const TILT_RECT_VALIDATION_MS = 250
const CSS_VAR_ROTATE_X = '--tilt-rx'
const CSS_VAR_ROTATE_Y = '--tilt-ry'
const ACTIVE_ATTRIBUTE = 'data-tilt-active'

export interface TiltFieldOptions {
  /** Distance of the neighbouring field; defaults to 140px. */
  reach?: number
  /** Per-axis maximum rotation; defaults to 2°. */
  maxDegrees?: number
  /** Frame scheduler, swappable in tests. */
  raf?: (callback: FrameRequestCallback) => number
  /** Frame canceller, swappable in tests. */
  cancel?: (handle: number) => void
}

export interface TiltRegisterOptions {
  reach?: number
  maxDegrees?: number
}

export interface TiltRegistration {
  /** Detach the card and clear its inline transform state. */
  unregister(): void
}

const NOOP_REGISTRATION: TiltRegistration = {
  unregister: () => undefined,
}

interface CardEntry {
  element: HTMLElement
  registration: TiltRegistration
  rect: TiltRect | null
  rectDirty: boolean
  springX: TiltSpring
  springY: TiltSpring
  writtenX: number
  writtenY: number
  active: boolean
  maxDegrees: number
  reach: number
  resizeObserver: ResizeObserver | null
}

function isRectInViewport(rect: TiltRect): boolean {
  if (typeof window === 'undefined') return false
  return (
    rect.left + rect.width > 0 &&
    rect.top + rect.height > 0 &&
    rect.left < window.innerWidth &&
    rect.top < window.innerHeight
  )
}

function readRect(element: HTMLElement): TiltRect {
  const rect = element.getBoundingClientRect()
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  }
}

export class TiltField {
  private readonly cards = new Map<HTMLElement, CardEntry>()
  private readonly reach: number
  private readonly maxDegrees: number
  private readonly raf: (callback: FrameRequestCallback) => number
  private readonly cancel: (handle: number) => void
  private pointerX = 0
  private pointerY = 0
  private pointerInside = false
  private rectsDirty = false
  private lastRectValidationAt = Number.NEGATIVE_INFINITY
  private contentResizeObserver: ResizeObserver | null = null
  private frameHandle = 0
  private lastFrameTime: number | null = null
  private listening = false
  private destroyed = false

  constructor(options: TiltFieldOptions = {}) {
    this.reach = options.reach ?? TILT_REACH_PX
    this.maxDegrees = options.maxDegrees ?? TILT_MAX_DEGREES
    this.raf =
      options.raf ??
      ((callback: FrameRequestCallback) =>
        window.requestAnimationFrame(callback))
    this.cancel =
      options.cancel ??
      ((handle: number) => window.cancelAnimationFrame(handle))
  }

  get registeredCount(): number {
    return this.cards.size
  }

  /** Whether a frame is currently queued or running. */
  get isAnimating(): boolean {
    return this.frameHandle !== 0
  }

  isRegistered(element: HTMLElement): boolean {
    return this.cards.has(element)
  }

  /**
   * Register one card for the tilt.
   *
   * Registration is explicit and capped: a page never tilts more than
   * {@link MAX_TILT_CARDS} cards, and a card that is already registered keeps its
   * existing registration.
   */
  register(
    element: HTMLElement,
    options: TiltRegisterOptions = {}
  ): TiltRegistration {
    if (this.destroyed) return NOOP_REGISTRATION
    const existing = this.cards.get(element)
    if (existing) return existing.registration
    if (this.cards.size >= MAX_TILT_CARDS) return NOOP_REGISTRATION

    const entry: CardEntry = {
      element,
      registration: NOOP_REGISTRATION,
      rect: null,
      rectDirty: true,
      springX: new TiltSpring(),
      springY: new TiltSpring(),
      writtenX: 0,
      writtenY: 0,
      active: false,
      maxDegrees: Math.abs(options.maxDegrees ?? this.maxDegrees),
      reach: options.reach ?? this.reach,
      resizeObserver: null,
    }
    entry.registration = {
      unregister: () => this.unregister(element),
    }
    this.cards.set(element, entry)
    this.rectsDirty = true
    this.observeResize(element)
    this.attachListeners()
    if (this.pointerInside) this.requestFrame()
    return entry.registration
  }

  /** Record a pointer position (public so tests and automation can drive it). */
  setPointer(x: number, y: number): void {
    if (this.destroyed) return
    this.pointerX = x
    this.pointerY = y
    this.pointerInside = true
    this.requestFrame()
  }

  handlePointerMove(event: PointerEvent): void {
    this.setPointer(event.clientX, event.clientY)
  }

  /** Pointer left the window: every card returns to rest. */
  handlePointerLeave(): void {
    this.pointerInside = false
    this.requestFrame()
  }

  /** Window lost focus: every card returns to rest. */
  handleWindowBlur(): void {
    this.pointerInside = false
    this.requestFrame()
  }

  handlePointerCancel(): void {
    this.pointerInside = false
    this.requestFrame()
  }

  /**
   * Drop every cached rectangle.
   *
   * Scroll (capture), window resize, a visibility resume and a card's own
   * `ResizeObserver` call this; the reads themselves happen once at the start of
   * the next frame.
   */
  invalidateRects(): void {
    if (this.destroyed) return
    this.markAllRectsDirty()
    this.requestFrame()
  }

  handleVisibilityChange(): void {
    if (this.destroyed) return
    if (document.hidden) {
      this.pauseAndZero()
      return
    }
    this.invalidateRects()
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.pauseAndZero()
    for (const element of this.cards.keys()) this.unregister(element)
    this.detachListeners()
  }

  private unregister(element: HTMLElement): void {
    const entry = this.cards.get(element)
    if (!entry) return
    this.cards.delete(element)
    entry.resizeObserver?.disconnect()
    this.resetElement(entry)
    if (this.cards.size === 0) {
      this.detachListeners()
      if (this.frameHandle) {
        this.cancel(this.frameHandle)
        this.frameHandle = 0
      }
      // With no cards left the field also forgets the last pointer sample: a
      // later registration must not inherit a stale "pointer is inside" flag.
      this.lastFrameTime = null
      this.pointerInside = false
      this.rectsDirty = false
      this.lastRectValidationAt = Number.NEGATIVE_INFINITY
    }
  }

  private observeResize(element: HTMLElement): void {
    const entry = this.cards.get(element)
    if (!entry || typeof ResizeObserver === 'undefined') return
    entry.resizeObserver = new ResizeObserver(() => this.invalidateRects())
    entry.resizeObserver.observe(element)
  }

  /**
   * Watch the document box for content that merely pushes the cards around.
   *
   * A card keeps its size when an async panel above it grows or a filter re-flows
   * the grid, so its own `ResizeObserver` stays silent; the document box usually
   * changes in that case and asks the field for a validation frame. The observer
   * only *requests* the pass — the interval in {@link validateRects} decides
   * whether any layout is read.
   */
  private observeContentResize(): void {
    if (this.contentResizeObserver) return
    if (typeof ResizeObserver === 'undefined') return
    if (typeof document === 'undefined' || !document.body) return
    this.contentResizeObserver = new ResizeObserver(this.onContentResize)
    this.contentResizeObserver.observe(document.body)
  }

  private disconnectContentResize(): void {
    this.contentResizeObserver?.disconnect()
    this.contentResizeObserver = null
  }

  private requestFrame(): void {
    if (this.destroyed || this.frameHandle !== 0) return
    if (typeof document !== 'undefined' && document.hidden) return
    this.frameHandle = this.raf(this.tick)
  }

  private tick = (now: number): void => {
    this.frameHandle = 0
    if (this.destroyed) return
    const deltaMs =
      this.lastFrameTime === null
        ? FIRST_FRAME_MS
        : clamp(
            now - this.lastFrameTime,
            MIN_FRAME_DELTA_MS,
            MAX_FRAME_DELTA_MS
          )
    this.lastFrameTime = now
    this.validateRects(now)
    this.measureDirtyRects(now)

    let needsAnotherFrame = false
    for (const [element, entry] of this.cards) {
      if (!entry.element.isConnected) {
        this.unregister(element)
        continue
      }
      const target = this.resolveTarget(entry)
      entry.springX.step(target.rotateX, deltaMs)
      entry.springY.step(target.rotateY, deltaMs)
      this.writeTransform(entry)
      if (!entry.springX.settled || !entry.springY.settled) {
        needsAnotherFrame = true
      }
    }

    if (needsAnotherFrame) {
      this.requestFrame()
      return
    }
    this.lastFrameTime = null
  }

  /**
   * Re-read every cached rectangle while the pointer is inside the document.
   *
   * A card can move without changing its own size (an async panel above it grows,
   * a filter re-flows the grid, a tab swap changes the page height) and without
   * any scroll or window resize, so the cache would keep a stale centre and tilt
   * towards the wrong side. When no event announces such a shift, the field still
   * re-reads all rectangles at most once per {@link TILT_RECT_VALIDATION_MS}. The
   * reads happen here, at the start of a frame, batched with every other dirty
   * rectangle — a pointer move itself still never touches layout, and at 24 cards
   * the pass costs a single layout flush four times per second at worst.
   */
  private validateRects(now: number): void {
    if (!this.pointerInside) return
    if (now - this.lastRectValidationAt < TILT_RECT_VALIDATION_MS) return
    this.markAllRectsDirty()
  }

  private markAllRectsDirty(): void {
    for (const entry of this.cards.values()) entry.rectDirty = true
    this.rectsDirty = true
  }

  private measureDirtyRects(now: number): void {
    if (!this.rectsDirty) return
    this.rectsDirty = false
    for (const entry of this.cards.values()) {
      if (!entry.rectDirty) continue
      entry.rectDirty = false
      entry.rect = entry.element.isConnected ? readRect(entry.element) : null
    }
    this.lastRectValidationAt = now
  }

  private resolveTarget(entry: CardEntry): TiltTarget {
    if (!this.pointerInside || !entry.rect) return IDLE_TILT_TARGET
    if (!isRectInViewport(entry.rect)) return IDLE_TILT_TARGET
    return tiltTargetForRect(entry.rect, this.pointerX, this.pointerY, {
      reach: entry.reach,
      maxDegrees: entry.maxDegrees,
    })
  }

  private writeTransform(entry: CardEntry): void {
    const rotateX = entry.springX.value
    const rotateY = entry.springY.value
    const changed =
      Math.abs(rotateX - entry.writtenX) > WRITE_EPSILON_DEG ||
      Math.abs(rotateY - entry.writtenY) > WRITE_EPSILON_DEG
    if (changed) {
      entry.writtenX = rotateX
      entry.writtenY = rotateY
      entry.element.style.setProperty(
        CSS_VAR_ROTATE_X,
        `${rotateX.toFixed(3)}deg`
      )
      entry.element.style.setProperty(
        CSS_VAR_ROTATE_Y,
        `${rotateY.toFixed(3)}deg`
      )
    }
    const active = !isTiltAtRest(rotateX) || !isTiltAtRest(rotateY)
    if (active !== entry.active) {
      entry.active = active
      if (active) {
        entry.element.setAttribute(ACTIVE_ATTRIBUTE, 'true')
      } else {
        entry.element.removeAttribute(ACTIVE_ATTRIBUTE)
      }
    }
  }

  private resetElement(entry: CardEntry): void {
    entry.springX.reset()
    entry.springY.reset()
    entry.writtenX = 0
    entry.writtenY = 0
    entry.active = false
    entry.element.style.removeProperty(CSS_VAR_ROTATE_X)
    entry.element.style.removeProperty(CSS_VAR_ROTATE_Y)
    entry.element.removeAttribute(ACTIVE_ATTRIBUTE)
  }

  private pauseAndZero(): void {
    this.pointerInside = false
    if (this.frameHandle) {
      this.cancel(this.frameHandle)
      this.frameHandle = 0
    }
    this.lastFrameTime = null
    this.rectsDirty = false
    for (const entry of this.cards.values()) {
      entry.rectDirty = false
      entry.springX.reset()
      entry.springY.reset()
      this.writeTransform(entry)
    }
  }

  private attachListeners(): void {
    if (this.listening || typeof window === 'undefined') return
    this.listening = true
    window.addEventListener('pointermove', this.onPointerMove, {
      passive: true,
    })
    window.addEventListener('pointerleave', this.onPointerLeave)
    window.addEventListener('pointercancel', this.onPointerCancel)
    window.addEventListener('blur', this.onWindowBlur)
    window.addEventListener('scroll', this.onScroll, {
      capture: true,
      passive: true,
    })
    window.addEventListener('resize', this.onResize, { passive: true })
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    this.observeContentResize()
  }

  private detachListeners(): void {
    if (!this.listening || typeof window === 'undefined') return
    this.listening = false
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerleave', this.onPointerLeave)
    window.removeEventListener('pointercancel', this.onPointerCancel)
    window.removeEventListener('blur', this.onWindowBlur)
    window.removeEventListener('scroll', this.onScroll, { capture: true })
    window.removeEventListener('resize', this.onResize)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.disconnectContentResize()
  }

  private readonly onPointerMove = (event: PointerEvent): void =>
    this.handlePointerMove(event)
  private readonly onPointerLeave = (): void => this.handlePointerLeave()
  private readonly onPointerCancel = (): void => this.handlePointerCancel()
  private readonly onWindowBlur = (): void => this.handleWindowBlur()
  private readonly onScroll = (): void => this.invalidateRects()
  private readonly onResize = (): void => this.invalidateRects()
  private readonly onVisibilityChange = (): void =>
    this.handleVisibilityChange()
  private readonly onContentResize = (): void => {
    if (this.destroyed || !this.pointerInside) return
    this.requestFrame()
  }
}

/** Process-wide field: one pointer listener and one frame loop per document. */
export const tiltField = new TiltField()
