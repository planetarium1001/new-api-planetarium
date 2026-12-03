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
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ThemeCustomizationProvider,
  useThemeCustomization,
} from '@/context/theme-customization-provider'
import { ThemeProvider, useTheme } from '@/context/theme-provider'
import { initializeFrontendCache } from '@/lib/frontend-cache'
import { THEME_COOKIE_NAME, THEME_STORAGE_KEYS } from '@/lib/theme-storage'

const LEGACY_KEYS = {
  preset: 'newapi:theme:v1:preset',
  mode: 'newapi:theme:v1:mode',
  font: 'newapi:theme:v1:font',
  radius: 'newapi:theme:v1:radius',
  scale: 'newapi:theme:v1:scale',
  contentLayout: 'newapi:theme:v1:content-layout',
} as const

const MIRROR_KEYS = {
  family: 'newapi:theme:v2:family',
  flavor: 'newapi:theme:v2:flavor',
  mode: 'newapi:theme:v2:mode',
} as const

function ThemeControls() {
  const theme = useTheme()
  const customization = useThemeCustomization()

  return (
    <>
      <output aria-label='Theme mode'>{theme.theme}</output>
      <output aria-label='Theme family'>
        {customization.customization.family}
      </output>
      <output aria-label='Theme flavor'>
        {customization.customization.flavor}
      </output>
      <output aria-label='Workbench number units'>
        {customization.customization.numberUnitsWorkbench}
      </output>
      <output aria-label='Dashboard number units'>
        {customization.customization.numberUnitsDashboard}
      </output>
      <button type='button' onClick={() => customization.setFont('sans')}>
        Sans font
      </button>
      <button type='button' onClick={() => customization.setFont('default')}>
        Auto font
      </button>
      <button
        type='button'
        onClick={() => customization.setFamily('catppuccin')}
      >
        Catppuccin family
      </button>
      <button type='button' onClick={() => customization.setFlavor('frappe')}>
        Frappe flavor
      </button>
      <button type='button' onClick={() => customization.setFlavor('latte')}>
        Latte flavor
      </button>
      <button
        type='button'
        onClick={() => {
          theme.setTheme('dark')
          customization.setFamily('tokyonight')
          customization.setFlavor('storm')
          customization.setFont('serif')
          customization.setRadius('lg')
          customization.setScale('sm')
          customization.setContentLayout('centered')
        }}
      >
        Customize
      </button>
      <button type='button' onClick={() => customization.setMotion('on')}>
        Card motion on
      </button>
      <button type='button' onClick={() => customization.setMotion('off')}>
        Card motion off
      </button>
      <button
        type='button'
        onClick={() => customization.setNumberUnitsWorkbench('zh')}
      >
        Workbench Chinese units
      </button>
      <button
        type='button'
        onClick={() => customization.setNumberUnitsWorkbench('auto')}
      >
        Workbench follows language
      </button>
      <button
        type='button'
        onClick={() => customization.setNumberUnitsDashboard('en')}
      >
        Dashboard English units
      </button>
      <button
        type='button'
        onClick={() => customization.setNumberUnitsDashboard('off')}
      >
        Dashboard plain numbers
      </button>
      <button
        type='button'
        onClick={() => {
          theme.resetTheme()
          customization.resetCustomization()
        }}
      >
        Reset
      </button>
    </>
  )
}

function ThemeFixture() {
  return (
    <ThemeProvider>
      <ThemeCustomizationProvider>
        <ThemeControls />
      </ThemeCustomizationProvider>
    </ThemeProvider>
  )
}

