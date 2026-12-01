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
 * Console-background preference of the theme sheet (PRD ac-6, ac-9).
 *
 * The user asked for a *solid* console by default with two richer backdrops as
 * opt-ins: the dynamic starfield (`ambient`) and the deep-space scene
 * (`nebula`). The sheet therefore offers exactly three choices, the default
 * never needs a stored value, and the choice is mirrored to
 * `body[data-console-background]` so the shell can swap its single backdrop
 * mount point. These tests pin the default, the three-way switch, the
 * persistence, the fallback for stale values and the reset.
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

function consoleBackgroundGroup(): HTMLElement {
  return screen.getByRole('radiogroup', { name: 'Select console background' })
}

/** The deep-space thumbnail inside the "Deep space" option card. */
function deepSpacePreview(): HTMLElement {
  const preview = within(consoleBackgroundGroup())
    .getByRole('radio', { name: 'Deep space' })
    .querySelector<HTMLElement>('[data-slot="deep-space-preview"]')
  if (!preview) throw new Error('the deep-space thumbnail is missing')
  return preview
}

function clearState(): void {
  localStorage.clear()
  for (const entry of document.cookie.split(';')) {
    const name = entry.trim().split('=')[0]
    if (!name) continue
    document.cookie = `${name}=; Path=/; Max-Age=0`
  }
  document.documentElement.classList.remove('light', 'dark')
  document.body.removeAttribute('data-console-background')
}

beforeEach(clearState)

afterEach(() => {
  cleanup()
  clearState()
})

describe('console background preference', () => {
  it('defaults to the solid canvas without storing a preference', async () => {
    const user = renderSheet()
    await openSheet(user)

    expect(document.body).toHaveAttribute('data-console-background', 'solid')
    expect(
      within(consoleBackgroundGroup()).getByRole('radio', {
        name: 'Solid color',
      })
    ).toHaveAttribute('aria-checked', 'true')
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.consoleBackground)
    ).toBeNull()
  })

  it('offers exactly the three console backdrop options', async () => {
    const user = renderSheet()
    await openSheet(user)

    const radios = within(consoleBackgroundGroup()).getAllByRole('radio')
    expect(radios).toHaveLength(3)
    for (const name of ['Solid color', 'Dynamic starfield', 'Deep space']) {
      expect(
        within(consoleBackgroundGroup()).getByRole('radio', { name })
      ).toBeInTheDocument()
    }
  })

  it('switches the console to the starfield and persists the choice', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(
      within(consoleBackgroundGroup()).getByRole('radio', {
        name: 'Dynamic starfield',
      })
    )

    expect(document.body).toHaveAttribute('data-console-background', 'ambient')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.consoleBackground)).toBe(
      'ambient'
    )
  })

  it('switches the console to the deep-space scene and persists the choice', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(
      within(consoleBackgroundGroup()).getByRole('radio', {
        name: 'Deep space',
      })
    )

    expect(document.body).toHaveAttribute('data-console-background', 'nebula')
    expect(localStorage.getItem(THEME_STORAGE_KEYS.consoleBackground)).toBe(
      'nebula'
    )
  })

  it('restores the stored deep-space preference on the next mount', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.consoleBackground, 'nebula')
    const user = renderSheet()
    await openSheet(user)

    expect(document.body).toHaveAttribute('data-console-background', 'nebula')
    expect(
      within(consoleBackgroundGroup()).getByRole('radio', {
        name: 'Deep space',
      })
    ).toHaveAttribute('aria-checked', 'true')
  })

  it('falls back to the solid canvas for an unknown stored value', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.consoleBackground, 'glass')
    const user = renderSheet()
    await openSheet(user)

    expect(document.body).toHaveAttribute('data-console-background', 'solid')
  })

  it('clears the stored preference when resetting the theme', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(
      within(consoleBackgroundGroup()).getByRole('radio', {
        name: 'Deep space',
      })
    )
    await user.click(
      screen.getByRole('button', {
        name: 'Reset all settings to default values',
      })
    )

    expect(document.body).toHaveAttribute('data-console-background', 'solid')
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.consoleBackground)
    ).toBeNull()
  })

  it('lays the three options out without squeezing them', async () => {
    const user = renderSheet()
    await openSheet(user)

    // Three long labels cannot share a 390px phone sheet, so they stack there
    // and only become one row from the `sm` breakpoint up (the desktop sheet is
    // wider than its 448px cap at that point).
    const className = consoleBackgroundGroup().className
    expect(className).toContain('grid-cols-1')
    expect(className).toContain('sm:grid-cols-3')
  })

  it('walks all three options with the keyboard', async () => {
    const user = renderSheet()
    await openSheet(user)

    const group = consoleBackgroundGroup()
    within(group).getByRole('radio', { name: 'Solid color' }).focus()

    await user.keyboard('{ArrowRight}')
    expect(
      within(group).getByRole('radio', { name: 'Dynamic starfield' })
    ).toHaveFocus()
    expect(document.body).toHaveAttribute('data-console-background', 'ambient')

    await user.keyboard('{ArrowRight}')
    expect(
      within(group).getByRole('radio', { name: 'Deep space' })
    ).toHaveFocus()
    expect(document.body).toHaveAttribute('data-console-background', 'nebula')
  })
})

