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
 * Stack-top detection for the dashboard's rounded stacked bars (PRD ac-11).
 *
 * VChart stacks a bucket's segments in datum order, so only the last non-zero
 * row of a bucket is the visible top of that bar. These helpers turn that rule
 * into a plain `bucket|series` key set plus the `[r, r, 0, 0]` corner array, so
 * both stacked-bar specs (`overview-chart.ts` and `charts.ts`) can round the top
 * segment from a datum-only mark callback without a clip path, without touching
 * the rows they hand to VChart, and without rounding the bar's bottom corners
 * off the axis.
 */
import { describe, expect, it } from 'vitest'

import {
  buildStackCornerRadius,
  buildStackTopKeys,
  stackSegmentCornerRadius,
  stackSegmentKey,
} from '../chart-marks'

const FIELDS = { bucket: 'Bucket', series: 'Series', value: 'Value' }

/** The workbench trend reads series-major: all buckets of one series first. */
const seriesMajorRows = [
  { Bucket: '11-28 09:00', Series: 'deepseek-chat', Value: 100 },
  { Bucket: '11-28 10:00', Series: 'deepseek-chat', Value: 200 },
  { Bucket: '11-28 09:00', Series: 'Other', Value: 10 },
  { Bucket: '11-28 10:00', Series: 'Other', Value: 20 },
]

/** The model cards read bucket-major: all series of one bucket first. */
const bucketMajorRows = [
  { Bucket: '11-28 09:00', Series: 'deepseek-chat', Value: 100 },
  { Bucket: '11-28 09:00', Series: 'Other', Value: 10 },
  { Bucket: '11-28 10:00', Series: 'deepseek-chat', Value: 200 },
  { Bucket: '11-28 10:00', Series: 'Other', Value: 20 },
]

describe('buildStackTopKeys', () => {
  it('marks the last series of every bucket when every segment is painted', () => {
    const topKeys = buildStackTopKeys(seriesMajorRows, FIELDS)

    expect([...topKeys]).toEqual([
      stackSegmentKey('11-28 09:00', 'Other'),
      stackSegmentKey('11-28 10:00', 'Other'),
    ])
  })

  it('marks the same top segments whatever order the rows arrive in', () => {
    expect([...buildStackTopKeys(bucketMajorRows, FIELDS)]).toEqual([
      ...buildStackTopKeys(seriesMajorRows, FIELDS),
    ])
  })

  it('keeps the last painted segment as the top when the trailing one is zero', () => {
    // A zero-value row paints no segment, so the corners belong to the series
    // below it in the first bucket and to the zero-free series in the second.
    const topKeys = buildStackTopKeys(
      [
        { Bucket: 'b1', Series: 'a', Value: 5 },
        { Bucket: 'b2', Series: 'a', Value: 5 },
        { Bucket: 'b1', Series: 'b', Value: 0 },
        { Bucket: 'b2', Series: 'b', Value: 1 },
      ],
      FIELDS
    )

    expect(topKeys.has(stackSegmentKey('b1', 'a'))).toBe(true)
    expect(topKeys.has(stackSegmentKey('b1', 'b'))).toBe(false)
    expect(topKeys.has(stackSegmentKey('b2', 'b'))).toBe(true)
    expect(topKeys.has(stackSegmentKey('b2', 'a'))).toBe(false)
  })

  it('ignores rows whose value is not a finite number', () => {
    const topKeys = buildStackTopKeys(
      [
        { Bucket: 'b1', Series: 'a', Value: 5 },
        { Bucket: 'b1', Series: 'b', Value: Number.NaN },
        { Bucket: 'b1', Series: 'c' },
      ],
      FIELDS
    )

    expect([...topKeys]).toEqual([stackSegmentKey('b1', 'a')])
  })

  it('treats only positive values as the visible top', () => {
    const topKeys = buildStackTopKeys(
      [
        { Bucket: 'mixed', Series: 'a', Value: 5 },
        // Negative values stack below the axis, so they are not the painted
        // top of the positive stack and must not steal the corners.
        { Bucket: 'mixed', Series: 'b', Value: -3 },
        // A bucket with no positive segment has no top to round: its mark meets
        // the zero line with square corners.
        { Bucket: 'negative', Series: 'a', Value: -5 },
        { Bucket: 'negative', Series: 'b', Value: -1 },
        { Bucket: 'zero', Series: 'a', Value: 4 },
        { Bucket: 'zero', Series: 'b', Value: 0 },
      ],
      FIELDS
    )

    expect(topKeys.has(stackSegmentKey('mixed', 'a'))).toBe(true)
    expect(topKeys.has(stackSegmentKey('mixed', 'b'))).toBe(false)
    expect([...topKeys].some((key) => key.startsWith('negative|'))).toBe(false)
    expect(topKeys.has(stackSegmentKey('zero', 'a'))).toBe(true)
    expect(topKeys.has(stackSegmentKey('zero', 'b'))).toBe(false)
  })

  it('returns no top keys for an empty chart', () => {
    expect(buildStackTopKeys([], FIELDS).size).toBe(0)
  })
})

