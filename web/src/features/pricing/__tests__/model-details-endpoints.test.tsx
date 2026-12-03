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
 * 模型广场端点防护的页面契约（PRD ac-15 / design §6）。
 *
 * API 页的端点 Tab、curl 样例与状态页的端点行只渲染后端声明的标准端点
 * 类型：URL 键（站点 `models.endpoints` 脏数据）不产生 Tab、不进入样例，
 * 只剩一个标准端点时保持不渲染 Tab。白名单是 `endpoint_type.go` 的镜像，
 * `openai-response-compact`、`openai-alpha-search`、DeepSeek 搜索/抓取与
 * `openai-video` 这些没有代码样例模板的标准类型必须继续出现。
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'
import { STATUS_STORAGE_KEY } from '@/lib/status-query'

import { ModelDetailsContent } from '../components/model-details'
import { ModelDetailsApi } from '../components/model-details-api'
import { ModelDetailsStatus } from '../components/model-details-status'
import type { PricingModel } from '../types'

// The overview tab mounts the performance chart engine's module graph; jsdom
// cannot run it and these cases only assert the endpoint surfaces.
vi.mock('@visactor/react-vchart', () => ({
  VChart: () => <div data-testid='vchart' />,
}))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

const MODEL = 'deepseek-chat'
const URL_KEY = 'https://api.deepseek.com'

type EndpointMap = Record<string, { path?: string; method?: string }>

function pricingModel(overrides: Partial<PricingModel> = {}): PricingModel {
  return {
    id: 1,
    model_name: MODEL,
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 1,
    enable_groups: ['default'],
    ...overrides,
  }
}

const STANDARD_MAP: EndpointMap = {
  openai: { path: '/v1/chat/completions', method: 'POST' },
  anthropic: { path: '/v1/messages', method: 'POST' },
}

/**
 * The default paths the backend declares in `common/endpoint_defaults.go`,
 * including the standard endpoint types that have no admin code-sample
 * template.
 */
const BACKEND_ONLY_MAP: EndpointMap = {
  openai: { path: '/v1/chat/completions', method: 'POST' },
  'openai-response': { path: '/v1/responses', method: 'POST' },
  'openai-response-compact': { path: '/v1/responses/compact', method: 'POST' },
  'openai-alpha-search': { path: '/v1/alpha/search', method: 'POST' },
  'deepseek-tools-search': { path: '/v1/tools/search', method: 'POST' },
  'deepseek-tools-fetch': { path: '/v1/tools/fetch', method: 'POST' },
  anthropic: { path: '/v1/messages', method: 'POST' },
}

// `openai-video` has no default path on the backend: a Sora model only carries
// one when the site configured it in `models.endpoints`.
const VIDEO_MAP: EndpointMap = {
  'openai-video': { path: '/v1/videos', method: 'POST' },
}

let queryClient: QueryClient

beforeEach(() => {
  localStorage.removeItem(STATUS_STORAGE_KEY)
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  vi.spyOn(api, 'get').mockImplementation(() =>
    Promise.resolve({ data: { success: true, data: null } })
  )
})

afterEach(() => {
  queryClient.clear()
})

function renderApiTab(
  supportedEndpointTypes: string[],
  endpointMap: EndpointMap
): HTMLElement {
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ModelDetailsApi
        model={pricingModel({
          supported_endpoint_types: supportedEndpointTypes,
        })}
        endpointMap={endpointMap}
      />
    </QueryClientProvider>
  )
  return view.container
}

function renderStatus(
  supportedEndpointTypes: string[],
  endpointMap: EndpointMap
): HTMLElement {
  render(
    <ModelDetailsStatus
      model={pricingModel({
        supported_endpoint_types: supportedEndpointTypes,
      })}
      series={[]}
      avgLatencyMs={null}
      avgTps={null}
      successRate={null}
      usage={undefined}
      usageDays={7}
      usageLoading={false}
      usageHidden={false}
      endpointMap={endpointMap}
      loading={false}
    />
  )
  return screen.getByLabelText('Performance')
}

