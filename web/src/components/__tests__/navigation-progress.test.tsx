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
 * PRD ac-1: the top bar is a *real* route-transition indicator.
 *
 * The shell used to ship two decorations on the top edge: a permanent header
 * beam (0.0.4, removed in 0.0.8) and this progress bar, which called
 * `continuousStart()`/`complete()` on every router state change — including the
 * idle first render — so a full-width 100% bar lingered for `waitingTime` plus
 * the fade after each navigation.
 *
 * These tests pin the user-visible behaviour: no bar on first paint, a bar that
 * starts the moment a navigation is pending (intranet transitions can settle in
 * well under 150ms), at least 500ms of visibility even when the route settles
 * early, exactly one completion per transition, no leaked completion timers,
 * and no bar at all under `prefers-reduced-motion`.
 */
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NavigationProgress } from '../navigation-progress'

const { continuousStartMock, completeMock, barProps, routerState } = vi.hoisted(
  () => ({
    continuousStartMock: vi.fn(),
    completeMock: vi.fn(),
    barProps: { current: {} as Record<string, unknown> },
    routerState: { status: 'idle' as 'idle' | 'pending' },
  })
)

vi.mock('@tanstack/react-router', () => ({
  useRouterState: (options?: {
    select?: (state: { status: string }) => unknown
  }) => (options?.select ? options.select(routerState) : routerState),
}))

vi.mock('react-top-loading-bar', async () => {
  const { forwardRef, useImperativeHandle } = await import('react')

  const MockLoadingBar = forwardRef<unknown, Record<string, unknown>>(
    (props, ref) => {
      barProps.current = props
      useImperativeHandle(ref, () => ({
        continuousStart: continuousStartMock,
        complete: completeMock,
      }))
      return null
    }
  )
  MockLoadingBar.displayName = 'MockLoadingBar'

  return { default: MockLoadingBar }
})

const baseMatchMedia = window.matchMedia

function setReducedMotion(reduce: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: reduce && query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
}

function showPending(): void {
  routerState.status = 'pending'
}

function showIdle(): void {
  routerState.status = 'idle'
}

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  showIdle()
  continuousStartMock.mockClear()
  completeMock.mockClear()
  barProps.current = {}
  setReducedMotion(false)
})

afterEach(() => {
  vi.useRealTimers()
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: baseMatchMedia,
  })
})

describe('navigation progress lifecycle', () => {
  it('does not show a bar when the router is idle at mount', () => {
    render(<NavigationProgress />)

    advance(1000)

    expect(continuousStartMock).not.toHaveBeenCalled()
    expect(completeMock).not.toHaveBeenCalled()
  })

  it('starts the bar immediately when the router becomes pending', () => {
    showPending()
    render(<NavigationProgress />)

    advance(1)

    expect(continuousStartMock).toHaveBeenCalledTimes(1)
  })

  it('keeps the bar visible for 500ms when the router settles earlier', () => {
    showPending()
    const view = render(<NavigationProgress />)

    advance(1)
    expect(continuousStartMock).toHaveBeenCalledTimes(1)

    showIdle()
    view.rerender(<NavigationProgress />)
    expect(completeMock).not.toHaveBeenCalled()

    advance(498)
    expect(completeMock).not.toHaveBeenCalled()

    advance(1)
    expect(completeMock).toHaveBeenCalledTimes(1)

    advance(1000)
    expect(completeMock).toHaveBeenCalledTimes(1)
  })

  it('completes immediately when the router settles after 500ms', () => {
    showPending()
    const view = render(<NavigationProgress />)

    advance(600)
    expect(continuousStartMock).toHaveBeenCalledTimes(1)

    showIdle()
    view.rerender(<NavigationProgress />)

    expect(completeMock).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not complete twice or leak a timer when pending restarts quickly', () => {
    showPending()
    const view = render(<NavigationProgress />)

    advance(100)
    showIdle()
    view.rerender(<NavigationProgress />)
    advance(100)
    expect(completeMock).not.toHaveBeenCalled()

    // The pending completion for the first transition is still queued; a new
    // pending must cancel it instead of completing twice later.
    advance(1)
    showPending()
    view.rerender(<NavigationProgress />)
    expect(continuousStartMock).toHaveBeenCalledTimes(2)
    expect(completeMock).not.toHaveBeenCalled()

    advance(500)
    showIdle()
    view.rerender(<NavigationProgress />)
    advance(1000)

    expect(completeMock).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('never shows a bar when reduced motion is requested', () => {
    setReducedMotion(true)
    showPending()
    const view = render(<NavigationProgress />)

    advance(1000)
    expect(continuousStartMock).not.toHaveBeenCalled()

    showIdle()
    view.rerender(<NavigationProgress />)
    expect(completeMock).not.toHaveBeenCalled()
  })

  it('configures the bar with the theme accent colour and full-width hold', () => {
    render(<NavigationProgress />)

    // `waitingTime: 200` keeps the bar at 100% long enough to read as “冲到底”,
    // `color: var(--primary)` is the theme accent (muted-foreground was
    // invisible in dark mode), and `shadow: false` removes the 10px glow the
    // library parks at `left: -5.5%` after a reset.
    expect(barProps.current).toMatchObject({
      color: 'var(--primary)',
      height: 2,
      waitingTime: 200,
      transitionTime: 200,
      loaderSpeed: 200,
      shadow: false,
    })
  })
})
