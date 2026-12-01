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
 * The compact appearance switcher keeps its published contract: a labelled
 * `radiogroup` of System/Light/Dark with `aria-checked` mirrors of the visual
 * state, keyboard operation through the shared radio buttons, and a summary of
 * the active family + flavor. It drives the same theme provider as the sheet,
 * so it must never introduce a second theme state.
 *
 * Visually it reuses `@/components/ui/segmented-control` instead of copying the
 * track/pill classes, so it also owns the family's single selected indicator:
 * the raised capsule, with no rule or underline next to it (ac-10).
 */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ThemeQuickSwitcher } from '@/components/theme-quick-switcher'
import { ThemeCustomizationProvider } from '@/context/theme-customization-provider'
import { ThemeProvider } from '@/context/theme-provider'

type User = ReturnType<typeof userEvent.setup>

function renderSwitcher(): User {
  const user = userEvent.setup()
  render(
    <ThemeProvider>
      <ThemeCustomizationProvider>
        <ThemeQuickSwitcher />
      </ThemeCustomizationProvider>
    </ThemeProvider>
  )
  return user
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

beforeEach(clearState)

afterEach(() => {
  cleanup()
  clearState()
})

describe('theme quick switcher', () => {
  it('is a labelled radiogroup with one option per appearance', () => {
    renderSwitcher()

    const group = screen.getByRole('radiogroup', { name: 'Theme' })
    expect(group).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    for (const name of ['System', 'Light', 'Dark']) {
      expect(screen.getByRole('radio', { name })).toBeInTheDocument()
    }
  })

  it('marks the current appearance as checked', () => {
    renderSwitcher()

    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute(
      'aria-checked',
      'false'
    )
  })

  it('switches the appearance and moves the checked state', async () => {
    const user = renderSwitcher()

    await user.click(screen.getByRole('radio', { name: 'Dark' }))

    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(document.documentElement).toHaveClass('dark')
  })

  it('returns to light when the light option is chosen', async () => {
    const user = renderSwitcher()

    await user.click(screen.getByRole('radio', { name: 'Dark' }))
    await user.click(screen.getByRole('radio', { name: 'Light' }))

    expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(document.documentElement).toHaveClass('light')
    expect(document.documentElement).not.toHaveClass('dark')
  })

  it('is operable with the keyboard', async () => {
    const user = renderSwitcher()

    screen.getByRole('radio', { name: 'System' }).focus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
  })

  it('marks the current appearance with the shared capsule only', () => {
    renderSwitcher()

    const active = screen.getByRole('radio', { name: 'System' })
    const inactive = screen.getByRole('radio', { name: 'Dark' })

    expect(active.parentElement).toHaveClass(
      'bg-surface-3',
      'border-hairline',
      'h-8',
      'rounded-lg'
    )
    expect(active).toHaveAttribute('data-segmented-active', 'true')
    expect(active.className).toContain('bg-surface-1')
    expect(inactive).not.toHaveAttribute('data-segmented-active')
    // 只有胶囊底这一套选中指示：没有下划线、没有 accent 规则。
    expect(active.querySelector('[class*="bg-primary"]')).toBeNull()
    expect(active.querySelector('[class*="h-[1.5px]"]')).toBeNull()
  })

  it('summarises the active family and flavor in text', () => {
    renderSwitcher()

    expect(
      screen.getByText(
        'theme.family.planetarium · theme.flavor.planetarium-day'
      )
    ).toBeInTheDocument()
  })
})