/** The whole overview tab: hero pills, status band, pricing and the API tab. */
function renderOverview(
  supportedEndpointTypes: string[],
  endpointMap: EndpointMap
): HTMLElement {
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ModelDetailsContent
        model={pricingModel({
          supported_endpoint_types: supportedEndpointTypes,
        })}
        groupRatio={{ default: 1 }}
        usableGroup={{ default: { desc: '', ratio: 1 } }}
        endpointMap={endpointMap}
        autoGroups={[]}
        priceRate={1}
        usdExchangeRate={1}
        tokenUnit='M'
      />
    </QueryClientProvider>
  )
  return view.container
}

/** CodeMirror renders the sample source into `.cm-content`. */
function codeSample(container: HTMLElement): string {
  const content = container.querySelector('.cm-content')
  expect(content).not.toBeNull()
  return content?.textContent ?? ''
}

function endpointTabNames(): string[] {
  const section = screen
    .getByRole('heading', { name: 'Code samples' })
    .closest('section')
  expect(section).not.toBeNull()
  return within(section as HTMLElement)
    .getAllByRole('tab')
    .map((tab) => tab.textContent ?? '')
}

describe('model details API tab endpoints', () => {
  test('does not render a URL endpoint key as a tab or into the curl sample', () => {
    const container = renderApiTab([URL_KEY, 'openai', 'anthropic'], {
      ...STANDARD_MAP,
      [URL_KEY]: { path: URL_KEY, method: 'POST' },
    })

    expect(screen.queryByRole('tab', { name: URL_KEY })).toBeNull()
    expect(endpointTabNames()).toEqual([
      'OpenAI',
      'Anthropic',
      'cURL',
      'Python',
      'TypeScript',
      'JavaScript',
    ])

    const sample = codeSample(container)
    expect(sample).toContain('/v1/chat/completions')
    expect(sample).not.toContain('api.deepseek.com')
  })

  test('keeps the standard endpoints in model order with fixed display names', () => {
    const container = renderApiTab(['anthropic', 'openai'], STANDARD_MAP)

    expect(endpointTabNames().slice(0, 2)).toEqual(['Anthropic', 'OpenAI'])
    // The first standard endpoint is the one the default sample is built from.
    expect(codeSample(container)).toContain('/v1/messages')
  })

  test('switches the curl sample to the selected standard endpoint', async () => {
    const user = userEvent.setup()
    const container = renderApiTab(['openai', 'anthropic'], STANDARD_MAP)

    const section = screen
      .getByRole('heading', { name: 'Code samples' })
      .closest('section') as HTMLElement
    await user.click(within(section).getByRole('tab', { name: 'Anthropic' }))

    expect(codeSample(container)).toContain('/v1/messages')
    expect(codeSample(container)).not.toContain('/v1/chat/completions')
  })

  test('renders no endpoint tab when only one standard endpoint remains', () => {
    const container = renderApiTab(['openai', URL_KEY], {
      ...STANDARD_MAP,
      [URL_KEY]: { path: URL_KEY, method: 'POST' },
    })

    expect(screen.queryByRole('tab', { name: 'OpenAI' })).toBeNull()
    // The language switch stays, so the sample section itself is still there.
    expect(screen.getByRole('tab', { name: 'cURL' })).toBeVisible()
    expect(codeSample(container)).toContain('/v1/chat/completions')
  })

  test('skips code samples entirely when no endpoint survives the whitelist', () => {
    renderApiTab([URL_KEY], { [URL_KEY]: { path: URL_KEY, method: 'POST' } })

    expect(screen.queryByRole('heading', { name: 'Code samples' })).toBeNull()
  })

  test('skips a standard endpoint whose configured path is a URL', () => {
    renderApiTab(['openai'], { openai: { path: URL_KEY, method: 'POST' } })

    expect(screen.queryByRole('heading', { name: 'Code samples' })).toBeNull()
  })

  test('keeps the backend-only standard endpoints the templates never covered', async () => {
    const user = userEvent.setup()
    const container = renderApiTab(
      [
        'openai',
        'openai-response',
        'openai-response-compact',
        'openai-alpha-search',
        'deepseek-tools-search',
        'deepseek-tools-fetch',
      ],
      BACKEND_ONLY_MAP
    )

    expect(endpointTabNames()).toEqual([
      'OpenAI',
      'Responses',
      'Compact',
      'Alpha search',
      'Tools search',
      'Tools fetch',
      'cURL',
      'Python',
      'TypeScript',
      'JavaScript',
    ])

    const section = screen
      .getByRole('heading', { name: 'Code samples' })
      .closest('section') as HTMLElement
    await user.click(within(section).getByRole('tab', { name: 'Tools search' }))
    expect(codeSample(container)).toContain('/v1/tools/search')
  })

  test('renders exactly the four standard endpoint tabs a compact-capable model declares', () => {
    renderApiTab(
      [
        'openai',
        'openai-response',
        'openai-response-compact',
        'anthropic',
        URL_KEY,
      ],
      { ...BACKEND_ONLY_MAP, [URL_KEY]: { path: URL_KEY, method: 'POST' } }
    )

    expect(endpointTabNames()).toEqual([
      'OpenAI',
      'Responses',
      'Compact',
      'Anthropic',
      'cURL',
      'Python',
      'TypeScript',
      'JavaScript',
    ])
    expect(screen.queryByRole('tab', { name: URL_KEY })).toBeNull()
  })
})

