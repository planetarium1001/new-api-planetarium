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
 * Browser-boundary helpers for the card-tilt suite.
 *
 * jsdom has no frame clock and no layout engine, so the frames are driven by
 * hand and the rectangles are provided by the tests. Everything else (registry,
 * springs, clamping, resets) runs as production code.
 */
import { vi } from 'vitest'

export interface FrameDriver {
  readonly now: number
  /** Number of callbacks waiting for the next frame. */
  pending(): number
  /** Advance the clock and flush every queued frame callback. */
  step(elapsedMs: number): void
  /** Advance the clock in `count` equal slices. */
  run(count: number, stepMs?: number): void
  readonly rafSpy: ReturnType<typeof vi.spyOn>
  readonly cafSpy: ReturnType<typeof vi.spyOn>
}

/** Replace `requestAnimationFrame` with a manually driven queue. */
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
 * Pointer event double: jsdom implements mouse events with client coordinates,
 * which is all the tilt registry reads from a pointer event.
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

/** Force `document.hidden` for a test. */
export function setDocumentHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  })
}

/** Restore the jsdom default. */
export function resetDocumentHidden(): void {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => false,
  })
}
