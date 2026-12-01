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
 * Low-level contracts of the shared sidebar primitive.
 *
 * The app-shell tests already cover composition; these pin the primitive's own
 * dimension tokens, `sidebar_state` persistence, keyboard shortcut and phone
 * drawer width so future upstream syncs cannot silently drift them.
 */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  Sidebar,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '../../sidebar'

function setViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })
}

function sidebarState() {
  return document.querySelector('[data-slot="sidebar"][data-state]')
}

beforeEach(() => {
  setViewportWidth(1024)
  document.cookie = 'sidebar_state=; path=/; max-age=0'
})

afterEach(() => {
  setViewportWidth(1024)
  document.cookie = 'sidebar_state=; path=/; max-age=0'
})

describe('sidebar dimensions', () => {
  it('exposes the 180px rail and the 56px icon-rail token', () => {
    render(
      <SidebarProvider>
        <Sidebar collapsible='icon'>
          <div>nav</div>
        </Sidebar>
      </SidebarProvider>
    )

    const wrapper = document.querySelector(
      '[data-slot="sidebar-wrapper"]'
    ) as HTMLElement
    expect(wrapper.style.getPropertyValue('--sidebar-width')).toBe('11.25rem')
    expect(wrapper.style.getPropertyValue('--sidebar-width-icon')).toBe(
      '2.75rem'
    )
    expect(wrapper.style.getPropertyValue('--sidebar-width-icon-rail')).toBe(
      '3.5rem'
    )
  })
})

describe('sidebar state', () => {
  it('toggles with Meta+B and writes the sidebar_state cookie', async () => {
    render(
      <SidebarProvider>
        <Sidebar collapsible='icon'>
          <div>nav</div>
        </Sidebar>
      </SidebarProvider>
    )

    expect(sidebarState()).toHaveAttribute('data-state', 'expanded')

    await userEvent.keyboard('{Meta>}b{/Meta}')

    expect(sidebarState()).toHaveAttribute('data-state', 'collapsed')
    expect(document.cookie).toContain('sidebar_state=false')
  })

  it('reports controlled open changes instead of owning the state', async () => {
    const onOpenChange = vi.fn()
    render(
      <SidebarProvider open onOpenChange={onOpenChange}>
        <SidebarTrigger />
        <Sidebar collapsible='icon'>
          <div>nav</div>
        </Sidebar>
      </SidebarProvider>
    )

    await userEvent.click(
      screen.getByRole('button', { name: 'Toggle sidebar' })
    )

    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(sidebarState()).toHaveAttribute('data-state', 'expanded')
  })
})

describe('sidebar shortcut guards', () => {
  it('ignores Ctrl+B while the target is a text input', async () => {
    render(
      <SidebarProvider>
        <input aria-label='Filter' />
        <Sidebar collapsible='icon'>
          <div>nav</div>
        </Sidebar>
      </SidebarProvider>
    )

    const input = screen.getByRole('textbox', { name: 'Filter' })
    await userEvent.click(input)
    await userEvent.keyboard('{Control>}b{/Control}')

    expect(sidebarState()).toHaveAttribute('data-state', 'expanded')
  })

  it('ignores Ctrl+B while the target is contenteditable', () => {
    render(
      <SidebarProvider>
        <div data-testid='editor' contentEditable='true' />
        <Sidebar collapsible='icon'>
          <div>nav</div>
        </Sidebar>
      </SidebarProvider>
    )

    fireEvent.keyDown(screen.getByTestId('editor'), {
      key: 'b',
      ctrlKey: true,
    })

    expect(sidebarState()).toHaveAttribute('data-state', 'expanded')
  })

  it('ignores repeated keydown events from a held shortcut', () => {
    render(
      <SidebarProvider>
        <Sidebar collapsible='icon'>
          <div>nav</div>
        </Sidebar>
      </SidebarProvider>
    )

    fireEvent.keyDown(window, { key: 'b', ctrlKey: true, repeat: true })

    expect(sidebarState()).toHaveAttribute('data-state', 'expanded')
  })
})

describe('sidebar trigger semantics', () => {
  it('exposes the expanded state and the controlled sidebar id', async () => {
    render(
      <SidebarProvider>
        <SidebarTrigger />
        <Sidebar collapsible='icon'>
          <div>nav</div>
        </Sidebar>
      </SidebarProvider>
    )

    const trigger = screen.getByRole('button', { name: 'Toggle sidebar' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(trigger).toHaveAttribute('aria-controls', 'app-sidebar')
    expect(document.getElementById('app-sidebar')).toBe(sidebarState())

    await userEvent.click(trigger)

    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('collapsed menu button accessibility', () => {
  it('keeps the label in the accessibility tree and uses an opaque focus ring', () => {
    render(
      <SidebarProvider defaultOpen={false}>
        <Sidebar collapsible='icon'>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip='Overview'>
              <span>Overview</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </Sidebar>
      </SidebarProvider>
    )

    const button = screen.getByRole('button', { name: 'Overview' })
    expect(button.className).toContain('[&>span]:sr-only')
    expect(button.className).not.toContain('[&>span]:hidden')
    expect(button.className).toContain('focus-visible:ring-2')
    expect(button.className).toContain('ring-sidebar-ring')
    expect(button.className).not.toContain('ring-sidebar-ring/')
  })
})

describe('phone drawer', () => {
  it('opens at 232px and never collapses', async () => {
    setViewportWidth(390)
    render(
      <SidebarProvider>
        <SidebarTrigger />
        <Sidebar collapsible='icon'>
          <div>nav</div>
        </Sidebar>
      </SidebarProvider>
    )

    const trigger = await screen.findByRole('button', {
      name: 'Toggle sidebar',
    })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() =>
      expect(trigger).toHaveAttribute('aria-controls', 'app-sidebar-mobile')
    )

    await userEvent.click(trigger)

    const drawer = await screen.findByRole('dialog', { name: 'Sidebar' })
    expect(drawer).toHaveAttribute('data-mobile', 'true')
    expect(drawer).toHaveAttribute('id', 'app-sidebar-mobile')
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(
      (drawer as HTMLElement).style.getPropertyValue('--sidebar-width')
    ).toBe('14.5rem')
    await waitFor(() =>
      expect(drawer).toContainElement(document.activeElement as HTMLElement)
    )

    const close = within(drawer).getByRole('button', { name: 'Close menu' })
    expect(close).toBeVisible()
    await userEvent.click(close)

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })
})
