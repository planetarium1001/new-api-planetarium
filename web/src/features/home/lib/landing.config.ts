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
 * Single-screen landing page contract.
 *
 * The copy of the default Planetarium landing lives here instead of in JSX so
 * that later IP-specific renditions only add a variant branch: a variant owns
 * its own i18n keys and call-to-action targets, while the layout and the
 * background engine stay shared.
 *
 * `variant` is intentionally a single-member union today — `'default'` is the
 * only rendition shipped, and `LANDING_CONFIGS` is the extension point.
 */

/** Landing renditions. Add a member here and a config entry below to extend. */
export type LandingVariant = 'default'

/** Route targets the landing call-to-action button may navigate to. */
export type LandingTarget = '/dashboard' | '/sign-in' | '/sign-up'

export interface LandingPrimaryAction {
  /** i18n key of the button label. */
  labelKey: string
  /** Target for a signed-in visitor: the console. */
  authenticatedTarget: LandingTarget
  /** Target for an anonymous visitor: the sign-in page. */
  anonymousTarget: LandingTarget
}

export interface LandingCopy {
  /** Small spaced-out Latin kicker above the title. */
  kickerKey: string
  /** BCP 47 language of the kicker word (it is always Latin). */
  kickerLanguage: string
  /** Serif slogan — the same sentence as the footer motto. */
  titleKey: string
  /** One-sentence description under the title. */
  descriptionKey: string
}

export interface LandingConfig {
  variant: LandingVariant
  copy: LandingCopy
  primaryAction: LandingPrimaryAction
}

export const DEFAULT_LANDING_VARIANT: LandingVariant = 'default'

const DEFAULT_LANDING_CONFIG: LandingConfig = {
  variant: 'default',
  copy: {
    kickerKey: 'home.landing.kicker',
    kickerLanguage: 'en',
    // Reuses the footer motto so the hero slogan and the footer stay literally
    // identical in every locale.
    titleKey: 'footer.planetarium.motto',
    descriptionKey: 'home.landing.description',
  },
  // One call to action only (星枢 0.0.3): the label already reads "Open console",
  // so a second button either repeated it or pointed at a public pricing page
  // that no longer exists (the model square now lives inside the console).
  //
  // 星枢 0.0.8: an anonymous visitor lands on sign-in, not sign-up. The sign-in
  // page owns the "create an account" entry and hides it when registration is
  // disabled, so the landing no longer has to decide that for the visitor.
  primaryAction: {
    labelKey: 'home.landing.cta.console',
    authenticatedTarget: '/dashboard',
    anonymousTarget: '/sign-in',
  },
}

/** Every rendition the home route can render, keyed by variant. */
export const LANDING_CONFIGS: Record<LandingVariant, LandingConfig> = {
  default: DEFAULT_LANDING_CONFIG,
}

export function getLandingConfig(
  variant: LandingVariant = DEFAULT_LANDING_VARIANT
): LandingConfig {
  return LANDING_CONFIGS[variant]
}

/**
 * Target of the primary call to action. Signed-in visitors continue to the
 * console; anonymous visitors are sent to sign-in, which keeps the registration
 * entry and returns them to the console once they are authenticated.
 */
export function getPrimaryActionTarget(
  isAuthenticated: boolean
): LandingTarget {
  const action = getLandingConfig().primaryAction
  return isAuthenticated ? action.authenticatedTarget : action.anonymousTarget
}
