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
 * PRD ac-8 / ac-9: how one frame of the deep-space scene is composed.
 *
 * jsdom has no canvas backend, so the painter is driven against a recording 2d
 * context: every paint call is logged with the ink, the line width, the alpha and
 * the arc it belongs to. That is enough to assert the *order* of the layers (the
 * wash behind the disk, the horizon over it, the secondary image on top of the
 * horizon, the near half of the disk last), the geometry of the photon ring, the
 * opacity ceilings of the limb and shell gradients, the disc wash ink, and that
 * the expensive wash is a cached bitmap instead of a per-frame gradient.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  ACCRETION_RINGS,
  HORIZON_LIMB_ALPHA,
  HORIZON_LIMB_INNER_RATIO,
  MOBILE_STAR_BUDGET_MAX,
  PHOTON_RING_RATIO,
  PHOTON_RING_SEGMENTS,
  SECONDARY_ARC_APEX_RATIO,
  SHELL_GLOW_ALPHA,
  SHELL_GLOW_INNER_RATIO,
  SHELL_GLOW_OUTER_RATIO,
  SHELL_GLOW_RATIO,
  TAU,
  deepSpaceTuning,
  photonRingWidth,
  placeBlackHole,
  starCountFor,
  type BlackHolePlacement,
} from '../deep-space-field'
import {
  DISK_WASH_ALPHA,
  DISK_WASH_RATIO,
  DISK_WASH_STOPS,
  DeepSpacePainter,
  type DeepSpacePainterOptions,
} from '../deep-space-painter'
import { rgbaFromRgb, type DeepSpacePalette } from '../deep-space-palette'

const BOX = { width: 1440, height: 900 }

/**
 * A light-flavour palette: its `void` ink is a warm charcoal, which is the ink the
 * horizon must fill with (a hard-coded black would fail the assertions below).
 */
const PALETTE: DeepSpacePalette = {
  star: '244,167,199',
  starAlt: '185,167,255',
  primary: '194,58,124',
  cool: '59,111,212',
  warm: '123,92,214',
  void: '37,36,35',
  light: true,
}

/** One logged gradient, with the stops it was given. */
interface RecordedGradient {
  readonly innerRadius: number
  readonly outerRadius: number
  readonly stops: readonly { readonly offset: number; readonly color: string }[]
}

/** One logged paint call. */
interface RecordedPaint {
  readonly kind: 'fill' | 'fillRect' | 'stroke' | 'drawImage'
  /** `fillStyle` / `strokeStyle` at the call, or `'gradient'` for a gradient. */
  readonly style: string
  readonly lineWidth: number
  readonly alpha: number
  /** Radius of the arc of the painted path, when it had one. */
  readonly arcRadius: number | null
  /** Centre of that arc, when the path had one. */
  readonly arcCentre: readonly [number, number] | null
  /** Start/end angle of that arc, when it had one. */
  readonly arcRange: readonly [number, number] | null
  /** Destination size of a `drawImage` call. */
  readonly imageSize: readonly [number, number] | null
  /** Gradient in use as the ink, when the ink is a gradient. */
  readonly gradient: RecordedGradient | null
}

interface RecordingContext {
  context: CanvasRenderingContext2D
  paints: RecordedPaint[]
}

