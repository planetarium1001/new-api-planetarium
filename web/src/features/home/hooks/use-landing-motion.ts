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
import { useEffect, useRef } from 'react'

import { AMBIENT_FINE_POINTER_QUERY } from '@/components/ambient'
import { useMediaQuery } from '@/hooks/use-media-query'

import { LandingMotion } from '../lib/landing-motion'

/** Entrance reveal of the hero copy; glyph positions settle after it. */
const MOTION_SETTLE_MS = 950

export interface LandingMotionRefs {
  /** Wrapper that receives the pointer-parallax custom properties. */
  heroRef: React.RefObject<HTMLElement | null>
  titleRef: React.RefObject<HTMLElement | null>
  dustCanvasRef: React.RefObject<HTMLCanvasElement | null>
  inkCanvasRef: React.RefObject<HTMLCanvasElement | null>
}

/**
 * Mount the landing motion engine on the hero.
 *
 * Motion is opt-in: when `enabled` is false (reduced-motion preference or no
 * animation support) the canvases are still painted once in their resting
 * state, but no animation frame is scheduled and no pointer/animation listeners
 * are attached. Unmounting and switching the preference both tear the engine
 * down, cancelling the loop and detaching every listener.
 */
export function useLandingMotion(refs: LandingMotionRefs, enabled: boolean) {
  const { heroRef, titleRef, dustCanvasRef, inkCanvasRef } = refs
  const motionRef = useRef<LandingMotion | null>(null)
  const finePointer = useMediaQuery(AMBIENT_FINE_POINTER_QUERY)

  useEffect(() => {
    const hero = heroRef.current
    const dustCanvas = dustCanvasRef.current
    const inkCanvas = inkCanvasRef.current
    if (!hero || !dustCanvas || !inkCanvas) return

    const motion = new LandingMotion({
      hero,
      title: titleRef.current,
      dustCanvas,
      inkCanvas,
      interactive: window.matchMedia(AMBIENT_FINE_POINTER_QUERY).matches,
    })
    motion.init()
    motionRef.current = motion

    if (document.fonts) {
      document.fonts.ready
        .then(() => motion.handleScroll())
        .catch(() => undefined)
    }
    // Re-measure once the entrance reveal has finished moving the copy.
    const settleTimer = setTimeout(
      () => motion.handleScroll(),
      MOTION_SETTLE_MS
    )

    const handleResize = () => motion.handleResize()
    window.addEventListener('resize', handleResize, { passive: true })

    // Off-screen pause: the canvas layers are viewport-fixed, so stop painting
    // as soon as the hero leaves the (mobile) viewport.
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
            const entry = entries.at(-1)
            if (entry) motion.setInViewport(entry.isIntersecting)
          })
    observer?.observe(hero)

    return () => {
      window.removeEventListener('resize', handleResize)
      observer?.disconnect()
      clearTimeout(settleTimer)
      motion.destroy()
      motionRef.current = null
    }
  }, [dustCanvasRef, heroRef, inkCanvasRef, titleRef])

  useEffect(() => {
    const motion = motionRef.current
    if (!motion) return
    motion.setInteractive(finePointer)
    if (!enabled) return

    motion.start()
    const handlePointerMove = (event: PointerEvent) =>
      motion.handlePointerMove(event)
    const handlePointerDown = (event: PointerEvent) =>
      motion.handlePointerDown(event)
    const handleScroll = () => motion.handleScroll()
    const handleVisibility = () => motion.handleVisibilityChange()

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerdown', handlePointerDown, { passive: true })
    window.addEventListener('scroll', handleScroll, { passive: true })
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('scroll', handleScroll)
      document.removeEventListener('visibilitychange', handleVisibility)
      motion.stop()
    }
  }, [enabled, finePointer])
}
