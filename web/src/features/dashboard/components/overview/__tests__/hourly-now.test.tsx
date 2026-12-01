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
 * The overview greeting has to follow the local clock for as long as the tab
 * stays open. These cases pin the two behaviours that make that true: the tick
 * fires on the exact hour boundary (not on a 60s poll and not an hour after
 * mount), and a tab that was asleep catches up on `visibilitychange`.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { OverviewHeader } from '../overview-header'

const MS_PER_MINUTE = 60_000
const MS_PER_HOUR = 60 * MS_PER_MINUTE

function renderHeader(): void {
  render(
    <OverviewHeader
      displayName='Planetarium'
      range='today'
      onRangeChange={() => {}}
      serviceState='operational'
    />
  )
}

function heading(): HTMLElement {
  return screen.getByRole('heading', { level: 1 })
}

function at(hour: number, minute = 0, second = 0): Date {
  return new Date(2026, 11, 1, hour, minute, second, 0)
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('overview greeting clock', () => {
  it('renders the late-night greeting from the first frame', () => {
    vi.setSystemTime(at(1, 0))
    renderHeader()
    expect(heading()).toHaveTextContent('Still up, Planetarium')
  })

  it('re-renders on the next hour boundary, not one hour after mount', () => {
    vi.setSystemTime(at(11, 59, 30))
    renderHeader()
    expect(heading()).toHaveTextContent('Good morning, Planetarium')

    // 30s after mount is 12:00:00 local — the band flips there.
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(heading()).toHaveTextContent('Good afternoon, Planetarium')
  })

  it('crosses 23:00 into the late-night greeting on the hour', () => {
    vi.setSystemTime(at(22, 59, 30))
    renderHeader()
    expect(heading()).toHaveTextContent('Good evening, Planetarium')

    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(heading()).toHaveTextContent('Still up, Planetarium')
  })

  it('keeps ticking across several hour boundaries', () => {
    vi.setSystemTime(at(12, 0))
    renderHeader()
    expect(heading()).toHaveTextContent('Good afternoon, Planetarium')

    act(() => {
      vi.advanceTimersByTime(6 * MS_PER_HOUR)
    })
    expect(heading()).toHaveTextContent('Good evening, Planetarium')
  })

  it('catches up immediately when a sleeping tab becomes visible', () => {
    vi.setSystemTime(at(22, 0))
    renderHeader()
    expect(heading()).toHaveTextContent('Good evening, Planetarium')

    // A background tab's timers do not run: only the wall clock moves.
    act(() => {
      vi.setSystemTime(at(23, 30))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(heading()).toHaveTextContent('Still up, Planetarium')
  })

  it('keeps re-rendering on the hour after a visibility catch-up', () => {
    vi.setSystemTime(at(23, 30))
    renderHeader()

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      vi.advanceTimersByTime(30 * MS_PER_MINUTE)
    })
    expect(heading()).toHaveTextContent('Still up, Planetarium')

    act(() => {
      vi.setSystemTime(at(5, 0))
      vi.advanceTimersByTime(5 * MS_PER_HOUR)
    })
    expect(heading()).toHaveTextContent('Good morning, Planetarium')
  })
})
