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
import {
  DEFAULT_THEME_FAMILY,
  getThemeFlavor,
  isThemeFamily,
  isThemeFlavor,
  isThemeMode,
  resolveFlavor,
  type ThemeFamily,
  type ThemeFlavor,
  type ThemeFlavorMode,
  type ThemeMode,
} from './theme-customization'

/**
 * Theme persistence: cookie first, localStorage mirror second.
 *
 * - Cookie `planetarium_llm_theme` holds `{family, flavor, mode}` as JSON and is
 *   read by the first-paint script in `index.html`, so the server-rendered
 *   document never flashes the wrong appearance.
 * - `newapi:theme:v2:*` keys mirror the same record for consumers that cannot
 *   read cookies (and to keep the value recoverable if the cookie is dropped).
 * - The v1 upstream keys (`newapi:theme:v1:*`) are still written for font,
 *   radius, scale and content layout, and are read once to migrate the old
 *   `preset` preference to the Planetarium family.
 */
export const THEME_COOKIE_NAME = 'planetarium_llm_theme'

/** One year, in seconds (`Max-Age`). */
export const THEME_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

/**
 * All localStorage keys owned by the theme system.
 *
 * Legacy keys are listed here on purpose: `initializeFrontendCache()` wipes
 * unknown keys on a cache-version bump and must not drop a v1 preference before
 * it has been migrated.
 */
export const THEME_STORAGE_KEYS = {
  family: 'newapi:theme:v2:family',
  flavor: 'newapi:theme:v2:flavor',
  mode: 'newapi:theme:v2:mode',
  font: 'newapi:theme:v1:font',
  radius: 'newapi:theme:v1:radius',
  scale: 'newapi:theme:v1:scale',
  contentLayout: 'newapi:theme:v1:content-layout',
  /** Card-face opacity (`opaque` | `translucent`); see `CardSurface`. */
  cardSurface: 'newapi:theme:v1:card-surface',
  /**
   * Decorative card motion (`off` | `on`); see `ThemeMotion`.
   *
   * `off` is the default and, exactly like `cardSurface`, deliberately never
   * stored: “no key” means `off`, and only an explicit opt-in writes the key.
   * The attribute is on `<body>`, so the provider restores it on mount and no
   * first-paint script has to know about it.
   */
  motion: 'newapi:theme:v1:card-motion',
  /**
   * Console backdrop (`solid` | `ambient`); see `ConsoleBackground`.
   *
   * 约束：纯色是默认值且刻意不落盘（与 `cardSurface` 一致），所以“没有键”就是
   * `solid`；只有显式切到 `ambient` 才会写键。不进 cookie、不改 `index.html`
   * 首帧脚本：控制台不是入口页，provider 同步读盘保证首帧即正确档位。
   */
  consoleBackground: 'newapi:theme:v1:console-background',
  /**
   * Workbench number units (`off` | `auto` | `zh` | `en`); default `auto`.
   *
   * Scope key of its own: the workbench and the data dashboard are configured
   * separately (PRD ac-4), so one shared key would let one page rewrite the
   * other. `auto` is the default and, like `cardSurface` / `motion`, is never
   * stored — “no key” means `auto`, only an explicit choice writes the key.
   */
  numberUnitsWorkbench: 'newapi:theme:v1:number-units-workbench',
  /** Dashboard number units (`off` | `auto` | `zh` | `en`); default `off`. */
  numberUnitsDashboard: 'newapi:theme:v1:number-units-dashboard',
  legacyPreset: 'newapi:theme:v1:preset',
  legacyMode: 'newapi:theme:v1:mode',
} as const

export type ThemePreference = {
  family: ThemeFamily
  flavor: ThemeFlavor
  mode: ThemeMode
}

/** Loose shape read from storage: every field is still an unvalidated string. */
export type ThemePreferenceInput = {
  family?: string | null
  flavor?: string | null
  mode?: string | null
}

export type ThemePreferenceSource = 'cookie' | 'mirror' | 'legacy' | 'default'

export type ThemePreferenceResolution = {
  preference: ThemePreference
  source: ThemePreferenceSource
  /** True when a v1 preference was converted during this call. */
  migrated: boolean
}