describe('deep-space thumbnail', () => {
  it('stacks the scene out of five or more gradient layers', async () => {
    const user = renderSheet()
    await openSheet(user)

    const preview = deepSpacePreview()
    const image = preview.style.backgroundImage
    const layers = image.match(/radial-gradient\(/g) ?? []

    // The old thumbnail was three flat gradients; the scene needs stars, the
    // shell glow, the disc, the photon ring and the horizon to read as a hole.
    expect(layers.length).toBeGreaterThanOrEqual(5)
    // One `background-size` entry per layer, or the extra layers collapse to 0.
    expect(preview.style.backgroundSize.split(',').length).toBe(layers.length)
  })

  it('derives every ink from the flavor tokens instead of hard-coded colours', async () => {
    const user = renderSheet()
    await openSheet(user)

    const image = deepSpacePreview().style.backgroundImage
    expect(image).toContain('color-mix(in oklab, var(--primary)')
    expect(image).toContain('color-mix(in oklab, var(--chart-2)')
    expect(image).toContain('color-mix(in oklab, var(--chart-3)')
    // The horizon is the painter's `void`: the background token at 16 %.
    expect(image).toContain('color-mix(in oklab, var(--background) 16%, black)')
    // No literals: the thumbnail follows all twelve flavors for free.
    expect(image).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })

  it('swaps its alpha set with the active appearance', async () => {
    const user = renderSheet()
    await openSheet(user)

    const preview = deepSpacePreview()
    // The initial appearance is light, so the stars use the paper ink: cream
    // paper needs the muted foreground, not the rose star tint.
    expect(preview).toHaveAttribute('data-appearance', 'light')
    const paperStack = preview.style.backgroundImage
    expect(paperStack).toContain('var(--muted-foreground)')

    await user.click(screen.getByRole('radio', { name: 'Dark' }))

    await waitFor(() =>
      expect(deepSpacePreview()).toHaveAttribute('data-appearance', 'dark')
    )
    const nightStack = deepSpacePreview().style.backgroundImage
    expect(nightStack).not.toBe(paperStack)
    expect(nightStack).toContain('var(--star-tint)')
  })

  it('stays pure CSS and keeps the mini card out of the horizon', async () => {
    const user = renderSheet()
    await openSheet(user)

    const card = within(consoleBackgroundGroup()).getByRole('radio', {
      name: 'Deep space',
    })

    // No canvas, no SVG and no image: previewing a backdrop costs no frame.
    expect(
      deepSpacePreview().querySelectorAll('canvas, svg, img, picture')
    ).toHaveLength(0)

    // The card mock shrank from 16×36 to 12×24 and moved to the bottom-right
    // corner, so the horizon at the centre of the 36px (`h-9`) plate stays bare.
    const plate = card.querySelector('span[aria-hidden="true"]')
    expect(plate).toHaveClass('h-9')
    const mock = card.querySelector('[data-slot="console-background-card"]')
    expect(mock).toHaveClass('absolute', 'h-3', 'w-6', 'right-1.5', 'bottom-1')
    expect(mock).not.toHaveClass('h-4')
    expect(mock).not.toHaveClass('w-9')
  })
})
