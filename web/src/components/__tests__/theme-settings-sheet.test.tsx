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
import { LayoutProvider } from '@/context/layout-provider'
import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { THEME_COOKIE_NAME, THEME_STORAGE_KEYS } from '@/lib/theme-storage'

function renderThemeSheet(): ReturnType<typeof userEvent.setup> {
  const user = userEvent.setup()
  render(
    <ThemeProvider>
      <ThemeCustomizationProvider>
        <DirectionProvider>
          <LayoutProvider>
            <SidebarProvider>
              <ThemeSettingsSheet
                trigger={<button type='button'>Open theme</button>}
              />
            </SidebarProvider>
          </LayoutProvider>
        </DirectionProvider>
      </ThemeCustomizationProvider>
    </ThemeProvider>
  )
  return user
}

async function openThemeSheet(
  user: ReturnType<typeof userEvent.setup>
): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Open theme' }))
  return screen.findByRole('dialog')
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
  localStorage.clear()
  clearCookies()
  document.documentElement.classList.remove('light', 'dark')
  for (const name of document.body.getAttributeNames()) {
    if (name.startsWith('data-theme-')) document.body.removeAttribute(name)
  }
  document.body.removeAttribute('data-card-motion')
})

describe('theme sheet sections', () => {
  it('exposes the mode, family and palette as named radiogroups', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)

    expect(
      screen.getByRole('radiogroup', { name: 'Select theme mode' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('radiogroup', { name: 'Select color family' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('radiogroup', { name: 'Select palette' })
    ).toBeInTheDocument()
  })

  it('names the mode cards by their label and keeps their previews decorative', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)

    const group = screen.getByRole('radiogroup', { name: 'Select theme mode' })
    const cards = within(group).getAllByRole('radio')

    // The label is the accessible name: the mini-window previews are decoration
    // and must not leak into the name (or the card would read "System <svg>").
    expect(cards.map((card) => card.getAttribute('aria-label'))).toEqual([
      'System',
      'Light',
      'Dark',
    ])
    for (const card of cards) {
      const preview = card.querySelector('span[aria-hidden="true"]')
      const icons = [...(preview?.children ?? [])].filter(
        (child) => child.tagName.toLowerCase() === 'svg'
      )
      expect(icons).toHaveLength(1)
      expect(icons[0]).toHaveAttribute('aria-hidden', 'true')
    }
  })

  it('marks the current mode, family and palette as checked', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)

    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()
    expect(
      screen.getByRole('radio', { name: 'theme.family.planetarium' })
    ).toBeChecked()
    expect(
      screen.getByRole('radio', {
        name: 'theme.flavor.planetarium-day — Light',
      })
    ).toBeChecked()
  })

  it('focuses the active palette when the sheet opens', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)

    await waitFor(() =>
      expect(
        screen.getByRole('radio', {
          name: 'theme.flavor.planetarium-day — Light',
        })
      ).toHaveFocus()
    )
  })

  it('lists the palettes of the selected family and applies the family', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)

    await user.click(
      screen.getByRole('radio', { name: 'theme.family.catppuccin' })
    )

    expect(
      screen.getByRole('radio', { name: 'theme.family.catppuccin' })
    ).toBeChecked()
    expect(
      screen.getByRole('radio', { name: 'theme.flavor.latte — Light' })
    ).toBeChecked()
    expect(
      screen.queryByRole('radio', {
        name: 'theme.flavor.planetarium-day — Light',
      })
    ).not.toBeInTheDocument()
    expect(document.body).toHaveAttribute('data-theme-family', 'catppuccin')
    expect(document.body).toHaveAttribute('data-theme-flavor', 'latte')
  })

  it('applies a palette immediately, switches dark mode and stores the cookie', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)
    await user.click(
      screen.getByRole('radio', { name: 'theme.family.catppuccin' })
    )

    await user.click(
      screen.getByRole('radio', { name: 'theme.flavor.mocha — Dark' })
    )

    expect(
      screen.getByRole('radio', { name: 'theme.flavor.mocha — Dark' })
    ).toBeChecked()
    expect(document.body).toHaveAttribute('data-theme-family', 'catppuccin')
    expect(document.body).toHaveAttribute('data-theme-flavor', 'mocha')
    expect(document.documentElement).toHaveClass('dark')
    expect(readThemeCookie()).toEqual({
      family: 'catppuccin',
      flavor: 'mocha',
      mode: 'dark',
    })
  })

  it('follows the family dark default when dark mode is chosen', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)

    await user.click(screen.getByRole('radio', { name: 'Dark' }))

    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(document.body).toHaveAttribute(
      'data-theme-flavor',
      'planetarium-night'
    )
    expect(document.documentElement).toHaveClass('dark')
  })

  it('moves the palette selection with arrow keys', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)

    const activeFlavor = screen.getByRole('radio', {
      name: 'theme.flavor.planetarium-day — Light',
    })
    await waitFor(() => expect(activeFlavor).toHaveFocus())
    await user.keyboard('{ArrowRight}')

    expect(
      screen.getByRole('radio', {
        name: 'theme.flavor.planetarium-night — Dark',
      })
    ).toBeChecked()
    expect(document.body).toHaveAttribute(
      'data-theme-flavor',
      'planetarium-night'
    )
  })
})

