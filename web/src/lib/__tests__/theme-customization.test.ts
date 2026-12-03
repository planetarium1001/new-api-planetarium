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
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  CARD_SURFACE_VALUES,
  CONSOLE_BACKGROUND_VALUES,
  DEFAULT_THEME_CUSTOMIZATION,
  DEFAULT_THEME_FAMILY,
  DEFAULT_THEME_FLAVOR,
  getThemeFamily,
  getThemeFamilyFlavors,
  getThemeFlavor,
  isCardSurface,
  isConsoleBackground,
  isNumberUnitsPreference,
  isThemeFamily,
  isThemeFlavor,
  isThemeMode,
  isThemeMotion,
  NUMBER_UNITS_VALUES,
  resolveFlavor,
  THEME_FAMILIES,
  THEME_FLAVORS,
  THEME_MOTION_VALUES,
  THEME_PRESETS,
  type ThemeFamily,
  type ThemeFlavor,
} from '../theme-customization'

const EXPECTED_FAMILIES: ThemeFamily[] = [
  'planetarium',
  'catppuccin',
  'tokyonight',
  'terracotta',
]

const EXPECTED_FLAVORS: ThemeFlavor[] = [
  'planetarium-day',
  'planetarium-night',
  'latte',
  'frappe',
  'macchiato',
  'mocha',
  'day',
  'storm',
  'night',
  'moon',
  'terracotta-day',
  'terracotta-night',
]

afterEach(() => {
  vi.restoreAllMocks()
})