/**
 * Resolve which flavor a mode maps to. `systemMode` is passed in (instead of
 * reading `prefers-color-scheme` here) so every storage helper stays pure and
 * testable.
 */
function flavorForMode(
  family: ThemeFamily,
  mode: ThemeMode,
  systemMode: ThemeFlavorMode
): ThemeFlavor {
  return resolveFlavor(family, mode === 'system' ? systemMode : mode)
}

function hasAnyValue(input: ThemePreferenceInput | null | undefined): boolean {
  if (!input) return false
  return Boolean(input.family || input.flavor || input.mode)
}

/** Serialize the preference exactly as stored in the cookie. */
export function serializeThemePreference(preference: ThemePreference): string {
  return JSON.stringify({
    family: preference.family,
    flavor: preference.flavor,
    mode: preference.mode,
  })
}

/**
 * Parse a cookie/mirror value. Returns `null` when the payload is not a JSON
 * object, otherwise the raw string fields so the caller can normalize them.
 */
export function parseThemePreference(
  raw: string | null | undefined
): ThemePreferenceInput | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return null
    }
    const record = parsed as Record<string, unknown>
    const input: ThemePreferenceInput = {}
    if (typeof record.family === 'string') input.family = record.family
    if (typeof record.flavor === 'string') input.flavor = record.flavor
    if (typeof record.mode === 'string') input.mode = record.mode
    return hasAnyValue(input) ? input : null
  } catch {
    return null
  }
}

/**
 * Normalize an untrusted record into a consistent family/flavor/mode triple:
 *
 * - unknown family falls back to Planetarium;
 * - `system` derives the flavor from the OS appearance;
 * - an explicit flavor is kept only when it belongs to the family *and* matches
 *   the chosen appearance, otherwise the family's default for that mode wins.
 */
export function normalizeThemePreference(
  input: ThemePreferenceInput,
  systemMode: ThemeFlavorMode
): ThemePreference {
  const family = isThemeFamily(input.family)
    ? input.family
    : DEFAULT_THEME_FAMILY
  const mode: ThemeMode = isThemeMode(input.mode) ? input.mode : 'system'

  if (mode === 'system') {
    return { family, flavor: flavorForMode(family, mode, systemMode), mode }
  }

  if (isThemeFlavor(input.flavor)) {
    const flavor = input.flavor
    const definition = getThemeFlavor(flavor)
    if (definition?.family === family && definition.mode === mode) {
      return { family, flavor, mode }
    }
  }

  return { family, flavor: flavorForMode(family, mode, systemMode), mode }
}

/**
 * Resolve the effective preference from cookie → mirror → legacy v1 → default.
 *
 * Migration is one-shot and idempotent: once the cookie or a v2 mirror key
 * exists the legacy preset is ignored, so remounting never re-migrates.
 */
export function resolveThemePreference(input: {
  cookie?: ThemePreferenceInput | null
  mirror?: ThemePreferenceInput | null
  legacyPreset?: string | null
  legacyMode?: string | null
  systemMode: ThemeFlavorMode
}): ThemePreferenceResolution {
  const { systemMode } = input

  const cookie = input.cookie
  if (hasAnyValue(cookie)) {
    return {
      preference: normalizeThemePreference(
        cookie as ThemePreferenceInput,
        systemMode
      ),
      source: 'cookie',
      migrated: false,
    }
  }

  if (hasAnyValue(input.mirror)) {
    return {
      preference: normalizeThemePreference(
        input.mirror as ThemePreferenceInput,
        systemMode
      ),
      source: 'mirror',
      migrated: false,
    }
  }

  const legacyMode: ThemeMode = isThemeMode(input.legacyMode)
    ? input.legacyMode
    : 'system'
  if (input.legacyPreset || input.legacyMode) {
    return {
      preference: {
        family: DEFAULT_THEME_FAMILY,
        flavor: flavorForMode(DEFAULT_THEME_FAMILY, legacyMode, systemMode),
        mode: legacyMode,
      },
      source: 'legacy',
      migrated: true,
    }
  }

  return {
    preference: {
      family: DEFAULT_THEME_FAMILY,
      flavor: flavorForMode(DEFAULT_THEME_FAMILY, 'system', systemMode),
      mode: 'system',
    },
    source: 'default',
    migrated: false,
  }
}

