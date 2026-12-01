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
 * React lifecycle of the deep-space scene.
 *
 * The hook owns the React side only: it creates the loop once the canvas exists,
 * forwards the reactive media-query flags (reduced motion, device tier, fine
 * pointer, high contrast) and destroys the loop — frame chain, listeners,
 * observers, cached layers — on unmount. All timing rules live in
 * `DeepSpaceLoop`, exactly like `useAmbientMotion` over `AmbientMotion`.
 *
 * The media queries are the ambient engine's own constants, so both backdrops
 * agree on what "reduced motion" and "fine pointer" mean; the contrast queries and
 * the tier pair (phone / tablet) are the scene's addition (design §3).
 *
 * The device **tier** is what replaced the 0.0.6 `mobile` boolean: `compact` on a
 * phone, `medium` on a tablet, `wide` from 1200px up. It is read from the two
 * breakpoint queries (not from the measured canvas box) so it matches the tier
 * table the field module interpolates, and it is returned to the caller so the
 * scene can expose it as a DOM attribute for the regression suite.
 */
import { useEffect, useRef, type RefObject } from 'react'

import { useMediaQuery } from '@/hooks/use-media-query'

import {
  AMBIENT_FINE_POINTER_QUERY,
  AMBIENT_MOBILE_QUERY,
  AMBIENT_REDUCED_MOTION_QUERY,
  AMBIENT_TABLET_QUERY,
} from '../use-ambient-motion'
import type {
  DeepSpaceIntensity,
  DeepSpacePlacement,
  DeepSpaceTier,
} from './deep-space-field'
import { DeepSpaceLoop } from './deep-space-loop'

/** Whether this environment can paint a 2d canvas at all. */
export function supportsDeepSpaceCanvas(): boolean {
  if (typeof document === 'undefined') return false
  try {
    return document.createElement('canvas').getContext('2d') !== null
  } catch {
    return false
  }
}

/** Query matching visitors who asked the OS for more contrast. */
export const DEEP_SPACE_HIGH_CONTRAST_QUERY = '(prefers-contrast: more)'
/** Query matching the Windows high-contrast / forced-colours mode. */
export const DEEP_SPACE_FORCED_COLORS_QUERY = '(forced-colors: active)'

/**
 * Device tier of one viewport class.
 *
 * The two flags are the media-query answers, not numbers, because the tier table
 * in `deep-space-field.ts` is expressed in `min-width` breakpoints while the
 * queries are `max-width` ones; keeping the classification here means there is
 * exactly one place where the pair is turned into a tier.
 */
export function resolveDeepSpaceTier(
  compact: boolean,
  tablet: boolean
): DeepSpaceTier {
  if (compact) return 'compact'
  if (tablet) return 'medium'
  return 'wide'
}

/** Tier of the live viewport (no layout query: the media queries are the source). */
function currentDeepSpaceTier(): DeepSpaceTier {
  if (typeof window === 'undefined') return 'wide'
  return resolveDeepSpaceTier(
    window.matchMedia(AMBIENT_MOBILE_QUERY).matches,
    window.matchMedia(AMBIENT_TABLET_QUERY).matches
  )
}

export interface UseDeepSpaceOptions {
  intensity: DeepSpaceIntensity
  /** Measure the container instead of the viewport (column-scoped rendition). */
  scoped: boolean
  /** Which layout the scene dresses: `hero` for pages, `brand` for auth. */
  placement: DeepSpacePlacement
  /** `false` skips the whole engine (unsupported canvas, hidden scene). */
  enabled: boolean
  containerRef: RefObject<HTMLElement | null>
  canvasRef: RefObject<HTMLCanvasElement | null>
}

/**
 * Mount the deep-space engine on `canvasRef` while `enabled`.
 *
 * Returns the current device tier so the caller can publish it (the scene renders
 * it as `data-deep-space-tier`, which is the cheapest way for the suite to assert
 * the media-query → tier mapping without reaching into the engine).
 */
export function useDeepSpace(options: UseDeepSpaceOptions): DeepSpaceTier {
  const loopRef = useRef<DeepSpaceLoop | null>(null)
  const reduceMotion = useMediaQuery(AMBIENT_REDUCED_MOTION_QUERY)
  const compact = useMediaQuery(AMBIENT_MOBILE_QUERY)
  const tablet = useMediaQuery(AMBIENT_TABLET_QUERY)
  const finePointer = useMediaQuery(AMBIENT_FINE_POINTER_QUERY)
  const moreContrast = useMediaQuery(DEEP_SPACE_HIGH_CONTRAST_QUERY)
  const forcedColors = useMediaQuery(DEEP_SPACE_FORCED_COLORS_QUERY)
  const plain = moreContrast || forcedColors
  const tier = resolveDeepSpaceTier(compact, tablet)
  const { enabled, intensity, scoped, placement, canvasRef, containerRef } =
    options

  useEffect(() => {
    if (!enabled) return
    const canvas = canvasRef.current
    if (!canvas) return
    // Media flags are re-read from the live window, so the engine is created with
    // the current state even though it is not a dependency of this effect.
    const loop = new DeepSpaceLoop({
      canvas,
      // Both renditions measure the wrapper: it is the fixed layer for the
      // viewport scene and the positioned column for the scoped one, so its box
      // is exactly what the canvas fills.
      container: containerRef.current,
      intensity,
      scoped,
      placement,
      tier: currentDeepSpaceTier(),
      reducedMotion: window.matchMedia(AMBIENT_REDUCED_MOTION_QUERY).matches,
      finePointer: window.matchMedia(AMBIENT_FINE_POINTER_QUERY).matches,
      plain:
        window.matchMedia(DEEP_SPACE_HIGH_CONTRAST_QUERY).matches ||
        window.matchMedia(DEEP_SPACE_FORCED_COLORS_QUERY).matches,
    })
    loopRef.current = loop
    loop.start()
    return () => {
      loop.destroy()
      loopRef.current = null
    }
  }, [canvasRef, containerRef, enabled, intensity, placement, scoped])

  // Reactive flags: the engine is created once and follows these.
  useEffect(() => {
    loopRef.current?.setReducedMotion(reduceMotion)
  }, [reduceMotion])

  useEffect(() => {
    loopRef.current?.setTier(tier)
  }, [tier])

  useEffect(() => {
    loopRef.current?.setInteractive(finePointer)
  }, [finePointer])

  useEffect(() => {
    loopRef.current?.setPlain(plain)
  }, [plain])

  return tier
}
