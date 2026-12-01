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
 * Public surface of the neighbouring card tilt.
 *
 * Consumers only need `useCardTilt`: pass its ref to the card element and the
 * shared field takes care of pointer, rect cache, single rAF and spring. The
 * theme's "Card motion" switch is followed automatically through
 * `<body data-card-motion>`; the preference helpers below are exported for
 * tests and for consumers that need the raw value.
 */
export {
  CARD_TILT_ATTRIBUTE,
  isCardTiltEnabled,
  useCardTilt,
  type CardTiltGateInput,
  type CardTiltOptions,
  type CardTiltRef,
} from './use-card-tilt'
export {
  CARD_MOTION_ATTRIBUTE,
  parseCardMotionPreference,
  readCardMotionPreference,
  useCardMotionPreference,
  type CardMotionPreference,
} from './motion-preference'
export {
  MAX_TILT_CARDS,
  TiltField,
  tiltField,
  type TiltFieldOptions,
  type TiltRegisterOptions,
  type TiltRegistration,
} from './tilt-field'
export {
  IDLE_TILT_TARGET,
  TILT_CAPABILITY_QUERY,
  TILT_DAMPING,
  TILT_MAX_DEGREES,
  TILT_REACH_PX,
  TILT_REDUCED_MOTION_QUERY,
  TILT_SETTLE_ANGLE,
  TILT_SETTLE_VELOCITY,
  TILT_STIFFNESS,
  TiltSpring,
  clamp,
  distanceToTiltRect,
  isTiltAtRest,
  isWithinTiltField,
  tiltFalloff,
  tiltTargetForRect,
  tiltTargetFromPointer,
  type TiltPointerInput,
  type TiltRect,
  type TiltSpringOptions,
  type TiltTarget,
} from './tilt-math'
