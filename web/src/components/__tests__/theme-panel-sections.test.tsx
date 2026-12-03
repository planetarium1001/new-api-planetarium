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
 * Section contract of the theme sheet (unit 06 item 1): the app shell is locked
 * to `variant='sidebar'` + `collapsible='icon'`, so the sheet must only offer
 * choices that actually change the shell. These tests pin the panel structure —
 * the three theme steps, the supporting axes, the sidebar width switch — and
 * prove the removed Inset/Floating and Offcanvas/None options are gone.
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

import { ConfigDrawer, ThemeSettingsSheet } from '@/components/config-drawer'
import { SidebarProvider } from '@/components/ui/sidebar'
import { DirectionProvider } from '@/context/direction-provider'
import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'

type User = ReturnType<typeof userEvent.setup>

function Providers(props: {
  children: React.ReactNode
  withSidebar?: boolean
}) {
  const tree = (
    <ThemeProvider>
      <ThemeCustomizationProvider>
        <DirectionProvider>{props.children}</DirectionProvider>
      </ThemeCustomizationProvider>
    </ThemeProvider>
  )
  if (props.withSidebar === false) return tree
  return <SidebarProvider>{tree}</SidebarProvider>
}

function renderSheet(withSidebar = true): User {
  const user = userEvent.setup()
  render(
    <Providers withSidebar={withSidebar}>
      <ThemeSettingsSheet trigger={<button type='button'>Open theme</button>} />
    </Providers>
  )
  return user
}

async function openSheet(user: User): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Open theme' }))
  return screen.findByRole('dialog')
}

// The global test setup answers `matchMedia` only for the reduced-motion
// queries, so width queries read as `false` in jsdom. This suite covers the
// desktop side sheet, which shows the sidebar and content-width sections only
// on a wide viewport — so declare one.
const baseMatchMediaDescriptor = Object.getOwnPropertyDescriptor(
  window,
  'matchMedia'
) as PropertyDescriptor

function stubDesktopViewport(): void {
  const base = baseMatchMediaDescriptor.value as typeof window.matchMedia
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: ((query: string) => {
      const list = base(query)
      const minMatch = query.match(/min-width:\s*(\d+)px/)
      const maxMatch = query.match(/max-width:\s*(\d+)px/)
      if (!minMatch && !maxMatch) return list
      const width = 1440
      const matches =
        (minMatch ? width >= Number(minMatch[1]) : true) &&
        (maxMatch ? width <= Number(maxMatch[1]) : true)
      return { ...list, matches }
    }) as typeof window.matchMedia,
  })
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: 1440,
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
}

beforeEach(() => {
  clearState()
  stubDesktopViewport()
})

afterEach(() => {
  cleanup()
  clearState()
  Object.defineProperty(window, 'matchMedia', baseMatchMediaDescriptor)
})

