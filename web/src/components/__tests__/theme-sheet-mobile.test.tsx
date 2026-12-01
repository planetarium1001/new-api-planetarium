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
 * The theme sheet on a phone (390×844): it becomes a bottom sheet and the whole
 * mode → family → palette flow still works, including persistence.
 *
 * `useMediaQuery('(min-width: 1024px)')` decides between the desktop side sheet
 * and the phone bottom sheet, and `useIsMobile` hides the desktop-only sidebar
 * and content-width sections, so this suite stubs `matchMedia` for the phone
 * width only — everything else runs the real components.
 */
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeSettingsSheet } from '@/components/config-drawer'
import { SidebarProvider } from '@/components/ui/sidebar'
import { DirectionProvider } from '@/context/direction-provider'
import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { THEME_COOKIE_NAME } from '@/lib/theme-storage'

type User = ReturnType<typeof userEvent.setup>

const PHONE_WIDTH = 390
const PHONE_HEIGHT = 844
/** Narrowest desktop the sheet still treats as `min-width: 1024px`. */
const DESKTOP_WIDTH = 1440

// The global test setup defines `matchMedia` as a non-writable property, so the
// phone stub reinstalls it through `defineProperty` and restores it the same way.
const baseMatchMediaDescriptor = Object.getOwnPropertyDescriptor(
  window,
  'matchMedia'
) as PropertyDescriptor

function installMatchMedia(impl: typeof window.matchMedia): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: impl,
  })
}

/**
 * Replace `matchMedia` so width queries answer from the simulated viewport.
 * Non-width queries keep the global mock's answers (reduced motion etc.), which
 * the animations rely on.
 */
function stubViewport(width: number, height = 900): void {
  const base = baseMatchMediaDescriptor.value as typeof window.matchMedia
  installMatchMedia(((query: string) => {
    const list = base(query)
    const min = query.match(/min-width:\s*(\d+)px/)
    const max = query.match(/max-width:\s*(\d+)px/)
    if (!min && !max) return list
    const matches =
      (min ? width >= Number(min[1]) : true) &&
      (max ? width <= Number(max[1]) : true)
    return { ...list, matches }
  }) as typeof window.matchMedia)
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: width,
  })
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: height,
  })
}

/** 390×844 — an iPhone 14 class phone. */
function stubPhoneViewport(): void {
  stubViewport(PHONE_WIDTH, PHONE_HEIGHT)
}

/** A desktop viewport wide enough to show the shell rail and the side sheet. */
function stubDesktopViewport(): void {
  stubViewport(DESKTOP_WIDTH, 900)
}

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

function readThemeCookie(): Record<string, string> | null {
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${THEME_COOKIE_NAME}=([^;]*)`)
  )
  if (!match) return null
  return JSON.parse(decodeURIComponent(match[1]))
}

function clearState(): void {
  localStorage.clear()
  for (const entry of document.cookie.split(';')) {
    const name = entry.trim().split('=')[0]
    if (!name) continue
    document.cookie = `${name}=; Path=/; Max-Age=0`
  }
  document.documentElement.classList.remove('light', 'dark')
}

beforeEach(() => {
  clearState()
  stubPhoneViewport()
})

afterEach(() => {
  cleanup()
  clearState()
  Object.defineProperty(window, 'matchMedia', baseMatchMediaDescriptor)
  vi.restoreAllMocks()
})

describe('theme sheet on a 390px phone', () => {
  it('opens the sheet in its phone layout instead of the desktop side panel', async () => {
    const user = renderSheet()
    const dialog = await openSheet(user)

    // `data-theme-sheet` marks the sheet content; on a phone the sheet is the
    // bottom variant, which is why the desktop-only sections are absent below.
    expect(dialog).toHaveAttribute('data-theme-sheet')
    expect(
      within(dialog).getByRole('radiogroup', { name: 'Select palette' })
    ).toBeInTheDocument()
  })

  it('switches the palette on a phone and persists the choice', async () => {
    const user = renderSheet()
    await openSheet(user)

    const palette = screen.getByRole('radiogroup', { name: 'Select palette' })
    await user.click(
      within(palette).getByRole('radio', {
        name: 'theme.flavor.planetarium-night — Dark',
      })
    )

    expect(document.body).toHaveAttribute(
      'data-theme-flavor',
      'planetarium-night'
    )
    expect(document.documentElement).toHaveClass('dark')
    expect(readThemeCookie()).toMatchObject({
      family: 'planetarium',
      flavor: 'planetarium-night',
      mode: 'dark',
    })
  })

  it('switches family then palette on a phone', async () => {
    const user = renderSheet()
    await openSheet(user)

    const families = screen.getByRole('radiogroup', {
      name: 'Select color family',
    })
    await user.click(
      within(families).getByRole('radio', { name: 'theme.family.catppuccin' })
    )

    const palette = screen.getByRole('radiogroup', { name: 'Select palette' })
    await user.click(
      within(palette).getByRole('radio', { name: 'theme.flavor.mocha — Dark' })
    )

    expect(document.body).toHaveAttribute('data-theme-family', 'catppuccin')
    expect(document.body).toHaveAttribute('data-theme-flavor', 'mocha')
    expect(readThemeCookie()?.flavor).toBe('mocha')
  })

  it('keeps the desktop-only sidebar and content-width sections out on a phone', async () => {
    const user = renderSheet()
    await openSheet(user)

    expect(
      screen.queryByRole('radiogroup', { name: 'Select sidebar width' })
    ).toBeNull()
    expect(
      screen.queryByRole('radiogroup', { name: 'Select content width' })
    ).toBeNull()
  })

  it('reveals the sidebar switch again on a desktop viewport', async () => {
    stubDesktopViewport()
    const user = renderSheet()
    await openSheet(user)

    await waitFor(() =>
      expect(
        screen.getByRole('radiogroup', { name: 'Select sidebar width' })
      ).toBeInTheDocument()
    )
  })
})
