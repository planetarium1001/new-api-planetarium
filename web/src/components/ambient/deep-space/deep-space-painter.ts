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
 * Canvas2D painter of the deep-space scene.
 *
 * One canvas, one `paint()` call per frame, no `save()`/`restore()` and no state
 * left behind: every primitive sets the transform, the ink (`fillStyle` /
 * `strokeStyle`) and the alpha it needs, so a missing stub method can never leak
 * into the next frame. That also keeps the painter testable with the project's
 * minimal 2d-context doubles, which are the same surface a browser exposes.
 *
 * Layer order of a frame (design §3, 星枢 0.0.7):
 * ```
 * nebula wash (cached)  →  star field  →  disc wash (cached radial gradient)
 *   →  far half of the accretion disk  →  shell glow + event horizon + limb
 *   →  photon ring  →  lensed secondary image  →  near half of the disk
 *   →  pointer halo
 * ```
 * The split around the shadow is what makes the disk read as *wrapping* the hole
 * instead of floating next to it; the secondary image painted over the top of the
 * shadow is what makes the result read as a black hole instead of as a dark disk.
 *
 * Cost control: the nebula wash and the disc wash never repaint per frame — both
 * are rendered into offscreen canvases (nebula on resize/palette, disc wash on
 * radius/palette) and blitted with a single `drawImage` each. That is also why the
 * disc wash can be stretched into the tilted disc coordinates without rebuilding a
 * gradient every frame. Colours are resolved once per palette refresh into opaque
 * `rgb(…)` strings, and per-star opacity goes through `globalAlpha`, so the hot
 * loop allocates nothing.
 */
import {
  ACCRETION_RINGS,
  ACCRETION_SEGMENTS,
  DEEP_SPACE_DPR_MAX,
  HORIZON_LIMB_ALPHA,
  HORIZON_LIMB_INNER_RATIO,
  PHOTON_RING_ALPHA,
  PHOTON_RING_RATIO,
  PHOTON_RING_SEGMENTS,
  SECONDARY_ARC_MIN_WIDTH_PX,
  SECONDARY_ARC_SEGMENTS,
  SECONDARY_ARC_WIDTH_RATIO,
  SHELL_GLOW_ALPHA,
  SHELL_GLOW_INNER_RATIO,
  SHELL_GLOW_OUTER_RATIO,
  SHELL_GLOW_RATIO,
  TAU,
  accretionBeamAlpha,
  clamp01,
  clampNumber,
  createSeededRandom,
  deepSpaceTuning,
  diskPoint,
  lensSample,
  photonRingBrightness,
  photonRingWidth,
  placeBlackHole,
  secondaryArcGeometry,
  seedStars,
  starAlphaAt,
  starAttraction,
  starCountFor,
  starScreenPosition,
  type BlackHolePlacement,
  type DeepSpaceIntensity,
  type DeepSpacePlacement,
  type DeepSpacePoint,
  type DeepSpaceTier,
  type LensSample,
  type StarSeed,
} from './deep-space-field'
import { rgbaFromRgb, type DeepSpacePalette } from './deep-space-palette'

/** Scene clock of the resting frame (reduced motion, hidden tab, contrast). */
export const RESTING_TIME_MS = 12000
/** A smear wider than this is painted as an arc instead of a dot. */
const SMEAR_THRESHOLD = 1.45
/** Length of the four-ray diffraction flare, in star radii. */
const FLARE_LENGTH = 3.6
/**
 * Outer radius of the disc wash, in horizon radii.
 *
 * Past the outermost stroked band (2.78r), so the wash is a soft envelope around
 * the whole disc instead of a hard edge the bands would have to cover.
 */
export const DISK_WASH_RATIO = 2.9
/**
 * Base opacity of the wash at its inner edge (design §3: ≈0.55).
 *
 * This is the value baked into the cached bitmap; the painter multiplies it by the
 * rendition's `decoration × alpha` at blit time (see {@link DeepSpacePainter}'s
 * `paintDiskWash`), so the softened console rendition inks the wash like every
 * other decorative layer instead of at the raw full-rendition opacity.
 */