describe('buildStackCornerRadius', () => {
  const cornerRadius = buildStackCornerRadius(seriesMajorRows, FIELDS, 6)
  /** What VChart hands a mark style callback as its 4th argument. */
  const painted = (rows: readonly object[]) => ({ latestData: rows })

  it('rounds the top segment of the rows the chart is painting', () => {
    expect(
      seriesMajorRows.map((row) =>
        cornerRadius(row, undefined, undefined, painted(seriesMajorRows))
      )
    ).toEqual([0, 0, [6, 6, 0, 0], [6, 6, 0, 0]])
  })

  it('moves the corners to the new top when the painted rows dropped the top series', () => {
    // The legend hid "Other" after the spec was built: the painted rows no
    // longer contain the series the corners were precomputed for, so the last
    // remaining row of each bucket becomes the top.
    const visibleRows = seriesMajorRows.filter((row) => row.Series !== 'Other')

    expect(
      visibleRows.map((row) =>
        cornerRadius(row, undefined, undefined, painted(visibleRows))
      )
    ).toEqual([
      [6, 6, 0, 0],
      [6, 6, 0, 0],
    ])
  })

  it('falls back to the rows the spec was built from when there is no data view', () => {
    expect(seriesMajorRows.map((row) => cornerRadius(row))).toEqual([
      0,
      0,
      [6, 6, 0, 0],
      [6, 6, 0, 0],
    ])
    // A data view without a row array is not a reason to paint square corners.
    expect(cornerRadius(seriesMajorRows[2], undefined, undefined, {})).toEqual([
      6, 6, 0, 0,
    ])
    expect(
      cornerRadius(seriesMajorRows[2], undefined, undefined, {
        latestData: 'not rows',
      })
    ).toEqual([6, 6, 0, 0])
    expect(
      cornerRadius(seriesMajorRows[2], undefined, undefined, {
        latestData: [],
      })
    ).toEqual([6, 6, 0, 0])
  })

  it('stays square when the resolved radius is zero', () => {
    const square = buildStackCornerRadius(seriesMajorRows, FIELDS, 0)

    expect(
      square(seriesMajorRows[2], undefined, undefined, painted(seriesMajorRows))
    ).toBe(0)
  })
})

describe('stackSegmentCornerRadius', () => {
  it('rounds only the two top corners of the top segment', () => {
    expect(stackSegmentCornerRadius(true, 6)).toEqual([6, 6, 0, 0])
  })

  it('keeps every corner of the segments below square', () => {
    expect(stackSegmentCornerRadius(false, 6)).toBe(0)
  })

  it('stays square when the resolved radius is zero', () => {
    expect(stackSegmentCornerRadius(true, 0)).toBe(0)
  })
})