describe('theme sheet card motion', () => {
  // "Off" is also a number-unit state, so every card-motion query is scoped to
  // its own group instead of the whole sheet.
  function cardMotionGroup(): HTMLElement {
    return screen.getByRole('radiogroup', { name: 'Select card motion' })
  }

  it('defaults to off without storing a preference', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)

    expect(document.body).toHaveAttribute('data-card-motion', 'off')
    expect(
      within(cardMotionGroup()).getByRole('radio', { name: 'Off' })
    ).toBeChecked()
    expect(localStorage.getItem(THEME_STORAGE_KEYS.motion)).toBeNull()
  })

  it('turns card motion on and persists the opt-in', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)

    await user.click(
      within(cardMotionGroup()).getByRole('radio', { name: 'On' })
    )

    expect(
      within(cardMotionGroup()).getByRole('radio', { name: 'On' })
    ).toBeChecked()
    expect(document.body).toHaveAttribute('data-card-motion', 'on')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.motion)).toBe('on')
  })

  it('restores a stored opt-in on the next mount', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.motion, 'on')
    const user = renderThemeSheet()
    await openThemeSheet(user)

    expect(document.body).toHaveAttribute('data-card-motion', 'on')
    expect(
      within(cardMotionGroup()).getByRole('radio', { name: 'On' })
    ).toBeChecked()
  })

  it('falls back to off for an unknown stored value', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.motion, 'always')
    const user = renderThemeSheet()
    await openThemeSheet(user)

    expect(document.body).toHaveAttribute('data-card-motion', 'off')
    expect(
      within(cardMotionGroup()).getByRole('radio', { name: 'Off' })
    ).toBeChecked()
  })

  it('turns card motion back off when the theme is reset', async () => {
    const user = renderThemeSheet()
    await openThemeSheet(user)

    await user.click(
      within(cardMotionGroup()).getByRole('radio', { name: 'On' })
    )
    await user.click(
      screen.getByRole('button', {
        name: 'Reset all settings to default values',
      })
    )

    expect(document.body).toHaveAttribute('data-card-motion', 'off')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.motion)).toBeNull()
  })
})

describe('theme sheet dialog behaviour', () => {
  it('closes on Escape and returns focus to the trigger', async () => {
    const user = renderThemeSheet()
    const trigger = screen.getByRole('button', { name: 'Open theme' })
    await openThemeSheet(user)

    await user.keyboard('{Escape}')

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    await waitFor(() => expect(trigger).toHaveFocus())
  })
})

describe('theme sheet outside the app shell', () => {
  it('renders theme sections without a SidebarProvider and hides sidebar controls', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <ThemeCustomizationProvider>
          <DirectionProvider>
            <ThemeSettingsSheet
              trigger={<button type='button'>Open public theme</button>}
            />
          </DirectionProvider>
        </ThemeCustomizationProvider>
      </ThemeProvider>
    )

    await user.click(screen.getByRole('button', { name: 'Open public theme' }))
    const dialog = await screen.findByRole('dialog')

    expect(dialog).toBeInTheDocument()
    expect(
      screen.getByRole('radiogroup', { name: /Mode|Theme mode/i })
    ).toBeInTheDocument()
    expect(screen.queryByText('Sidebar')).not.toBeInTheDocument()
    expect(screen.queryByText('Layout')).not.toBeInTheDocument()
  })
})
