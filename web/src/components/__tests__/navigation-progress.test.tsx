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
 * These tests pin the user-visible behaviour: no bar on first paint, nothing
 * for fast navigations (<150ms), a single start after the delay, exactly one
 * completion, and no bar at all under `prefers-reduced-motion`.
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

  it('starts the bar only after 150ms of pending', () => {
    showPending()
    render(<NavigationProgress />)

    advance(149)
    expect(continuousStartMock).not.toHaveBeenCalled()

    advance(1)
    expect(continuousStartMock).toHaveBeenCalledTimes(1)
  })

  it('never shows a bar for a navigation that settles before the delay', () => {
    showPending()
    const view = render(<NavigationProgress />)

    advance(100)
    showIdle()
    view.rerender(<NavigationProgress />)
    advance(1000)

    expect(continuousStartMock).not.toHaveBeenCalled()
    expect(completeMock).not.toHaveBeenCalled()
  })

  it('completes a started bar exactly once when the router settles', () => {
    showPending()
    const view = render(<NavigationProgress />)
    advance(150)
    expect(continuousStartMock).toHaveBeenCalledTimes(1)

    showIdle()
    view.rerender(<NavigationProgress />)
    expect(completeMock).toHaveBeenCalledTimes(1)

    // Staying idle must not complete (and thus restart) the bar again.
    view.rerender(<NavigationProgress />)
    advance(1000)
    expect(completeMock).toHaveBeenCalledTimes(1)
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

  it('configures the bar to disappear as soon as it completes', () => {
    render(<NavigationProgress />)

    // `waitingTime: 0` removes the 1s full-width hang and `shadow: false` the
    // 10px glow (which the library parks at `left: -5.5%` after a reset).
    expect(barProps.current).toMatchObject({
      color: 'var(--muted-foreground)',
      height: 2,
      waitingTime: 0,
      transitionTime: 200,
      loaderSpeed: 200,
      shadow: false,
    })
  })
})
