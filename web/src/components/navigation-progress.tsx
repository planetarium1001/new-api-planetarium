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

/**
 * 最低可见时长：从起条时刻算起，条子至少存活这么久。
 * 内网路由常常 <150ms 就回落，若立刻 complete，用户只看到顶部闪一下背景色。
 */
const MIN_VISIBLE_MS = 500
/** 到 100% 后满宽保持 + 淡出时长；`loaderSpeed`/`transitionTime` 与之保持一致，避免先慢后快。 */
const FADE_MS = 200

/**
 * Real route-transition progress bar (PRD ac-1).
 *
 * Only `status` is subscribed: reading the whole router state re-rendered this
 * component on every route-state change. The bar is decorative: it never starts
 * on the first render, starts as soon as a transition is pending (no 150ms
 * threshold — intranet navigations often settle faster and the bar would never
 * appear), stays visible for at least `MIN_VISIBLE_MS` even when the route
 * settles sooner, and never runs for children who asked for reduced motion.
 */
export function NavigationProgress() {
  const ref = useRef<LoadingBarRef>(null)
  const status = useRouterState({ select: (state) => state.status })
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const startedAtRef = useRef<number | null>(null)
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (reduceMotion) return

    if (status === 'pending') {
      // 新导航立即起条；上一次导航若还挂着「等满最低可见时长再收」的定时器，
      // 先取消，避免它在新的一轮里重复 complete。
      if (completeTimerRef.current !== null) {
        clearTimeout(completeTimerRef.current)
        completeTimerRef.current = null
      }
      startedAtRef.current = performance.now()
      ref.current?.continuousStart()
      return
    }

    // 首帧 / 未起条就回落：什么都不做。库的 `complete()` 会把条子重置到 100%
    // 并保持满宽，对没起过的条子调用等于在顶部留下一道横线。
    const startedAt = startedAtRef.current
    if (startedAt === null) return
    startedAtRef.current = null

    const elapsed = performance.now() - startedAt
    if (elapsed >= MIN_VISIBLE_MS) {
      ref.current?.complete()
      return
    }

    // 回落太快：延时到「起条后 MIN_VISIBLE_MS」再收，保证条子被看见。
    completeTimerRef.current = setTimeout(() => {
      completeTimerRef.current = null
      ref.current?.complete()
    }, MIN_VISIBLE_MS - elapsed)

    // 卸载（或 run 失效）时清掉挂起的 complete：不泄漏定时器，也不让卸载后
    // 的 `ref` 调用触发。
    return () => {
      if (completeTimerRef.current !== null) {
        clearTimeout(completeTimerRef.current)
        completeTimerRef.current = null
      }
    }
  }, [status, reduceMotion])

  return (
    <LoadingBar
      ref={ref}
      // 主题强调色：夜间是粉色，日间是主题 primary；原来的 muted-foreground
      // 在暗色下几乎与顶部背景同色，等于看不见。
      color='var(--primary)'
      height={2}
      loaderSpeed={FADE_MS}
      transitionTime={FADE_MS}
      // 到 100% 后保持满宽 200ms，让「冲到底」可感知，而不是瞬间消失。
      waitingTime={FADE_MS}
      // 关掉 10px 发光；库还会把 shadow 元素停在 left:-5.5% 形成常驻微光。
      shadow={false}
    />
  )
}
