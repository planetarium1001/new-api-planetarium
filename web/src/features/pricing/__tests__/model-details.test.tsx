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
 * PRD ac-12: the model detail drawer opens, closes, shows the real performance,
 * usage, pricing and endpoint data, and falls back to a bottom sheet on mobile
 * while reusing the existing `Sheet` primitive.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import { api } from '@/lib/api'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

import { ModelDetailsDrawer } from '../components/model-details'
import type { PricingModel } from '../types'

// The performance tab renders real VChart components; jsdom cannot run the
// chart engine, and these cases only assert the surrounding drawer behaviour.
vi.mock('@visactor/react-vchart', () => ({
  VChart: () => <div data-testid='vchart' />,
}))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

// The footer links go through the router; these cases only need their hrefs.
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: (props: {
    to: string
    children?: React.ReactNode
    className?: string
  }) => (
    <a href={props.to} className={props.className}>
      {props.children}
    </a>
  ),
}))

const MODEL = 'claude-sonnet-4.6'
const NOW = Math.floor(Date.now() / 1000)
const HOUR = 3600

function pricingModel(overrides: Partial<PricingModel> = {}): PricingModel {
  return {
    id: 1,
    model_name: MODEL,
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 5,
    cache_ratio: 0.1,
    enable_groups: ['default'],
    group_ratio: { default: 1 },
    supported_endpoint_types: ['openai', 'anthropic'],
    description: 'Balanced flagship model.',
    ...overrides,
  }
}

const ENDPOINT_MAP = {
  openai: { path: '/v1/chat/completions', method: 'POST' },
  anthropic: { path: '/v1/messages', method: 'POST' },
}

let queryClient: QueryClient

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  useAuthStore.setState({
    auth: {
      user: {
        id: 1,
        username: 'admin',
        role: 10,
        status: 1,
        group: 'default',
      },
    },
  } as never)
})

afterEach(() => {
  queryClient.clear()
  vi.restoreAllMocks()
  useAuthStore.setState({ auth: { user: null } } as never)
})

interface ApiOverrides {
  perf?: unknown
  usage?: unknown
  usageFails?: boolean
  /** `docs_link` served by `/api/status`; omitted (or non-absolute) hides Docs. */
  docsLink?: string | null
}

function mockApi(overrides: ApiOverrides = {}) {
  return vi.spyOn(api, 'get').mockImplementation((url: string) => {
    if (url === '/api/perf-metrics/summary') {
      return Promise.resolve({
        data: overrides.perf ?? {
          success: true,
          data: {
            summary: null,
            models: [
              {
                model_name: MODEL,
                avg_latency_ms: 1200,
                success_rate: 99.8,
                avg_tps: 58,
                recent_success_series: [
                  { ts: NOW - 2 * HOUR, success_rate: 100 },
                  { ts: NOW - HOUR, success_rate: 96 },
                ],
              },
            ],
            recent_success_series: {},
          },
        },
      })
    }
    if (url === '/api/models/square_usage') {
      if (overrides.usageFails) return Promise.reject(new Error('forbidden'))
      return Promise.resolve({
        data: overrides.usage ?? {
          success: true,
          data: [
            { model_name: MODEL, requests: 3421, tokens: 3620000 },
            { model_name: 'other-model', requests: 12, tokens: 900 },
          ],
        },
      })
    }
    if (url === '/api/status') {
      return Promise.resolve({
        data: {
          success: true,
          data:
            typeof overrides.docsLink === 'string'
              ? { docs_link: overrides.docsLink }
              : null,
        },
      })
    }
    return Promise.resolve({ data: { success: true, data: null } })
  })
}

function renderDrawer(overrides: Partial<PricingModel> = {}) {
  const onOpenChange = vi.fn()
  render(
    <QueryClientProvider client={queryClient}>
      <ModelDetailsDrawer
        open
        onOpenChange={onOpenChange}
        model={pricingModel(overrides)}
        groupRatio={{ default: 1 }}
        usableGroup={{ default: { desc: '', ratio: 1 } }}
        endpointMap={ENDPOINT_MAP}
        autoGroups={[]}
        priceRate={1}
        usdExchangeRate={1}
        tokenUnit='M'
      />
    </QueryClientProvider>
  )
  return { onOpenChange }
}