function readThemeCookie(): Record<string, string> | null {
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${THEME_COOKIE_NAME}=([^;]*)`)
  )
  if (!match) return null
  return JSON.parse(decodeURIComponent(match[1]))
}

function clearCookies(): void {
  for (const entry of document.cookie.split(';')) {
    const name = entry.trim().split('=')[0]
    if (!name) continue
    document.cookie = `${name}=; Path=/; Max-Age=0`
  }
}

beforeEach(() => {
  localStorage.clear()
  clearCookies()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
  clearCookies()
  document.documentElement.classList.remove('light', 'dark')
  for (const name of document.body.getAttributeNames()) {
    if (name.startsWith('data-theme-')) document.body.removeAttribute(name)
  }
  document.body.removeAttribute('data-card-motion')
})

describe('theme preference persistence', () => {
  it('starts with the Planetarium defaults when only legacy shared cookies exist', () => {
    document.cookie = 'theme_preset=ocean-breeze; path=/'
    document.cookie = 'vite-ui-theme=dark; path=/'
    document.cookie = 'theme_font=serif; path=/'

    render(<ThemeFixture />)

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('system')
    expect(screen.getByLabelText('Theme family')).toHaveTextContent(
      'planetarium'
    )
    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent(
      'planetarium-day'
    )
    expect(document.documentElement).toHaveClass('light')
    expect(document.body).toHaveAttribute('data-theme-family', 'planetarium')
    expect(document.body).toHaveAttribute(
      'data-theme-flavor',
      'planetarium-day'
    )
    expect(document.body).not.toHaveAttribute('data-theme-preset')
    expect(document.body).toHaveAttribute('data-theme-font', 'system')
    expect(document.body).not.toHaveAttribute('data-theme-radius')
    expect(document.body).not.toHaveAttribute('data-theme-scale')
    expect(document.body).toHaveAttribute('data-theme-content-layout', 'full')
    expect(readThemeCookie()).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-day',
      mode: 'system',
    })
  })

  it('migrates the v1 preset once to Planetarium and keeps it after remounting', () => {
    localStorage.setItem(LEGACY_KEYS.preset, 'rose-garden')
    localStorage.setItem(LEGACY_KEYS.mode, 'dark')
    const first = render(<ThemeFixture />)

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('dark')
    expect(screen.getByLabelText('Theme family')).toHaveTextContent(
      'planetarium'
    )
    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent(
      'planetarium-night'
    )
    expect(document.documentElement).toHaveClass('dark')
    expect(readThemeCookie()).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-night',
      mode: 'dark',
    })
    expect(localStorage.getItem(MIRROR_KEYS.family)).toBe('planetarium')
    expect(localStorage.getItem(MIRROR_KEYS.flavor)).toBe('planetarium-night')
    expect(localStorage.getItem(MIRROR_KEYS.mode)).toBe('dark')

    first.unmount()
    render(<ThemeFixture />)

    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent(
      'planetarium-night'
    )
    expect(readThemeCookie()).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-night',
      mode: 'dark',
    })
    // The legacy keys stay untouched, so a rollback keeps working.
    expect(localStorage.getItem(LEGACY_KEYS.preset)).toBe('rose-garden')
    expect(localStorage.getItem(LEGACY_KEYS.mode)).toBe('dark')
  })

  it('restores family, flavor and appearance after remounting', async () => {
    const user = userEvent.setup()
    const first = render(<ThemeFixture />)

    await user.click(screen.getByRole('button', { name: 'Customize' }))
    first.unmount()
    render(<ThemeFixture />)

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('dark')
    expect(screen.getByLabelText('Theme family')).toHaveTextContent(
      'tokyonight'
    )
    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent('storm')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.body).toHaveAttribute('data-theme-family', 'tokyonight')
    expect(document.body).toHaveAttribute('data-theme-flavor', 'storm')
    expect(document.body).toHaveAttribute('data-theme-font', 'serif')
    expect(document.body).toHaveAttribute('data-theme-radius', 'lg')
    expect(document.body).toHaveAttribute('data-theme-scale', 'sm')
    expect(document.body).toHaveAttribute(
      'data-theme-content-layout',
      'centered'
    )
    expect(localStorage.getItem(MIRROR_KEYS.family)).toBe('tokyonight')
    expect(localStorage.getItem(MIRROR_KEYS.flavor)).toBe('storm')
    expect(localStorage.getItem(MIRROR_KEYS.mode)).toBe('dark')
    expect(localStorage.getItem(LEGACY_KEYS.font)).toBe('serif')
    expect(localStorage.getItem(LEGACY_KEYS.radius)).toBe('lg')
    expect(localStorage.getItem(LEGACY_KEYS.scale)).toBe('sm')
    expect(localStorage.getItem(LEGACY_KEYS.contentLayout)).toBe('centered')
    expect(readThemeCookie()).toEqual({
      family: 'tokyonight',
      flavor: 'storm',
      mode: 'dark',
    })
  })

  it('keeps a reset after remounting', async () => {
    localStorage.setItem(LEGACY_KEYS.preset, 'ocean-breeze')
    localStorage.setItem(LEGACY_KEYS.mode, 'dark')
    const user = userEvent.setup()
    const first = render(<ThemeFixture />)

    await user.click(screen.getByRole('button', { name: 'Reset' }))
    first.unmount()
    render(<ThemeFixture />)

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('system')
    expect(screen.getByLabelText('Theme family')).toHaveTextContent(
      'planetarium'
    )
    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent(
      'planetarium-day'
    )
    expect(document.documentElement).toHaveClass('light')
    expect(document.body).toHaveAttribute('data-theme-font', 'system')
    expect(document.body).not.toHaveAttribute('data-theme-radius')
    expect(document.body).not.toHaveAttribute('data-theme-scale')
    expect(document.body).toHaveAttribute('data-theme-content-layout', 'full')
    for (const key of [
      LEGACY_KEYS.font,
      LEGACY_KEYS.radius,
      LEGACY_KEYS.scale,
      LEGACY_KEYS.contentLayout,
    ]) {
      expect(localStorage.getItem(key)).toBeNull()
    }
    expect(readThemeCookie()).toEqual({
      family: 'planetarium',
      flavor: 'planetarium-day',
      mode: 'system',
    })
  })

  it.each(['', 'unknown'])(
    'uses defaults when the stored preferences are %j',
    (value) => {
      for (const key of Object.values(MIRROR_KEYS)) {
        localStorage.setItem(key, value)
      }
      for (const key of [
        LEGACY_KEYS.preset,
        LEGACY_KEYS.mode,
        LEGACY_KEYS.font,
        LEGACY_KEYS.radius,
        LEGACY_KEYS.scale,
        LEGACY_KEYS.contentLayout,
      ]) {
        localStorage.setItem(key, value)
      }

      render(<ThemeFixture />)

      expect(screen.getByLabelText('Theme mode')).toHaveTextContent('system')
      expect(screen.getByLabelText('Theme family')).toHaveTextContent(
        'planetarium'
      )
      expect(document.body).not.toHaveAttribute('data-theme-radius')
      expect(document.body).toHaveAttribute('data-theme-font', 'system')
    }
  )

  it('renders defaults when reading local storage fails', () => {
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'SecurityError')
    })

    render(<ThemeFixture />)

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('system')
    expect(screen.getByLabelText('Theme family')).toHaveTextContent(
      'planetarium'
    )
    expect(document.body).toHaveAttribute('data-theme-family', 'planetarium')
  })

  it('still applies and resets preferences when storage writes fail', async () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    })
    vi.spyOn(localStorage, 'removeItem').mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'SecurityError')
    })
    const user = userEvent.setup()
    render(<ThemeFixture />)

    await user.click(screen.getByRole('button', { name: 'Customize' }))

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('dark')
    expect(screen.getByLabelText('Theme family')).toHaveTextContent(
      'tokyonight'
    )
    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent('storm')
    expect(document.body).toHaveAttribute('data-theme-flavor', 'storm')

    await user.click(screen.getByRole('button', { name: 'Reset' }))

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('system')
    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent(
      'planetarium-day'
    )
  })

  it('preserves saved theme preferences during frontend cache initialization', () => {
    localStorage.setItem(MIRROR_KEYS.family, 'catppuccin')
    localStorage.setItem(MIRROR_KEYS.flavor, 'mocha')
    localStorage.setItem(MIRROR_KEYS.mode, 'dark')
    localStorage.setItem('stale-ui-cache', 'old')

    initializeFrontendCache()
    initializeFrontendCache()
    render(<ThemeFixture />)

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('dark')
    expect(screen.getByLabelText('Theme family')).toHaveTextContent(
      'catppuccin'
    )
    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent('mocha')
    expect(localStorage.getItem(MIRROR_KEYS.family)).toBe('catppuccin')
    expect(localStorage.getItem('stale-ui-cache')).toBeNull()
  })
})

describe('theme card motion preference', () => {
  it('defaults to off and writes the body attribute without storing a key', () => {
    render(<ThemeFixture />)

    expect(document.body).toHaveAttribute('data-card-motion', 'off')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.motion)).toBeNull()
  })

  it('applies an opt-in immediately and restores it after remounting', async () => {
    const user = userEvent.setup()
    const first = render(<ThemeFixture />)

    await user.click(screen.getByRole('button', { name: 'Card motion on' }))

    expect(document.body).toHaveAttribute('data-card-motion', 'on')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.motion)).toBe('on')

    first.unmount()
    render(<ThemeFixture />)

    expect(document.body).toHaveAttribute('data-card-motion', 'on')
  })

  it('clears the stored key when switching back to the default', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.motion, 'on')
    const user = userEvent.setup()
    render(<ThemeFixture />)

    expect(document.body).toHaveAttribute('data-card-motion', 'on')

    await user.click(screen.getByRole('button', { name: 'Card motion off' }))

    expect(document.body).toHaveAttribute('data-card-motion', 'off')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.motion)).toBeNull()
  })

  it('resets card motion to off and drops the key on a theme reset', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.motion, 'on')
    const user = userEvent.setup()
    render(<ThemeFixture />)

    await user.click(screen.getByRole('button', { name: 'Reset' }))

    expect(document.body).toHaveAttribute('data-card-motion', 'off')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.motion)).toBeNull()
  })
})

describe('theme family and flavor selection', () => {
  it('keeps the current appearance when switching family', async () => {
    const user = userEvent.setup()
    render(<ThemeFixture />)

    await user.click(screen.getByRole('button', { name: 'Catppuccin family' }))

    expect(screen.getByLabelText('Theme family')).toHaveTextContent(
      'catppuccin'
    )
    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent('latte')
    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('system')
  })

  it('locks light mode when a light flavor is picked in dark mode', async () => {
    localStorage.setItem(MIRROR_KEYS.family, 'catppuccin')
    localStorage.setItem(MIRROR_KEYS.flavor, 'mocha')
    localStorage.setItem(MIRROR_KEYS.mode, 'dark')
    const user = userEvent.setup()
    render(<ThemeFixture />)

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('dark')

    await user.click(screen.getByRole('button', { name: 'Latte flavor' }))

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('light')
    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent('latte')
    expect(document.documentElement).toHaveClass('light')
    expect(readThemeCookie()).toEqual({
      family: 'catppuccin',
      flavor: 'latte',
      mode: 'light',
    })
  })

  it('locks dark mode when a dark-only flavor is picked', async () => {
    const user = userEvent.setup()
    render(<ThemeFixture />)

    await user.click(screen.getByRole('button', { name: 'Frappe flavor' }))

    expect(screen.getByLabelText('Theme mode')).toHaveTextContent('dark')
    expect(screen.getByLabelText('Theme family')).toHaveTextContent(
      'catppuccin'
    )
    expect(screen.getByLabelText('Theme flavor')).toHaveTextContent('frappe')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.body).toHaveAttribute('data-theme-flavor', 'frappe')
    expect(readThemeCookie()).toEqual({
      family: 'catppuccin',
      flavor: 'frappe',
      mode: 'dark',
    })
  })
})

describe('theme font selection', () => {
  it('keeps a manually selected Sans font after remounting', async () => {
    const user = userEvent.setup()
    const first = render(<ThemeFixture />)

    await user.click(screen.getByRole('button', { name: 'Sans font' }))
    first.unmount()
    render(<ThemeFixture />)

    expect(document.body).toHaveAttribute('data-theme-font', 'sans')
    expect(localStorage.getItem(LEGACY_KEYS.font)).toBe('sans')
  })

  it('restores the browser font after selecting Auto and remounting', async () => {
    localStorage.setItem(LEGACY_KEYS.font, 'sans')
    const user = userEvent.setup()
    const first = render(<ThemeFixture />)

    await user.click(screen.getByRole('button', { name: 'Auto font' }))

    expect(document.body).toHaveAttribute('data-theme-font', 'system')
    expect(localStorage.getItem(LEGACY_KEYS.font)).toBeNull()

    first.unmount()
    render(<ThemeFixture />)

    expect(document.body).toHaveAttribute('data-theme-font', 'system')
  })
})

describe('theme number-units preferences', () => {
  it('starts the workbench on auto and the dashboard on off without storing a key', () => {
    render(<ThemeFixture />)

    expect(screen.getByLabelText('Workbench number units')).toHaveTextContent(
      'auto'
    )
    expect(screen.getByLabelText('Dashboard number units')).toHaveTextContent(
      'off'
    )
    // "No key" is the default for both scopes, exactly like card motion.
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)
    ).toBeNull()
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)
    ).toBeNull()
  })

  it('stores only the scope that changed so the other page keeps its default', async () => {
    const user = userEvent.setup()
    render(<ThemeFixture />)

    await user.click(
      screen.getByRole('button', { name: 'Workbench Chinese units' })
    )

    expect(screen.getByLabelText('Workbench number units')).toHaveTextContent(
      'zh'
    )
    expect(screen.getByLabelText('Dashboard number units')).toHaveTextContent(
      'off'
    )
    expect(localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)).toBe(
      'zh'
    )
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)
    ).toBeNull()
  })

  it('keeps the workbench and the dashboard independent in both directions', async () => {
    const user = userEvent.setup()
    render(<ThemeFixture />)

    await user.click(
      screen.getByRole('button', { name: 'Dashboard English units' })
    )
    expect(screen.getByLabelText('Workbench number units')).toHaveTextContent(
      'auto'
    )
    expect(screen.getByLabelText('Dashboard number units')).toHaveTextContent(
      'en'
    )

    await user.click(
      screen.getByRole('button', { name: 'Workbench Chinese units' })
    )
    expect(screen.getByLabelText('Workbench number units')).toHaveTextContent(
      'zh'
    )
    expect(screen.getByLabelText('Dashboard number units')).toHaveTextContent(
      'en'
    )
    expect(localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)).toBe(
      'en'
    )
  })

  it('restores both scopes after remounting', async () => {
    const user = userEvent.setup()
    const first = render(<ThemeFixture />)

    await user.click(
      screen.getByRole('button', { name: 'Workbench Chinese units' })
    )
    await user.click(
      screen.getByRole('button', { name: 'Dashboard English units' })
    )

    first.unmount()
    render(<ThemeFixture />)

    expect(screen.getByLabelText('Workbench number units')).toHaveTextContent(
      'zh'
    )
    expect(screen.getByLabelText('Dashboard number units')).toHaveTextContent(
      'en'
    )
  })

  it('clears the stored key when a scope switches back to its default', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsWorkbench, 'zh')
    const user = userEvent.setup()
    render(<ThemeFixture />)

    expect(screen.getByLabelText('Workbench number units')).toHaveTextContent(
      'zh'
    )

    await user.click(
      screen.getByRole('button', { name: 'Workbench follows language' })
    )

    expect(screen.getByLabelText('Workbench number units')).toHaveTextContent(
      'auto'
    )
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)
    ).toBeNull()
  })

  it('falls back to the defaults for unknown stored values', () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsWorkbench, 'kilo')
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsDashboard, 'both')
    render(<ThemeFixture />)

    expect(screen.getByLabelText('Workbench number units')).toHaveTextContent(
      'auto'
    )
    expect(screen.getByLabelText('Dashboard number units')).toHaveTextContent(
      'off'
    )
  })

  it('resets both scopes to the defaults on a theme reset', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsWorkbench, 'zh')
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsDashboard, 'en')
    const user = userEvent.setup()
    render(<ThemeFixture />)

    await user.click(screen.getByRole('button', { name: 'Reset' }))

    expect(screen.getByLabelText('Workbench number units')).toHaveTextContent(
      'auto'
    )
    expect(screen.getByLabelText('Dashboard number units')).toHaveTextContent(
      'off'
    )
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)
    ).toBeNull()
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)
    ).toBeNull()
  })

  it('preserves both number-units keys during frontend cache initialization', () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsWorkbench, 'zh')
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsDashboard, 'en')

    initializeFrontendCache()
    render(<ThemeFixture />)

    // The cache wipe keeps every key registered in THEME_STORAGE_KEYS; a new
    // theme key that is not registered would be silently dropped here.
    expect(localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)).toBe(
      'zh'
    )
    expect(localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)).toBe(
      'en'
    )
    expect(screen.getByLabelText('Workbench number units')).toHaveTextContent(
      'zh'
    )
  })
})
