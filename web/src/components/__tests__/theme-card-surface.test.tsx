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
 * Card-opacity preference of the theme sheet (PRD ac-8).
 *
 * The default is "solid colour at 84 %" (`translucent`): cards let the starfield
 * show faintly while body text keeps its contrast. The sheet offers exactly two
 * choices, the default never needs a stored value, and the choice is applied as
 * `data-theme-card-surface` on `<body>` so the `--card-face` token flips in one
 * place. These tests pin that contract: the default, the switch, the persistence
 * and the reset. The opaque table face (`--table-row`) is pinned separately in
 * `components/ambient/__tests__/surface-tokens.test.ts`.
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ThemeSettingsSheet } from '@/components/config-drawer'
import { SidebarProvider } from '@/components/ui/sidebar'
import { DirectionProvider } from '@/context/direction-provider'
import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { THEME_STORAGE_KEYS } from '@/lib/theme-storage'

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

async function openSheet(user: User): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Open theme' }))
  return screen.findByRole('dialog')
}

function cardSurfaceGroup(): HTMLElement {
  return screen.getByRole('radiogroup', { name: 'Select card opacity' })
}

function clearState(): void {
  localStorage.clear()
  for (const entry of document.cookie.split(';')) {
    const name = entry.trim().split('=')[0]
    if (!name) continue
    document.cookie = `${name}=; Path=/; Max-Age=0`
  }
  document.documentElement.classList.remove('light', 'dark')
  document.body.removeAttribute('data-theme-card-surface')
}

beforeEach(clearState)

afterEach(() => {
  cleanup()
  clearState()
})

describe('card opacity preference', () => {
  it('defaults to the translucent face without storing a preference', async () => {
    const user = renderSheet()
    await openSheet(user)

    expect(document.body).toHaveAttribute(
      'data-theme-card-surface',
      'translucent'
    )
    expect(
      within(cardSurfaceGroup()).getByRole('radio', { name: 'Translucent' })
    ).toHaveAttribute('aria-checked', 'true')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.cardSurface)).toBeNull()
  })

  it('offers exactly the two opacity options', async () => {
    const user = renderSheet()
    await openSheet(user)

    const radios = within(cardSurfaceGroup()).getAllByRole('radio')
    expect(radios).toHaveLength(2)
    expect(
      within(cardSurfaceGroup()).getByRole('radio', { name: 'Opaque' })
    ).toBeInTheDocument()
  })

  it('switches the card face to opaque and persists the choice', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(
      within(cardSurfaceGroup()).getByRole('radio', { name: 'Opaque' })
    )

    expect(document.body).toHaveAttribute('data-theme-card-surface', 'opaque')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.cardSurface)).toBe('opaque')
  })

  it('restores the stored opaque preference on the next mount', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.cardSurface, 'opaque')
    const user = renderSheet()
    await openSheet(user)

    expect(document.body).toHaveAttribute('data-theme-card-surface', 'opaque')
    expect(
      within(cardSurfaceGroup()).getByRole('radio', { name: 'Opaque' })
    ).toHaveAttribute('aria-checked', 'true')
  })

  it('falls back to the translucent face for an unknown stored value', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.cardSurface, 'glass')
    const user = renderSheet()
    await openSheet(user)

    expect(document.body).toHaveAttribute(
      'data-theme-card-surface',
      'translucent'
    )
  })

  it('clears the stored preference when resetting the theme', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(
      within(cardSurfaceGroup()).getByRole('radio', { name: 'Opaque' })
    )
    await user.click(
      screen.getByRole('button', {
        name: 'Reset all settings to default values',
      })
    )

    expect(document.body).toHaveAttribute(
      'data-theme-card-surface',
      'translucent'
    )
    expect(localStorage.getItem(THEME_STORAGE_KEYS.cardSurface)).toBeNull()
  })
})
