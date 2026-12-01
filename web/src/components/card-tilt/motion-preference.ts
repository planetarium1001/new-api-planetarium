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
 * The theme's decorative-motion preference, read from the DOM.
 *
 * `ThemeCustomizationProvider` owns the value and mirrors it to
 * `<body data-card-motion>` (`off` | `on`); the tilt reads that attribute
 * instead of the React context on purpose:
 *
 * - the card tilt is consumed by ordinary components (dashboard cards, pricing
 *   models, …), and a DOM attribute keeps them free of an extra provider
 *   dependency or a `components → context` import cycle;
 * - the attribute is already the single source of truth for the CSS fallback in
 *   `card-tilt.css`, so the hook and the stylesheet can never disagree.
 *
 * A missing or unknown attribute resolves to `off` — the theme default — so a
 * tree rendered before the provider mounts (error routes, tests, an isolated
 * story) gets perfectly still cards instead of motion nobody asked for.
 */
import { useEffect, useState } from 'react'

/** Attribute the customization provider writes on `<body>`. */
export const CARD_MOTION_ATTRIBUTE = 'data-card-motion'

/** Decorative-motion preference; mirrors `ThemeMotion` in `lib/`. */
export type CardMotionPreference = 'off' | 'on'

/** DOM value → preference. Anything that is not the opt-in reads as `off`. */
export function parseCardMotionPreference(
  value: string | null | undefined
): CardMotionPreference {
  return value === 'on' ? 'on' : 'off'
}

/** Current preference, read straight from the DOM. */
export function readCardMotionPreference(): CardMotionPreference {
  if (typeof document === 'undefined') return 'off'
  return parseCardMotionPreference(
    document.body.getAttribute(CARD_MOTION_ATTRIBUTE)
  )
}

/**
 * Track the decorative-motion preference across sheet changes.
 *
 * The sheet writes the attribute on `<body>` from a provider effect, which can
 * land before or after this hook's effect; observing the attribute (instead of
 * reading it once) keeps every card in sync with the last choice, and lets a
 * card that is already mounted pick up an `off → on` change without remounting.
 */
export function useCardMotionPreference(): CardMotionPreference {
  const [preference, setPreference] = useState<CardMotionPreference>(
    readCardMotionPreference
  )

  useEffect(() => {
    const update = () => setPreference(readCardMotionPreference())
    update()

    if (typeof MutationObserver === 'undefined') return
    const observer = new MutationObserver(update)
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: [CARD_MOTION_ATTRIBUTE],
    })
    return () => observer.disconnect()
  }, [])

  return preference
}