/** A 2d context that logs every paint call instead of rasterising it. */
function createRecordingContext(): RecordingContext {
  const paints: RecordedPaint[] = []
  let arc: {
    x: number
    y: number
    radius: number
    start: number
    end: number
  } | null = null

  const gradientFor = (args: readonly number[]) => {
    const stops: { offset: number; color: string }[] = []
    return {
      args,
      stops,
      addColorStop: (offset: number, color: string) => {
        stops.push({ offset, color })
      },
    }
  }

  const record = (
    kind: RecordedPaint['kind'],
    ink: unknown,
    imageSize: readonly [number, number] | null
  ) => {
    const gradient =
      typeof ink === 'object' && ink !== null && 'args' in ink
        ? (ink as ReturnType<typeof gradientFor>)
        : null
    paints.push({
      kind,
      style: gradient ? 'gradient' : String(ink),
      lineWidth: context.lineWidth,
      alpha: context.globalAlpha,
      arcRadius: arc ? arc.radius : null,
      arcCentre: arc ? [arc.x, arc.y] : null,
      arcRange: arc ? [arc.start, arc.end] : null,
      imageSize,
      gradient: gradient
        ? {
            innerRadius: gradient.args[2],
            outerRadius: gradient.args[5],
            stops: gradient.stops.map((stop) => ({ ...stop })),
          }
        : null,
    })
  }

  const context = {
    fillStyle: '' as unknown,
    strokeStyle: '' as unknown,
    lineWidth: 1,
    lineCap: 'butt' as CanvasLineCap,
    lineJoin: 'miter' as CanvasLineJoin,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over' as GlobalCompositeOperation,
    createRadialGradient: (
      x0: number,
      y0: number,
      inner: number,
      x1: number,
      y1: number,
      outer: number
    ) => gradientFor([x0, y0, inner, x1, y1, outer]),
    createLinearGradient: (x0: number, y0: number, x1: number, y1: number) =>
      gradientFor([x0, y0, x1, y1]),
    fillRect: () => record('fillRect', context.fillStyle, null),
    clearRect: () => undefined,
    setTransform: () => undefined,
    beginPath: () => {
      arc = null
    },
    moveTo: () => undefined,
    lineTo: () => undefined,
    arc: (x: number, y: number, radius: number, start: number, end: number) => {
      arc = { x, y, radius, start, end }
    },
    drawImage: (
      _image: unknown,
      _x: number,
      _y: number,
      width: number,
      height: number
    ) => record('drawImage', '', [width, height]),
    fill: () => record('fill', context.fillStyle, null),
    stroke: () => record('stroke', context.strokeStyle, null),
  }

  return { context: context as unknown as CanvasRenderingContext2D, paints }
}

/** Recorders of the offscreen canvases the painter allocates (nebula, wash). */
const cacheContexts: RecordingContext[] = []
const originalGetContext = HTMLCanvasElement.prototype.getContext

beforeEach(() => {
  cacheContexts.length = 0
  // The offscreen layers (nebula, disc wash) get a recorder each, so a test can
  // inspect the stops of the gradients they are built from.
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: () => {
      const recorder = createRecordingContext()
      cacheContexts.push(recorder)
      return recorder.context
    },
  })
})

afterEach(() => {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: originalGetContext,
  })
})

interface Harness {
  painter: DeepSpacePainter
  paints: RecordedPaint[]
  hole: BlackHolePlacement
}

/** A painter over a recording context, already sized to `size`. */
function createHarness(
  overrides: Partial<DeepSpacePainterOptions> = {},
  size: { width: number; height: number } = BOX
): Harness {
  const canvas = document.createElement('canvas')
  const recorder = createRecordingContext()
  Object.defineProperty(canvas, 'getContext', {
    configurable: true,
    value: (type: string) => (type === '2d' ? recorder.context : null),
  })
  const painter = new DeepSpacePainter({
    canvas,
    intensity: 'full',
    palette: () => PALETTE,
    tier: 'wide',
    ...overrides,
  })
  painter.resize(size.width, size.height, 1)
  return {
    painter,
    paints: recorder.paints,
    hole: placeBlackHole({
      width: size.width,
      height: size.height,
      intensity: overrides.intensity ?? 'full',
    }),
  }
}

/** Alpha of an `rgba(…)` string; `1` for anything else. */
function alphaOf(color: string): number {
  const match = /rgba\([^)]*,\s*([\d.]+)\)$/.exec(color)
  return match ? Number.parseFloat(match[1]) : 1
}

/** Ink of the event-horizon fill of this palette. */
const VOID_INK = `rgb(${PALETTE.void})`

