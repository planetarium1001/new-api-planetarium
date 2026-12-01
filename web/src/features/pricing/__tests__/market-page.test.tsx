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
 * PRD ac-4: the square renders inside the console shell — in-shell page head,
 * 280px filter column, 32px toolbar, 3-column card grid — and never mounts the
 * public top bar.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { Pricing } from '../index'
import type { PricingData } from '../types'

vi.mock('@visactor/react-vchart', () => ({
  VChart: () => null,
}))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

function pricingData(): PricingData {
  return {
    success: true,
    data: [
      {
        id: 1,
        model_name: 'vendor/model-a',
        vendor_id: 1,
        quota_type: 0,
        model_ratio: 1,
        completion_ratio: 3,
        enable_groups: ['default', 'premium'],
        tags: 'Chat,Long context',
        supported_endpoint_types: ['openai', 'anthropic'],
      },
      {
        id: 2,
        model_name: 'vendor/model-b',
        vendor_id: 1,
        quota_type: 0,
        model_ratio: 2,
        completion_ratio: 4,
        enable_groups: ['default'],
        supported_endpoint_types: ['openai'],
      },
    ],
    vendors: [{ id: 1, name: 'Vendor A' }],
    group_ratio: { default: 1, premium: 3 },
    usable_group: {
      default: { desc: 'default', ratio: 1 },
      premium: { desc: 'premium', ratio: 3 },
    },
    supported_endpoint: {},
    auto_groups: [],
    model_order: { recommended: [], requests: [], tokens: [] },
  }
}

let queryClient: QueryClient

function renderPage(search: Record<string, string> = {}) {
  return render(
    <QueryClientProvider client={queryClient}>
      <Pricing search={search} />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
    if (url === '/api/pricing') {
      return { data: pricingData() }
    }
    if (url === '/api/perf-metrics/summary') {
      return { data: { success: true, data: { models: [] } } }
    }
    return {
      data: {
        success: true,
        data: { price: 1, usd_exchange_rate: 7, quota_per_unit: 500000 },
      },
    }
  })
  useAuthStore.getState().auth.reset('complete')
})

afterEach(() => {
  queryClient.clear()
  useAuthStore.getState().auth.reset('complete')
})

describe('market page shell', () => {
  it('renders the in-shell page head instead of the public top bar', async () => {
    renderPage()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Model Square' })
    ).toBeVisible()
    expect(
      screen.getByText(
        'Discover curated AI models, compare pricing and capabilities, and choose the right model for every scenario.'
      )
    ).toBeVisible()

    // The public layout's top navigation must not be mounted inside the console
    // shell: the sidebar and in-shell header come from `AuthenticatedLayout`,
    // and the page head only carries the search + filter controls.
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('banner')).queryAllByRole('link')
    ).toHaveLength(0)
    expect(screen.getAllByRole('main')).toHaveLength(1)
  })

  it('pairs a 280px filter column with a 1/2/3-column card grid', async () => {
    renderPage()

    expect(await screen.findByText('vendor/model-a')).toBeVisible()

    const sidebar = screen.getByRole('complementary')
    expect(sidebar).toHaveClass('hidden')
    expect(sidebar).toHaveClass('xl:block')
    expect(sidebar.parentElement).toHaveClass(
      'xl:grid-cols-[280px_minmax(0,1fr)]'
    )

    const grid = screen
      .getByRole('heading', { name: 'vendor/model-a' })
      .closest('[data-slot="model-card-grid"]')
    expect(grid).toHaveClass('md:grid-cols-2')
    expect(grid).toHaveClass('xl:grid-cols-3')
  })

  it('pins the filter card against the shell scrollport with a calibrated height', async () => {
    renderPage()
    expect(await screen.findByText('vendor/model-a')).toBeVisible()

    const sidebar = screen.getByRole('complementary')
    // 星枢 0.0.8 (design §6 sticky 方案 A): the card anchors to the `#content`
    // scroll column and scrolls its own filters when they exceed the viewport
    // budget minus the app header — the old `calc(100dvh-9rem)` reserved a page
    // header and footer this page does not render. `top-4` + a 2rem height
    // reserve keep a 1rem gap below the header and above the page bottom, so the
    // rail floats instead of touching both edges.
    expect(sidebar).toHaveClass('sticky', 'top-4', 'self-start')
    expect(sidebar).toHaveClass('overflow-y-auto')
    expect(sidebar).toHaveClass(
      'max-h-[calc(100svh_-_var(--app-header-height,3rem)_-_2rem)]'
    )
    expect(sidebar).not.toHaveClass('max-h-[calc(100dvh-9rem)]')
    expect(sidebar).not.toHaveClass('top-0')
  })

  it('keeps the toolbar controls at 32px and the filter trigger below xl', async () => {
    renderPage()
    expect(await screen.findByText('vendor/model-a')).toBeVisible()

    for (const name of ['Price display mode', 'Token unit']) {
      const group = screen.getByRole('group', { name })
      expect(group).toHaveClass('h-8')
      expect(within(group).getAllByRole('button')).toHaveLength(2)
    }

    const filterTrigger = screen.getByRole('button', { name: 'Filter' })
    expect(filterTrigger).toHaveClass('xl:hidden')
    expect(filterTrigger).toHaveClass('h-8')
  })

  it('opens the filter sheet from the page head', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText('vendor/model-a')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Filter' }))
    const dialog = await screen.findByRole('dialog', { name: 'Filter' })
    expect(
      within(dialog).getByRole('button', { name: /premium/ })
    ).toBeVisible()
  })

  it('filters the grid from the page-head search field', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText('vendor/model-a')).toBeVisible()

    await user.type(
      screen.getByRole('textbox', { name: 'Search models' }),
      'model-b'
    )

    await waitFor(() => {
      expect(screen.queryByText('vendor/model-a')).not.toBeInTheDocument()
    })
    expect(screen.getByText('vendor/model-b')).toBeVisible()
  })

  it('shows the shared empty state, with the page head still in place', async () => {
    renderPage({ search: 'no-model-matches-this' })

    expect(await screen.findByText('No models found')).toBeVisible()
    expect(
      screen.getByText(
        'No results for "no-model-matches-this". Try adjusting your search or filters.'
      )
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Model Square' })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Clear all filters' })
    ).toBeVisible()
  })
})