/**
 * Build the `document.cookie` assignment for a preference.
 *
 * `Path=/; Max-Age=31536000; SameSite=Lax`, plus `Secure` on HTTPS deployments.
 */
export function buildThemeCookie(
  preference: ThemePreference,
  options: { secure?: boolean; maxAgeSeconds?: number } = {}
): string {
  const maxAge = options.maxAgeSeconds ?? THEME_COOKIE_MAX_AGE_SECONDS
  const parts = [
    `${THEME_COOKIE_NAME}=${encodeURIComponent(serializeThemePreference(preference))}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'SameSite=Lax',
  ]
  if (options.secure) parts.push('Secure')
  return parts.join('; ')
}

function isHttpsLocation(): boolean {
  if (typeof window === 'undefined' || !window.location) return false
  return window.location.protocol === 'https:'
}

function readCookieValue(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null
  const prefix = `${name}=`
  for (const part of document.cookie.split(';')) {
    const entry = part.trim()
    if (!entry.startsWith(prefix)) continue
    try {
      return decodeURIComponent(entry.slice(prefix.length))
    } catch {
      return null
    }
  }
  return null
}

/** Read the preference payload from the cookie, validated, or `null`. */
export function readThemeCookiePreference(): ThemePreferenceInput | null {
  return parseThemePreference(readCookieValue(THEME_COOKIE_NAME))
}

export function writeThemeCookie(preference: ThemePreference): void {
  if (typeof document === 'undefined') return
  try {
    document.cookie = buildThemeCookie(preference, {
      secure: isHttpsLocation(),
    })
  } catch {
    // Cookies can be blocked; the localStorage mirror still carries the choice.
  }
}

function readStorageValue(key: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Read the localStorage mirror. Fields stay unvalidated strings. */
export function readThemeMirror(): ThemePreferenceInput {
  return {
    family: readStorageValue(THEME_STORAGE_KEYS.family),
    flavor: readStorageValue(THEME_STORAGE_KEYS.flavor),
    mode: readStorageValue(THEME_STORAGE_KEYS.mode),
  }
}

/** Read the legacy v1 preset/mode pair used by the one-shot migration. */
export function readLegacyThemePreference(): {
  preset: string | null
  mode: string | null
} {
  return {
    preset: readStorageValue(THEME_STORAGE_KEYS.legacyPreset),
    mode: readStorageValue(THEME_STORAGE_KEYS.legacyMode),
  }
}

export function writeThemeMirror(preference: ThemePreference): void {
  writeThemePreference(THEME_STORAGE_KEYS.family, preference.family)
  writeThemePreference(THEME_STORAGE_KEYS.flavor, preference.flavor)
  writeThemePreference(THEME_STORAGE_KEYS.mode, preference.mode)
}

/** Write both persistence layers at once. */
export function persistThemePreference(preference: ThemePreference): void {
  writeThemeCookie(preference)
  writeThemeMirror(preference)
}

/**
 * Read the stored appearance mode (cookie → mirror → legacy v1 mode).
 *
 * `ThemeProvider` owns `html.dark`, so it needs the mode before the
 * customization provider mounts; reading the cookie keeps both in sync even if
 * localStorage was cleared.
 */
export function readStoredThemeMode(): ThemeMode {
  const cookie = readThemeCookiePreference()
  if (isThemeMode(cookie?.mode)) return cookie.mode
  const mirror = readThemeMirror()
  if (isThemeMode(mirror.mode)) return mirror.mode
  const legacyMode = readStorageValue(THEME_STORAGE_KEYS.legacyMode)
  return isThemeMode(legacyMode) ? legacyMode : 'system'
}

export function readThemePreference<T extends string>(
  key: string,
  allowed: ReadonlySet<T>,
  fallback: T
): T {
  const value = readStorageValue(key)
  return value && allowed.has(value as T) ? (value as T) : fallback
}

export function writeThemePreference(key: string, value: string | null): void {
  if (typeof window === 'undefined') return

  try {
    if (value === null) {
      window.localStorage.removeItem(key)
    } else {
      window.localStorage.setItem(key, value)
    }
  } catch {
    // Keep theme controls usable when storage is blocked or full.
  }
}