/** Index of the horizon fill; everything decorative is ordered around it. */
function horizonIndex(paints: readonly RecordedPaint[]): number {
  return paints.findIndex(
    (paint) => paint.kind === 'fill' && paint.style === VOID_INK
  )
}

/** Index of the first paint at or after `from` that matches. */
function findIndexAfter(
  paints: readonly RecordedPaint[],
  from: number,
  match: (paint: RecordedPaint) => boolean
): number {
  return paints.findIndex((paint, index) => index >= from && match(paint))
}

/** Index of the last paint that matches. */
function findLastIndex(
  paints: readonly RecordedPaint[],
  match: (paint: RecordedPaint) => boolean
): number {
  for (let index = paints.length - 1; index >= 0; index -= 1) {
    if (match(paints[index])) return index
  }
  return -1
}

/** Is this paint a stroke of the arc at `radius` (within a tenth of a pixel)? */
function isArcStroke(radius: number) {
  return (paint: RecordedPaint): boolean =>
    paint.kind === 'stroke' &&
    paint.arcRadius !== null &&
    Math.abs(paint.arcRadius - radius) < 0.1
}

/** A straight stroke: the accretion bands and the star flares are line paths. */
function isStraightStroke(paint: RecordedPaint): boolean {
  return paint.kind === 'stroke' && paint.arcRadius === null
}

/** The disc-wash blit of a frame: the bitmap is blitted at its wash diameter. */
function washBlit(
  paints: readonly RecordedPaint[],
  hole: BlackHolePlacement
): RecordedPaint | undefined {
  const diameter = hole.radius * DISK_WASH_RATIO * 2
  return paints.find(
    (paint) => paint.kind === 'drawImage' && paint.imageSize?.[0] === diameter
  )
}

/**
 * Peak alpha of the stroked accretion bands.
 *
 * The bands are the straight strokes painted after the wash; the star flares are
 * straight strokes too, but they come before it, so this is the disc's brightest
 * ink and the reference the wash has to stay under.
 */
function discStrokePeak(
  paints: readonly RecordedPaint[],
  hole: BlackHolePlacement
): number {
  const wash = washBlit(paints, hole)
  const washIndex = wash ? paints.indexOf(wash) : -1
  return Math.max(
    ...paints
      .filter((paint, index) => index > washIndex && isStraightStroke(paint))
      .map((paint) => paint.alpha)
  )
}

describe('frame composition', () => {
  it('paints the wash behind the disc, the shadow over it and the near disc last', () => {
    const { painter, paints, hole } = createHarness()
    painter.paint(0, null)

    const wash = paints.findIndex(
      (paint) =>
        paint.kind === 'drawImage' &&
        paint.imageSize?.[0] === hole.radius * DISK_WASH_RATIO * 2
    )
    const horizon = horizonIndex(paints)
    const farDisk = findIndexAfter(paints, wash, isStraightStroke)
    const photonRing = findIndexAfter(
      paints,
      horizon,
      isArcStroke(hole.radius * PHOTON_RING_RATIO)
    )
    const secondary = findIndexAfter(
      paints,
      photonRing,
      isArcStroke(hole.radius * SECONDARY_ARC_APEX_RATIO)
    )
    const nearDisk = findLastIndex(paints, isStraightStroke)

    expect(wash).toBeGreaterThanOrEqual(0)
    expect(farDisk).toBeGreaterThan(wash)
    expect(horizon).toBeGreaterThan(farDisk)
    // The photon ring and the secondary image are painted over the shadow.
    expect(photonRing).toBeGreaterThan(horizon)
    expect(secondary).toBeGreaterThan(photonRing)
    // The near half of the disk closes the frame over both of them.
    expect(nearDisk).toBeGreaterThan(secondary)
  })

  it('strokes both halves of the disk around the shadow', () => {
    const { painter, paints } = createHarness()
    painter.paint(0, null)

    const horizon = horizonIndex(paints)
    const bands = paints
      .map((paint, index) => ({ paint, index }))
      .filter((entry) => isStraightStroke(entry.paint))

    // 6 bands × 18 segments, split into a far and a near half.
    expect(bands.length).toBeGreaterThan(ACCRETION_RINGS.length * 8)
    expect(
      bands.filter((entry) => entry.index < horizon).length
    ).toBeGreaterThan(ACCRETION_RINGS.length * 3)
    expect(
      bands.filter((entry) => entry.index > horizon).length
    ).toBeGreaterThan(ACCRETION_RINGS.length * 3)
  })

  it('fills the horizon with the palette void instead of a hard-coded black', () => {
    const { painter, paints, hole } = createHarness()
    painter.paint(0, null)

    const fills = paints.filter(
      (paint) => paint.kind === 'fill' && paint.style === VOID_INK
    )

    expect(fills).toHaveLength(1)
    expect(fills[0].style).not.toBe('rgb(0,0,0)')
    expect(fills[0].arcRadius).toBeCloseTo(hole.radius)
    expect(fills[0].alpha).toBeCloseTo(1)
  })
})

