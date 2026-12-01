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
 * Explicit registration of one card for the neighbouring tilt.
 *
 * Gating happens here, once per card: the theme's decorative-motion preference
 * must be `on`, the device must be `(hover: hover) and (pointer: fine)` and the
 * visitor must not have asked for reduced motion. So a touch device never
 * listens to a pointer it cannot use, a reduced-motion visitor keeps perfectly
 * still cards even with motion enabled, and the default (`off`) registers
 * nothing at all — no listeners, no rAF, no `data-card-tilt` attribute.
 * Registration is opt-in — a component passes the returned ref — because
 * "every `.kpi`" style selectors would also catch table rows, list rows and form
 * controls.
 *
 * The card keeps its semantics: this hook never touches `pointer-events`,
 * `tabindex` or keyboard handlers, and it writes only transform custom
 * properties (see `card-tilt.css`).
 */
import { useCallback, useEffect, useState, type RefCallback } from 'react'

import { useMediaQuery } from '@/hooks/use-media-query'

import './card-tilt.css'
import { useCardMotionPreference } from './motion-preference'
import { tiltField } from './tilt-field'
import {
  TILT_CAPABILITY_QUERY,
  TILT_MAX_DEGREES,
  TILT_REDUCED_MOTION_QUERY,
} from './tilt-math'

/** Attribute that opts a card into the tilt styles (added by the hook). */
export const CARD_TILT_ATTRIBUTE = 'data-card-tilt'

export interface CardTiltOptions {
  /** Skip registration for cards that must not move (rows, forms, tables). */
  disabled?: boolean
  /** Per-axis maximum rotation in degrees; defaults to 2°. */
  maxDegrees?: number
}

/** Reference callback handed to the card element. */
export type CardTiltRef = RefCallback<HTMLElement>

export interface CardTiltGateInput {
  finePointer: boolean
  reducedMotion: boolean
  /**
   * The theme's decorative-motion preference (`ThemeMotion === 'on'`).
   *
   * Required on purpose: the preference defaults to `off`, so an omitted flag
   * would silently mean "enabled" and contradict the sheet. Callers pass the
   * value from `useCardMotionPreference()` (the hook below already does) or, in
   * tests, an explicit `true` / `false`.
   */
  motionOn: boolean
  disabled?: boolean
}

/** Whether the tilt may run for the current device and visitor. */
export function isCardTiltEnabled(input: CardTiltGateInput): boolean {
  if (input.disabled) return false
  return input.finePointer && !input.reducedMotion && input.motionOn
}

/**
 * Register the element returned by this ref with the shared tilt field.
 *
 * ```tsx
 * const tiltRef = useCardTilt()
 * return <Card ref={tiltRef}>…</Card>
 * ```
 *
 * The hook follows `<body data-card-motion>` (theme sheet → "Card motion"), so
 * flipping the preference mounts/unregisters every card without a remount.
 */
export function useCardTilt(options: CardTiltOptions = {}): CardTiltRef {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const finePointer = useMediaQuery(TILT_CAPABILITY_QUERY)
  const reducedMotion = useMediaQuery(TILT_REDUCED_MOTION_QUERY)
  const motionOn = useCardMotionPreference() === 'on'
  const enabled = isCardTiltEnabled({
    finePointer,
    reducedMotion,
    motionOn,
    disabled: options.disabled,
  })
  const maxDegrees = options.maxDegrees ?? TILT_MAX_DEGREES

  const ref = useCallback<CardTiltRef>((node) => {
    setElement(node)
  }, [])

  useEffect(() => {
    if (!element || !enabled) return
    element.setAttribute(CARD_TILT_ATTRIBUTE, '')
    const registration = tiltField.register(element, { maxDegrees })
    return () => {
      registration.unregister()
      element.removeAttribute(CARD_TILT_ATTRIBUTE)
    }
  }, [element, enabled, maxDegrees])

  return ref
}
