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
import { useRouterState } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import LoadingBar, { type LoadingBarRef } from 'react-top-loading-bar'

import { useMediaQuery } from '@/hooks/use-media-query'

/** 首屏/快导航不闪：pending 持续超过该阈值才起条。 */
const SHOW_DELAY_MS = 150
/** 到 100% 后的淡出时长；`loaderSpeed` 与之保持一致，避免先慢后快。 */
const FADE_MS = 200

/**
 * Real route-transition progress bar (PRD ac-1).
 *
 * Only `status` is subscribed: reading the whole router state re-rendered this
 * component on every route-state change. The bar is decorative, so it only
 * appears once a pending transition outlives the delay, never starts on the
 * first render, and never runs for children who asked for reduced motion.
 */
export function NavigationProgress() {
  const ref = useRef<LoadingBarRef>(null)
  const status = useRouterState({ select: (state) => state.status })
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const startedRef = useRef(false)

  useEffect(() => {
    if (reduceMotion) return
    if (status === 'pending') {
      const timer = setTimeout(() => {
        startedRef.current = true
        ref.current?.continuousStart()
      }, SHOW_DELAY_MS)
      return () => clearTimeout(timer)
    }
    // Never `complete()` a bar that was not started: the library resets to
    // 100% and keeps a full-width bar on screen for `waitingTime` + fade.
    if (!startedRef.current) return
    startedRef.current = false
    ref.current?.complete()
  }, [status, reduceMotion])

  return (
    <LoadingBar
      ref={ref}
      color='var(--muted-foreground)'
      height={2}
      loaderSpeed={FADE_MS}
      transitionTime={FADE_MS}
      // 到 100% 立刻收，不留 1s 残影。
      waitingTime={0}
      // 关掉 10px 发光；库还会把 shadow 元素停在 left:-5.5% 形成常驻微光。
      shadow={false}
    />
  )
}
