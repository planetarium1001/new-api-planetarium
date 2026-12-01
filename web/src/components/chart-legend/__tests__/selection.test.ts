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
 * The chart legend selection state machine (PRD ac-3).
 *
 * The rules are the user's own words:
 *   default = everything → click a series = only that series → click another
 *   series = both → click a visible series = hide it → hide the last one = back
 *   to everything.
 */
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  resolveChartLegendSelection,
  toggleChartLegendSelection,
  useChartLegendSelection,
} from '../use-chart-legend-selection'

const SERIES = ['gpt-4o', 'claude', 'gemini']

describe('resolveChartLegendSelection', () => {
  it('shows every series while the selection is "all"', () => {
    expect(resolveChartLegendSelection(SERIES, null)).toEqual(SERIES)
  })

  it('returns the selected series in the order the data declares', () => {
    expect(resolveChartLegendSelection(SERIES, ['gemini', 'gpt-4o'])).toEqual([
      'gpt-4o',
      'gemini',
    ])
  })

  it('drops names that are no longer part of the data', () => {
    expect(resolveChartLegendSelection(SERIES, ['claude', 'retired'])).toEqual([
      'claude',
    ])
  })

  it('falls back to every series when nothing selected survives', () => {
    expect(resolveChartLegendSelection(SERIES, ['retired'])).toEqual(SERIES)
  })

  it('returns an empty list when there is nothing to show', () => {
    expect(resolveChartLegendSelection([], null)).toEqual([])
  })
})

describe('toggleChartLegendSelection', () => {
  it('collapses "all visible" into the clicked series', () => {
    expect(toggleChartLegendSelection(SERIES, null, 'claude')).toEqual([
      'claude',
    ])
  })

  it('adds a hidden series to an explicit subset', () => {
    expect(toggleChartLegendSelection(SERIES, ['claude'], 'gpt-4o')).toEqual([
      'gpt-4o',
      'claude',
    ])
  })

  it('keeps the data order when series are picked out of order', () => {
    expect(toggleChartLegendSelection(SERIES, ['gemini'], 'gpt-4o')).toEqual([
      'gpt-4o',
      'gemini',
    ])
  })

  it('hides a visible series that is clicked again', () => {
    expect(
      toggleChartLegendSelection(SERIES, ['gpt-4o', 'claude'], 'gpt-4o')
    ).toEqual(['claude'])
  })

  it('returns to "all visible" when the last visible series is hidden', () => {
    expect(toggleChartLegendSelection(SERIES, ['claude'], 'claude')).toBeNull()
  })

  it('ignores a click on a name the data does not have', () => {
    expect(toggleChartLegendSelection(SERIES, ['claude'], 'retired')).toEqual([
      'claude',
    ])
  })

  it('ignores every click while there are no series', () => {
    expect(toggleChartLegendSelection([], null, 'claude')).toBeNull()
  })

  it('treats a stale selection as "all visible" before toggling', () => {
    // The subset and the data no longer overlap, so the reader effectively sees
    // everything; the click then follows the "all visible" rule.
    expect(toggleChartLegendSelection(SERIES, ['retired'], 'claude')).toEqual([
      'claude',
    ])
  })
})

describe('useChartLegendSelection', () => {
  function mount(names: readonly string[] = SERIES) {
    return renderHook(({ series }) => useChartLegendSelection(series), {
      initialProps: { series: names },
    })
  }

  it('starts with every series visible', () => {
    const { result } = mount()

    expect(result.current.selected).toEqual(SERIES)
    expect(result.current.isAllSelected).toBe(true)
  })

  it('walks the click rules: all → one → two → one → all', () => {
    const { result } = mount()

    act(() => result.current.toggle('claude'))
    expect(result.current.selected).toEqual(['claude'])
    expect(result.current.isAllSelected).toBe(false)

    act(() => result.current.toggle('gpt-4o'))
    expect(result.current.selected).toEqual(['gpt-4o', 'claude'])

    act(() => result.current.toggle('gpt-4o'))
    expect(result.current.selected).toEqual(['claude'])

    act(() => result.current.toggle('claude'))
    expect(result.current.selected).toEqual(SERIES)
    expect(result.current.isAllSelected).toBe(true)
  })

  it('returns to every series through selectAll', () => {
    const { result } = mount()

    act(() => result.current.toggle('gemini'))
    act(() => result.current.selectAll())

    expect(result.current.selected).toEqual(SERIES)
    expect(result.current.isAllSelected).toBe(true)
  })

  it('reveals a series that appears while everything is visible', () => {
    const { result, rerender } = mount()

    rerender({ series: [...SERIES, 'deepseek'] })

    expect(result.current.selected).toEqual([...SERIES, 'deepseek'])
  })

  it('keeps a later series hidden while a subset is selected', () => {
    const { result, rerender } = mount()

    act(() => result.current.toggle('claude'))
    rerender({ series: [...SERIES, 'deepseek'] })

    expect(result.current.selected).toEqual(['claude'])
  })

  it('drops selected series that disappear from the data', () => {
    const { result, rerender } = mount()

    act(() => result.current.toggle('gemini'))
    rerender({ series: ['gemini', 'deepseek'] })

    expect(result.current.selected).toEqual(['gemini'])
  })

  it('falls back to every series when the selected ones all disappear', () => {
    const { result, rerender } = mount()

    act(() => result.current.toggle('gemini'))
    rerender({ series: ['gpt-4o', 'claude'] })

    expect(result.current.selected).toEqual(['gpt-4o', 'claude'])
  })

  it('keeps `selected` referentially stable while the series list is unchanged', () => {
    const { result, rerender } = mount()

    const first = result.current.selected
    // A new array with the same content is what query data produces on refetch.
    rerender({ series: [...SERIES] })

    expect(result.current.selected).toBe(first)
  })

  it('keeps `selected` referentially stable across an unrelated re-render', () => {
    const { result, rerender } = mount()

    act(() => result.current.toggle('claude'))
    const first = result.current.selected
    rerender({ series: [...SERIES] })

    expect(result.current.selected).toBe(first)
  })

  it('returns an empty selection when the chart has no series', () => {
    const { result } = mount([])

    expect(result.current.selected).toEqual([])
    expect(result.current.isAllSelected).toBe(true)
  })
})