describe('model details video endpoints', () => {
  test('keeps a single video endpoint in the hero and status page without a tab', async () => {
    const user = userEvent.setup()
    const container = renderOverview(['openai-video'], VIDEO_MAP)

    // Hero pills and the status band keep the endpoint: the model detail page
    // must not look like a model without a transport.
    const status = await screen.findByLabelText('Performance')
    expect(within(status).getByText('/v1/videos')).toBeVisible()
    expect(within(status).getByText('Video')).toBeVisible()
    expect(screen.getByText('openai-video')).toBeVisible()

    // One standard endpoint stays tab-less, exactly like the single-endpoint
    // case above, and the sample falls back to the chat body on /v1/videos.
    await user.click(await screen.findByRole('tab', { name: 'API' }))
    expect(screen.queryByRole('tab', { name: 'Video' })).toBeNull()
    expect(endpointTabNames()).toEqual([
      'cURL',
      'Python',
      'TypeScript',
      'JavaScript',
    ])
    expect(codeSample(container)).toContain('/v1/videos')
  })

  test('skips the video sample when the site serves no path for it', () => {
    // The backend has no default path for `openai-video`; without a
    // `models.endpoints` entry the square has no curl target, and inventing one
    // would print a wrong sample.
    renderApiTab(['openai-video'], {})

    expect(screen.queryByRole('heading', { name: 'Code samples' })).toBeNull()
  })
})

describe('model details status endpoints', () => {
  test('lists only standard endpoints with their display names', () => {
    const status = renderStatus([URL_KEY, 'openai', 'anthropic'], {
      ...STANDARD_MAP,
      [URL_KEY]: { path: URL_KEY, method: 'POST' },
    })

    expect(within(status).getByText('/v1/chat/completions')).toBeVisible()
    expect(within(status).getByText('/v1/messages')).toBeVisible()
    expect(within(status).getByText('OpenAI')).toBeVisible()
    expect(within(status).getByText('Anthropic')).toBeVisible()
    expect(within(status).queryAllByText(URL_KEY)).toEqual([])
    expect(status.textContent).not.toContain('api.deepseek.com')
  })

  test('hides the endpoint block when every endpoint is non-standard', () => {
    const status = renderStatus([URL_KEY], {
      [URL_KEY]: { path: URL_KEY, method: 'POST' },
    })

    expect(within(status).queryByText('Endpoints')).toBeNull()
  })
})
