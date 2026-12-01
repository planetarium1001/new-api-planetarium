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
 * Browser-boundary helpers for the ambient and card-tilt suites.
 *
 * jsdom has no canvas backend, no real frame clock and no layout engine, so the
 * suites stub exactly those three boundaries and drive them by hand. Everything
 * else (registry, springs, palette mapping, DOM contract) runs as production
 * code — no module under test is mocked.
 */
import { afterEach, beforeEach, vi } from 'vitest'

/** Minimal 2d context: the engines only paint, they never read pixels back. */
export interface StubCanvasContext {
  fillStyle: string
  strokeStyle: string
  lineWidth: number
  lineCap: CanvasLineCap
  lineJoin: CanvasLineJoin
  globalAlpha: number
  globalCompositeOperation: string
  createRadialGradient: () => { addColorStop: () => void }
  createLinearGradient: () => { addColorStop: () => void }
  fillRect: () => void
  clearRect: () => void
  drawImage: () => void
  setTransform: () => void
  beginPath: () => void
  moveTo: () => void
  lineTo: () => void
  stroke: () => void
  arc: (x: number, y: number, r: number) => void
  fill: () => void
}

export function createStubCanvasContext(): StubCanvasContext {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    fillRect: () => undefined,
    clearRect: () => undefined,
    drawImage: () => undefined,
    setTransform: () => undefined,
    beginPath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    stroke: () => undefined,
    arc: () => undefined,
    fill: () => undefined,
  }
}

/**
 * Install the canvas stub for every test in the calling suite.
 *
 * Call at module top level next to `describe`.
 */
export function installCanvasStubHooks(): void {
  const original = HTMLCanvasElement.prototype.getContext
  beforeEach(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => createStubCanvasContext(),
    })
  })
  afterEach(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: original,
    })
  })
}

export interface FrameDriver {
  /** Current mocked clock in milliseconds. */
  readonly now: number
  /** Number of callbacks waiting for the next frame. */
  pending(): number
  /** Advance the clock and flush every queued frame callback. */
  step(elapsedMs: number): void
  /** Advance the clock in `count` equal slices (60fps by default). */
  run(count: number, stepMs?: number): void
  readonly rafSpy: ReturnType<typeof vi.spyOn>
  readonly cafSpy: ReturnType<typeof vi.spyOn>
}

/**
 * Replace `requestAnimationFrame` with a manually driven queue.
 *
 * Spies are restored by the global vitest `restoreMocks` setting.
 */
export function createFrameDriver(startMs = 0): FrameDriver {
  let clock = startMs
  let queue: FrameRequestCallback[] = []
  let nextHandle = 1
  const rafSpy = vi
    .spyOn(window, 'requestAnimationFrame')
    .mockImplementation((callback: FrameRequestCallback) => {
      queue.push(callback)
      return nextHandle++
    })
  const cafSpy = vi
    .spyOn(window, 'cancelAnimationFrame')
    .mockImplementation(() => {
      queue = []
    })
  return {
    get now() {
      return clock
    },
    pending: () => queue.length,
    step(elapsedMs: number) {
      clock += elapsedMs
      const pending = queue
      queue = []
      for (const callback of pending) callback(clock)
    },
    run(count: number, stepMs = 1000 / 60) {
      for (let index = 0; index < count; index += 1) {
        this.step(stepMs)
      }
    },
    rafSpy,
    cafSpy,
  }
}

/**
 * Pointer event double.
 *
 * jsdom implements `MouseEvent` (with client coordinates) but its
 * `PointerEvent` support is incomplete, so the engines' pointer handlers are
 * driven with a mouse event carrying the same payload.
 */
export function pointerEvent(
  type: 'pointermove' | 'pointerdown',
  clientX: number,
  clientY: number
): PointerEvent {
  return new MouseEvent(type, {
    clientX,
    clientY,
    bubbles: true,
  }) as unknown as PointerEvent
}

/**
 * Force `document.hidden` for a test and restore it afterwards.
 *
 * `visibilitychange` does not carry the flag in jsdom, so the value is defined
 * on the document and the event is dispatched by the suite.
 */
export function setDocumentHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  })
}

/** Restore the jsdom default (`document.hidden === false`). */
export function resetDocumentHidden(): void {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => false,
  })
}

/**
 * Stub `window.matchMedia` for one test.
 *
 * The global test setup reports `prefers-reduced-motion: reduce`; suites that
 * need animation opt into a matcher that only honours explicitly listed
 * queries.
 */
export function stubMatchMedia(matching: readonly string[]): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matching.some((entry) => query.includes(entry)),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }))
}
