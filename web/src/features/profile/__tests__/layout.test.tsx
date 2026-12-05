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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { Profile } from '..'
import type { CheckinStatusResponse, UserProfile } from '../types'

const profile: UserProfile = {
  id: 1,
  username: 'alice',
  display_name: 'Alice',
  role: 1,
  group: 'default',
  quota: 1000000,
  used_quota: 0,
  request_count: 0,
  status: 1,
  aff_count: 0,
  aff_quota: 0,
  aff_history_quota: 0,
  created_time: 0,
}

const checkinStatus: CheckinStatusResponse = {
  enabled: true,
  stats: {
    checked_in_today: false,
    total_checkins: 0,
    total_quota: 0,
    checkin_count: 0,
    records: [],
  },
}

type RailInputs = {
  /** Site switch behind `status.checkin_enabled`. */
  checkinEnabled: boolean
  /** `permissions.sidebar_settings`; root accounts get `false` from the API. */
  sidebarSettings: boolean
}

/** Render the profile page with the inputs that decide whether the rail exists. */
function renderProfile(inputs: RailInputs) {
  useAuthStore.getState().auth.setUser({
    ...profile,
    permissions: { sidebar_settings: inputs.sidebarSettings },
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], {
    checkin_enabled: inputs.checkinEnabled,
  })
  return render(
    <QueryClientProvider client={client}>
      <Profile />
    </QueryClientProvider>
  )
}

/**
 * The page grid that owns the left column and the optional right rail.
 * Anchored on the always-rendered language card, so the lookup works whether
 * or not the rail cards render.
 */
function profileLayoutGrid(): HTMLElement {
  const languageCard = screen
    .getByText('Language Preferences')
    .closest('[data-slot="card"]')
  const grid = languageCard?.parentElement?.parentElement
  if (!grid) throw new Error('profile layout grid not found')
  return grid
}

beforeEach(() => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/user/self') {
      return { data: { success: true, data: profile } }
    }
    if (url.startsWith('/api/user/checkin')) {
      return { data: { success: true, data: checkinStatus } }
    }
    throw new Error(`Unexpected GET ${url}`)
  })
})

afterEach(() => {
  useAuthStore.getState().auth.reset()
  vi.restoreAllMocks()
})

describe('profile page right rail', () => {
  it('root with check-in off renders no rail cards and no xl two-column grid', async () => {
    renderProfile({ checkinEnabled: false, sidebarSettings: false })
    // The left column only leaves its skeleton once the profile read resolves.
    await screen.findByRole('button', { name: 'Save Settings' })

    expect(
      screen.queryByText('Sidebar Personal Settings')
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Daily Check-in' })
    ).not.toBeInTheDocument()
    const grid = profileLayoutGrid()
    expect(grid.className).not.toContain('xl:grid-cols-')
    // Only the xl two-column class is conditional; narrow screens stay a grid.
    expect(grid).toHaveClass('grid', 'gap-4')
    // A single child means no empty rail column was reserved.
    expect(grid.children).toHaveLength(1)
  })

  it('a user allowed to configure the sidebar keeps the rail card and the xl two-column grid', async () => {
    renderProfile({ checkinEnabled: false, sidebarSettings: true })
    await screen.findByRole('button', { name: 'Save Settings' })

    expect(screen.getByText('Sidebar Personal Settings')).toBeVisible()
    expect(profileLayoutGrid().className).toContain('xl:grid-cols-')
  })

  it('a site with check-in on keeps the calendar rail and the xl two-column grid', async () => {
    renderProfile({ checkinEnabled: true, sidebarSettings: false })

    expect(
      await screen.findByRole('heading', { name: 'Daily Check-in' })
    ).toBeVisible()
    expect(profileLayoutGrid().className).toContain('xl:grid-cols-')
  })
})
