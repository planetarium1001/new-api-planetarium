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
 * Mount the shared ambient engine on a pair of canvases.
 *
 * The hook owns the React lifecycle only: it creates the engine after the
 * canvases exist, forwards the reactive flags (reduced motion, phone density,
 * externally-driven mode) and destroys the engine (loop, listeners, palette
 * observer) on unmount. All timing rules live in `AmbientMotion`.
 */
import { useEffect, useRef, type RefObject } from 'react'

import { useMediaQuery } from '@/hooks/use-media-query'

import {
  AmbientMotion,
  APP_CADENCE_FPS,
  MOBILE_DENSITY,
  MOBILE_MAX_WIDTH,
  TABLET_MAX_WIDTH,
  type AmbientFrameListener,
} from './lib/ambient-motion'

/** Query matching visitors who asked the OS for less motion. */
export const AMBIENT_REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
/** Query matching the phone breakpoint that halves the particle density. */
export const AMBIENT_MOBILE_QUERY = `(max-width: ${MOBILE_MAX_WIDTH}px)`
/**
 * Query matching the tablet band (above the phone one, below the desktop one).
 *
 * The deep-space scene combines it with {@link AMBIENT_MOBILE_QUERY} into its
 * three device tiers, so the horizon anchor and the particle budget agree on what
 * device class the visitor is on.
 */
export const AMBIENT_TABLET_QUERY = `(max-width: ${TABLET_MAX_WIDTH}px)`
/** Query matching devices whose pointer can hover: only they get the interaction. */
export const AMBIENT_FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)'

/** Particle density for the current viewport class (design §A). */
export function ambientDensityFor(isMobile: boolean): number {
  return isMobile ? MOBILE_DENSITY : 1
}

export interface AmbientMotionRefs {
  dustCanvasRef: RefObject<HTMLCanvasElement | null>
  inkCanvasRef: RefObject<HTMLCanvasElement | null>
  /** Element that receives the pointer-glow custom properties. */
  glowRef?: RefObject<HTMLElement | null>
  /**
   * Element that owns the canvas box. Omit for the fixed viewport backdrop;
   * pass the panel element for a scoped backdrop (auth brand column).
   */
  viewportRef?: RefObject<HTMLElement | null>
}

export interface UseAmbientMotionOptions {
  /**
   * Whether this mount drives the loop.
   *
   * `false` means the canvases are driven by an outer engine (the landing hero
   * currently renders its own); the hook then paints nothing and schedules no
   * frame, keeping the document at a single backdrop loop.
   */
  enabled?: boolean
  /** Frame rate of the app backdrop; defaults to 30fps. */
  cadenceFps?: number
  /** Explicit density override; defaults to the viewport heuristic. */
  density?: number
  /** Called for every animated frame (frame bus bridge). */
  onFrame?: AmbientFrameListener | null
}

/**
 * Attach the ambient engine to `refs`.
 *
 * Returns the engine ref so a caller can read pointer snapshots; the ref is
 * `null` until the canvases are mounted and after unmount.
 */
export function useAmbientMotion(
  refs: AmbientMotionRefs,
  options: UseAmbientMotionOptions = {}
): RefObject<AmbientMotion | null> {
  const engineRef = useRef<AmbientMotion | null>(null)
  const onFrameRef = useRef<AmbientFrameListener | null>(
    options.onFrame ?? null
  )
  onFrameRef.current = options.onFrame ?? null

  const reduceMotion = useMediaQuery(AMBIENT_REDUCED_MOTION_QUERY)
  const isMobile = useMediaQuery(AMBIENT_MOBILE_QUERY)
  const finePointer = useMediaQuery(AMBIENT_FINE_POINTER_QUERY)
  const cadenceFps = options.cadenceFps ?? APP_CADENCE_FPS
  const enabled = options.enabled ?? true
  const densityOverride = options.density
  const { dustCanvasRef, inkCanvasRef, glowRef, viewportRef } = refs

  useEffect(() => {
    if (!enabled) return
    const dustCanvas = dustCanvasRef.current
    const inkCanvas = inkCanvasRef.current
    if (!dustCanvas || !inkCanvas) return

    const readsReduceMotion = window.matchMedia(
      AMBIENT_REDUCED_MOTION_QUERY
    ).matches
    const readsMobile = window.matchMedia(AMBIENT_MOBILE_QUERY).matches

    const engine = new AmbientMotion({
      dustCanvas,
      inkCanvas,
      cadenceFps,
      density: densityOverride ?? ambientDensityFor(readsMobile),
      reducedMotion: readsReduceMotion,
      glowTarget: glowRef?.current ?? null,
      viewportTarget: viewportRef?.current ?? null,
      interactive: window.matchMedia(AMBIENT_FINE_POINTER_QUERY).matches,
    })
    engine.init()
    const unsubscribe = engine.onFrame((frame) => onFrameRef.current?.(frame))
    engineRef.current = engine

    return () => {
      unsubscribe()
      engine.destroy()
      engineRef.current = null
    }
  }, [
    cadenceFps,
    densityOverride,
    dustCanvasRef,
    enabled,
    glowRef,
    inkCanvasRef,
    viewportRef,
  ])

  // Reactive flags: the engine is created once and follows these.
  useEffect(() => {
    engineRef.current?.setReducedMotion(reduceMotion)
  }, [reduceMotion])

  useEffect(() => {
    engineRef.current?.setDensity(
      densityOverride ?? ambientDensityFor(isMobile)
    )
  }, [densityOverride, isMobile])

  // Touch-first devices keep the constellation groups still: no hover, no
  // pointer parallax, no proximity highlight.
  useEffect(() => {
    engineRef.current?.setInteractive(finePointer)
  }, [finePointer])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    if (enabled) {
      engine.start()
      return
    }
    engine.stop()
  }, [enabled])

  return engineRef
}
