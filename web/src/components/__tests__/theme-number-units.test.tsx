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
 * "Number units" section of the theme sheet (PRD ac-5).
 *
 * The section holds two independent scopes — the workbench and the data
 * dashboard — and each offers the same four states: off, follow the interface
 * language, force Chinese units, force English units. These tests pin the
 * defaults, persistence per scope, the live preview and the reset.
 */
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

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

function workbenchGroup(): HTMLElement {
  return screen.getByRole('radiogroup', { name: 'Workbench numbers' })
}

function dashboardGroup(): HTMLElement {
  return screen.getByRole('radiogroup', { name: 'Dashboard numbers' })
}

function option(name: string, group: HTMLElement): HTMLElement {
  return within(group).getByRole('radio', { name })
}

/** The example text previewed inside one option card. */
function previewOf(name: string, group: HTMLElement): string {
  const card = option(name, group)
  const plate = card.querySelector('span[aria-hidden="true"]')
  if (!plate) throw new Error(`the ${name} option has no preview plate`)
  return plate.textContent?.trim() ?? ''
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

beforeAll(() => {
  i18n.addResourceBundle('zhCN', 'translation', {}, true, true)
})

beforeEach(clearState)

afterEach(async () => {
  cleanup()
  clearState()
  await i18n.changeLanguage('en')
})

describe('number-units section', () => {
  it('renders one named group per scope inside a section called Number units', async () => {
    const user = renderSheet()
    const dialog = await openSheet(user)

    expect(within(dialog).getByText('Number units')).toBeInTheDocument()
    expect(workbenchGroup()).toBeInTheDocument()
    expect(dashboardGroup()).toBeInTheDocument()
  })

  it('labels the section without a step number', async () => {
    const user = renderSheet()
    await openSheet(user)

    // Only Mode / Family / Palette are numbered steps; the supporting axes have
    // never carried a "04" prefix and this section keeps that convention.
    const title = screen.getByText('Number units')
    expect(title.parentElement?.textContent?.trim()).toBe('Number units')
  })

  it('describes what each group controls', async () => {
    const user = renderSheet()
    await openSheet(user)

    expect(workbenchGroup()).toHaveAccessibleDescription(
      'Choose how the workbench writes large numbers'
    )
    expect(dashboardGroup()).toHaveAccessibleDescription(
      'Choose how the dashboard writes large numbers'
    )
  })

  it('offers the same four states in both groups', async () => {
    const user = renderSheet()
    await openSheet(user)

    for (const group of [workbenchGroup(), dashboardGroup()]) {
      const radios = within(group).getAllByRole('radio')
      expect(radios).toHaveLength(4)
      for (const name of [
        'Off',
        'Follow language',
        'Chinese units',
        'English units',
      ]) {
        expect(within(group).getByRole('radio', { name })).toBeInTheDocument()
      }
    }
  })

  it('defaults the workbench to follow the language and the dashboard to off', async () => {
    const user = renderSheet()
    await openSheet(user)

    expect(option('Follow language', workbenchGroup())).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(option('Off', dashboardGroup())).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)
    ).toBeNull()
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)
    ).toBeNull()
  })

  it('previews each state with its own example', async () => {
    const user = renderSheet()
    await openSheet(user)

    const group = workbenchGroup()
    expect(previewOf('Off', group)).toBe('12,345')
    expect(previewOf('Follow language', group)).toBe('12.35K')
    expect(previewOf('Chinese units', group)).toBe('1.23万')
    expect(previewOf('English units', group)).toBe('12.35K')
  })

  it('follows the interface language in the Follow language preview', async () => {
    const user = renderSheet()
    await openSheet(user)
    expect(previewOf('Follow language', workbenchGroup())).toBe('12.35K')

    await i18n.changeLanguage('zhCN')

    await waitFor(() =>
      expect(previewOf('Follow language', workbenchGroup())).toBe('1.23万')
    )
  })
})

describe('number-units persistence', () => {
  it('stores the workbench choice under its own key only', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(option('Chinese units', workbenchGroup()))

    expect(option('Chinese units', workbenchGroup())).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)).toBe(
      'zh'
    )
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)
    ).toBeNull()
    expect(option('Off', dashboardGroup())).toHaveAttribute(
      'aria-checked',
      'true'
    )
  })

  it('stores the dashboard choice without touching the workbench', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(option('English units', dashboardGroup()))

    expect(localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)).toBe(
      'en'
    )
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)
    ).toBeNull()
    expect(option('Follow language', workbenchGroup())).toHaveAttribute(
      'aria-checked',
      'true'
    )
  })

  it('restores both stored scopes on the next open', async () => {
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsWorkbench, 'off')
    localStorage.setItem(THEME_STORAGE_KEYS.numberUnitsDashboard, 'zh')
    const user = renderSheet()
    await openSheet(user)

    expect(option('Off', workbenchGroup())).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(option('Chinese units', dashboardGroup())).toHaveAttribute(
      'aria-checked',
      'true'
    )
  })

  it('resets both scopes from the section header and drops their keys', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(option('Chinese units', workbenchGroup()))
    await user.click(option('English units', dashboardGroup()))

    await user.click(screen.getByRole('button', { name: 'Reset Number units' }))

    expect(option('Follow language', workbenchGroup())).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(option('Off', dashboardGroup())).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)
    ).toBeNull()
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsDashboard)
    ).toBeNull()
  })

  it('resets the workbench scope through the global theme reset', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(option('Chinese units', workbenchGroup()))
    await user.click(
      screen.getByRole('button', {
        name: 'Reset all settings to default values',
      })
    )

    expect(option('Follow language', workbenchGroup())).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(
      localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)
    ).toBeNull()
  })
})

describe('number-units keyboard access', () => {
  it('moves within the workbench group with arrow keys and applies the choice', async () => {
    const user = renderSheet()
    await openSheet(user)

    option('Follow language', workbenchGroup()).focus()
    await user.keyboard('{ArrowRight}')

    expect(option('Chinese units', workbenchGroup())).toHaveFocus()
    expect(localStorage.getItem(THEME_STORAGE_KEYS.numberUnitsWorkbench)).toBe(
      'zh'
    )
  })
})
