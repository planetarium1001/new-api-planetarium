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
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  DEFAULT_THEME_CUSTOMIZATION,
  NUMBER_UNITS_VALUES,
} from '../theme-customization'
import {
  buildThemeCookie,
  normalizeThemePreference,
  parseThemePreference,
  persistThemePreference,
  readLegacyThemePreference,
  readStoredThemeMode,
  readThemeCookiePreference,
  readThemeMirror,
  readThemePreference,
  resolveThemePreference,
  serializeThemePreference,
  THEME_COOKIE_MAX_AGE_SECONDS,
  THEME_COOKIE_NAME,
  THEME_STORAGE_KEYS,
  writeThemeCookie,
  writeThemeMirror,
  writeThemePreference,
  type ThemePreference,
} from '../theme-storage'

const PLANETARIUM_DAY: ThemePreference = {
  family: 'planetarium',
  flavor: 'planetarium-day',
  mode: 'light',
}

const CATPPUCCIN_FRAPPE: ThemePreference = {
  family: 'catppuccin',
  flavor: 'frappe',
  mode: 'dark',
}

function clearCookies(): void {
  for (const entry of document.cookie.split(';')) {
    const name = entry.trim().split('=')[0]
    if (!name) continue
    document.cookie = `${name}=; Path=/; Max-Age=0`
  }
}

function seedCookie(preference: Record<string, string>): void {
  document.cookie = `${THEME_COOKIE_NAME}=${encodeURIComponent(
    JSON.stringify(preference)
  )}; Path=/`
}

beforeEach(() => {
  localStorage.clear()
  clearCookies()
})

afterEach(() => {
  localStorage.clear()
  clearCookies()
})

describe('serialization', () => {
  it('serializes the family, flavor and mode as JSON', () => {
    expect(JSON.parse(serializeThemePreference(CATPPUCCIN_FRAPPE))).toEqual({
      family: 'catppuccin',
      flavor: 'frappe',
      mode: 'dark',
    })
  })

  it('round-trips a serialized preference', () => {
    expect(
      parseThemePreference(serializeThemePreference(PLANETARIUM_DAY))
    ).toEqual(PLANETARIUM_DAY)
  })

  it.each([
    ['', null],
    ['not-json', null],
    ['"a string"', null],
    ['[1,2,3]', null],
    ['{}', null],
    ['{"family":42}', null],
  ])('rejects %j as a stored preference', (raw, expected) => {
    expect(parseThemePreference(raw)).toEqual(expected)
  })
})

describe('normalizeThemePreference', () => {
  it('falls back to the Planetarium family for unknown values', () => {
    expect(
      normalizeThemePreference(
        { family: 'rose-garden', flavor: 'nope' },
        'light'
      )
    ).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-day',
      mode: 'system',
    })
  })

  it('derives the flavor from the system appearance in system mode', () => {
    expect(normalizeThemePreference({ mode: 'system' }, 'dark')).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-night',
      mode: 'system',
    })
    expect(normalizeThemePreference({ mode: 'system' }, 'light')).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-day',
      mode: 'system',
    })
  })

  it('keeps an explicit flavor that matches the family and appearance', () => {
    expect(
      normalizeThemePreference(
        { family: 'catppuccin', flavor: 'frappe', mode: 'dark' },
        'dark'
      )
    ).toEqual(CATPPUCCIN_FRAPPE)
  })

  it('replaces a flavor of the wrong family with the family default', () => {
    expect(
      normalizeThemePreference(
        { family: 'tokyonight', flavor: 'mocha', mode: 'dark' },
        'dark'
      )
    ).toEqual({ family: 'tokyonight', flavor: 'night', mode: 'dark' })
  })

  it('replaces a flavor of the wrong appearance with the mode default', () => {
    expect(
      normalizeThemePreference(
        { family: 'planetarium', flavor: 'planetarium-night', mode: 'light' },
        'light'
      )
    ).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-day',
      mode: 'light',
    })
  })
})

