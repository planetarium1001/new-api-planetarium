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
 * PRD ac-13 (UI half): the theme sheet switches all twelve flavors, persists the
 * choice in the `planetarium_llm_theme` cookie, keeps `html.dark` in sync with
 * the appearance, and paints the flavor cards with the Planetarium surface
 * tokens instead of a card glow.
 *
 * The palette cards are read through the `Select palette` radiogroup; the exact
 * per-family flavor sets come from `getThemeFamilyFlavors`, so this suite fails
 * if a family loses or gains a flavor without the sheet following.
 */
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ThemeSettingsSheet } from '@/components/config-drawer'
import { SidebarProvider } from '@/components/ui/sidebar'
import { DirectionProvider } from '@/context/direction-provider'
import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import {
  getThemeFamilyFlavors,
  THEME_FAMILIES,
  THEME_FLAVORS,
  type ThemeFamily,
  type ThemeFlavor,
} from '@/lib/theme-customization'
import { THEME_COOKIE_NAME } from '@/lib/theme-storage'

type User = ReturnType<typeof userEvent.setup>

function renderSheet(): User {
  const user = userEvent.setup()
  render(
    <ThemeProvider>
      <ThemeCustomizationProvider>
        <DirectionProvider>
          <SidebarProvider>
            <ThemeSettingsSheet
              trigger={<button type='button'>Open theme</button>}
            />
          </SidebarProvider>
        </DirectionProvider>
      </ThemeCustomizationProvider>
    </ThemeProvider>
  )
  return user
}

async function openSheet(user: User) {
  await user.click(screen.getByRole('button', { name: 'Open theme' }))
  await screen.findByRole('dialog')
}

function paletteGroup(): HTMLElement {
  return screen.getByRole('radiogroup', { name: 'Select palette' })
}

function familyGroup(): HTMLElement {
  return screen.getByRole('radiogroup', { name: 'Select color family' })
}

