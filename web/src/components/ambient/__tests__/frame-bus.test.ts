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
 * Frame bus used to hand ambient frames to page motion (hero headline bridge).
 *
 * The bus must deliver every frame in order, never keep a subscriber alive after
 * unmount, and stop forwarding once a consumer disables itself.
 */
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ambientFrameBus,
  useAmbientFrame,
  useAmbientFrameBus,
} from '../ambient-context'
import { createAmbientFrameBus } from '../lib/ambient-frame-bus'
import type { AmbientFrame } from '../lib/ambient-motion'

function createFrame(now: number): AmbientFrame {
  return {
    now,
    deltaMs: 16,
    pointer: { x: 10, y: 20, ex: 11, ey: 21, v: 0.5, last: now },
  }
}

afterEach(() => {
  ambientFrameBus.clear()
})

describe('ambient frame bus', () => {
  it('delivers frames to every subscriber in order and remembers the latest', () => {
    const bus = createAmbientFrameBus()
    const first = vi.fn()
    const second = vi.fn()
    bus.subscribe(first)
    bus.subscribe(second)

    bus.emit(createFrame(16))
    bus.emit(createFrame(32))

    expect(first.mock.calls.map(([frame]) => frame.now)).toEqual([16, 32])
    expect(second).toHaveBeenCalledTimes(2)
    expect(bus.lastFrame()?.now).toBe(32)
  })

  it('stops delivering after unsubscribe and after clear', () => {
    const bus = createAmbientFrameBus()
    const listener = vi.fn()
    const unsubscribe = bus.subscribe(listener)

    bus.emit(createFrame(16))
    unsubscribe()
    bus.emit(createFrame(32))
    expect(listener).toHaveBeenCalledTimes(1)

    bus.subscribe(listener)
    bus.clear()
    expect(bus.lastFrame()).toBeNull()
    bus.emit(createFrame(48))
    expect(listener).toHaveBeenCalledTimes(1)
    expect(bus.lastFrame()?.now).toBe(48)
  })
})

describe('useAmbientFrame', () => {
  it('subscribes to the shared bus while enabled', () => {
    const listener = vi.fn()
    renderHook(() => useAmbientFrame(listener))

    ambientFrameBus.emit(createFrame(16))

    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('stops receiving frames when disabled or unmounted', () => {
    const listener = vi.fn()
    const { rerender, unmount } = renderHook(
      ({ enabled }) => useAmbientFrame(listener, enabled),
      { initialProps: { enabled: true } }
    )

    ambientFrameBus.emit(createFrame(16))
    rerender({ enabled: false })
    ambientFrameBus.emit(createFrame(32))
    expect(listener).toHaveBeenCalledTimes(1)

    rerender({ enabled: true })
    unmount()
    ambientFrameBus.emit(createFrame(48))
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('always calls the latest listener without re-subscribing', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = renderHook(
      ({ listener }) => useAmbientFrame(listener),
      { initialProps: { listener: first } }
    )
    rerender({ listener: second })

    ambientFrameBus.emit(createFrame(16))

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('exposes the process-wide bus instance', () => {
    const { result } = renderHook(() => useAmbientFrameBus())

    expect(result.current).toBe(ambientFrameBus)
  })
})