export const DISK_WASH_ALPHA = 0.55

/** One colour stop of the disc wash. */
export interface DiskWashStop {
  /** Position along the wash radius, `0` at the centre and `1` at the edge. */
  readonly offset: number
  /** Palette slot: 0 = `--pl-ink-1`, 1 = `--pl-ink-2`, 2 = `--pl-ink-3`. */
  readonly tint: 0 | 1 | 2
  /** Opacity at this stop. */
  readonly alpha: number
}

/**
 * Radial stops of the disc wash, inner → outer.
 *
 * The three inks are the same `--pl-ink-1/2/3` triplet the stroked bands use, so
 * the wash is a wide soft version of the rings instead of a foreign gradient; it
 * is what gives the disc a body the hairlines alone cannot (PRD ac-8).
 */
export const DISK_WASH_STOPS: readonly DiskWashStop[] = [
  { offset: 0, tint: 0, alpha: DISK_WASH_ALPHA },
  { offset: 0.38, tint: 1, alpha: 0.3 },
  { offset: 0.7, tint: 2, alpha: 0.12 },
  { offset: 1, tint: 2, alpha: 0 },
]

/** Ink slots the painter resolves from the palette once per refresh. */
type ColorSlot = 'star' | 'alt' | 'primary' | 'cool' | 'warm' | 'void'

/** Palette slot of one wash stop. */
type WashSlot = 'primary' | 'cool' | 'warm'

/** Palette entries a nebula blob may take. */
type NebulaSlot = 'primary' | 'cool' | 'warm'

/** Nebula blobs form the faint tilted band across the box. */
interface NebulaBlob {
  readonly x: number
  readonly y: number
  /** Radius as a fraction of the longer side of the box. */
  readonly radius: number
  readonly alpha: number
  readonly slot: NebulaSlot
}

const NEBULA_BLOBS: readonly NebulaBlob[] = [
  { x: 0.12, y: 0.74, radius: 0.54, alpha: 0.1, slot: 'warm' },
  { x: 0.34, y: 0.58, radius: 0.62, alpha: 0.115, slot: 'cool' },
  { x: 0.58, y: 0.42, radius: 0.58, alpha: 0.1, slot: 'warm' },
  { x: 0.84, y: 0.24, radius: 0.46, alpha: 0.075, slot: 'primary' },
]

/** Build the six opaque ink strings of a palette. */
export function inksForPalette(
  palette: DeepSpacePalette
): Record<ColorSlot, string> {
  return {
    star: `rgb(${palette.star})`,
    alt: `rgb(${palette.starAlt})`,
    primary: `rgb(${palette.primary})`,
    cool: `rgb(${palette.cool})`,
    warm: `rgb(${palette.warm})`,
    void: `rgb(${palette.void})`,
  }
}

/** Options of a painter instance. */
export interface DeepSpacePainterOptions {
  canvas: HTMLCanvasElement
  intensity: DeepSpaceIntensity
  /** Palette source; read on init and on every `refreshPalette()`. */
  palette: () => DeepSpacePalette
  /** Deterministic seed of the star field; defaults to the design seed. */
  seed?: number
  /** Device tier: the compact one gets the phone particle budget. */
  tier?: DeepSpaceTier
  /**
   * Filling a column instead of the viewport. No shipped caller passes it since
   * 0.0.7: the auth page mounts a page-level scene, so `scoped` only remains for
   * a custom column-scoped scene.
   */
  scoped?: boolean
  /** Which layout the scene dresses; defaults to the hero placement. */
  placement?: DeepSpacePlacement
  /**
   * High-contrast visitors keep a static star field and nothing else: no
   * nebula, no accretion disk, no shadow (design §3).
   */
  plain?: boolean
}

/** Default seed of the star field (any stable number works). */
export const DEEP_SPACE_SEED = 0x5eed1a5