function readThemeCookie(): Record<string, string> | null {
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${THEME_COOKIE_NAME}=([^;]*)`)
  )
  if (!match) return null
  return JSON.parse(decodeURIComponent(match[1]))
}

function clearThemeState(): void {
  localStorage.clear()
  for (const entry of document.cookie.split(';')) {
    const name = entry.trim().split('=')[0]
    if (!name) continue
    document.cookie = `${name}=; Path=/; Max-Age=0`
  }
  document.documentElement.classList.remove('light', 'dark')
  for (const element of [document.documentElement, document.body]) {
    for (const name of element.getAttributeNames()) {
      if (name.startsWith('data-theme-')) element.removeAttribute(name)
    }
  }
}

beforeEach(clearThemeState)

afterEach(() => {
  cleanup()
  clearThemeState()
})

describe('theme flavor grid — coverage', () => {
  it('renders every family as a named radio in the family group', async () => {
    const user = renderSheet()
    await openSheet(user)

    const radios = within(familyGroup()).getAllByRole('radio')
    expect(radios).toHaveLength(THEME_FAMILIES.length)
    for (const family of THEME_FAMILIES) {
      expect(
        within(familyGroup()).getByRole('radio', { name: family.labelKey })
      ).toBeInTheDocument()
    }
  })

  it('offers exactly the active family flavors and covers all twelve flavors across families', async () => {
    const user = renderSheet()
    await openSheet(user)

    const seen = new Set<string>()
    for (const family of THEME_FAMILIES) {
      await user.click(
        within(familyGroup()).getByRole('radio', { name: family.labelKey })
      )
      const expected = getThemeFamilyFlavors(family.value)
      const rendered = within(paletteGroup()).getAllByRole('radio')
      expect(rendered).toHaveLength(expected.length)
      for (const flavor of expected) seen.add(flavor.value)
    }

    expect(seen.size).toBe(THEME_FLAVORS.length)
    expect(THEME_FLAVORS).toHaveLength(12)
  })

  it('labels each palette card with its flavor name and light/dark appearance', async () => {
    const user = renderSheet()
    await openSheet(user)

    for (const flavor of getThemeFamilyFlavors('planetarium')) {
      const mode = flavor.mode === 'light' ? 'Light' : 'Dark'
      expect(
        within(paletteGroup()).getByRole('radio', {
          name: `${flavor.labelKey} — ${mode}`,
        })
      ).toBeInTheDocument()
    }
  })
})

describe('theme flavor grid — all twelve flavors switch', () => {
  it.each(THEME_FLAVORS.map((flavor) => [flavor.value, flavor] as const))(
    'applies %s to the DOM, the document class and the cookie',
    async (flavorValue: ThemeFlavor) => {
      const flavor = THEME_FLAVORS.find((item) => item.value === flavorValue)
      if (!flavor) throw new Error(`unknown flavor ${flavorValue}`)
      const user = renderSheet()
      await openSheet(user)

      await user.click(
        within(familyGroup()).getByRole('radio', {
          name: `theme.family.${flavor.family}`,
        })
      )
      await user.click(
        within(paletteGroup()).getByRole('radio', {
          name: `${flavor.labelKey} — ${flavor.mode === 'light' ? 'Light' : 'Dark'}`,
        })
      )

      expect(document.body).toHaveAttribute('data-theme-family', flavor.family)
      expect(document.body).toHaveAttribute('data-theme-flavor', flavor.value)
      expect(document.documentElement).toHaveAttribute(
        'data-theme-flavor',
        flavor.value
      )
      if (flavor.mode === 'dark') {
        expect(document.documentElement).toHaveClass('dark')
        expect(document.documentElement).not.toHaveClass('light')
      } else {
        expect(document.documentElement).toHaveClass('light')
        expect(document.documentElement).not.toHaveClass('dark')
      }
      // The cookie records the family and flavor exactly. The mode may stay
      // `system` when the picked flavor already is that family's default for
      // the system appearance (choosing a family never forces an appearance);
      // a dark flavor, by contrast, must lock dark so `html.dark` cannot drift.
      expect(readThemeCookie()).toMatchObject({
        family: flavor.family,
        flavor: flavor.value,
      })
      const cookieMode = readThemeCookie()?.mode
      if (flavor.mode === 'dark') {
        expect(cookieMode).toBe('dark')
      } else {
        expect(cookieMode).not.toBe('dark')
      }
      expect(
        within(paletteGroup()).getByRole('radio', {
          name: `${flavor.labelKey} — ${flavor.mode === 'light' ? 'Light' : 'Dark'}`,
        })
      ).toHaveAttribute('aria-checked', 'true')
    }
  )
})

describe('theme flavor grid — switching', () => {
  it('applies a Catppuccin flavor to the DOM and the cookie', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(
      within(familyGroup()).getByRole('radio', {
        name: 'theme.family.catppuccin',
      })
    )
    await user.click(
      within(paletteGroup()).getByRole('radio', {
        name: 'theme.flavor.frappe — Dark',
      })
    )

    expect(document.body).toHaveAttribute('data-theme-family', 'catppuccin')
    expect(document.body).toHaveAttribute('data-theme-flavor', 'frappe')
    expect(document.documentElement).toHaveAttribute(
      'data-theme-flavor',
      'frappe'
    )
    expect(document.documentElement).toHaveClass('dark')
    expect(readThemeCookie()).toEqual({
      family: 'catppuccin',
      flavor: 'frappe',
      mode: 'dark',
    })
  })

  it('applies a Tokyo Night flavor and keeps the light appearance in sync', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(
      within(familyGroup()).getByRole('radio', {
        name: 'theme.family.tokyonight',
      })
    )
    await user.click(
      within(paletteGroup()).getByRole('radio', {
        name: 'theme.flavor.day — Light',
      })
    )

    expect(document.body).toHaveAttribute('data-theme-family', 'tokyonight')
    expect(document.body).toHaveAttribute('data-theme-flavor', 'day')
    expect(document.documentElement).toHaveClass('light')
    expect(document.documentElement).not.toHaveClass('dark')
    expect(readThemeCookie()?.flavor).toBe('day')
  })

  it('switches between the two Planetarium flavors in light and dark', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(
      within(paletteGroup()).getByRole('radio', {
        name: 'theme.flavor.planetarium-night — Dark',
      })
    )
    expect(document.body).toHaveAttribute(
      'data-theme-flavor',
      'planetarium-night'
    )
    expect(document.documentElement).toHaveClass('dark')

    await user.click(
      within(paletteGroup()).getByRole('radio', {
        name: 'theme.flavor.planetarium-day — Light',
      })
    )
    expect(document.body).toHaveAttribute(
      'data-theme-flavor',
      'planetarium-day'
    )
    expect(document.documentElement).toHaveClass('light')
  })

  it('marks only the applied flavor as checked', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(
      within(paletteGroup()).getByRole('radio', {
        name: 'theme.flavor.planetarium-night — Dark',
      })
    )

    const checked = within(paletteGroup())
      .getAllByRole('radio')
      .filter((radio) => radio.getAttribute('aria-checked') === 'true')
    expect(checked).toHaveLength(1)
    expect(checked[0]).toHaveAccessibleName(
      'theme.flavor.planetarium-night — Dark'
    )
  })

  it('moves the flavor selection with arrow keys', async () => {
    const user = renderSheet()
    await openSheet(user)

    const active = within(paletteGroup()).getByRole('radio', {
      name: 'theme.flavor.planetarium-day — Light',
    })
    await waitFor(() => expect(active).toHaveFocus())
    await user.keyboard('{ArrowRight}')

    expect(document.body).toHaveAttribute(
      'data-theme-flavor',
      'planetarium-night'
    )
    expect(
      within(paletteGroup()).getByRole('radio', {
        name: 'theme.flavor.planetarium-night — Dark',
      })
    ).toHaveAttribute('aria-checked', 'true')
  })
})

describe('theme flavor cards — Planetarium surface treatment', () => {
  it('paints cards with opaque surface tokens and no card glow', async () => {
    const user = renderSheet()
    await openSheet(user)

    for (const card of within(paletteGroup()).getAllByRole('radio')) {
      const className = card.className
      expect(className).toContain('bg-surface-1')
      expect(className).toContain('border-hairline')
      expect(className).toContain('data-checked:bg-card-wash')
      expect(className).not.toMatch(/shadow-(md|lg|xl)/)
      expect(className).not.toContain('glow')
    }
  })

  it('exposes the selected card check mark only for the applied flavor', async () => {
    const user = renderSheet()
    await openSheet(user)

    const selected = within(paletteGroup()).getByRole('radio', {
      name: 'theme.flavor.planetarium-day — Light',
    })
    expect(selected).toHaveAttribute('aria-checked', 'true')
    expect(selected).toHaveClass('data-checked:bg-card-wash')
  })
})

describe('theme family grid', () => {
  it.each(THEME_FAMILIES.map((family) => [family.value, family] as const))(
    'applies the %s family through the provider',
    async (familyValue: ThemeFamily) => {
      const user = renderSheet()
      await openSheet(user)

      await user.click(
        within(familyGroup()).getByRole('radio', {
          name: `theme.family.${familyValue}`,
        })
      )

      expect(document.body).toHaveAttribute('data-theme-family', familyValue)
      expect(readThemeCookie()?.family).toBe(familyValue)
    }
  )
})
