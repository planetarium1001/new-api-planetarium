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
 * Constellation geometry of the shared backdrop.
 *
 * The landing hero used to draw these three groups as decorative SVG with two
 * CSS keyframes each; the shared engine now paints them on the star-dust canvas
 * instead, so all three renditions (home hero, auth brand panel, in-app ambient)
 * share one implementation and one budget, and a pointer can move them without
 * a single DOM style write.
 *
 * Coordinates are normalised to the group box (0…1) so the same geometry scales
 * to any canvas: the full viewport on the home / app backdrop, the brand column
 * on the auth page. Placement reproduces the shipped responsive breakpoints of
 * the old stylesheet, expressed against the canvas box.
 */

export interface ConstellationSegment {
  /** Start point, normalised to the group box. */
  ax: number
  ay: number
  /** End point, normalised to the group box. */
  bx: number
  by: number
}

export interface ConstellationNode {
  /** Centre, normalised to the group box. */
  x: number
  y: number
  /** Halo radius in CSS px at the reference box width. */
  halo: number
  /** Node radius in CSS px at the reference box width. */
  node: number
}

export interface ConstellationShape {
  id: string
  /** Box aspect ratio (`height / width`), derived from the old SVG viewBox. */
  aspect: number
  /** Reference box width the node radii were authored against. */
  referenceWidth: number
  segments: readonly ConstellationSegment[]
  nodes: readonly ConstellationNode[]
}

/** One placed group in canvas coordinates. */
export interface ConstellationPlacement {
  id: string
  /** Top-left corner of the group box, in CSS px inside the canvas. */
  x: number
  y: number
  width: number
  height: number
  /** Resting opacity of the whole group. */
  opacity: number
  /** Parallax multiplier; nearer groups move further than distant ones. */
  depth: number
  /** Phase offset (radians) so the groups breathe and drift out of step. */
  phase: number
}

/** Hard budget of the constellation field. */
export const CONSTELLATION_LIMITS = {
  shapes: 3,
  /** Straight line segments after splitting the six paths of the old SVG. */
  segments: 14,
  nodes: 17,
  /** Canvas heights below this are too small to place a constellation. */
  minBoxHeight: 220,
  /** Pointer parallax of the nearest group, in CSS px. */
  parallaxX: 10,
  parallaxY: 8,
  /** Proximity highlight radius bounds, in CSS px. */
  heatRadiusMin: 150,
  heatRadiusRatio: 0.18,
  heatRadiusMax: 280,
  /** Soft push of the hovered group away from the pointer, in CSS px. */
  repel: 5,
} as const

function normalise(
  points: readonly (readonly [number, number])[],
  width: number,
  height: number
): { x: number; y: number }[] {
  return points.map(([x, y]) => ({ x: x / width, y: y / height }))
}

function shape(
  id: string,
  width: number,
  height: number,
  links: readonly (readonly [number, number])[][],
  nodeSpecs: readonly (readonly [number, number, number, number])[]
): ConstellationShape {
  const segments: ConstellationSegment[] = []
  for (const link of links) {
    const points = normalise(link, width, height)
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1]
      const to = points[index]
      segments.push({ ax: from.x, ay: from.y, bx: to.x, by: to.y })
    }
  }
  return {
    id,
    aspect: height / width,
    referenceWidth: width,
    segments,
    nodes: nodeSpecs.map(([x, y, halo, node]) => ({
      x: x / width,
      y: y / height,
      halo,
      node,
    })),
  }
}

/**
 * The three groups of the shipped backdrop, in draw order.
 *
 * Geometry is copied from the former decorative SVG (viewBox 260×200, 220×170
 * and 140×110); the halo/node radii stay in the old units and are scaled to the
 * placed box width so every rendition keeps the same weight.
 */