/**
 * The scene renderer.
 *
 * Owns the canvas backing store, the seeded star field and the two cached layers
 * (nebula and disc wash). It has no clock and no listeners: the loop in
 * `deep-space-loop.ts` decides when to paint and hands in the (already
 * speed-scaled) scene clock.
 */
export class DeepSpacePainter {
  private readonly canvas: HTMLCanvasElement
  private readonly context: CanvasRenderingContext2D | null
  private readonly paletteSource: () => DeepSpacePalette
  private readonly seed: number
  private palette: DeepSpacePalette
  private inks: Record<ColorSlot, string>
  private intensity: DeepSpaceIntensity
  private tier: DeepSpaceTier
  private readonly scoped: boolean
  private readonly placement: DeepSpacePlacement
  private plain: boolean
  private width = 1
  private height = 1
  private dpr = 1
  private stars: StarSeed[] = []
  private nebulaCanvas: HTMLCanvasElement | null = null
  private washCanvas: HTMLCanvasElement | null = null
  private washSize = 0
  private washRevision = -1
  private paletteRevision = 0
  private washBuildCount = 0
  private destroyed = false

  constructor(options: DeepSpacePainterOptions) {
    this.canvas = options.canvas
    this.context = options.canvas.getContext('2d')
    this.paletteSource = options.palette
    this.seed = options.seed ?? DEEP_SPACE_SEED
    this.intensity = options.intensity
    this.tier = options.tier ?? 'wide'
    this.scoped = options.scoped === true
    this.placement = options.placement ?? 'hero'
    this.plain = options.plain === true
    this.palette = options.palette()
    this.inks = inksForPalette(this.palette)
  }

  /** `false` when the browser (or jsdom) refused a 2d context. */
  get ready(): boolean {
    return this.context !== null && !this.destroyed
  }

  /** Current particle count; the budget suite reads it. */
  get particleCount(): number {
    return this.stars.length
  }

  /** How often the disc wash had to be re-rendered (diagnostics). */
  get washBuilds(): number {
    return this.washBuildCount
  }

  /** Current backing-store size in device pixels. */
  get backingStore(): DeepSpacePoint {
    return { x: this.canvas.width, y: this.canvas.height }
  }

  /** Resize the backing store (DPR-capped) and re-roll the field. */
  resize(width: number, height: number, dpr: number): void {
    if (this.destroyed) return
    this.width = Math.max(1, Math.round(width))
    this.height = Math.max(1, Math.round(height))
    this.dpr = clampNumber(dpr || 1, 1, DEEP_SPACE_DPR_MAX)
    this.canvas.width = Math.max(1, Math.round(this.width * this.dpr))
    this.canvas.height = Math.max(1, Math.round(this.height * this.dpr))
    // The wash is a bitmap of the horizon radius: a resize can invalidate it even
    // when the rounded radius happens to match.
    this.washCanvas = null
    this.seedField()
    this.rebuildNebula()
  }

  /** Re-read the palette (flavor change) and repaint the cached wash. */
  refreshPalette(): void {
    if (this.destroyed) return
    this.palette = this.paletteSource()
    this.inks = inksForPalette(this.palette)
    this.paletteRevision += 1
    this.rebuildNebula()
  }

  /** Switch rendition; the particle budget follows. */
  setIntensity(intensity: DeepSpaceIntensity): void {
    if (this.destroyed || this.intensity === intensity) return
    this.intensity = intensity
    this.seedField()
  }

  /** Switch the device tier (phone particle budget). */
  setTier(tier: DeepSpaceTier): void {
    if (this.destroyed || this.tier === tier) return
    this.tier = tier
    this.seedField()
  }

  /** Drop the decoration (high contrast) or bring it back. */
  setPlain(plain: boolean): void {
    this.plain = plain
  }

