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
 * Geometry and force field of the deep-space scene.
 *
 * Everything in this module is pure: no DOM, no canvas, no clock, no random
 * source. The renderer feeds it a seeded pseudo-random generator, a scaled clock
 * and a normalized pointer, and the unit suite drives the same functions to
 * assert the scene's shape (particle budget, parallax depth, lensing direction,
 * pointer spring) without a browser.
 *
 * Coordinate spaces, in order of composition:
 * - **seeds** live in the unit square `[0, 1)`. Resizing the canvas rescales the
 *   same field instead of re-rolling it, so a window drag never reshuffles the
 *   sky, and the particle budget only depends on the measured area.
 * - **viewport pixels** are produced by {@link starScreenPosition}: seed × box
 *   size, minus the per-layer pointer parallax.
 * - **lens** ({@link lensSample}) is a screen-space approximation of a
 *   gravitational lens: stars are pushed radially *away* from the hole (their
 *   images end up outside the shadow), brightened, and smeared tangentially as
 *   they approach the photon sphere. Nothing here integrates a metric — the goal
 *   is the look, at a cost of a few multiplications per star.
 */

/** Rendition of the scene: the hero/auth full version or the console one. */
export type DeepSpaceIntensity = 'full' | 'soft'

/** 2π, spelled out so the hot drawing loops never read as a magic number. */
export const TAU = Math.PI * 2

/** Particle budget on a reference desktop viewport (design §3). */
export const STAR_BUDGET_MAX = 900
/** Particle budget of the softened console rendition (design §3). */
export const SOFT_STAR_BUDGET_MAX = 320
/** Particle budget on phones, whichever rendition asks (design §3). */
export const MOBILE_STAR_BUDGET_MAX = 260
/** Phone density multiplier, shared with the ambient engine. */
export const MOBILE_DENSITY = 0.6
/** Device pixel ratio ceiling: a retina canvas never costs more than 2×. */
export const DEEP_SPACE_DPR_MAX = 2
/**
 * A soft phone canvas would only hold a handful of stars at the reference
 * density. Keep a legible floor so the console still reads as a starry sky on a
 * small screen instead of a blank sheet.
 */
export const STAR_COUNT_MIN = 72
/** Viewport the desktop budget is expressed for (1440×900). */
export const REFERENCE_VIEWPORT_AREA = 1440 * 900
/**
 * Viewport sizes are clamped into this factor of the reference area.
 *
 * The floor is deliberately low so a corner pane or a column-scoped scene still
 * gets a field instead of a handful of specks. Since 0.0.7 the auth page mounts
 * its scene at the page level (PRD ac-6), so no shipped caller asks for the field
 * of a collapsed ~56px brand bar any more; the legibility floor below (not the
 * area floor) is what keeps a real scene from going sparse.
 */
const MIN_AREA_FACTOR = 0.05
const MAX_AREA_FACTOR = 1.15
/** A box shorter than this is a collapsed bar, not a scene (no count floor). */
export const STAR_FIELD_MIN_BOX_PX = 140
/** Pointer parallax travel of the nearest star layer, in CSS pixels. */
export const PARALLAX_PX = 22
/** Pointer attraction radius and strength of the full rendition. */
export const POINTER_ATTRACT_RADIUS_PX = 168
export const POINTER_ATTRACT_STRENGTH_PX = 26
/** Time constant of the eased pointer, in milliseconds. */
export const POINTER_TIME_CONSTANT_MS = 190

/** Particle / speed multipliers that separate the two renditions. */
export interface DeepSpaceTuning {
  /** Particle density multiplier (soft keeps 35 % of the budget). */
  density: number
  /** Scene time multiplier (soft drifts at 40 % of the speed). */
  speed: number
  /** Opacity multiplier (soft paints at 60 %). */
  alpha: number
  /** Pointer interaction: hole follow, star attraction, pointer halo. */
  interactive: boolean
  /** Nebula and accretion-disk brightness multiplier. */
  decoration: number
}

/** The two renditions, exactly as the unit suite asserts them. */
export const DEEP_SPACE_TUNING: Record<DeepSpaceIntensity, DeepSpaceTuning> = {
  full: { density: 1, speed: 1, alpha: 1, interactive: true, decoration: 1 },
  soft: {
    density: 0.35,
    speed: 0.4,
    alpha: 0.6,
    interactive: false,
    decoration: 0.55,
  },
}

/** Multipliers of one rendition. */
export function deepSpaceTuning(
  intensity: DeepSpaceIntensity
): DeepSpaceTuning {
  return DEEP_SPACE_TUNING[intensity]
}

/** A point in canvas CSS pixels, or a normalized direction. */
export interface DeepSpacePoint {
  x: number
  y: number
}

/** Clamp into `[0, 1]`. */
export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  if (value <= 0) return 0
  if (value >= 1) return 1
  return value
}

/** Clamp into `[min, max]`. */
export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  if (value < min) return min
  if (value > max) return max
  return value
}

/** Linear interpolation. */
export function lerp(from: number, to: number, ratio: number): number {
  return from + (to - from) * ratio
}

/** Wrap a seed coordinate back into `[0, 1)`, so drift never leaves the box. */
export function wrapUnit(value: number): number {
  const wrapped = value % 1
  return wrapped < 0 ? wrapped + 1 : wrapped
}

/**
 * Deterministic pseudo-random generator (mulberry32).
 *
 * The scene must look identical on every mount and after every resize, so the
 * field is always rolled from this generator instead of `Math.random()`.
 * Returns values in `[0, 1)`.
 */