export const CONSTELLATIONS: readonly ConstellationShape[] = [
  shape(
    'pl-const-a',
    260,
    200,
    [
      [
        [40, 150],
        [86, 112],
        [142, 126],
        [196, 84],
        [244, 110],
      ],
      [
        [142, 126],
        [166, 166],
        [108, 182],
      ],
    ],
    [
      [40, 150, 5, 1.35],
      [86, 112, 4, 1.1],
      [142, 126, 6, 1.7],
      [196, 84, 4, 1.05],
      [244, 110, 3.4, 0.95],
      [166, 166, 4, 1.15],
      [108, 182, 3.2, 0.9],
    ]
  ),
  shape(
    'pl-const-b',
    220,
    170,
    [
      [
        [34, 120],
        [80, 80],
        [140, 96],
        [188, 58],
      ],
      [
        [140, 96],
        [118, 146],
      ],
    ],
    [
      [34, 120, 4.2, 1.15],
      [80, 80, 5.4, 1.5],
      [140, 96, 4, 1.1],
      [188, 58, 3.4, 0.95],
      [118, 146, 3.6, 1],
    ]
  ),
  shape(
    'pl-const-c',
    140,
    110,
    [
      [
        [18, 74],
        [54, 46],
        [94, 60],
        [120, 26],
      ],
      [
        [54, 46],
        [72, 88],
      ],
    ],
    [
      [18, 74, 3.4, 0.95],
      [54, 46, 4.6, 1.3],
      [94, 60, 3.2, 0.9],
      [120, 26, 2.6, 0.8],
      [72, 88, 2.8, 0.82],
    ]
  ),
]

function clamp(min: number, preferred: number, max: number): number {
  return Math.min(max, Math.max(min, preferred))
}

/**
 * Place the groups inside a canvas box.
 *
 * Breakpoints match the removed stylesheet rules: phone (<640), tablet
 * (640…1023.98) and desktop (≥1024). Heights below
 * {@link CONSTELLATION_LIMITS.minBoxHeight} — the collapsed auth brand bar, for
 * instance — get no constellations instead of clipped fragments.
 */
export function constellationPlacements(
  width: number,
  height: number,
  rem = 16
): ConstellationPlacement[] {
  if (width < 1 || height < CONSTELLATION_LIMITS.minBoxHeight) return []
  const phone = width < 640
  const tablet = width >= 640 && width < 1024

  let aWidth: number
  let bWidth: number
  if (phone) {
    aWidth = clamp(10.5 * rem, 0.34 * width, 14 * rem)
    bWidth = clamp(7.5 * rem, 0.26 * width, 9.5 * rem)
  } else if (tablet) {
    aWidth = clamp(11 * rem, 0.3 * width, 17 * rem)
    bWidth = clamp(8.5 * rem, 0.22 * width, 13 * rem)
  } else {
    aWidth = clamp(13 * rem, 0.26 * width, 24 * rem)
    bWidth = clamp(10 * rem, 0.19 * width, 18 * rem)
  }

  const [shapeA, shapeB, shapeC] = CONSTELLATIONS
  const aHeight = aWidth * shapeA.aspect
  const bHeight = bWidth * shapeB.aspect
  const aTop = phone ? 0.075 * height : Math.max(0.115 * height, 6.25 * rem)
  const aRight = phone ? 0.01 * width : 0.026 * width
  const bTop = phone ? 0.76 * height : 0.57 * height
  const bRight = phone ? 0.05 * width : 0.13 * width

  const placements: ConstellationPlacement[] = [
    {
      id: shapeA.id,
      x: width - aRight - aWidth,
      y: aTop,
      width: aWidth,
      height: aHeight,
      opacity: 0.78,
      depth: 1,
      phase: 0.4,
    },
    {
      id: shapeB.id,
      x: width - bRight - bWidth,
      y: bTop,
      width: bWidth,
      height: bHeight,
      opacity: phone ? 0.5 : 0.72,
      depth: 0.72,
      phase: 2.1,
    },
  ]

  if (!phone) {
    const cWidth = clamp(7 * rem, 0.115 * width, 10.5 * rem)
    placements.push({
      id: shapeC.id,
      x: 0.042 * width,
      y: Math.max(0.064 * height, 4.75 * rem),
      width: cWidth,
      height: cWidth * shapeC.aspect,
      opacity: 0.52,
      depth: 0.5,
      phase: 4.2,
    })
  }

  return placements
}
