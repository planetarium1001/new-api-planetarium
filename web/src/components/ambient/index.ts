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
 * Public surface of the ambient module.
 *
 * Layouts render one `<AmbientBackground>`; pages subscribe to
 * `useAmbientFrame` for pointer-driven motion instead of mounting canvases.
 */
export {
  AmbientBackground,
  type AmbientBackgroundProps,
  type AmbientVariant,
} from './ambient-background'
export {
  ambientFrameBus,
  useAmbientFrame,
  useAmbientFrameBus,
} from './ambient-context'
export {
  AMBIENT_FINE_POINTER_QUERY,
  AMBIENT_MOBILE_QUERY,
  AMBIENT_REDUCED_MOTION_QUERY,
  ambientDensityFor,
  useAmbientMotion,
  type AmbientMotionRefs,
  type UseAmbientMotionOptions,
} from './use-ambient-motion'
export {
  AmbientMotion,
  APP_CADENCE_FPS,
  IDLE_CADENCE_FPS,
  IDLE_SLOWDOWN_MS,
  LANDING_CADENCE_FPS,
  MOBILE_DENSITY,
  MOBILE_MAX_WIDTH,
  cadenceIntervalMs,
  measureAmbientViewport,
  type AmbientFrame,
  type AmbientFrameListener,
  type AmbientMotionOptions,
  type AmbientViewport,
} from './lib/ambient-motion'
export type { AmbientRenderer } from './lib/ambient-renderer'
export {
  createAmbientFrameBus,
  type AmbientFrameBus,
} from './lib/ambient-frame-bus'
export {
  MotionCoordinator,
  motionCoordinator,
  type MotionRunner,
} from './lib/motion-coordinator'
export {
  getAmbientMountCount,
  registerAmbientMount,
  resetAmbientMounts,
} from './lib/ambient-mount-registry'
export { SkyRenderer, type SkyRendererOptions } from './lib/sky-renderer'
export {
  CONSTELLATION_LIMITS,
  CONSTELLATIONS,
  constellationPlacements,
  type ConstellationNode,
  type ConstellationPlacement,
  type ConstellationSegment,
  type ConstellationShape,
} from './lib/constellations'
export { SkyConstellationLayer } from './lib/sky-constellation-layer'
export {
  SKY_PALETTE_FALLBACK,
  SKY_PALETTE_TOKENS,
  colorToRgb,
  readSkyPalette,
  readSkyPaletteFromDocument,
  type SkyColorResolver,
  type SkyPalette,
  type SkyPaletteSource,
  type SkyRgb,
  type SkyTokenReader,
} from './lib/sky-palette'