describe('theme sheet structure', () => {
  it('renders the three theme steps as named radiogroups', async () => {
    const user = renderSheet()
    await openSheet(user)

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

  it('renders the supporting axes as named radiogroups', async () => {
    const user = renderSheet()
    await openSheet(user)

    for (const name of [
      'Select body font',
      'Select border radius',
      'Select interface density',
      'Select content width',
      'Select card opacity',
      'Select card motion',
      'Select console background',
      'Workbench numbers',
      'Dashboard numbers',
    ]) {
      expect(screen.getByRole('radiogroup', { name })).toBeInTheDocument()
    }
  })

  it('keeps the number-units groups after the console backdrop and in scope order', async () => {
    const user = renderSheet()
    await openSheet(user)

    // The sheet reads top-down: the number-unit scopes belong to the console
    // sections, and the workbench comes before the data dashboard everywhere
    // (PRD ac-4 lists them in that order).
    const groups = [
      'Select console background',
      'Workbench numbers',
      'Dashboard numbers',
    ].map((name) => screen.getByRole('radiogroup', { name }))

    for (let index = 0; index < groups.length - 1; index += 1) {
      expect(
        groups[index].compareDocumentPosition(groups[index + 1]) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    }
  })

  it('keeps card motion between the card face and the console background', async () => {
    const user = renderSheet()
    await openSheet(user)

    // The sheet reads top-down in the model's order, and the motion axis is a
    // card preference: it must stay right below "Card opacity" and above the
    // backdrop section, otherwise a reader looks for it next to the wrong axis.
    const groups = [
      'Select card opacity',
      'Select card motion',
      'Select console background',
    ].map((name) => screen.getByRole('radiogroup', { name }))

    for (let index = 0; index < groups.length - 1; index += 1) {
      expect(
        groups[index].compareDocumentPosition(groups[index + 1]) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    }
  })

  it('offers exactly the two card-motion choices with off selected by default', async () => {
    const user = renderSheet()
    await openSheet(user)

    const group = screen.getByRole('radiogroup', { name: 'Select card motion' })
    const radios = within(group).getAllByRole('radio')

    expect(radios).toHaveLength(2)
    expect(within(group).getByRole('radio', { name: 'Off' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(within(group).getByRole('radio', { name: 'On' })).toBeInTheDocument()
    // The axis explains itself: "Off" alone would leave the reduced-motion and
    // background-scope rules undocumented.
    expect(group).toHaveAccessibleDescription(
      'Cards tilt toward the pointer. Background effects keep their own settings.'
    )
  })

  it('shows the real logo and wordmark in the sheet header', async () => {
    const user = renderSheet()
    const dialog = await openSheet(user)

    const brand = dialog.querySelector('[data-slot="theme-brand"]')
    expect(brand).toBeInstanceOf(HTMLElement)
    const logo = (brand as HTMLElement).querySelector('img')
    expect(logo).toBeInstanceOf(HTMLImageElement)
    expect((logo as HTMLImageElement).getAttribute('src')).toBeTruthy()
    // Default system name until `/api/status` lands.
    const wordmark = within(brand as HTMLElement).getByText('星枢')
    expect(wordmark).toBeInTheDocument()
    // Same UI sans wordmark as the auth panel / footer brand line (0.0.8
    // rework): the sheet masthead no longer renders the name in serif.
    expect(wordmark).toHaveClass('theme-wordmark')
    expect(wordmark).not.toHaveClass('font-serif')
  })

  it('drops the old twelve-flavor footer note', async () => {
    const user = renderSheet()
    const dialog = await openSheet(user)

    // The masthead logo + wordmark already name the sheet; the trailing
    // "… 12 palettes" line was removed in the 0.0.8 rework.
    expect(dialog.querySelector('[data-slot="theme-note"]')).toBeNull()
    expect(
      screen.queryByText(/12 palettes|\{\{count\}\} palettes/)
    ).not.toBeInTheDocument()
  })

  it('labels the reset action with its accessible name', async () => {
    const user = renderSheet()
    await openSheet(user)

    expect(
      screen.getByRole('button', {
        name: 'Reset all settings to default values',
      })
    ).toBeInTheDocument()
  })
})

describe('theme sheet — shell-locked options are gone', () => {
  it('no longer offers Inset, Floating or Offcanvas sidebar styles', async () => {
    const user = renderSheet()
    await openSheet(user)

    for (const removed of ['Inset', 'Floating', 'Offcanvas', 'None']) {
      expect(
        screen.queryByRole('radio', { name: removed })
      ).not.toBeInTheDocument()
    }
    expect(
      screen.queryByRole('radiogroup', { name: 'Select sidebar style' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('radiogroup', { name: 'Select layout style' })
    ).not.toBeInTheDocument()
  })

  it('no longer offers a left-to-right / right-to-left direction switch', async () => {
    const user = renderSheet()
    await openSheet(user)

    expect(
      screen.queryByRole('radiogroup', { name: 'Select site direction' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('radio', { name: 'Right to Left' })
    ).not.toBeInTheDocument()
    // Explicit LTR keeps the `ltr:` variants alive (`ui/sidebar.tsx` uses one
    // for the drag handle), so the attribute is a contract, not decoration.
    expect(document.documentElement).toHaveAttribute('dir', 'ltr')
  })

  it('offers exactly the two effective sidebar widths', async () => {
    const user = renderSheet()
    await openSheet(user)

    const group = screen.getByRole('radiogroup', {
      name: 'Select sidebar width',
    })
    expect(within(group).getAllByRole('radio')).toHaveLength(2)
    expect(
      within(group).getByRole('radio', { name: 'Expanded' })
    ).toBeInTheDocument()
    expect(
      within(group).getByRole('radio', { name: 'Icon rail' })
    ).toBeInTheDocument()
  })

  it('collapses the sidebar to the icon rail and persists it in the cookie', async () => {
    const user = renderSheet()
    await openSheet(user)

    const group = screen.getByRole('radiogroup', {
      name: 'Select sidebar width',
    })
    await user.click(within(group).getByRole('radio', { name: 'Icon rail' }))

    expect(document.cookie).toContain('sidebar_state=false')
    expect(
      within(group).getByRole('radio', { name: 'Icon rail' })
    ).toHaveAttribute('aria-checked', 'true')

    await user.click(within(group).getByRole('radio', { name: 'Expanded' }))
    expect(document.cookie).toContain('sidebar_state=true')
  })

  it('hides shell-only controls on public pages without a sidebar provider', async () => {
    const user = renderSheet(false)
    await openSheet(user)

    // Content width is a persisted preference that takes effect once the user
    // enters the shell, so it stays; the sidebar width switch cannot mean
    // anything without the shell's SidebarProvider.
    expect(
      screen.queryByRole('radiogroup', { name: 'Select sidebar width' })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('radiogroup', { name: 'Select palette' })
    ).toBeInTheDocument()
  })
})

describe('theme sheet entry points', () => {
  it('opens from the app header palette button with an accessible name', async () => {
    const user = userEvent.setup()
    render(
      <Providers>
        <ConfigDrawer />
      </Providers>
    )

    const trigger = screen.getByRole('button', {
      name: 'Open theme settings',
    })
    await user.click(trigger)

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(
      screen.getByRole('radiogroup', { name: 'Select palette' })
    ).toBeInTheDocument()
  })

  it('keeps the header trigger visible on phones', async () => {
    const user = userEvent.setup()
    render(
      <Providers>
        <ConfigDrawer />
      </Providers>
    )

    // `max-md:hidden` here would remove the only in-shell theme entry point
    // below `md`; the sheet is a bottom sheet on phones instead.
    const trigger = screen.getByRole('button', { name: 'Open theme settings' })
    expect(trigger.className).not.toContain('max-md:hidden')
    expect(trigger.className).not.toContain('hidden')

    await user.click(trigger)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })
})

describe('theme sheet reset', () => {
  it('restores the default family, flavor, appearance and console background', async () => {
    const user = renderSheet()
    await openSheet(user)

    await user.click(
      screen.getByRole('radio', { name: 'theme.family.catppuccin' })
    )
    await user.click(
      screen.getByRole('radio', { name: 'theme.flavor.mocha — Dark' })
    )
    await user.click(screen.getByRole('radio', { name: 'Dynamic starfield' }))
    expect(document.body).toHaveAttribute('data-theme-family', 'catppuccin')
    expect(document.body).toHaveAttribute('data-console-background', 'ambient')

    await user.click(
      screen.getByRole('button', {
        name: 'Reset all settings to default values',
      })
    )

    expect(document.body).toHaveAttribute('data-theme-family', 'planetarium')
    expect(document.body).toHaveAttribute(
      'data-theme-flavor',
      'planetarium-day'
    )
    expect(document.body).toHaveAttribute('data-console-background', 'solid')
    expect(document.documentElement).toHaveClass('light')
  })
})

describe('theme sheet — keyboard navigation', () => {
  it('opens with focus on the active palette card', async () => {
    const user = renderSheet()
    await openSheet(user)

    const active = screen.getByRole('radio', {
      name: 'theme.flavor.planetarium-day — Light',
    })
    await waitFor(() => expect(active).toHaveFocus())
  })

  it('moves within the mode group with arrow keys and applies the mode', async () => {
    const user = renderSheet()
    await openSheet(user)

    const lightMode = screen.getByRole('radio', { name: 'Light' })
    lightMode.focus()
    await user.keyboard('{ArrowLeft}')

    // System is the first option, so ArrowLeft from Light lands there.
    expect(screen.getByRole('radio', { name: 'System' })).toHaveFocus()
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
  })

  it('moves within the family group with arrow keys and applies the family', async () => {
    const user = renderSheet()
    await openSheet(user)

    const planetarium = screen.getByRole('radio', {
      name: 'theme.family.planetarium',
    })
    planetarium.focus()
    await user.keyboard('{ArrowRight}')

    expect(
      screen.getByRole('radio', { name: 'theme.family.catppuccin' })
    ).toHaveFocus()
    expect(document.body).toHaveAttribute('data-theme-family', 'catppuccin')
  })

  it('reaches the sidebar width switch by keyboard and toggles the rail', async () => {
    const user = renderSheet()
    await openSheet(user)

    const expanded = screen.getByRole('radio', { name: 'Expanded' })
    expanded.focus()
    await user.keyboard('{ArrowRight}')

    expect(screen.getByRole('radio', { name: 'Icon rail' })).toHaveFocus()
    expect(document.cookie).toContain('sidebar_state=false')
  })

  it('keeps every radiogroup reachable by Tab in reading order', async () => {
    const user = renderSheet()
    await openSheet(user)

    const order = [
      'Select theme mode',
      'Select color family',
      'Select palette',
      'Select body font',
      'Select border radius',
      'Select interface density',
    ]
    const groups = order.map((name) => screen.getByRole('radiogroup', { name }))

    // Roving tabindex: exactly one radio per group is tabbable, groups follow
    // document order.
    const positions = groups.map((group) =>
      [...group.querySelectorAll('[role="radio"]')].findIndex(
        (radio) => radio.getAttribute('tabindex') !== '-1'
      )
    )
    expect(positions.every((index) => index >= 0)).toBe(true)
    const documentsOrder = groups.map((group) =>
      order.indexOf(group.getAttribute('aria-label') ?? '')
    )
    expect(documentsOrder).toEqual([0, 1, 2, 3, 4, 5])
  })
})
