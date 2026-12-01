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
 * Shared constellation geometry: the same three groups are placed in the
 * viewport (home / app backdrop) and in the auth brand column, so placement has
 * to be a pure function of the canvas box. These cases pin the budget and the
 * three responsive breakpoints the former stylesheet expressed in CSS.
 */
import { describe, expect, it } from 'vitest'

import {
  CONSTELLATION_LIMITS,
  CONSTELLATIONS,
  constellationPlacements,
} from '../lib/constellations'

describe('constellation shapes', () => {
  it('normalises every point inside its group box', () => {
    for (const shape of CONSTELLATIONS) {
      expect(shape.aspect).toBeGreaterThan(0)
      expect(shape.referenceWidth).toBeGreaterThan(0)
      for (const node of shape.nodes) {
        expect(node.x).toBeGreaterThanOrEqual(0)
        expect(node.x).toBeLessThanOrEqual(1)
        expect(node.y).toBeGreaterThanOrEqual(0)
        expect(node.y).toBeLessThanOrEqual(1)
        expect(node.halo).toBeGreaterThan(0)
        expect(node.node).toBeGreaterThan(0)
      }
      for (const segment of shape.segments) {
        expect(segment.ax).toBeGreaterThanOrEqual(0)
        expect(segment.ax).toBeLessThanOrEqual(1)
        expect(segment.bx).toBeGreaterThanOrEqual(0)
        expect(segment.bx).toBeLessThanOrEqual(1)
      }
    }
  })

  it('stays inside the documented budget', () => {
    const segments = CONSTELLATIONS.reduce(
      (total, shape) => total + shape.segments.length,
      0
    )
    const nodes = CONSTELLATIONS.reduce(
      (total, shape) => total + shape.nodes.length,
      0
    )

    expect(CONSTELLATIONS.length).toBe(CONSTELLATION_LIMITS.shapes)
    expect(segments).toBe(CONSTELLATION_LIMITS.segments)
    expect(nodes).toBe(CONSTELLATION_LIMITS.nodes)
  })
})

function expectInsideBox(width: number, height: number): void {
  for (const placement of constellationPlacements(width, height)) {
    expect(placement.x).toBeGreaterThanOrEqual(0)
    expect(placement.y).toBeGreaterThanOrEqual(0)
    expect(placement.x + placement.width).toBeLessThanOrEqual(width)
    expect(placement.y + placement.height).toBeLessThanOrEqual(height)
    expect(placement.height).toBeCloseTo(
      placement.width *
        (CONSTELLATIONS.find((shape) => shape.id === placement.id)?.aspect ??
          0),
      6
    )
  }
}

describe('constellation placement', () => {
  it('places the three groups of a desktop viewport inside the canvas', () => {
    const placements = constellationPlacements(1440, 900)

    expect(placements.map((group) => group.id)).toEqual([
      'pl-const-a',
      'pl-const-b',
      'pl-const-c',
    ])
    expectInsideBox(1440, 900)
  })

  it('scales the same groups into the auth brand column', () => {
    const placements = constellationPlacements(648, 900)

    expect(placements).toHaveLength(3)
    expectInsideBox(648, 900)
    // The column is a tablet-width canvas: the group keeps its tablet size.
    expect(placements[0].width).toBeCloseTo(0.3 * 648, 5)
  })

  it('drops the third group and lowers group B on a phone viewport', () => {
    const placements = constellationPlacements(390, 844)
    const ids = placements.map((group) => group.id)

    expect(ids).toEqual(['pl-const-a', 'pl-const-b'])
    expect(placements[0].y).toBeCloseTo(0.075 * 844, 5)
    expect(placements[1].y).toBeCloseTo(0.76 * 844, 5)
    expectInsideBox(390, 844)
  })

  it('refuses to squeeze a constellation into a short bar', () => {
    expect(
      constellationPlacements(390, CONSTELLATION_LIMITS.minBoxHeight - 1)
    ).toHaveLength(0)
    expect(
      constellationPlacements(390, CONSTELLATION_LIMITS.minBoxHeight)
    ).toHaveLength(2)
  })
})
