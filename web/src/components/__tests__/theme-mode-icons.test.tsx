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
 * Mode cards of the theme sheet (PRD ac-13, UI half).
 *
 * System, Light and Dark sit in one radiogroup, so the three cards have to read
 * as one set: the same mini-window page plate, the same inset content area, the
 * same 24px (`h-6`) render height. The System card used to be the exception — no
 * page plate, `primary`-tinted glyphs and a `rounded-md` crop — which is why it
 * looked like a different icon (and why the user flagged it).
 *
 * These tests pin the isomorphism, the neutral ink (no `primary` token left), and
 * the two things that make the System card mean "follows the OS": both the light
 * *and* the dark render of the same page are painted into it, clipped to a
 * right half so one glance reads "light + dark".
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { IconThemeSystem } from '@/assets/custom/icon-theme-system'
import { ThemeSettingsSheet } from '@/components/config-drawer'
import { SidebarProvider } from '@/components/ui/sidebar'
import { DirectionProvider } from '@/context/direction-provider'
import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'

type User = ReturnType<typeof userEvent.setup>

/** Every sibling icon draws the same 79.86 × 51.14 window (`h-6` → 37.5 × 24). */
const PAGE_VIEW_BOX = '0 0 79.86 51.14'

/** Inks the light and dark sibling icons are built from (no `primary` token). */
const NEUTRAL_INKS = new Set([
  '#d9d9d9', // light page shell
  '#ecedef', // light content area
  '#fff', // light glyphs
  '#c0c4c4', // light dashboard bars
  '#1d2b3f', // dark page shell
  '#0d1628', // dark content area
  '#2a62bc', // dark dashboard bars
  '#2f5491', // dark pie
  '#17273f', // dark plate
])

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

/** The three mode cards' icons, in radiogroup order (System, Light, Dark). */
function modeIcons(): SVGSVGElement[] {
  const group = screen.getByRole('radiogroup', { name: 'Select theme mode' })
  return within(group)
    .getAllByRole('radio')
    .map((radio) => {
      const icon = radio.querySelector('svg')
      if (!icon) {
        throw new Error(
          `mode card "${radio.getAttribute('aria-label')}" has no icon`
        )
      }
      return icon
    })
}

function clearState(): void {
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

beforeEach(clearState)

afterEach(() => {
  cleanup()
  clearState()
})

describe('theme mode card icons', () => {
  it('renders the three cards as the same mini-window page at the sheet size', async () => {
    const user = renderSheet()
    await openSheet(user)

    const icons = modeIcons()
    expect(icons).toHaveLength(3)

    const plates = icons.map((icon) => icon.querySelector('rect[rx="3.5"]'))
    const contentAreas = icons.map((icon) =>
      [...icon.querySelectorAll('path')].find((path) =>
        (path.getAttribute('d') ?? '').startsWith('M22.88 0h52.97')
      )
    )

    for (const [index, icon] of icons.entries()) {
      // Same canvas and the same render height (`h-6` = 24px) on every card.
      expect(icon).toHaveAttribute('viewBox', PAGE_VIEW_BOX)
      expect(icon).toHaveClass('h-6')
      // Decorative: the card label is the accessible name, not the glyph.
      expect(icon).toHaveAttribute('aria-hidden', 'true')
      // Same full-page plate (`#d9d9d9`, rounded at 3.5) as the other two cards.
      const plate = plates[index] as SVGRectElement
      expect(plate.getAttribute('x')).toBe('0.53')
      expect(plate.getAttribute('y')).toBe('0.5')
      expect(plate.getAttribute('width')).toBe('78.83')
      expect(plate.getAttribute('height')).toBe('50.14')
      expect(plate.getAttribute('rx')).toBe('3.5')
      // Same inset content area (the page behind the dashboard glyphs).
      expect(contentAreas[index]).not.toBeUndefined()
    }
  })

  it('paints the system card with the sibling neutral inks instead of primary tokens', async () => {
    const user = renderSheet()
    await openSheet(user)

    const [system] = modeIcons()
    const className = system.getAttribute('class') ?? ''
    // A plain asset now: no accent ink, no self-crop, no unchecked-state flip.
    expect(className).not.toContain('primary')
    expect(className).not.toContain('rounded-md')
    expect(className).not.toContain('group-data-unchecked')

    const inks = [...system.querySelectorAll('[fill], [stroke]')].flatMap(
      (node) => [node.getAttribute('fill'), node.getAttribute('stroke')]
    )
    expect(inks.length).toBeGreaterThan(0)
    for (const ink of inks) {
      if (ink === null || ink === 'none') continue
      expect(ink).not.toContain('primary')
      expect(ink).not.toContain('currentColor')
      expect(ink).not.toContain('var(')
      expect(NEUTRAL_INKS.has(ink)).toBe(true)
    }
  })

  it('paints both appearances into the system card so it reads as "follows the OS"', async () => {
    const user = renderSheet()
    await openSheet(user)

    const [system] = modeIcons()
    const inks = new Set(
      [...system.querySelectorAll('[fill]')].map((node) =>
        node.getAttribute('fill')
      )
    )
    // The light page and the dark page are both in the file …
    expect(inks.has('#d9d9d9')).toBe(true)
    expect(inks.has('#ecedef')).toBe(true)
    expect(inks.has('#1d2b3f')).toBe(true)
    expect(inks.has('#0d1628')).toBe(true)

    // … with the dark render clipped to the right half of the light one.
    const clips = [...system.querySelectorAll('clipPath')]
    expect(clips).toHaveLength(2)
    const halfPage = clips.find((clip) => clip.id.includes('night'))
    expect(halfPage).not.toBeUndefined()
    expect(halfPage?.id).toBeTruthy()
    const splitRect = halfPage?.querySelector('rect')
    expect(splitRect?.getAttribute('x')).toBe('39.93')
    expect(splitRect?.getAttribute('width')).toBe('39.93')

    const clipped = [...system.querySelectorAll('[clip-path]')]
    expect(clipped.length).toBeGreaterThanOrEqual(1)
    expect(clipped.at(-1)?.getAttribute('clip-path')).toBe(
      `url(#${halfPage?.id})`
    )
  })

  it('gives every system card its own clip ids', () => {
    const { container } = render(
      <>
        <IconThemeSystem />
        <IconThemeSystem />
      </>
    )

    const ids = [...container.querySelectorAll('[id]')].map((node) => node.id)
    expect(ids.length).toBeGreaterThan(0)
    expect(new Set(ids).size).toBe(ids.length)
    for (const icon of container.querySelectorAll('svg')) {
      const ownIds = new Set(
        [...icon.querySelectorAll('[id]')].map((node) => node.id)
      )
      expect(ownIds.size).toBeGreaterThan(0)
      for (const clipped of icon.querySelectorAll('[clip-path]')) {
        const reference = clipped
          .getAttribute('clip-path')
          ?.replace(/^url\(#/, '')
          .replace(/\)$/, '')
        expect(ownIds.has(reference ?? '')).toBe(true)
      }
    }
  })
})
