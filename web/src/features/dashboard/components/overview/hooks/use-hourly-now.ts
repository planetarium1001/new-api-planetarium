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
 * Local clock that re-renders on the hour.
 *
 * `new Date()` at render is enough for a fresh page view but not for the
 * long-lived dashboard tab this page actually is: a tab left open across 23:00
 * (or 05:00, or midnight) would keep the old greeting and the old date until
 * something else re-rendered. Scheduling the next tick on the exact hour
 * boundary — instead of a fixed 60s interval — keeps it at one re-render per
 * hour, and the visibility listener catches up in the same commit when a
 * sleeping or backgrounded tab becomes visible again.
 */
import { useEffect, useState } from 'react'

function msUntilNextHour(now: Date): number {
  const next = new Date(now)
  next.setHours(now.getHours() + 1, 0, 0, 0)
  return next.getTime() - now.getTime()
}

export function useHourlyNow(): Date {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined

    const scheduleNextTick = () => {
      timer = setTimeout(() => {
        const current = new Date()
        setNow(current)
        scheduleNextTick()
      }, msUntilNextHour(new Date()))
    }

    // A tab that was asleep fires the visibility event late; refresh the clock
    // now and restart the timer from the real current hour instead of waiting
    // for a stale deadline.
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return
      const current = new Date()
      setNow(current)
      if (timer !== undefined) clearTimeout(timer)
      scheduleNextTick()
    }

    scheduleNextTick()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      if (timer !== undefined) clearTimeout(timer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  return now
}