describe('resolveThemePreference', () => {
  it('prefers the cookie over the mirror and the legacy preset', () => {
    const resolution = resolveThemePreference({
      cookie: CATPPUCCIN_FRAPPE,
      mirror: { family: 'tokyonight', flavor: 'moon', mode: 'dark' },
      legacyPreset: 'rose-garden',
      legacyMode: 'dark',
      systemMode: 'light',
    })
    expect(resolution.source).toBe('cookie')
    expect(resolution.migrated).toBe(false)
    expect(resolution.preference).toEqual(CATPPUCCIN_FRAPPE)
  })

  it('reads the localStorage mirror when the cookie is missing', () => {
    const resolution = resolveThemePreference({
      cookie: null,
      mirror: { family: 'catppuccin', flavor: 'frappe', mode: 'dark' },
      legacyPreset: 'rose-garden',
      systemMode: 'light',
    })
    expect(resolution.source).toBe('mirror')
    expect(resolution.migrated).toBe(false)
    expect(resolution.preference).toEqual(CATPPUCCIN_FRAPPE)
  })

  it('migrates a v1 preset once to Planetarium and the previous mode', () => {
    const resolution = resolveThemePreference({
      legacyPreset: 'rose-garden',
      legacyMode: 'dark',
      systemMode: 'light',
    })
    expect(resolution.source).toBe('legacy')
    expect(resolution.migrated).toBe(true)
    expect(resolution.preference).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-night',
      mode: 'dark',
    })
  })

  it('migrates a v1 mode without a preset to Planetarium', () => {
    const resolution = resolveThemePreference({
      legacyMode: 'light',
      systemMode: 'dark',
    })
    expect(resolution.migrated).toBe(true)
    expect(resolution.preference).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-day',
      mode: 'light',
    })
  })

  it('starts from the system appearance when nothing was stored', () => {
    const resolution = resolveThemePreference({ systemMode: 'dark' })
    expect(resolution.source).toBe('default')
    expect(resolution.migrated).toBe(false)
    expect(resolution.preference).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-night',
      mode: 'system',
    })
  })

  it('does not migrate twice once the v2 mirror exists', () => {
    const first = resolveThemePreference({
      legacyPreset: 'anthropic',
      legacyMode: 'dark',
      systemMode: 'light',
    })
    expect(first.migrated).toBe(true)
    // Simulate the provider persisting the result, then a reload.
    writeThemeMirror(first.preference)
    const second = resolveThemePreference({
      cookie: readThemeCookiePreference(),
      mirror: readThemeMirror(),
      legacyPreset: readLegacyThemePreference().preset,
      legacyMode: readLegacyThemePreference().mode,
      systemMode: 'light',
    })
    expect(second.migrated).toBe(false)
    expect(second.source).toBe('mirror')
    expect(second.preference).toEqual(first.preference)
  })
})

describe('cookie persistence', () => {
  it('writes the documented attributes and adds Secure only on HTTPS', () => {
    const insecure = buildThemeCookie(PLANETARIUM_DAY)
    expect(insecure).toContain(`${THEME_COOKIE_NAME}=`)
    expect(insecure).toContain('Path=/')
    expect(insecure).toContain(`Max-Age=${THEME_COOKIE_MAX_AGE_SECONDS}`)
    expect(insecure).toContain('SameSite=Lax')
    expect(insecure).not.toContain('Secure')

    expect(buildThemeCookie(PLANETARIUM_DAY, { secure: true })).toContain(
      'Secure'
    )
  })

  it('round-trips a preference through document.cookie', () => {
    writeThemeCookie(CATPPUCCIN_FRAPPE)
    expect(readThemeCookiePreference()).toEqual(CATPPUCCIN_FRAPPE)
  })

  it('ignores a cookie with an unparsable payload', () => {
    document.cookie = `${THEME_COOKIE_NAME}=%7Bbroken; Path=/`
    expect(readThemeCookiePreference()).toBeNull()
  })

  it('ignores a cookie written under any other name', () => {
    // The theme cookie is the only preference source; a leftover cookie from a
    // pre-rename build must not resurrect an old flavor triple.
    document.cookie = `planetarium-theme=${encodeURIComponent(
      JSON.stringify(CATPPUCCIN_FRAPPE)
    )}; Path=/`
    expect(readThemeCookiePreference()).toBeNull()
  })

  it('names the cookie planetarium_llm_theme', () => {
    expect(THEME_COOKIE_NAME).toBe('planetarium_llm_theme')
    expect(buildThemeCookie(PLANETARIUM_DAY)).toContain(
      'planetarium_llm_theme='
    )
  })
})