export function createSeededRandom(seed: number): () => number {
  let state = Math.imul(Math.floor(seed) || 1, 0x9e3779b9) >>> 0
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

/** Depth layer of the star field, from farthest to nearest. */
export type DeepSpaceLayerIndex = 0 | 1 | 2

/** One depth layer of the star field. */
export interface StarLayer {
  /** Stable id, used by tests and diagnostics. */
  readonly id: 'far' | 'mid' | 'near'
  /** Share of the particle budget. The three shares sum to 1. */
  readonly share: number
  readonly sizeMin: number
  readonly sizeMax: number
  readonly alphaMin: number
  readonly alphaMax: number
  /** Parallax factor: how far the layer travels against the pointer. */
  readonly parallax: number
  /** Drift speed in seed units per millisecond. */
  readonly driftMin: number
  readonly driftMax: number
  /** Twinkle frequency in radians per millisecond. */
  readonly twinkleMin: number
  readonly twinkleMax: number
  /** Share of stars that take the alternate tint. */
  readonly altShare: number
  /** Share of the layer's stars that get a diffraction flare. */
  readonly flareShare: number
}

/**
 * Three depth layers: the far layer is dense, tiny and barely moves, the near
 * layer is sparse, brighter and travels the most under the pointer.
 */
export const STAR_LAYERS: readonly [StarLayer, StarLayer, StarLayer] = [
  {
    id: 'far',
    share: 0.58,
    sizeMin: 0.5,
    sizeMax: 1.05,
    alphaMin: 0.16,
    alphaMax: 0.42,
    parallax: 0.16,
    driftMin: 1.2e-6,
    driftMax: 3.4e-6,
    twinkleMin: 6e-4,
    twinkleMax: 1.4e-3,
    altShare: 0.16,
    flareShare: 0,
  },
  {
    id: 'mid',
    share: 0.3,
    sizeMin: 0.9,
    sizeMax: 1.55,
    alphaMin: 0.3,
    alphaMax: 0.66,
    parallax: 0.42,
    driftMin: 3e-6,
    driftMax: 7.5e-6,
    twinkleMin: 9e-4,
    twinkleMax: 1.9e-3,
    altShare: 0.22,
    flareShare: 0.04,
  },
  {
    id: 'near',
    share: 0.12,
    sizeMin: 1.35,
    sizeMax: 2.4,
    alphaMin: 0.52,
    alphaMax: 0.96,
    parallax: 0.92,
    driftMin: 6e-6,
    driftMax: 1.5e-5,
    twinkleMin: 1.2e-3,
    twinkleMax: 2.6e-3,
    altShare: 0.3,
    flareShare: 0.18,
  },
]

/** One star of the field, seeded in the unit square. */
export interface StarSeed {
  /** Seed position `[0, 1)`. */
  readonly x: number
  readonly y: number
  readonly layer: DeepSpaceLayerIndex
  /** Base radius in CSS pixels. */
  readonly size: number
  /** Base opacity before the twinkle modulation. */
  readonly alpha: number
  readonly phase: number
  /** Twinkle frequency in radians per millisecond. */
  readonly twinkle: number
  /** Drift in seed units per millisecond. */
  readonly driftX: number
  readonly driftY: number
  /** Alternate tint (a minority of stars and specks). */
  readonly tint: 'star' | 'alt'
  /** Draw the four-ray diffraction flare. */
  readonly flare: boolean
}

/** Canvas box the field paints into, in CSS pixels. */
export interface StarViewport {
  width: number
  height: number
}

/** Per-frame inputs of the star field; the caller pre-scales the clock. */
export interface StarMotion {
  /** Scene clock in milliseconds, already multiplied by the speed tuning. */
  timeMs: number
  /** Pointer offset from the box centre, each axis in `[-1, 1]`. */
  pointer?: DeepSpacePoint | null
}

/** Particle count for a viewport, capped by the rendition and device class. */
export interface StarBudgetInput {
  intensity: DeepSpaceIntensity
  width: number
  height: number
  /** Phones get the phone cap and the shared 0.6 density multiplier. */
  mobile?: boolean
}

/**
 * Area factor of a viewport relative to the 1440×900 reference.
 *
 * Clamped on both ends: a corner pane must not shrink the field to a handful of
 * specks and a 5K monitor must not blow up the reference budget. The floor is
 * low on purpose (see {@link MIN_AREA_FACTOR}); the legibility floor of
 * {@link starCountFor} is what keeps a real scene from going sparse.
 */
export function starAreaFactor(width: number, height: number): number {
  const area = Math.max(1, width) * Math.max(1, height)
  return clampNumber(
    area / REFERENCE_VIEWPORT_AREA,
    MIN_AREA_FACTOR,
    MAX_AREA_FACTOR
  )
}

/**
 * Particle count of one mount.
 *
 * The 900-particle desktop budget scaled by the rendered area and the rendition's
 * density, then clamped into `[floor, cap]` — the caps being the documented ones
 * (900 full / 320 softened / 260 on phones), with phones additionally taking the
 * shared 0.6 density multiplier. A scene therefore never exceeds its rendition's
 * cap, never drops below the legibility floor on a real viewport, and shrinks
 * with a corner pane instead of being inflated into a dense band.
 */
export function starCountFor(input: StarBudgetInput): number {
  const tuning = deepSpaceTuning(input.intensity)
  const mobile = input.mobile === true
  const area = starAreaFactor(input.width, input.height)
  const base =
    STAR_BUDGET_MAX * tuning.density * area * (mobile ? MOBILE_DENSITY : 1)
  const cap = mobile ? MOBILE_STAR_BUDGET_MAX : starCapFor(input.intensity)
  return clampNumber(
    Math.round(base),
    Math.min(starCountFloorFor(input), cap),
    cap
  )
}

/** Cap of a rendition on a desktop-class viewport. */
function starCapFor(intensity: DeepSpaceIntensity): number {
  if (intensity === 'soft') return SOFT_STAR_BUDGET_MAX
  return STAR_BUDGET_MAX
}

/**
 * Legibility floor of a real scene.
 *
 * A collapsed strip (shorter than {@link STAR_FIELD_MIN_BOX_PX}) gets no floor at
 * all: it is a thin band, not a viewport, so it keeps the area-scaled count
 * instead of being inflated into a dense band. The auth page has no such box any
 * more — its scene is page-level since 0.0.7 — but the rule still guards any
 * `scoped` caller that hands the engine a short column.
 */
export function starCountFloorFor(input: StarBudgetInput): number {
  const short = Math.min(Math.max(1, input.width), Math.max(1, input.height))
  return short >= STAR_FIELD_MIN_BOX_PX ? STAR_COUNT_MIN : 0
}

/** Split a particle count across the three depth layers. */
export function layerCounts(total: number): [number, number, number] {
  const count = Math.max(0, Math.floor(total))
  const far = Math.round(count * STAR_LAYERS[0].share)
  const mid = Math.round(count * STAR_LAYERS[1].share)
  return [far, mid, Math.max(0, count - far - mid)]
}

/** Seed one star of a layer. */
function seedStar(layer: DeepSpaceLayerIndex, random: () => number): StarSeed {
  const spec = STAR_LAYERS[layer]
  const drift = lerp(spec.driftMin, spec.driftMax, random())
  const direction = random() * TAU
  return {
    x: random(),
    y: random(),
    layer,
    // Squaring the size ratio keeps most stars small and a few of them bright.
    size: lerp(spec.sizeMin, spec.sizeMax, random() ** 1.7),
    alpha: lerp(spec.alphaMin, spec.alphaMax, random() ** 0.8),
    phase: random() * TAU,
    twinkle: lerp(spec.twinkleMin, spec.twinkleMax, random()),
    driftX: Math.cos(direction) * drift,
    driftY: Math.sin(direction) * drift,
    tint: random() < spec.altShare ? 'alt' : 'star',
    flare: random() < spec.flareShare,
  }
}

/**
 * Roll the whole star field.
 *
 * The result depends only on `count` and the generator, so the same seed always
 * produces the same sky — a resize rebuilds the field instead of letting stars
 * jump to new positions.
 */
export function seedStars(count: number, random: () => number): StarSeed[] {
  const [far, mid, near] = layerCounts(count)
  const perLayer: [number, number, number] = [far, mid, near]
  const stars: StarSeed[] = []
  for (let layer = 0; layer < perLayer.length; layer += 1) {
    const current = layer as DeepSpaceLayerIndex
    for (let index = 0; index < perLayer[layer]; index += 1) {
      stars.push(seedStar(current, random))
    }
  }
  return stars
}

/**
 * Screen position of one star at `motion.timeMs`.
 *
 * Drift wraps inside the unit square, so a star that leaves the right edge
 * re-enters on the left with an unchanged identity. The parallax term is
 * subtracted: a pointer moving right pushes the near layer left, which is what
 * reads as depth.
 */
export function starScreenPosition(
  seed: StarSeed,
  viewport: StarViewport,
  motion: StarMotion
): DeepSpacePoint {
  const layer = STAR_LAYERS[seed.layer]
  const pointer = motion.pointer
  const parallax = PARALLAX_PX * layer.parallax
  const offsetX = (pointer?.x ?? 0) * parallax
  const offsetY = (pointer?.y ?? 0) * parallax
  return {
    x:
      wrapUnit(seed.x + seed.driftX * motion.timeMs) * viewport.width - offsetX,
    y:
      wrapUnit(seed.y + seed.driftY * motion.timeMs) * viewport.height -
      offsetY,
  }
}

/** Twinkled opacity of one star, clamped into `[0, 1]`. */
export function starAlphaAt(seed: StarSeed, timeMs: number): number {
  const twinkle = 0.74 + 0.26 * Math.sin(timeMs * seed.twinkle + seed.phase)
  return clamp01(seed.alpha * twinkle)
}

/** Where the black hole sits and how its disk is projected. */
export interface BlackHolePlacement {
  /** Horizon centre in CSS pixels. */
  readonly x: number
  readonly y: number
  /** Event-horizon (shadow) radius in CSS pixels. */
  readonly radius: number
  /** Rotation of the projected accretion disk, in radians. */
  readonly tilt: number
  /** Minor/major ratio of the disk ellipse (`sin` of the inclination). */
  readonly squash: number
  /** `false` when the box is too small to hold the hole (a collapsed strip). */
  readonly visible: boolean
}

/** Inputs of {@link placeBlackHole}. */
export interface BlackHoleOptions {
  width: number
  height: number
  intensity: DeepSpaceIntensity
  /**
   * Filling a column instead of the viewport. No shipped caller passes it since
   * 0.0.7 (the auth page mounts one page-level scene); kept for a column-scoped
   * scene.
   */
  scoped?: boolean
  /** Which layout the scene dresses; defaults to the hero placement. */
  placement?: DeepSpacePlacement
  /** Normalized pointer offset from the centre, each axis in `[-1, 1]`. */
  pointer?: DeepSpacePoint | null
}

/**
 * Device tier of the scene, classified from the **viewport** width (design §3).
 *
 * 0.0.6 had a single `mobile` boolean at 767px: crossing 768px moved the horizon
 * 210px down the page, and every tablet portrait (768–1023) kept the desktop
 * anchor — the "hole sits too high on a tablet" report. Three tiers plus the
 * transition band below make the anchor and the radius continuous in the
 * viewport width, so a breakpoint is no longer a jump.
 */
export type DeepSpaceTier = 'compact' | 'medium' | 'wide'

/**
 * Viewport widths (min-width) that split the three tiers.
 *
 * `compact` is also the phone class of the particle budget, so these values are
 * the CSS breakpoints the media queries in `use-ambient-motion.ts` mirror minus
 * one; `tier.test.ts` keeps the two sources in step.
 */
export const DEEP_SPACE_TIER_BREAKPOINTS = { compact: 768, wide: 1200 } as const

/**
 * Width of the linear transition band that ends **at** each breakpoint, in CSS px.
 *
 * The band occupies `[breakpoint - span, breakpoint)`, it does not straddle the
 * breakpoint. That phase is the whole point: the tier from the breakpoint on
 * already carries the next target, so a device at exactly 768px — iPad portrait,
 * the width the "hole sits too high" report is about — gets the tablet
 * composition at `0.62H`, not the middle of a transition. A centred band (the
 * first 0.0.7 cut) left 768px at `0.46H`, i.e. within 0.02H of the old desktop
 * anchor, so the reported complaint was not actually fixed.
 *
 * The band still does what it exists for: at 767px the anchor is already 98.9 % of
 * the way to the tablet one, so the 767 → 768 step moves it by 0.33 % of the
 * height instead of the 32 % jump a discrete table would (PRD ac-7 allows 1 %).
 */
export const DEEP_SPACE_TIER_TRANSITION_SPAN_PX = 96

/** Anchor and radius of one tier, as fractions of the box (design §3 table). */
export interface DeepSpaceTierTable {
  /** Horizon anchor x, as a fraction of the box width. */
  readonly x: number
  /** Horizon anchor y, as a fraction of the box height. */
  readonly y: number
  /** Horizon radius, as a fraction of the box short side (hero rendition). */
  readonly full: number
  /** Horizon radius of the softened console rendition. */
  readonly soft: number
}

/**
 * The three tiers, exactly as PRD ac-7 / ac-14 assert them.
 *
 * The medium tier is the fix for the tablet report: its horizon sits at 0.62H
 * (below the fold centre) instead of the desktop 0.44H. `wide` keeps the console
 * reference composition (0.685W), and `compact` keeps the 0.0.6 phone anchor
 * because a phone page is a single column the hole must stay above.
 */
export const DEEP_SPACE_TIERS: Record<DeepSpaceTier, DeepSpaceTierTable> = {
  compact: { x: 0.63, y: 0.3, full: 0.086, soft: 0.066 },
  medium: { x: 0.63, y: 0.62, full: 0.085, soft: 0.074 },
  wide: { x: 0.685, y: 0.44, full: 0.105, soft: 0.078 },
}

/** Anchor of the softened console rendition: unchanged from 0.0.6 (design §3). */
export const DEEP_SPACE_SOFT_ANCHOR: DeepSpacePoint = { x: 0.78, y: 0.28 }

/**
 * Anchor of a scene that fills a column instead of the viewport.
 *
 * Kept (with the radius below) so the `scoped` rendition still works. No shipped
 * caller passes it since 0.0.7 — the auth page moved to a page-level scene — but
 * the horizon still rises above the story block a column centres instead of
 * sitting behind it.
 */
export const DEEP_SPACE_SCOPED_ANCHOR: DeepSpacePoint = { x: 0.6, y: 0.26 }

/** Horizon radius of a scoped (column) scene, as a fraction of the short side. */
export const DEEP_SPACE_SCOPED_RADIUS_RATIO = 0.085

/** The two tiers a viewport width sits between, and how far it has moved. */
export interface DeepSpaceTierBlend {
  /** Tier before the breakpoint. */
  readonly from: DeepSpaceTier
  /** Tier after the breakpoint. */
  readonly to: DeepSpaceTier
  /** Position inside the band: `0` at its start, approaching `1` at the breakpoint. */
  readonly ratio: number
}

/** One pair of neighbouring tiers and the breakpoint they meet at. */
interface DeepSpaceTierStep {
  readonly from: DeepSpaceTier
  readonly to: DeepSpaceTier
  readonly breakpoint: number
}

/** The tier ladder, narrowest first. */
const TIER_STEPS: readonly DeepSpaceTierStep[] = [
  {
    from: 'compact',
    to: 'medium',
    breakpoint: DEEP_SPACE_TIER_BREAKPOINTS.compact,
  },
  { from: 'medium', to: 'wide', breakpoint: DEEP_SPACE_TIER_BREAKPOINTS.wide },
]

/** Tier a viewport width lands in (the discrete half of the tier table). */
export function deepSpaceTierForWidth(width: number): DeepSpaceTier {
  const value = Number.isNaN(width) ? 0 : width
  if (value >= DEEP_SPACE_TIER_BREAKPOINTS.wide) return 'wide'
  if (value >= DEEP_SPACE_TIER_BREAKPOINTS.compact) return 'medium'
  return 'compact'
}

/**
 * Transition band of a viewport width, or `null` outside every band.
 *
 * The band is half-open — `[breakpoint - span, breakpoint)` — so the breakpoint
 * itself belongs to the tier, not to the interpolation. A width is inside at most
 * one band because the bands are 96px wide and 336px apart, so the caller never has
 * to resolve an overlap.
 */
export function deepSpaceTierBlendAt(width: number): DeepSpaceTierBlend | null {
  const value = Number.isNaN(width) ? 0 : width
  const span = DEEP_SPACE_TIER_TRANSITION_SPAN_PX
  for (const step of TIER_STEPS) {
    const start = step.breakpoint - span
    if (value < start || value >= step.breakpoint) continue
    return {
      from: step.from,
      to: step.to,
      ratio: clamp01((value - start) / span),
    }
  }
  return null
}

/** Target horizon anchor/radius of a scene at one viewport width. */
export interface DeepSpaceTarget {
  /** Horizon centre, as a fraction of the box. */
  readonly anchor: DeepSpacePoint
  /** Horizon radius, as a fraction of the box short side. */
  readonly radiusRatio: number
}

/**
 * Horizon radius of a rendition, as a fraction of the box short side (design §3).
 *
 * The softened console rendition sits behind tables and cards, so its horizon is
 * smaller (and dimmer through the tuning) than the hero's; the scoped column is
 * narrower still, so its horizon shrinks with it.
 */
export function radiusRatioByTier(
  intensity: DeepSpaceIntensity,
  tier: DeepSpaceTier,
  scoped: boolean
): number {
  if (intensity === 'soft') return DEEP_SPACE_TIERS[tier].soft
  if (scoped) return DEEP_SPACE_SCOPED_RADIUS_RATIO
  return DEEP_SPACE_TIERS[tier].full
}

/** Horizon anchor of one tier; soft and scoped keep their 0.0.6 corners. */
function anchorOfTier(
  intensity: DeepSpaceIntensity,
  tier: DeepSpaceTier,
  scoped: boolean
): DeepSpacePoint {
  if (intensity === 'soft') return DEEP_SPACE_SOFT_ANCHOR
  if (scoped) return DEEP_SPACE_SCOPED_ANCHOR
  return { x: DEEP_SPACE_TIERS[tier].x, y: DEEP_SPACE_TIERS[tier].y }
}

/**
 * Anchor and radius of a scene whose box is `width` wide.
 *
 * Inside a transition band the two neighbouring tiers are lerped, which is what
 * keeps 767 ↔ 768 and 1199 ↔ 1200 below the 1 % of height PRD ac-7 allows; the
 * anchors of the soft and scoped renditions are constants, so only their radius
 * moves through a band. Because the band ends *at* the breakpoint, a width from
 * the breakpoint on gets its own tier exactly: 768, 820, 1024 and 1199 all land on
 * the tablet composition.
 */
export function deepSpaceTargetAt(
  width: number,
  intensity: DeepSpaceIntensity,
  scoped: boolean,
  placement: DeepSpacePlacement = 'hero'
): DeepSpaceTarget {
  if (placement === 'brand') return deepSpaceBrandTargetAt(width)
  const tier = deepSpaceTierForWidth(width)
  const blend = deepSpaceTierBlendAt(width)
  if (!blend) {
    return {
      anchor: anchorOfTier(intensity, tier, scoped),
      radiusRatio: radiusRatioByTier(intensity, tier, scoped),
    }
  }
  const from = anchorOfTier(intensity, blend.from, scoped)
  const to = anchorOfTier(intensity, blend.to, scoped)
  return {
    anchor: {
      x: lerp(from.x, to.x, blend.ratio),
      y: lerp(from.y, to.y, blend.ratio),
    },
    radiusRatio: lerp(
      radiusRatioByTier(intensity, blend.from, scoped),
      radiusRatioByTier(intensity, blend.to, scoped),
      blend.ratio
    ),
  }
}

/** Horizon anchor of the hero rendition at a viewport width (design §3). */
export function deepSpaceAnchorAt(width: number): DeepSpacePoint {
  return deepSpaceTargetAt(width, 'full', false).anchor
}

/**
 * Layout a scene is dressing.
 *
 * `hero` is every page that owns the whole box (home, console): the horizon is
 * composed against the copy and the content column. `brand` is the auth page,
 * which puts a glass form panel over the right side from 1024px on and centres a
 * 480px column below it — the hero anchor would park the horizon *under* the
 * panel, so the sign-in page asks for its own placement (design follow-up).
 */
export type DeepSpacePlacement = 'hero' | 'brand'

/** Viewport width from which the auth page splits into a brand + form column. */
export const DEEP_SPACE_BRAND_BREAKPOINT = 1024
/**
 * Width of the brand transition band (128px: ±64 around the breakpoint).
 *
 * Same half-open phase as the tier bands — `[breakpoint - span, breakpoint)` — so
 * the breakpoint itself carries the two-column target instead of sitting in the
 * middle of a slide.
 *
 * Only **x and the radius** are interpolated across the band. The layout is still
 * the single centred 480px column until the breakpoint (the CSS `lg` query flips
 * in the same frame), so `y` stays on the single-column anchor for the whole band
 * and takes the two-column anchor at the breakpoint: at 1015×1000 the old y
 * blend put the horizon at 0.306H (centre 306, radius 81), i.e. *inside* the glass
 * panel that starts around 248, while the pinned 0.12H keeps the whole hole above
 * it (`y + r = 202`). The 0.2H step at 1024 lands on the same frame the column
 * split does, so it reads as the layout swapping rather than the hole drifting.
 */
export const DEEP_SPACE_BRAND_TRANSITION_SPAN_PX = 128

/** One band of the auth placement. */
export interface DeepSpaceBrandTier {
  /** Horizon anchor x, as a fraction of the box width. */
  readonly x: number
  /** Horizon anchor y, as a fraction of the box height. */
  readonly y: number
  /** Horizon radius, as a fraction of the box short side. */
  readonly radius: number
}

/**
 * Below the breakpoint the form is one centred 480px column: the horizon rises
 * into the free band above the panel instead of being hidden by it.
 */
export const DEEP_SPACE_BRAND_SINGLE_COLUMN: DeepSpaceBrandTier = {
  x: 0.5,
  y: 0.12,
  radius: 0.068,
}

/**
 * From the breakpoint on the page is a 45 % brand column plus the form column, so
 * the horizon moves into the brand column and never crosses the 45 % seam at
 * `0.28W` with a horizon radius of at most `0.082` of the short side.
 */
export const DEEP_SPACE_BRAND_TWO_COLUMN: DeepSpaceBrandTier = {
  x: 0.28,
  y: 0.32,
  radius: 0.082,
}

/** Convert a brand band to the generic target shape. */
function brandTarget(tier: DeepSpaceBrandTier): DeepSpaceTarget {
  return { anchor: { x: tier.x, y: tier.y }, radiusRatio: tier.radius }
}

/**
 * Anchor and radius of the auth placement at a viewport width.
 *
 * Intensity and `scoped` are deliberately not inputs: the login page mounts one
 * page-level scene (PRD ac-6), so the bracket is the same on both renditions and
 * whether a caller fills the page or a column. Only x and the radius are lerped
 * across the band — `y` is held on the single-column anchor until the layout
 * itself flips at the breakpoint, exactly as
 * {@link DEEP_SPACE_BRAND_TRANSITION_SPAN_PX} explains.
 */
export function deepSpaceBrandTargetAt(width: number): DeepSpaceTarget {
  const value = Number.isNaN(width) ? 0 : width
  if (value >= DEEP_SPACE_BRAND_BREAKPOINT) {
    return brandTarget(DEEP_SPACE_BRAND_TWO_COLUMN)
  }
  const single = DEEP_SPACE_BRAND_SINGLE_COLUMN
  const start =
    DEEP_SPACE_BRAND_BREAKPOINT - DEEP_SPACE_BRAND_TRANSITION_SPAN_PX
  if (value < start) return brandTarget(single)
  const ratio = clamp01((value - start) / DEEP_SPACE_BRAND_TRANSITION_SPAN_PX)
  return {
    anchor: {
      x: lerp(single.x, DEEP_SPACE_BRAND_TWO_COLUMN.x, ratio),
      // Not lerped: the band is still a single-column layout, so a blended y
      // would push the horizon down into the glass form panel (see the span doc).
      y: single.y,
    },
    radiusRatio: lerp(single.radius, DEEP_SPACE_BRAND_TWO_COLUMN.radius, ratio),
  }
}

/** Smallest box the softened console rendition still paints a horizon in. */
export const BLACK_HOLE_MIN_BOX_PX = 200
/**
 * Smallest box the hero rendition still paints a horizon in.
 *
 * 0.0.6 reused the softened rendition's 200px floor, which only ever made sense
 * for the ~56px auth brand bar. The scene fills the page since 0.0.7 (PRD ac-6),
 * so the boxes that short no longer exist, and the 200px gate was what would have
 * dropped the horizon on a short window; 120px still keeps a horizon out of a strip
 * it could not fit in.
 */
export const BLACK_HOLE_MIN_BOX_PX_FULL = 120
/** Floor of the horizon radius, in CSS pixels (ac-14 keeps the hole visible). */
export const BLACK_HOLE_MIN_RADIUS_PX = 22
/** Ceiling of the horizon radius, in CSS pixels (the hero never fills the page). */
export const BLACK_HOLE_MAX_RADIUS_PX = 150
/** Far anchor of the disk; the near edge of the ellipse can pass the horizon. */
const HORIZON_FIT = 1.02

/**
 * Place the black hole for a box; the pointer nudges it inside its anchor.
 *
 * The tier table is read from the box width: for the page-level scene the box is
 * the viewport (`position: fixed; inset: 0`), which is also what the media
 * queries measure, so the anchor and the particle budget always describe the same
 * device class. `placement: 'brand'` swaps that table for the auth one, whose
 * bracket follows the form panel instead of the content column.
 */
export function placeBlackHole(options: BlackHoleOptions): BlackHolePlacement {
  const width = Math.max(1, options.width)
  const height = Math.max(1, options.height)
  const short = Math.min(width, height)
  const tuning = deepSpaceTuning(options.intensity)
  const scoped = options.scoped === true
  const minBox =
    options.intensity === 'soft'
      ? BLACK_HOLE_MIN_BOX_PX
      : BLACK_HOLE_MIN_BOX_PX_FULL
  const visible = short >= minBox
  const target = deepSpaceTargetAt(
    width,
    options.intensity,
    scoped,
    options.placement ?? 'hero'
  )
  const radius = clampNumber(
    short * target.radiusRatio,
    BLACK_HOLE_MIN_RADIUS_PX,
    BLACK_HOLE_MAX_RADIUS_PX
  )
  const follow = tuning.interactive ? radius * 0.16 : 0
  const pointer = options.pointer
  const targetX = width * target.anchor.x + (pointer?.x ?? 0) * follow
  const targetY = height * target.anchor.y + (pointer?.y ?? 0) * follow * 0.8
  const margin = radius * HORIZON_FIT
  return {
    x:
      width > margin * 2
        ? clampNumber(targetX, margin, width - margin)
        : width / 2,
    y:
      height > margin * 2
        ? clampNumber(targetY, margin, height - margin)
        : height / 2,
    radius: visible ? radius : 0,
    tilt: -0.32,
    squash: 0.3,
    visible,
  }
}

/** One band of the accretion disk. */
export interface AccretionRing {
  /** Band radius, in units of the horizon radius. */
  readonly ratio: number
  /** Stroke width, in units of the horizon radius. */
  readonly width: number
  /** Peak opacity (the beaming term scales it around the ring). */
  readonly alpha: number
  /** Palette slot: 0 = star tint, 1 = primary, 2 = cool chart tint. */
  readonly tint: 0 | 1 | 2
}

/**
 * Six concentric bands, hottest and brightest at the inner edge.
 *
 * Radii are expressed in horizon radii so the whole disk scales with the hole
 * and the drawing code never re-derives the layout on resize.
 */
export const ACCRETION_RINGS: readonly AccretionRing[] = [
  { ratio: 1.26, width: 0.05, alpha: 0.66, tint: 0 },
  { ratio: 1.44, width: 0.062, alpha: 0.52, tint: 1 },
  { ratio: 1.66, width: 0.072, alpha: 0.42, tint: 0 },
  { ratio: 1.94, width: 0.085, alpha: 0.32, tint: 2 },
  { ratio: 2.3, width: 0.1, alpha: 0.22, tint: 1 },
  { ratio: 2.78, width: 0.12, alpha: 0.13, tint: 2 },
]

/** Angular segments one band is stroked with (the beaming gradient). */
export const ACCRETION_SEGMENTS = 18
/** Angle of the approaching (brightest) side of the disk, in radians. */
export const ACCRETION_HOT_ANGLE = -0.9

/**
 * Beaming weight of one disk angle.
 *
 * Relativistic beaming brightens the side of the disk moving towards the
 * viewer; a squared cosine is enough to read as "one side is hot" without any
 * physics.
 */
export function accretionBeaming(angle: number): number {
  const facing = 0.5 + 0.5 * Math.cos(angle - ACCRETION_HOT_ANGLE)
  return facing * facing
}

/**
 * Contrast of the beamed ink: `1` keeps the raw cosine, higher values push the
 * approach side towards a hot spot (design §3 asks for a stronger asymmetry).
 *
 * 星枢 0.0.7 visual QA (P2-2) still read the left/right gradient as flat at 1:1,
 * so the exponent moved 1.7 → 2.1 (+24 %). The weight stays in `[0, 1]` with the
 * hot side at its maximum, so the 0.0.6 peak/trough relation holds; what narrows
 * is the approach between the two, not the peak.
 */
export const ACCRETION_BEAMING_CONTRAST = 2.1

/**
 * Opacity of the receding side of the disk, as a share of the approaching side.
 *
 * The floor is what keeps the far half of the ring readable instead of fading to
 * nothing; the strengthened beaming only deepens the *contrast* between the two
 * sides. It dips 0.14 → 0.12 with the contrast increase (still > 0, so the ring
 * closes) rather than raising the peak, which stays at 1.
 */
export const ACCRETION_BEAMING_FLOOR = 0.12

/**
 * Beamed brightness of one disk angle, in `[0, 1]`.
 *
 * The raw {@link accretionBeaming} weight raised to the contrast exponent: still
 * monotone (the hot side is the maximum, the receding side the minimum), so the
 * 0.0.6 peak/trough relation holds, but with a much narrower bright arc.
 */
export function accretionBeamWeight(angle: number): number {
  return accretionBeaming(angle) ** ACCRETION_BEAMING_CONTRAST
}

/** Opacity multiplier of one disk angle: floor at the receding side, 1 at the hot one. */
export function accretionBeamAlpha(angle: number): number {
  return (
    ACCRETION_BEAMING_FLOOR +
    (1 - ACCRETION_BEAMING_FLOOR) * accretionBeamWeight(angle)
  )
}

/** A point on the projected accretion disk of a placement. */
export function diskPoint(
  angle: number,
  radiusRatioValue: number,
  hole: BlackHolePlacement
): DeepSpacePoint {
  const major = hole.radius * radiusRatioValue
  const minor = major * hole.squash
  const localX = Math.cos(angle) * major
  const localY = Math.sin(angle) * minor
  const cos = Math.cos(hole.tilt)
  const sin = Math.sin(hole.tilt)
  return {
    x: hole.x + localX * cos - localY * sin,
    y: hole.y + localX * sin + localY * cos,
  }
}

/** Lensing approximation: how far a star image moves and how it smears. */
export interface LensSample {
  /** Screen-space displacement of the image, in CSS pixels. */
  readonly dx: number
  readonly dy: number
  /** Tangential smear factor; `1` is a round dot. */
  readonly stretch: number
  /** Magnification of the image brightness. */
  readonly brightness: number
  /** `false` when the star is inside the shadow and must not be painted. */
  readonly visible: boolean
}

/** Lensing reaches this many horizon radii out. */
export const LENS_RANGE = 3.4
/** Radial push at the photon sphere, in horizon radii. */
export const LENS_STRENGTH = 0.2
/** Displacement ceiling, in horizon radii. */
const LENS_MAX_PUSH = 1.6
/** Everything inside this radius is swallowed by the shadow. */
const LENS_SHADOW_FACTOR = 1.06

const IDENTITY_LENS: LensSample = {
  dx: 0,
  dy: 0,
  stretch: 1,
  brightness: 1,
  visible: true,
}

/** Geometry the lens needs; a full placement satisfies it. */
export interface LensGeometry {
  x: number
  y: number
  radius: number
}

/**
 * Approximate gravitational lens of one star image.
 *
 * `u` is the normalized distance in `[0, 1)` of the lensing range. The push is
 * `(1 - u)² / (u + 0.1)`: it grows monotonically as the star approaches the
 * photon sphere (so the image always moves radially *outward*), and the
 * `u + 0.1` term keeps it finite on the horizon. Stars inside the shadow are
 * not visible at all.
 */
export function lensSample(
  starX: number,
  starY: number,
  hole: LensGeometry
): LensSample {
  if (!(hole.radius > 0)) return IDENTITY_LENS
  const offsetX = starX - hole.x
  const offsetY = starY - hole.y
  const distance = Math.hypot(offsetX, offsetY)
  const u = distance / (hole.radius * LENS_RANGE)
  if (!Number.isFinite(u) || u >= 1) return IDENTITY_LENS
  if (distance <= hole.radius * LENS_SHADOW_FACTOR) {
    return { ...IDENTITY_LENS, visible: false }
  }
  const falloff = (1 - u) ** 2
  const push = Math.min(
    hole.radius * LENS_MAX_PUSH,
    (LENS_STRENGTH * hole.radius * falloff) / (u + 0.1)
  )
  const inverse = 1 / distance
  return {
    dx: offsetX * inverse * push,
    dy: offsetY * inverse * push,
    stretch: 1 + 3.2 * falloff ** 1.5,
    brightness: 1 + 1.7 * falloff,
    visible: true,
  }
}

// ---------------------------------------------------------------------------
// Physical features of the shadow (design §3, PRD ac-8).
//
// 0.0.6 painted a filled circle with one hairline on its edge, which is why the
// hole read as a plain black disk (the user's "纯黑圆，单调乏味"). Everything
// below is expressed in horizon radii or in absolute ceilings so the look is a
// set of numbers the unit suite can assert instead of a screenshot.
// ---------------------------------------------------------------------------

/**
 * Photon ring radius, in horizon radii.
 *
 * The ring is the last stable photon orbit seen edge-on: it must sit *outside*
 * the horizon (a hairline on `0.993r` reads as the edge of the fill, not as its
 * own structure) but inside the shell glow.
 */
export const PHOTON_RING_RATIO = 1.035
/** Photon-ring stroke width, in horizon radii (PRD ac-8: below `0.03r`). */
export const PHOTON_RING_WIDTH_RATIO = 0.018
/**
 * Floor of the photon-ring stroke, in CSS pixels (a 22px hole still shows it).
 *
 * The first 0.0.7 cut used 0.8px, which at {@link BLACK_HOLE_MIN_RADIUS_PX} is
 * `0.036r` and therefore breaks the `0.03r` ceiling of PRD ac-8. 0.6px is the
 * largest floor that keeps `width ≤ 0.03r` from the 22px minimum horizon up
 * (`0.6 / 22 = 0.027`), and at the DPR ≤ 2 ceiling it still rasterises as 1.2
 * device pixels.
 */
export const PHOTON_RING_MIN_WIDTH_PX = 0.6
/** Peak opacity of the photon ring; the beaming term scales it per segment. */
export const PHOTON_RING_ALPHA = 0.62
/** Segments the photon ring is stroked with (its beamed brightness gradient). */
export const PHOTON_RING_SEGMENTS = 24

/** Stroke width of the photon ring for a horizon radius. */
export function photonRingWidth(radiusPx: number): number {
  return Math.max(
    PHOTON_RING_MIN_WIDTH_PX,
    Math.abs(radiusPx) * PHOTON_RING_WIDTH_RATIO
  )
}

/**
 * Beamed brightness of one photon-ring angle, in `[0.2, 1]`.
 *
 * A real ring is brightest where the disk moves towards the viewer, so the ring
 * is never a uniform stroke: the same asymmetry as the disk, with a floor so the
 * receding side still closes the circle.
 */
export function photonRingBrightness(angle: number): number {
  return 0.2 + 0.8 * accretionBeamWeight(angle)
}

/** Radius of the shell glow around the shadow, in horizon radii (ac-8: `1.16r`). */
export const SHELL_GLOW_RATIO = 1.16
/** Inner edge of the shell glow: just outside the photon ring. */
export const SHELL_GLOW_INNER_RATIO = 1.02
/** Outer falloff of the shell glow, in horizon radii. */
export const SHELL_GLOW_OUTER_RATIO = 1.5
/** Ceiling of the shell-glow opacity (PRD ac-8: α ≤ 0.12). */
export const SHELL_GLOW_ALPHA = 0.12

/** Inner edge of the horizon limb glow, in horizon radii (ac-8: `0.86r → 1.0r`). */
export const HORIZON_LIMB_INNER_RATIO = 0.86
/**
 * Ceiling of the limb-glow opacity (PRD ac-8: α ≤ 0.08).
 *
 * The limb is what gives the shadow volume: it is a rim of light on the inside of
 * the horizon edge, so the fill reads as a sphere lit from behind instead of as a
 * flat cut-out.
 */
export const HORIZON_LIMB_ALPHA = 0.08

/**
 * Distance from the horizon centre to the apex of the lensed secondary image,
 * in horizon radii (PRD ac-8 asks for 1.1–1.6r, above the horizon).
 */
export const SECONDARY_ARC_APEX_RATIO = 1.22
/** Angular width of the secondary image, in radians (design §3: 1.4rad). */
export const SECONDARY_ARC_SPAN_RADIANS = 1.4
/**
 * Peak opacity of the secondary image.
 *
 * 星枢 0.0.7 visual QA (P2-2) read the arc as one more fine streak next to the
 * pointer halo at 1:1, so the peak moved 0.34 → 0.47 (+38 %). It still sits under
 * the 0.5 ceiling that keeps it "a faint structure, not a second disk" and below
 * {@link PHOTON_RING_ALPHA}, so it cannot turn the shadow into a bright rim.
 */
export const SECONDARY_ARC_ALPHA = 0.47
/** The secondary image only shows above the shadow: the top of the ring. */
export const SECONDARY_ARC_CENTRE_ANGLE = -Math.PI / 2
/** Segments the secondary image is stroked with (it fades towards its ends). */
export const SECONDARY_ARC_SEGMENTS = 16
/** Stroke width of the secondary image, in horizon radii. */
export const SECONDARY_ARC_WIDTH_RATIO = 0.03
/**
 * Floor of the secondary-arc stroke, in CSS pixels.
 *
 * Raised with the peak so a small horizon still gets a continuous arc instead of
 * a dotted hairline; on a desktop horizon the 0.03r term is already well above
 * it, so this only changes the phone/small-tablet range.
 */
export const SECONDARY_ARC_MIN_WIDTH_PX = 1.05

/** Geometry of the lensed secondary image of the far side of the disk. */
export interface SecondaryArcGeometry {
  /** Distance from the horizon centre to the arc, in CSS pixels. */
  readonly apexDistance: number
  /** Angular width of the arc, in radians. */
  readonly spanRadians: number
  /** Peak opacity of the arc. */
  readonly alpha: number
  /** Centre angle of the arc (the top of the shadow), in radians. */
  readonly centreAngle: number
}

/**
 * Where the lensed secondary image sits.
 *
 * The far side of the disk is lifted by the lens above the shadow, which is the
 * single feature that makes a drawing read as a black hole rather than as a
 * glowing disk with a hole in it. It is drawn on top of the horizon (after
 * {@link HORIZON_LIMB_ALPHA}'s rim) and only over the top half: the lower half of
 * that image is hidden behind the near side of the disk.
 */
export function secondaryArcGeometry(hole: LensGeometry): SecondaryArcGeometry {
  return {
    apexDistance: Math.max(0, hole.radius) * SECONDARY_ARC_APEX_RATIO,
    spanRadians: SECONDARY_ARC_SPAN_RADIANS,
    alpha: SECONDARY_ARC_ALPHA,
    centreAngle: SECONDARY_ARC_CENTRE_ANGLE,
  }
}

/** Map a client-space point onto the box, as an offset from its centre. */
export function normalizePointer(
  clientX: number,
  clientY: number,
  box: { left: number; top: number; width: number; height: number }
): DeepSpacePoint {
  const width = Math.max(1, box.width)
  const height = Math.max(1, box.height)
  return {
    x: clampNumber(((clientX - box.left) / width) * 2 - 1, -1, 1),
    y: clampNumber(((clientY - box.top) / height) * 2 - 1, -1, 1),
  }
}

/**
 * Exponential smoothing towards the pointer target.
 *
 * Frame-rate independent (the blend factor derives from the elapsed time), so
 * the follow feels the same at 24, 30 or 60 fps.
 */
export function easePointer(
  current: DeepSpacePoint,
  target: DeepSpacePoint,
  deltaMs: number,
  timeConstantMs: number = POINTER_TIME_CONSTANT_MS
): DeepSpacePoint {
  const blend =
    1 - Math.exp(-Math.max(0, deltaMs) / Math.max(1, timeConstantMs))
  return {
    x: current.x + (target.x - current.x) * blend,
    y: current.y + (target.y - current.y) * blend,
  }
}

/**
 * Attraction of one star towards the pointer.
 *
 * Stars inside `radiusPx` are pulled slightly towards the cursor with a
 * quadratic falloff; anything further away is untouched, so the pull never
 * turns the field into a vortex.
 */
export function starAttraction(
  starX: number,
  starY: number,
  pointer: DeepSpacePoint | null | undefined,
  radiusPx: number = POINTER_ATTRACT_RADIUS_PX,
  strengthPx: number = POINTER_ATTRACT_STRENGTH_PX
): DeepSpacePoint {
  if (!pointer || radiusPx <= 0) return { x: 0, y: 0 }
  const offsetX = starX - pointer.x
  const offsetY = starY - pointer.y
  const distance = Math.hypot(offsetX, offsetY)
  if (distance <= 0.001 || distance >= radiusPx) return { x: 0, y: 0 }
  const falloff = 1 - distance / radiusPx
  const pull = strengthPx * falloff * falloff
  const inverse = 1 / distance
  return { x: -offsetX * inverse * pull, y: -offsetY * inverse * pull }
}