describe('photon ring stroke', () => {
  it('strokes beamed segments just outside the horizon', () => {
    const { painter, paints, hole } = createHarness()
    painter.paint(0, null)

    const horizon = horizonIndex(paints)
    const ring = paints.filter(
      (paint, index) =>
        index > horizon && isArcStroke(hole.radius * PHOTON_RING_RATIO)(paint)
    )

    expect(ring).toHaveLength(PHOTON_RING_SEGMENTS)
    for (const paint of ring) {
      // Concentric with the shadow, i.e. a ring around the hole and not a halo.
      expect(paint.arcCentre?.[0]).toBeCloseTo(hole.x)
      expect(paint.arcCentre?.[1]).toBeCloseTo(hole.y)
      expect(paint.lineWidth).toBeCloseTo(photonRingWidth(hole.radius))
      expect(paint.lineWidth).toBeLessThan(hole.radius * 0.03)
      const [start, end] = paint.arcRange ?? [0, 0]
      // Segments, not a full circle: the beaming term needs something to vary on.
      expect(end - start).toBeGreaterThan(0)
      expect(end - start).toBeLessThan(TAU / 4)
    }
  })

  it('varies the ring opacity along the circle', () => {
    const { painter, paints, hole } = createHarness()
    painter.paint(0, null)

    const horizon = horizonIndex(paints)
    const alphas = paints
      .filter(
        (paint, index) =>
          index > horizon && isArcStroke(hole.radius * PHOTON_RING_RATIO)(paint)
      )
      .map((paint) => paint.alpha)

    expect(alphas.length).toBeGreaterThan(8)
    expect(Math.max(...alphas)).toBeGreaterThan(Math.min(...alphas) * 2)
    expect(Math.max(...alphas)).toBeLessThanOrEqual(1)
  })

  it('paints no shadow at all when the box cannot hold a horizon', () => {
    const { painter, paints } = createHarness({}, { width: 648, height: 56 })
    painter.paint(0, null)

    expect(paints.filter((paint) => paint.kind === 'fill')).toHaveLength(0)
    expect(painter.washBuilds).toBe(0)
  })
})

