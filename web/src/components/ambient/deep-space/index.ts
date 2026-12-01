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
 * Public surface of the deep-space scene.
 *
 * Layouts and pages render `<DeepSpaceScene>`; the geometry, the physics ceilings,
 * the budget and cadence constants are exported so the performance and physics
 * suites (and the delivery report) can quote the same numbers the engine runs with
 * instead of duplicating them.
 */
export {
  ACCRETION_BEAMING_CONTRAST,
  ACCRETION_BEAMING_FLOOR,
  ACCRETION_HOT_ANGLE,
  ACCRETION_RINGS,
  ACCRETION_SEGMENTS,
  BLACK_HOLE_MAX_RADIUS_PX,
  BLACK_HOLE_MIN_BOX_PX,
  BLACK_HOLE_MIN_BOX_PX_FULL,
  BLACK_HOLE_MIN_RADIUS_PX,
  DEEP_SPACE_BRAND_BREAKPOINT,
  DEEP_SPACE_BRAND_SINGLE_COLUMN,
  DEEP_SPACE_BRAND_TRANSITION_SPAN_PX,
  DEEP_SPACE_BRAND_TWO_COLUMN,
  DEEP_SPACE_DPR_MAX,
  DEEP_SPACE_SCOPED_ANCHOR,
  DEEP_SPACE_SCOPED_RADIUS_RATIO,
  DEEP_SPACE_SOFT_ANCHOR,
  DEEP_SPACE_TIERS,
  DEEP_SPACE_TIER_BREAKPOINTS,
  DEEP_SPACE_TIER_TRANSITION_SPAN_PX,
  DEEP_SPACE_TUNING,
  HORIZON_LIMB_ALPHA,
  HORIZON_LIMB_INNER_RATIO,
  LENS_RANGE,
  LENS_STRENGTH,
  MOBILE_DENSITY,
  MOBILE_STAR_BUDGET_MAX,
  PHOTON_RING_ALPHA,
  PHOTON_RING_MIN_WIDTH_PX,
  PHOTON_RING_RATIO,
  PHOTON_RING_SEGMENTS,
  PHOTON_RING_WIDTH_RATIO,
  POINTER_ATTRACT_RADIUS_PX,
  POINTER_ATTRACT_STRENGTH_PX,
  SECONDARY_ARC_ALPHA,
  SECONDARY_ARC_APEX_RATIO,
  SECONDARY_ARC_CENTRE_ANGLE,
  SECONDARY_ARC_MIN_WIDTH_PX,
  SECONDARY_ARC_SEGMENTS,
  SECONDARY_ARC_SPAN_RADIANS,
  SECONDARY_ARC_WIDTH_RATIO,
  SHELL_GLOW_ALPHA,
  SHELL_GLOW_INNER_RATIO,
  SHELL_GLOW_OUTER_RATIO,
  SHELL_GLOW_RATIO,
  SOFT_STAR_BUDGET_MAX,
  STAR_BUDGET_MAX,
  STAR_COUNT_MIN,
  STAR_LAYERS,
  accretionBeamAlpha,
  accretionBeamWeight,
  accretionBeaming,
  createSeededRandom,
  deepSpaceAnchorAt,
  deepSpaceBrandTargetAt,
  deepSpaceTargetAt,
  deepSpaceTierBlendAt,
  deepSpaceTierForWidth,
  deepSpaceTuning,
  diskPoint,
  easePointer,
  layerCounts,
  lensSample,
  normalizePointer,
  photonRingBrightness,
  photonRingWidth,
  placeBlackHole,
  radiusRatioByTier,
  secondaryArcGeometry,
  seedStars,
  starAlphaAt,
  starAreaFactor,
  starAttraction,
  starCountFor,
  starScreenPosition,
  type AccretionRing,
  type BlackHolePlacement,
  type DeepSpaceBrandTier,
  type DeepSpaceIntensity,
  type DeepSpacePlacement,
  type DeepSpacePoint,
  type DeepSpaceTarget,
  type DeepSpaceTier,
  type DeepSpaceTierBlend,
  type DeepSpaceTierTable,
  type DeepSpaceTuning,
  type LensSample,
  type SecondaryArcGeometry,
  type StarSeed,
} from './deep-space-field'
export {
  DEEP_SPACE_FULL_CADENCE_FPS,
  DEEP_SPACE_RESIZE_DEBOUNCE_MS,
  DEEP_SPACE_SOFT_CADENCE_FPS,
  DeepSpaceLoop,
  deepSpaceCadenceFps,
  deepSpaceFrameInterval,
  measureDeepSpaceBox,
  type DeepSpaceBox,
  type DeepSpaceLoopOptions,
} from './deep-space-loop'
export {
  DEEP_SPACE_FALLBACK,
  DEEP_SPACE_TOKENS,
  HORIZON_MAX_LUMINANCE,
  darkenRgb,
  horizonInk,
  readDeepSpacePalette,
  readDeepSpacePaletteFromDocument,
  relativeLuminance,
  rgbaFromRgb,
  type DeepSpacePalette,
} from './deep-space-palette'
export {
  DEEP_SPACE_SEED,
  DISK_WASH_ALPHA,
  DISK_WASH_RATIO,
  DISK_WASH_STOPS,
  DeepSpacePainter,
  RESTING_TIME_MS,
  inksForPalette,
  type DeepSpacePainterOptions,
  type DiskWashStop,
} from './deep-space-painter'
export { DeepSpaceScene, type DeepSpaceSceneProps } from './deep-space-scene'
export {
  DEEP_SPACE_FORCED_COLORS_QUERY,
  DEEP_SPACE_HIGH_CONTRAST_QUERY,
  resolveDeepSpaceTier,
  supportsDeepSpaceCanvas,
  useDeepSpace,
  type UseDeepSpaceOptions,
} from './use-deep-space'
