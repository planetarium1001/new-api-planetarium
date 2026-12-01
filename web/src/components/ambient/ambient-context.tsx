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
 * Shared ambient frame bus.
 *
 * The backdrop engine is mounted once (layouts) so page-level motion — the
 * landing hero headline is the only consumer today — subscribes to its frames
 * instead of starting another canvas loop. Subscribers can read the latest
 * frame synchronously for their first paint; later frames are pushed while the
 * engine runs. When nothing is animating (reduced motion, hidden tab) the bus
 * simply stays quiet and consumers keep their resting state.
 */
import { useEffect, useRef } from 'react'

import {
  createAmbientFrameBus,
  type AmbientFrameBus,
} from './lib/ambient-frame-bus'
import type { AmbientFrameListener } from './lib/ambient-motion'

/** Process-wide frame bus fed by the single ambient engine. */
export const ambientFrameBus: AmbientFrameBus = createAmbientFrameBus()

/** Frame bus accessor (also exported as a hook so tests can swap nothing). */
export function useAmbientFrameBus(): AmbientFrameBus {
  return ambientFrameBus
}

/**
 * Subscribe to ambient frames while `enabled`.
 *
 * The listener may change identity on every render; the subscription itself is
 * stable, so re-renders never re-register and never drop a frame.
 */
export function useAmbientFrame(
  listener: AmbientFrameListener,
  enabled = true
): void {
  const listenerRef = useRef(listener)
  listenerRef.current = listener

  useEffect(() => {
    if (!enabled) return
    return ambientFrameBus.subscribe((frame) => listenerRef.current(frame))
  }, [enabled])
}