describe('limb and shell gradients', () => {
  it('keeps the limb rim inside its opacity ceiling', () => {
    const { painter, paints, hole } = createHarness()
    painter.paint(0, null)

    const limb = paints
      .map((paint) => paint.gradient)
      .find(
        (gradient) =>
          gradient !== null &&
          Math.abs(
            gradient.innerRadius - hole.radius * HORIZON_LIMB_INNER_RATIO
          ) < 0.1
      )

    expect(limb).toBeDefined()
    expect(limb?.outerRadius).toBeCloseTo(hole.radius)
    expect(limb?.stops.length).toBeGreaterThanOrEqual(3)
    for (const stop of limb?.stops ?? []) {
      expect(alphaOf(stop.color)).toBeLessThanOrEqual(HORIZON_LIMB_ALPHA + 1e-6)
    }
    // The rim peaks at the very edge, so the fill reads as a lit sphere.
    expect((limb?.stops ?? []).at(-1)?.offset).toBeCloseTo(1)
  })

  it('keeps the shell glow inside its opacity ceiling, peaking at 1.16r', () => {
    const { painter, paints, hole } = createHarness()
    painter.paint(0, null)

    const shell = paints
      .map((paint) => paint.gradient)
      .find(
        (gradient) =>
          gradient !== null &&
          Math.abs(
            gradient.innerRadius - hole.radius * SHELL_GLOW_INNER_RATIO
          ) < 0.1
      )

    expect(shell).toBeDefined()
    expect(shell?.outerRadius).toBeCloseTo(hole.radius * SHELL_GLOW_OUTER_RATIO)
    for (const stop of shell?.stops ?? []) {
      expect(alphaOf(stop.color)).toBeLessThanOrEqual(SHELL_GLOW_ALPHA + 1e-6)
    }
    const peak = (shell?.stops ?? [])[1]
    const expectedOffset =
      (SHELL_GLOW_RATIO - SHELL_GLOW_INNER_RATIO) /
      (SHELL_GLOW_OUTER_RATIO - SHELL_GLOW_INNER_RATIO)
    expect(peak.offset).toBeCloseTo(expectedOffset)
    expect(alphaOf(peak.color)).toBeCloseTo(SHELL_GLOW_ALPHA)
  })
})