function stubPrefersDark(dark: boolean): void {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    () =>
      ({
        matches: dark,
        media: '(prefers-color-scheme: dark)',
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList
  )
}

describe('theme families', () => {
  it('exposes exactly the four color families in display order', () => {
    expect(THEME_FAMILIES.map((family) => family.value)).toEqual(
      EXPECTED_FAMILIES
    )
  })

  it('gives every family a label, a description and three preview swatches', () => {
    for (const family of THEME_FAMILIES) {
      expect(family.labelKey).toBe(`theme.family.${family.value}`)
      expect(family.descriptionKey).toBe(
        `theme.family.${family.value}.description`
      )
      expect(family.swatches).toHaveLength(3)
      for (const swatch of family.swatches) {
        expect(swatch).toMatch(/^#[0-9a-f]{6}$/)
      }
    }
  })

  it('resolves the default flavors of a family from its own metadata', () => {
    for (const family of THEME_FAMILIES) {
      const lightFlavor = getThemeFlavor(family.lightFlavor)
      const darkFlavor = getThemeFlavor(family.darkFlavor)
      expect(lightFlavor?.family).toBe(family.value)
      expect(lightFlavor?.mode).toBe('light')
      expect(darkFlavor?.family).toBe(family.value)
      expect(darkFlavor?.mode).toBe('dark')
    }
  })
})

describe('theme flavors', () => {
  it('exposes all twelve flavors with family, mode, label and swatches', () => {
    expect(THEME_FLAVORS.map((flavor) => flavor.value)).toEqual(
      EXPECTED_FLAVORS
    )
    for (const flavor of THEME_FLAVORS) {
      expect(flavor.labelKey).toBe(`theme.flavor.${flavor.value}`)
      expect(flavor.swatches).toHaveLength(3)
      expect(flavor.swatches[0]).toMatch(/^#[0-9a-f]{6}$/)
      expect(getThemeFamily(flavor.family)?.value).toBe(flavor.family)
    }
  })

  it('keeps a light and a dark flavor for every family', () => {
    for (const family of THEME_FAMILIES) {
      const flavors = getThemeFamilyFlavors(family.value)
      expect(flavors.some((flavor) => flavor.mode === 'light')).toBe(true)
      expect(flavors.some((flavor) => flavor.mode === 'dark')).toBe(true)
    }
    // Only Catppuccin and Tokyo Night ship more than one dark flavor.
    expect(
      getThemeFamilyFlavors('catppuccin').filter(
        (flavor) => flavor.mode === 'dark'
      )
    ).toHaveLength(3)
    expect(
      getThemeFamilyFlavors('tokyonight').filter(
        (flavor) => flavor.mode === 'dark'
      )
    ).toHaveLength(3)
  })

  it('marks the appearance each flavor was designed for', () => {
    const modes = Object.fromEntries(
      THEME_FLAVORS.map((flavor) => [flavor.value, flavor.mode])
    )
    expect(modes).toEqual({
      'planetarium-day': 'light',
      'planetarium-night': 'dark',
      latte: 'light',
      frappe: 'dark',
      macchiato: 'dark',
      mocha: 'dark',
      day: 'light',
      storm: 'dark',
      night: 'dark',
      moon: 'dark',
      'terracotta-day': 'light',
      'terracotta-night': 'dark',
    })
  })
})

describe('resolveFlavor', () => {
  it('maps light mode to the light default of each family', () => {
    expect(resolveFlavor('planetarium', 'light')).toBe('planetarium-day')
    expect(resolveFlavor('catppuccin', 'light')).toBe('latte')
    expect(resolveFlavor('tokyonight', 'light')).toBe('day')
    expect(resolveFlavor('terracotta', 'light')).toBe('terracotta-day')
  })

  it('maps dark mode to the dark default of each family', () => {
    expect(resolveFlavor('planetarium', 'dark')).toBe('planetarium-night')
    expect(resolveFlavor('catppuccin', 'dark')).toBe('mocha')
    expect(resolveFlavor('tokyonight', 'dark')).toBe('night')
    expect(resolveFlavor('terracotta', 'dark')).toBe('terracotta-night')
  })

  it('follows prefers-color-scheme in system mode', () => {
    stubPrefersDark(true)
    expect(resolveFlavor('planetarium', 'system')).toBe('planetarium-night')
    expect(resolveFlavor('catppuccin', 'system')).toBe('mocha')
    expect(resolveFlavor('terracotta', 'system')).toBe('terracotta-night')

    stubPrefersDark(false)
    expect(resolveFlavor('planetarium', 'system')).toBe('planetarium-day')
    expect(resolveFlavor('catppuccin', 'system')).toBe('latte')
    expect(resolveFlavor('terracotta', 'system')).toBe('terracotta-day')
  })
})

describe('theme value guards', () => {
  it('accepts known families, flavors and modes only', () => {
    expect(isThemeFamily('planetarium')).toBe(true)
    expect(isThemeFamily('terracotta')).toBe(true)
    expect(isThemeFamily('rose-garden')).toBe(false)
    expect(isThemeFlavor('mocha')).toBe(true)
    expect(isThemeFlavor('terracotta-night')).toBe(true)
    expect(isThemeFlavor('terracotta')).toBe(false)
    expect(isThemeFlavor('default')).toBe(false)
    expect(isThemeMode('system')).toBe(true)
    expect(isThemeMode('light')).toBe(true)
    expect(isThemeMode('auto')).toBe(false)
  })
})

describe('preference defaults and guards', () => {
  it('defaults cards to the translucent face and motion to off', () => {
    // PRD ac-8: the shipped card is "solid colour at 84 %", i.e. the
    // `translucent` option, while decorative card motion stays opt-in.
    expect(DEFAULT_THEME_CUSTOMIZATION.cardSurface).toBe('translucent')
    expect(DEFAULT_THEME_CUSTOMIZATION.motion).toBe('off')
    expect(DEFAULT_THEME_CUSTOMIZATION.consoleBackground).toBe('solid')
  })

  it('accepts only the documented card-surface and motion values', () => {
    expect([...CARD_SURFACE_VALUES].sort()).toEqual(['opaque', 'translucent'])
    expect([...THEME_MOTION_VALUES].sort()).toEqual(['off', 'on'])
    expect(isCardSurface('translucent')).toBe(true)
    expect(isCardSurface('glass')).toBe(false)
    expect(isThemeMotion('on')).toBe(true)
    expect(isThemeMotion('off')).toBe(true)
    expect(isThemeMotion('reduce')).toBe(false)
    expect(isThemeMotion(undefined)).toBe(false)
  })

  it('extends the console backdrop with the deep-space option', () => {
    // PRD ac-9: 纯色 / 星河 / 深空; the deep-space scene is the third value the
    // layout branches on, so the value set and the guard must know it.
    expect([...CONSOLE_BACKGROUND_VALUES].sort()).toEqual([
      'ambient',
      'nebula',
      'solid',
    ])
    expect(isConsoleBackground('nebula')).toBe(true)
    expect(isConsoleBackground('deep-space')).toBe(false)
  })
})

describe('defaults and legacy data', () => {
  it('defaults to the Planetarium family', () => {
    expect(DEFAULT_THEME_FAMILY).toBe('planetarium')
    expect(DEFAULT_THEME_FLAVOR).toBe('planetarium-night')
    expect(DEFAULT_THEME_CUSTOMIZATION.family).toBe('planetarium')
    expect(DEFAULT_THEME_CUSTOMIZATION.flavor).toBe('planetarium-night')
    expect(DEFAULT_THEME_CUSTOMIZATION.preset).toBe('default')
  })

  it('keeps the ten upstream presets for one-shot migration', () => {
    expect(THEME_PRESETS).toHaveLength(10)
    expect(THEME_PRESETS.map((preset) => preset.value)).toContain('default')
    expect(THEME_PRESETS.map((preset) => preset.value)).toContain('rose-garden')
  })
})

describe('number-units preferences', () => {
  it('defaults the workbench to auto and the dashboard to off', () => {
    // PRD ac-4: the workbench follows the interface language by default, the
    // data dashboard ships the plain number until the user opts in.
    expect(DEFAULT_THEME_CUSTOMIZATION.numberUnitsWorkbench).toBe('auto')
    expect(DEFAULT_THEME_CUSTOMIZATION.numberUnitsDashboard).toBe('off')
  })

  it('accepts only the four documented number-unit preferences', () => {
    expect([...NUMBER_UNITS_VALUES].sort()).toEqual(['auto', 'en', 'off', 'zh'])
    for (const value of ['off', 'auto', 'zh', 'en'] as const) {
      expect(isNumberUnitsPreference(value)).toBe(true)
    }
    expect(isNumberUnitsPreference('k')).toBe(false)
    expect(isNumberUnitsPreference('compact')).toBe(false)
    expect(isNumberUnitsPreference(undefined)).toBe(false)
  })
})
