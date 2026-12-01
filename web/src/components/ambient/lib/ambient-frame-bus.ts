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
 * Frame bus between the ambient engine and page motion.
 *
 * The backdrop runs one loop for the whole document; the landing hero still
 * wants the pointer sample to drive its headline parallax. Instead of starting a
 * second engine, `AmbientBackground` forwards every frame onto this bus and the
 * hero subscribes. The bus keeps the latest frame so a late subscriber can paint
 * one synchronous frame instead of waiting up to 33ms for the next tick.
 */
import type { AmbientFrame, AmbientFrameListener } from './ambient-motion'

export interface AmbientFrameBus {
  /** Called by the engine for every animated frame. */
  emit(frame: AmbientFrame): void
  /** Subscribe to frames; returns the unsubscribe function. */
  subscribe(listener: AmbientFrameListener): () => void
  /** Most recent frame, or null before the engine starts. */
  lastFrame(): AmbientFrame | null
  /** Drop every subscriber (test cleanup and engine teardown). */
  clear(): void
}

export function createAmbientFrameBus(): AmbientFrameBus {
  const listeners = new Set<AmbientFrameListener>()
  let latest: AmbientFrame | null = null
  return {
    emit(frame: AmbientFrame): void {
      latest = frame
      for (const listener of listeners) listener(frame)
    },
    subscribe(listener: AmbientFrameListener): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    lastFrame(): AmbientFrame | null {
      return latest
    },
    clear(): void {
      listeners.clear()
      latest = null
    },
  }
}