describe('disc wash', () => {
  it('renders once in a unit disc from the three ink slots', () => {
    const { painter } = createHarness()
    painter.paint(0, null)

    // The wash is the one gradient drawn in a unit disc: the cache renders it once
    // and every frame only stretches the bitmap.
    const wash = cacheContexts
      .flatMap((recorder) => recorder.paints)
      .find(
        (paint) =>
          paint.kind === 'fillRect' &&
          paint.gradient !== null &&
          paint.gradient.outerRadius === 1
      )

    expect(wash).toBeDefined()
    const stops = wash?.gradient?.stops ?? []
    expect(stops.map((stop) => stop.offset)).toEqual(
      DISK_WASH_STOPS.map((stop) => stop.offset)
    )
    expect(stops.map((stop) => alphaOf(stop.color))).toEqual(
      DISK_WASH_STOPS.map((stop) => Number(stop.alpha.toFixed(3)))
    )
    // `--pl-ink-1/2/3`: primary inside, cool in the middle, warm at the edge.
    expect(stops[0].color).toContain(PALETTE.primary)
    expect(stops[1].color).toContain(PALETTE.cool)
    expect(stops[2].color).toContain(PALETTE.warm)
    expect(stops[0].color).toBe(rgbaFromRgb(PALETTE.primary, DISK_WASH_ALPHA))
  })

  it('fades from the inner 0.55 to nothing past the last band', () => {
    expect(DISK_WASH_ALPHA).toBeCloseTo(0.55)
    expect(DISK_WASH_STOPS[0].alpha).toBe(DISK_WASH_ALPHA)
    expect(DISK_WASH_STOPS[0].offset).toBe(0)
    const last = DISK_WASH_STOPS.at(-1)
    expect(last?.offset).toBe(1)
    expect(last?.alpha).toBe(0)
    expect(
      [...new Set(DISK_WASH_STOPS.map((stop) => stop.tint))].sort()
    ).toEqual([0, 1, 2])
    for (let index = 1; index < DISK_WASH_STOPS.length; index += 1) {
      expect(DISK_WASH_STOPS[index].offset).toBeGreaterThan(
        DISK_WASH_STOPS[index - 1].offset
      )
      expect(DISK_WASH_STOPS[index].alpha).toBeLessThan(
        DISK_WASH_STOPS[index - 1].alpha
      )
    }
    expect(DISK_WASH_RATIO).toBeGreaterThan(ACCRETION_RINGS.at(-1)?.ratio ?? 0)
  })

  it('keeps the full rendition wash at the 0.5–0.9× proportion of its bands', () => {
    const { painter, paints, hole } = createHarness()
    painter.paint(0, null)

    const blit = washBlit(paints, hole)
    expect(blit).toBeDefined()
    // The cached stops carry the base alphas; the blit alpha multiplies them.
    const washPeak = (blit?.alpha ?? 0) * DISK_WASH_STOPS[0].alpha
    const bandPeak = discStrokePeak(paints, hole)

    // The wash is the body under the hairlines, never brighter than them.
    expect(washPeak / bandPeak).toBeGreaterThanOrEqual(0.5)
    expect(washPeak / bandPeak).toBeLessThanOrEqual(0.9)
    expect(blit?.alpha).toBeCloseTo(
      deepSpaceTuning('full').decoration * deepSpaceTuning('full').alpha
    )
  })

  it('dims the softened wash to the same tuning as its stroked bands', () => {
    const { painter, paints, hole } = createHarness({ intensity: 'soft' })
    painter.paint(0, null)

    const blit = washBlit(paints, hole)
    expect(blit).toBeDefined()
    const tuning = deepSpaceTuning('soft')
    const washPeak = (blit?.alpha ?? 0) * DISK_WASH_STOPS[0].alpha
    const bandPeak = discStrokePeak(paints, hole)

    // The 0.0.6 contract was broken here: the soft wash kept the raw 0.55 and read
    // 2.5× brighter than the 0.218 bands, i.e. the console scene's brightest layer
    // was the one that bypassed the rendition tuning.
    expect(washPeak).toBeLessThanOrEqual(bandPeak)
    expect(blit?.alpha).toBeCloseTo(tuning.decoration * tuning.alpha)
    expect(blit?.alpha).toBeLessThan(1)
  })

  it('builds the wash once and reuses it across frames', () => {
    const { painter } = createHarness()

    painter.paint(0, null)
    expect(painter.washBuilds).toBe(1)
    painter.paint(16, null)
    painter.paint(32, null)
    expect(painter.washBuilds).toBe(1)
  })

  it('rebuilds the wash on a palette change and on a new radius', () => {
    const { painter } = createHarness()

    painter.paint(0, null)
    painter.refreshPalette()
    painter.paint(16, null)
    expect(painter.washBuilds).toBe(2)

    painter.resize(BOX.width, 400, 1)
    painter.paint(32, null)
    expect(painter.washBuilds).toBe(3)
  })

  it('paints no wash and no shadow for a high-contrast visitor', () => {
    const { painter, paints } = createHarness({ plain: true })
    painter.paint(0, null)

    expect(painter.washBuilds).toBe(0)
    expect(paints.filter((paint) => paint.kind === 'fill')).toHaveLength(0)
    expect(paints.filter((paint) => paint.gradient !== null)).toHaveLength(0)
    expect(painter.particleCount).toBeGreaterThan(0)
  })
})

describe('tier wiring', () => {
  it('gives the compact tier the phone particle budget', () => {
    const canvas = document.createElement('canvas')
    const painter = new DeepSpacePainter({
      canvas,
      intensity: 'full',
      palette: () => PALETTE,
      tier: 'compact',
    })
    painter.resize(390, 844, 1)

    expect(painter.particleCount).toBe(
      starCountFor({ intensity: 'full', width: 390, height: 844, mobile: true })
    )
    expect(painter.particleCount).toBeLessThanOrEqual(MOBILE_STAR_BUDGET_MAX)
  })

  it('follows a tier change without a resize', () => {
    const canvas = document.createElement('canvas')
    const painter = new DeepSpacePainter({
      canvas,
      intensity: 'full',
      palette: () => PALETTE,
      tier: 'compact',
    })
    painter.resize(390, 844, 1)
    const compact = painter.particleCount

    painter.setTier('wide')

    expect(painter.particleCount).toBe(
      starCountFor({ intensity: 'full', width: 390, height: 844 })
    )
    expect(painter.particleCount).toBeGreaterThan(compact)
  })
})