describe('persistence helpers', () => {
  it('persists to both the cookie and the mirror', () => {
    persistThemePreference(CATPPUCCIN_FRAPPE)
    expect(readThemeCookiePreference()).toEqual(CATPPUCCIN_FRAPPE)
    expect(readThemeMirror()).toEqual(CATPPUCCIN_FRAPPE)
    expect(localStorage.getItem(THEME_STORAGE_KEYS.family)).toBe('catppuccin')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.flavor)).toBe('frappe')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.mode)).toBe('dark')
  })

  it('reads the stored mode from the cookie first', () => {
    seedCookie({
      family: 'planetarium',
      flavor: 'planetarium-day',
      mode: 'light',
    })
    writeThemeMirror({
      family: 'planetarium',
      flavor: 'planetarium-night',
      mode: 'dark',
    })
    expect(readStoredThemeMode()).toBe('light')
  })

  it('falls back to the mirror and then to the legacy v1 mode', () => {
    writeThemeMirror({
      family: 'planetarium',
      flavor: 'planetarium-night',
      mode: 'dark',
    })
    expect(readStoredThemeMode()).toBe('dark')

    localStorage.removeItem(THEME_STORAGE_KEYS.mode)
    localStorage.setItem(THEME_STORAGE_KEYS.legacyMode, 'light')
    expect(readStoredThemeMode()).toBe('light')
  })

  it('defaults the stored mode to system', () => {
    expect(readStoredThemeMode()).toBe('system')
  })

  it('exposes a dedicated card-motion key next to the card-surface key', () => {
    // The two card axes are independent preferences: sharing a key would make
    // turning motion on silently rewrite the card opacity (and vice versa).
    expect(THEME_STORAGE_KEYS.motion).toBe('newapi:theme:v1:card-motion')
    expect(THEME_STORAGE_KEYS.motion).not.toBe(THEME_STORAGE_KEYS.cardSurface)
  })

  it('exposes one number-units key per scope', () => {
    // PRD ac-4: the workbench and the dashboard are configured separately, so a
    // shared key would make one switch silently rewrite the other page.
    expect(THEME_STORAGE_KEYS.numberUnitsWorkbench).toBe(
      'newapi:theme:v1:number-units-workbench'
    )
    expect(THEME_STORAGE_KEYS.numberUnitsDashboard).toBe(
      'newapi:theme:v1:number-units-dashboard'
    )
    expect(THEME_STORAGE_KEYS.numberUnitsWorkbench).not.toBe(
      THEME_STORAGE_KEYS.numberUnitsDashboard
    )
  })

  it('reads a stored number-units preference and falls back for an unknown value', () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsDashboard, 'zh')
    expect(
      readThemePreference(
        THEME_STORAGE_KEYS.numberUnitsDashboard,
        NUMBER_UNITS_VALUES,
        DEFAULT_THEME_CUSTOMIZATION.numberUnitsDashboard
      )
    ).toBe('zh')

    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsDashboard, 'kilo')
    expect(
      readThemePreference(
        THEME_STORAGE_KEYS.numberUnitsDashboard,
        NUMBER_UNITS_VALUES,
        DEFAULT_THEME_CUSTOMIZATION.numberUnitsDashboard
      )
    ).toBe('off')
  })

  it('drops a number-units key when it is written back to "no preference"', () => {
    writeThemePreference(THEME_STORAGE_KEYS.numberUnitsWorkbench, 'zh')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)).toBe(
      'zh'
    )

    writeThemePreference(THEME_STORAGE_KEYS.numberUnitsWorkbench, null)
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)
    ).toBeNull()
  })

  it('exposes the legacy v1 preset and mode keys', () => {
    localStorage.setItem(THEME_STORAGE_KEYS.legacyPreset, 'rose-garden')
    localStorage.setItem(THEME_STORAGE_KEYS.legacyMode, 'dark')
    expect(readLegacyThemePreference()).toEqual({
      preset: 'rose-garden',
      mode: 'dark',
    })
  })
})