  /** Paint one frame. `pointer` is the normalized offset from the box centre. */
  paint(timeMs: number, pointer: DeepSpacePoint | null): void {
    const ctx = this.context
    if (!ctx || this.destroyed) return
    const tuning = deepSpaceTuning(this.intensity)
    const sceneTime = timeMs * tuning.speed
    const normalizedPointer = tuning.interactive ? pointer : null

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.globalAlpha = 1

    const hole = placeBlackHole({
      width: this.width,
      height: this.height,
      intensity: this.intensity,
      scoped: this.scoped,
      placement: this.placement,
      pointer: normalizedPointer,
    })
    const pointerPixels = this.pointerPixels(normalizedPointer)

    if (!this.plain) this.paintNebula(ctx)
    this.paintStars(ctx, sceneTime, normalizedPointer, pointerPixels, hole)
    if (!this.plain && hole.visible) {
      this.paintDiskWash(ctx, hole)
      this.paintDisk(ctx, hole, 'back')
      this.paintShadow(ctx, hole)
      this.paintSecondaryArc(ctx, hole)
      this.paintDisk(ctx, hole, 'front')
    }
    if (!this.plain && pointerPixels) {
      this.paintPointerHalo(ctx, pointerPixels, hole)
    }
    ctx.globalAlpha = 1
  }

  /** Release the cached layers; the canvas element stays owned by React. */
  destroy(): void {
    this.destroyed = true
    this.nebulaCanvas = null
    this.washCanvas = null
    this.stars = []
  }

  // ---------- field ----------

  private seedField(): void {
    const count = starCountFor({
      intensity: this.intensity,
      width: this.width,
      height: this.height,
      // The phone budget is the compact tier, exactly as before the tier table.
      mobile: this.tier === 'compact',
    })
    this.stars = seedStars(count, createSeededRandom(this.seed))
  }

  /** Pointer sample in CSS pixels, or `null` when interaction is off. */
  private pointerPixels(pointer: DeepSpacePoint | null): DeepSpacePoint | null {
    if (!pointer) return null
    return {
      x: ((pointer.x + 1) / 2) * this.width,
      y: ((pointer.y + 1) / 2) * this.height,
    }
  }

  // ---------- layers ----------

  private paintNebula(ctx: CanvasRenderingContext2D): void {
    const cache = this.nebulaCanvas
    if (cache) {
      ctx.globalAlpha = 1
      ctx.drawImage(cache, 0, 0, this.width, this.height)
      return
    }
    this.paintNebulaLayer(ctx)
  }