/**
 * A controlled drawer so closing it actually removes it from the document.
 *
 * Base UI opens a tooltip on focus, and the tooltip's floating tree owns the
 * first Escape keydown in a nested layer. Wrapping the drawer in a zero-delay
 * `TooltipProvider` keeps that deterministic in jsdom.
 */
function renderStatefulDrawer(overrides: Partial<PricingModel> = {}) {
  function Harness() {
    const [open, setOpen] = useState(true)
    return (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delay={0}>
          <ModelDetailsDrawer
            open={open}
            onOpenChange={setOpen}
            model={pricingModel(overrides)}
            groupRatio={{ default: 1 }}
            usableGroup={{ default: { desc: '', ratio: 1 } }}
            endpointMap={ENDPOINT_MAP}
            autoGroups={[]}
            priceRate={1}
            usdExchangeRate={1}
            tokenUnit='M'
          />
        </TooltipProvider>
      </QueryClientProvider>
    )
  }
  return render(<Harness />)
}

describe('model detail drawer', () => {
  it('renders the model name, description and status band when open', async () => {
    mockApi()
    renderDrawer()

    expect(
      await screen.findByRole('heading', { level: 1, name: MODEL })
    ).toBeVisible()
    expect(screen.getByText('Balanced flagship model.')).toBeVisible()

    const status = await screen.findByLabelText('Performance')
    for (const label of [
      'Availability',
      'Average latency',
      'Throughput',
      'Success rate',
    ]) {
      expect(within(status).getByText(label)).toBeVisible()
    }
    // 2 healthy hours of 2, latency 1200ms, 58 t/s, 99.8% success.
    await waitFor(() => expect(within(status).getByText('1.20s')).toBeVisible())
    expect(within(status).getAllByText('100.00%').length).toBeGreaterThan(0)
    expect(within(status).getByText('58.0 t/s')).toBeVisible()
    expect(within(status).getByText('99.80%')).toBeVisible()
  })

  it('renders the 7-day availability curve and its sample note', async () => {
    mockApi()
    renderDrawer()

    const status = await screen.findByLabelText('Performance')
    expect(within(status).getByText('Availability (last 7 days)')).toBeVisible()
    await waitFor(() =>
      expect(
        within(status).getByText('2 hourly samples · 0 below target')
      ).toBeVisible()
    )
    // The curve is decorative: the same value is announced as text, and the
    // curve itself carries no accessible name.
    const curves = [...status.querySelectorAll('svg[aria-hidden="true"]')]
    const line = curves.find((svg) => svg.querySelector('polyline') !== null)
    expect(line).toBeDefined()
    expect(line?.hasAttribute('aria-label')).toBe(false)
  })

  it('shows the site usage of the model for the configured window', async () => {
    mockApi()
    renderDrawer()

    const status = await screen.findByLabelText('Performance')
    await waitFor(() => expect(within(status).getByText('3,421')).toBeVisible())
    expect(within(status).getByText('Usage in the last 7 days')).toBeVisible()
    expect(within(status).getByText('3.6M')).toBeVisible()
  })

  it('lists the supported endpoints with their paths', async () => {
    mockApi()
    renderDrawer()

    const status = await screen.findByLabelText('Performance')
    expect(within(status).getByText('/v1/chat/completions')).toBeVisible()
    expect(within(status).getByText('/v1/messages')).toBeVisible()
  })

  it('renders a dash for usage when the endpoint is not permitted', async () => {
    mockApi({ usageFails: true })
    renderDrawer()

    const status = await screen.findByLabelText('Performance')
    await waitFor(() =>
      expect(within(status).getByText('Usage in the last 7 days')).toBeVisible()
    )
    expect(within(status).getAllByText('—').length).toBeGreaterThanOrEqual(2)
  })

  it('renders a dash for every metric when the performance request fails', async () => {
    vi.spyOn(api, 'get').mockImplementation((url: string) => {
      if (url === '/api/perf-metrics/summary') {
        return Promise.reject(new Error('unavailable'))
      }
      return Promise.resolve({ data: { success: true, data: [] } })
    })
    renderDrawer()

    const status = await screen.findByLabelText('Performance')
    await waitFor(() =>
      expect(within(status).getAllByText('—').length).toBeGreaterThanOrEqual(4)
    )
  })

  it('keeps the pricing and endpoint tabs reachable', async () => {
    mockApi()
    const user = userEvent.setup()
    renderDrawer()

    expect(await screen.findByRole('tab', { name: 'Overview' })).toBeVisible()
    const apiTab = screen.getByRole('tab', { name: 'API' })
    await user.click(apiTab)
    expect(apiTab).toHaveAttribute('aria-selected', 'true')
  })

  it('centres the API tab and vertically aligns the parameter rows', async () => {
    mockApi()
    const user = userEvent.setup()
    renderDrawer()

    const apiTab = await screen.findByRole('tab', { name: 'API' })
    await user.click(apiTab)
    expect(apiTab).toHaveAttribute('aria-selected', 'true')

    // 星枢 0.0.8: code samples, auth note and tables keep a readable measure
    // instead of stretching edge to edge on the full-width model page (the
    // drawer is already width-capped, so this is the shared breathing room).
    // R2 (user 04:26 feedback): the tab also carries a shared horizontal gutter
    // so titles, the code block, the auth note and the tables start on one edge.
    const apiRoot = document.querySelector<HTMLElement>(
      '[data-slot="model-details-api"]'
    )
    expect(apiRoot).not.toBeNull()
    expect(apiRoot as HTMLElement).toHaveClass(
      'mx-auto',
      'w-full',
      'max-w-4xl',
      'px-2',
      'sm:px-4'
    )

    // The CodeMirror content box has no left padding of its own; the code block
    // adds it through the frame class so the code text keeps the frame border,
    // and the frame border keeps the section title's left edge.
    const codeBlock = (apiRoot as HTMLElement).querySelector(
      '.group\\/code-block'
    )
    expect(codeBlock).not.toBeNull()
    expect(codeBlock as HTMLElement).toHaveClass(
      '[&_.cm-content]:pl-6!',
      '[&_.cm-content]:py-5!'
    )

    const section = (
      await screen.findByRole('heading', { name: 'Supported parameters' })
    ).closest('section') as HTMLElement
    const cells = within(section).getAllByRole('cell')
    expect(cells.length).toBeGreaterThan(0)
    // Name / type / default / description sit on one visual centre line; the
    // shared table preset (`align-top`) stays untouched for every other table.
    for (const cell of cells) {
      expect(cell).toHaveClass('align-middle', 'py-2.5')
      expect(cell).not.toHaveClass('align-top')
    }
    const descriptionCell = cells.at(-1)
    expect(descriptionCell).toHaveClass('text-muted-foreground', 'align-middle')
  })

  it('offers the create-key entry point', async () => {
    mockApi()
    renderDrawer()

    const createKey = await screen.findByRole('link', {
      name: 'Create API key',
    })
    expect(createKey).toHaveAttribute('href', '/keys')
  })

  it.each([
    ['unset', undefined],
    ['empty', ''],
    ['relative', '/docs'],
  ])(
    'hides the docs entry point when docs_link is %s',
    async (_case, docsLink) => {
      mockApi({ docsLink })
      renderDrawer()

      await screen.findByRole('link', { name: 'Create API key' })
      // `/docs` is not an app route, so a missing or non-absolute `docs_link`
      // must not render a docs entry point at all. Wait for the status query to
      // settle first, otherwise "absent" could just mean "still loading". The
      // assertion is role-free on purpose: the entry point is a `Button` over an
      // anchor, so it can surface as either `link` or `button` to AT.
      await waitFor(() =>
        expect(queryClient.getQueryState(STATUS_QUERY_KEY)?.status).toBe(
          'success'
        )
      )
      expect(screen.queryByText('Docs')).toBeNull()
    }
  )

  it('opens the configured documentation URL in a new tab', async () => {
    mockApi({ docsLink: 'https://example.com/docs' })
    renderDrawer()

    // `Button` renders the anchor and Base UI publishes it with `role=button`,
    // so the label — not the role — identifies the entry point here.
    const docs = await screen.findByRole('button', { name: 'Docs' })
    expect(docs.tagName).toBe('A')
    expect(docs).toHaveAttribute('href', 'https://example.com/docs')
    expect(docs).toHaveAttribute('target', '_blank')
    expect(docs).toHaveAttribute('rel', expect.stringContaining('noopener'))
  })

  it('closes through the sheet close button', async () => {
    mockApi()
    const { onOpenChange } = renderDrawer()

    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Close' }))
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  })

  it('slides in from the right on desktop', async () => {
    mockApi()
    renderDrawer()

    const drawer = await waitFor(() => {
      const node = document.querySelector('[data-slot="model-details-drawer"]')
      expect(node).not.toBeNull()
      return node as HTMLElement
    })
    expect(drawer).toHaveAttribute('data-side', 'right')
  })

  it('becomes a bottom sheet on a narrow viewport', async () => {
    mockApi()
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width: 767px'),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }))
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390)

    try {
      renderDrawer()
      const drawer = await waitFor(() => {
        const node = document.querySelector(
          '[data-slot="model-details-drawer"]'
        )
        expect(node).not.toBeNull()
        return node as HTMLElement
      })
      expect(drawer).toHaveAttribute('data-side', 'bottom')
      expect(drawer.className).toContain('max-h-[88dvh]')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('dismisses the drawer with a single Escape while the copy tooltip is open', async () => {
    mockApi()
    const user = userEvent.setup()
    renderStatefulDrawer()

    const copy = await screen.findByRole('button', { name: 'Copy model name' })
    await waitFor(() => expect(copy).toHaveFocus())
    await waitFor(() =>
      expect(
        document.querySelector('[data-slot="tooltip-content"]')
      ).not.toBeNull()
    )

    await user.keyboard('{Escape}')

    await waitFor(() =>
      expect(
        document.querySelector('[data-slot="model-details-drawer"]')
      ).toBeNull()
    )
    expect(document.querySelector('[data-slot="tooltip-content"]')).toBeNull()
  })

  it('returns focus to the opener after the tooltip Escape path', async () => {
    mockApi()
    const user = userEvent.setup()

    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type='button' onClick={() => setOpen(true)}>
            Open details
          </button>
          <QueryClientProvider client={queryClient}>
            <TooltipProvider delay={0}>
              <ModelDetailsDrawer
                open={open}
                onOpenChange={setOpen}
                model={pricingModel()}
                groupRatio={{ default: 1 }}
                usableGroup={{ default: { desc: '', ratio: 1 } }}
                endpointMap={ENDPOINT_MAP}
                autoGroups={[]}
                priceRate={1}
                usdExchangeRate={1}
                tokenUnit='M'
              />
            </TooltipProvider>
          </QueryClientProvider>
        </>
      )
    }

    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open details' })
    await user.click(opener)
    const copy = await screen.findByRole('button', { name: 'Copy model name' })
    await waitFor(() => expect(copy).toHaveFocus())
    await waitFor(() =>
      expect(
        document.querySelector('[data-slot="tooltip-content"]')
      ).not.toBeNull()
    )

    await user.keyboard('{Escape}')

    await waitFor(() =>
      expect(
        document.querySelector('[data-slot="model-details-drawer"]')
      ).toBeNull()
    )
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it('dismisses the drawer with a single Escape when no tooltip is open', async () => {
    mockApi()
    const user = userEvent.setup()
    renderStatefulDrawer()

    const tab = await screen.findByRole('tab', { name: 'Overview' })
    tab.focus()
    await user.keyboard('{Escape}')

    await waitFor(() =>
      expect(
        document.querySelector('[data-slot="model-details-drawer"]')
      ).toBeNull()
    )
  })
})