  /** Paint the faint tilted band of gas; used for the cache and the fallback. */
  private paintNebulaLayer(ctx: CanvasRenderingContext2D): void {
    const tuning = deepSpaceTuning(this.intensity)
    const scale = this.tier === 'compact' ? 0.78 : 1
    const longer = Math.max(this.width, this.height)
    for (const blob of NEBULA_BLOBS) {
      const alpha = blob.alpha * tuning.decoration * scale
      if (alpha <= 0.004) continue
      const centerX = blob.x * this.width
      const centerY = blob.y * this.height
      const radius = blob.radius * longer
      const ink = this.palette[blob.slot]
      const gradient = ctx.createRadialGradient(
        centerX,
        centerY,
        0,
        centerX,
        centerY,
        radius
      )
      gradient.addColorStop(0, rgbaFromRgb(ink, alpha))
      gradient.addColorStop(0.46, rgbaFromRgb(ink, alpha * 0.42))
      gradient.addColorStop(1, rgbaFromRgb(ink, 0))
      ctx.globalAlpha = 1
      ctx.fillStyle = gradient
      ctx.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2)
    }
  }

  /** Render the nebula into its offscreen layer (once per resize/palette). */
  private rebuildNebula(): void {
    this.nebulaCanvas = null
    if (typeof document === 'undefined') return
    const cache = document.createElement('canvas')
    cache.width = Math.max(1, Math.round(this.width * this.dpr))
    cache.height = Math.max(1, Math.round(this.height * this.dpr))
    const ctx = cache.getContext('2d')
    if (!ctx) return
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.paintNebulaLayer(ctx)
    this.nebulaCanvas = cache
  }

  private paintStars(
    ctx: CanvasRenderingContext2D,
    sceneTime: number,
    parallax: DeepSpacePoint | null,
    pointerPixels: DeepSpacePoint | null,
    hole: BlackHolePlacement
  ): void {
    const tuning = deepSpaceTuning(this.intensity)
    const viewport = { width: this.width, height: this.height }
    for (const star of this.stars) {
      const base = starScreenPosition(star, viewport, {
        timeMs: sceneTime,
        pointer: parallax,
      })
      const lens = lensSample(base.x, base.y, hole)
      if (!lens.visible) continue
      let x = base.x + lens.dx
      let y = base.y + lens.dy
      if (pointerPixels) {
        const pull = starAttraction(x, y, pointerPixels)
        x += pull.x
        y += pull.y
      }
      const alpha = clamp01(
        starAlphaAt(star, sceneTime) * tuning.alpha * lens.brightness
      )
      if (alpha <= 0.012) continue
      if (lens.stretch > SMEAR_THRESHOLD && hole.radius > 0) {
        this.paintSmear(ctx, star, lens, x, y, hole, alpha)
        continue
      }
      ctx.fillStyle = this.inks[star.tint === 'alt' ? 'alt' : 'star']
      ctx.globalAlpha = alpha
      const size = star.size * (1 + (lens.brightness - 1) * 0.28)
      ctx.fillRect(x - size / 2, y - size / 2, size, size)
      if (star.flare && alpha > 0.34) this.paintFlare(ctx, x, y, size, alpha)
    }
  }

  /** A lensed star near the photon sphere: an arc instead of a dot. */
  private paintSmear(
    ctx: CanvasRenderingContext2D,
    star: StarSeed,
    lens: LensSample,
    x: number,
    y: number,
    hole: BlackHolePlacement,
    alpha: number
  ): void {
    const offsetX = x - hole.x
    const offsetY = y - hole.y
    const radius = Math.hypot(offsetX, offsetY)
    if (!(radius > hole.radius)) return
    const angle = Math.atan2(offsetY, offsetX)
    const span = clampNumber((lens.stretch - 1) * 0.17, 0.02, 0.5)
    ctx.strokeStyle = this.inks[star.tint === 'alt' ? 'alt' : 'star']
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(0.6, star.size * 0.9)
    ctx.globalAlpha = alpha * 0.92
    ctx.beginPath()
    ctx.arc(hole.x, hole.y, radius, angle - span, angle + span)
    ctx.stroke()
  }

  /** Four-ray diffraction spike of the brightest near-layer stars. */
  private paintFlare(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    alpha: number
  ): void {
    const length = size * FLARE_LENGTH
    ctx.strokeStyle = this.inks.star
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(0.4, size * 0.24)
    ctx.globalAlpha = alpha * 0.42
    ctx.beginPath()
    ctx.moveTo(x - length, y)
    ctx.lineTo(x + length, y)
    ctx.moveTo(x, y - length)
    ctx.lineTo(x, y + length)
    ctx.stroke()
  }

  // ---------- black hole ----------

  /**
   * Blit the cached disc wash into the tilted, squashed disc coordinates.
   *
   * The gradient is rendered once in a unit disc (see {@link discWash}) and
   * stretched here with the placement's `tilt`/`squash`, which is both the correct
   * projection and the reason no gradient is built per frame. The transform is
   * restored immediately: the painter never nests its transforms.
   *
   * The cached bitmap carries only the base stop alphas, so the rendition tuning
   * is applied here through `globalAlpha` — the same `decoration × alpha` the
   * stroked bands, the secondary image and the nebula multiply themselves by. It
   * used to blit at alpha 1, which left the softened console rendition (0.55 raw)
   * brighter than its own brightest band (0.218) despite being the dimmer scene.
   * Multiplying at blit time also keeps the cached layer honest: a rendition switch
   * re-inks the same bitmap instead of needing it rebuilt.
   */
  private paintDiskWash(
    ctx: CanvasRenderingContext2D,
    hole: BlackHolePlacement
  ): void {
    const outer = hole.radius * DISK_WASH_RATIO
    if (!(outer > 0)) return
    const cache = this.discWash(hole.radius)
    if (!cache) return
    const tuning = deepSpaceTuning(this.intensity)
    const wash = clamp01(tuning.decoration) * clamp01(tuning.alpha)
    if (!(wash > 0)) return
    const dpr = this.dpr
    const cos = Math.cos(hole.tilt)
    const sin = Math.sin(hole.tilt)
    ctx.globalAlpha = wash
    ctx.setTransform(
      cos * dpr,
      sin * dpr,
      -sin * hole.squash * dpr,
      cos * hole.squash * dpr,
      hole.x * dpr,
      hole.y * dpr
    )
    ctx.drawImage(cache, -outer, -outer, outer * 2, outer * 2)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  /**
   * Render (or reuse) the disc wash of a horizon radius.
   *
   * Cached by radius **and** palette revision: the disc keeps turning and the hole
   * follows the pointer, but neither changes the radius or the inks, so the layer
   * is built once per resize / flavor change instead of once per frame.
   */
  private discWash(radius: number): HTMLCanvasElement | null {
    const size = Math.max(1, Math.round(radius * DISK_WASH_RATIO))
    if (
      this.washCanvas &&
      this.washSize === size &&
      this.washRevision === this.paletteRevision
    ) {
      return this.washCanvas
    }
    this.washCanvas = null
    if (typeof document === 'undefined') return null
    const pixels = Math.max(1, Math.round(size * this.dpr))
    const cache = document.createElement('canvas')
    cache.width = pixels * 2
    cache.height = pixels * 2
    const wash = cache.getContext('2d')
    if (!wash) return null
    // Draw in a unit disc: `[-1, 1]²` maps onto the whole bitmap, so the blit only
    // has to scale it to the disc radius and squash it.
    wash.setTransform(pixels, 0, 0, pixels, pixels, pixels)
    const gradient = wash.createRadialGradient(0, 0, 0, 0, 0, 1)
    for (const stop of DISK_WASH_STOPS) {
      gradient.addColorStop(
        stop.offset,
        rgbaFromRgb(this.palette[this.washSlot(stop.tint)], stop.alpha)
      )
    }
    wash.fillStyle = gradient
    wash.fillRect(-1, -1, 2, 2)
    this.washCanvas = cache
    this.washSize = size
    this.washRevision = this.paletteRevision
    this.washBuildCount += 1
    return cache
  }

  /** Palette slot of one wash stop. */
  private washSlot(tint: 0 | 1 | 2): WashSlot {
    if (tint === 0) return 'primary'
    if (tint === 1) return 'cool'
    return 'warm'
  }

  /**
   * Stroke one half of the tilted accretion disk.
   *
   * Each band is split into segments so the beaming term can brighten one side
   * of the ring; `side` decides whether the far half (painted before the
   * shadow) or the near half (painted after it) is drawn.
   */
  private paintDisk(
    ctx: CanvasRenderingContext2D,
    hole: BlackHolePlacement,
    side: 'back' | 'front'
  ): void {
    const tuning = deepSpaceTuning(this.intensity)
    ctx.lineCap = 'round'
    for (const ring of ACCRETION_RINGS) {
      ctx.strokeStyle = this.inks[this.ringSlot(ring.tint)]
      ctx.lineWidth = Math.max(0.8, ring.width * hole.radius)
      for (let index = 0; index < ACCRETION_SEGMENTS; index += 1) {
        const start = (index / ACCRETION_SEGMENTS) * TAU
        const end = ((index + 1.3) / ACCRETION_SEGMENTS) * TAU
        const middle = (start + end) / 2
        const isFront = Math.sin(middle) > 0
        if ((side === 'front') !== isFront) continue
        const alpha =
          ring.alpha *
          tuning.decoration *
          tuning.alpha *
          accretionBeamAlpha(middle)
        if (alpha <= 0.012) continue
        const from = diskPoint(start, ring.ratio, hole)
        const to = diskPoint(end, ring.ratio, hole)
        ctx.globalAlpha = clamp01(alpha)
        ctx.beginPath()
        ctx.moveTo(from.x, from.y)
        ctx.lineTo(to.x, to.y)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }

  /** Palette slot of an accretion band. */
  private ringSlot(tint: 0 | 1 | 2): ColorSlot {
    if (tint === 0) return 'star'
    if (tint === 1) return 'primary'
    return 'cool'
  }

  /**
   * The shadow itself: shell glow, horizon fill, limb rim and photon ring.
   *
   * 0.0.6 filled one flat circle and stroked one hairline on its edge, which is
   * why the hole read as a plain black disk. The four layers below are what turn
   * it into a hole with volume (PRD ac-8), and every one of them is bounded by a
   * constant the unit suite asserts.
   */
  private paintShadow(
    ctx: CanvasRenderingContext2D,
    hole: BlackHolePlacement
  ): void {
    const tuning = deepSpaceTuning(this.intensity)
    const decoration = clamp01(tuning.decoration) * clamp01(tuning.alpha)
    this.paintShellGlow(ctx, hole, decoration)

    // The horizon ink is the palette's `void` — the background darkened, never a
    // hard-coded black — so the shadow still reads as a hole on cream paper.
    ctx.globalAlpha = 1
    ctx.fillStyle = this.inks.void
    ctx.beginPath()
    ctx.arc(hole.x, hole.y, hole.radius, 0, TAU)
    ctx.fill()

    this.paintLimb(ctx, hole, decoration)
    this.paintPhotonRing(ctx, hole, decoration)
    ctx.globalAlpha = 1
  }

  /** Soft light of the surrounding disc around the shadow (α ≤ 0.12). */
  private paintShellGlow(
    ctx: CanvasRenderingContext2D,
    hole: BlackHolePlacement,
    decoration: number
  ): void {
    const inner = hole.radius * SHELL_GLOW_INNER_RATIO
    const outer = hole.radius * SHELL_GLOW_OUTER_RATIO
    const peak = SHELL_GLOW_ALPHA * decoration
    if (!(outer > inner) || !(peak > 0)) return
    // The peak sits at `SHELL_GLOW_RATIO`, i.e. just outside the photon ring.
    const peakOffset = clamp01(
      (hole.radius * SHELL_GLOW_RATIO - inner) / (outer - inner)
    )
    const glow = ctx.createRadialGradient(
      hole.x,
      hole.y,
      inner,
      hole.x,
      hole.y,
      outer
    )
    glow.addColorStop(0, rgbaFromRgb(this.palette.primary, 0))
    glow.addColorStop(peakOffset, rgbaFromRgb(this.palette.star, peak))
    glow.addColorStop(1, rgbaFromRgb(this.palette.primary, 0))
    ctx.globalAlpha = 1
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(hole.x, hole.y, outer, 0, TAU)
    ctx.fill()
  }

  /**
   * Rim light inside the horizon edge (α ≤ 0.08).
   *
   * The only light the horizon itself emits: a gradient from `0.86r` to `1.0r`,
   * which is what makes the flat fill read as a sphere lit from behind instead of
   * as a cut-out.
   */
  private paintLimb(
    ctx: CanvasRenderingContext2D,
    hole: BlackHolePlacement,
    decoration: number
  ): void {
    const rim = HORIZON_LIMB_ALPHA * decoration
    if (!(hole.radius > 0) || !(rim > 0)) return
    const limb = ctx.createRadialGradient(
      hole.x,
      hole.y,
      hole.radius * HORIZON_LIMB_INNER_RATIO,
      hole.x,
      hole.y,
      hole.radius
    )
    limb.addColorStop(0, rgbaFromRgb(this.palette.star, 0))
    limb.addColorStop(0.55, rgbaFromRgb(this.palette.primary, rim * 0.45))
    limb.addColorStop(1, rgbaFromRgb(this.palette.star, rim))
    ctx.globalAlpha = 1
    ctx.fillStyle = limb
    ctx.beginPath()
    ctx.arc(hole.x, hole.y, hole.radius, 0, TAU)
    ctx.fill()
  }

  /**
   * The photon ring at `1.035r`, beamed so it is not a uniform hairline.
   *
   * Its width is `max(0.6px, 0.018r)` — `≤ 0.03r` from the 22px minimum horizon up,
   * which is the ceiling PRD ac-8 asks for — and its brightness follows the disc's
   * asymmetry: the side of the ring where the disc approaches the viewer is the
   * bright one.
   */
  private paintPhotonRing(
    ctx: CanvasRenderingContext2D,
    hole: BlackHolePlacement,
    decoration: number
  ): void {
    const radius = hole.radius * PHOTON_RING_RATIO
    if (!(radius > 0)) return
    ctx.strokeStyle = this.inks.star
    ctx.lineWidth = photonRingWidth(hole.radius)
    ctx.lineCap = 'round'
    for (let index = 0; index < PHOTON_RING_SEGMENTS; index += 1) {
      const start = (index / PHOTON_RING_SEGMENTS) * TAU
      const end = ((index + 1.3) / PHOTON_RING_SEGMENTS) * TAU
      const alpha =
        PHOTON_RING_ALPHA * decoration * photonRingBrightness((start + end) / 2)
      if (alpha <= 0.012) continue
      ctx.globalAlpha = clamp01(alpha)
      ctx.beginPath()
      ctx.arc(hole.x, hole.y, radius, start, end)
      ctx.stroke()
    }
  }

  /**
   * The far side of the disc, lifted above the shadow by the lens (design §3).
   *
   * Drawn after the horizon so it sits in front of the void, and only across the
   * top: the lower half of that secondary image is hidden behind the near side of
   * the disc. It fades towards both ends, brightest at its apex.
   */
  private paintSecondaryArc(
    ctx: CanvasRenderingContext2D,
    hole: BlackHolePlacement
  ): void {
    const tuning = deepSpaceTuning(this.intensity)
    const arc = secondaryArcGeometry(hole)
    const half = arc.spanRadians / 2
    const peak = arc.alpha * clamp01(tuning.decoration) * clamp01(tuning.alpha)
    if (!(arc.apexDistance > 0) || !(half > 0) || !(peak > 0)) return
    ctx.strokeStyle = this.inks.primary
    ctx.lineWidth = Math.max(
      SECONDARY_ARC_MIN_WIDTH_PX,
      hole.radius * SECONDARY_ARC_WIDTH_RATIO
    )
    ctx.lineCap = 'round'
    for (let index = 0; index < SECONDARY_ARC_SEGMENTS; index += 1) {
      const from = -half + (arc.spanRadians * index) / SECONDARY_ARC_SEGMENTS
      const to =
        -half + (arc.spanRadians * (index + 1.2)) / SECONDARY_ARC_SEGMENTS
      const fade = 1 - Math.abs((from + to) / 2) / half
      const alpha = peak * (0.18 + 0.82 * clamp01(fade) ** 1.4)
      if (alpha <= 0.012) continue
      ctx.globalAlpha = clamp01(alpha)
      ctx.beginPath()
      ctx.arc(
        hole.x,
        hole.y,
        arc.apexDistance,
        arc.centreAngle + from,
        arc.centreAngle + to
      )
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  /** Soft light around the cursor; only the interactive (full) rendition. */
  private paintPointerHalo(
    ctx: CanvasRenderingContext2D,
    pointer: DeepSpacePoint,
    hole: BlackHolePlacement
  ): void {
    const tuning = deepSpaceTuning(this.intensity)
    const radius = Math.max(96, hole.radius * 1.8)
    const gradient = ctx.createRadialGradient(
      pointer.x,
      pointer.y,
      0,
      pointer.x,
      pointer.y,
      radius
    )
    gradient.addColorStop(
      0,
      rgbaFromRgb(this.palette.star, 0.085 * tuning.alpha)
    )
    gradient.addColorStop(1, rgbaFromRgb(this.palette.star, 0))
    ctx.globalAlpha = 1
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(pointer.x, pointer.y, radius, 0, TAU)
    ctx.fill()
  }
}
