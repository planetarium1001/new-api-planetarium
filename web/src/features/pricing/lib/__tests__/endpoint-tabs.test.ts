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
import { describe, expect, test } from 'vitest'

/**
 * 模型广场端点白名单与显示名（PRD ac-15 / design §6）。
 *
 * 站点 `models.endpoints` 里可能混入 URL 键，后端 `model/pricing.go` 会把它
 * 原样当成端点类型返回；前端只认后端声明的标准端点类型，其他键、空 path
 * 与不以 `/` 开头的 URL path 一律丢弃，避免渲染出以域名为名的 Tab 和缺
 * `/v1` 的错误 curl。白名单是 `endpoint_type.go` 的镜像，不是「有代码样例的
 * 端点模板」的子集——后者只有 12 个标准类型里的 7 个。
 */
import { ENDPOINT_TEMPLATES } from '@/features/models/constants'

import {
  ENDPOINT_DISPLAY_NAMES,
  STANDARD_ENDPOINT_TYPES,
  getEndpointDisplayName,
  selectStandardEndpoints,
} from '../endpoint-tabs'

const URL_KEY = 'https://api.deepseek.com'

/**
 * The backend's standard endpoint types, copied from
 * `relaykit/types/endpoint_type.go` with the default request paths from
 * `common/endpoint_defaults.go`.
 *
 * A Go ↔ TypeScript mirror cannot be imported, so this fixture is the
 * executable copy: adding a standard endpoint type on the backend must update
 * this list together with `STANDARD_ENDPOINT_TYPES`.
 */
const BACKEND_STANDARD_ENDPOINTS = [
  { type: 'openai', path: '/v1/chat/completions' },
  { type: 'openai-response', path: '/v1/responses' },
  { type: 'openai-response-compact', path: '/v1/responses/compact' },
  { type: 'openai-alpha-search', path: '/v1/alpha/search' },
  { type: 'deepseek-tools-search', path: '/v1/tools/search' },
  { type: 'deepseek-tools-fetch', path: '/v1/tools/fetch' },
  { type: 'anthropic', path: '/v1/messages' },
  { type: 'gemini', path: '/v1beta/models/{model}:generateContent' },
  { type: 'jina-rerank', path: '/v1/rerank' },
  { type: 'image-generation', path: '/v1/images/generations' },
  { type: 'embeddings', path: '/v1/embeddings' },
  // `openai-video` has no default path in `common/endpoint_defaults.go` — Sora
  // endpoints come from a site's `models.endpoints` entry — but it is still a
  // standard type the square must be able to describe.
  { type: 'openai-video', path: '/v1/videos' },
] as const

const BACKEND_STANDARD_TYPES: string[] = BACKEND_STANDARD_ENDPOINTS.map(
  (endpoint) => endpoint.type
)

const BACKEND_ENDPOINT_MAP: Record<string, { path: string; method: string }> =
  Object.fromEntries(
    BACKEND_STANDARD_ENDPOINTS.map((endpoint) => [
      endpoint.type,
      { path: endpoint.path, method: 'POST' },
    ])
  )

const STANDARD_MAP = {
  openai: { path: '/v1/chat/completions', method: 'POST' },
  anthropic: { path: '/v1/messages', method: 'POST' },
}

describe('STANDARD_ENDPOINT_TYPES', () => {
  test('mirrors the 12 standard endpoint types declared by the backend', () => {
    expect([...STANDARD_ENDPOINT_TYPES]).toEqual(BACKEND_STANDARD_TYPES)
  })

  test('covers every endpoint type that has an admin code-sample template', () => {
    for (const type of Object.keys(ENDPOINT_TEMPLATES)) {
      expect(STANDARD_ENDPOINT_TYPES).toContain(type)
    }
  })

  test('gives every standard endpoint a fixed technical display name', () => {
    expect(ENDPOINT_DISPLAY_NAMES).toMatchObject({
      openai: 'OpenAI',
      'openai-response': 'Responses',
      'openai-response-compact': 'Compact',
      'openai-alpha-search': 'Alpha search',
      'deepseek-tools-search': 'Tools search',
      'deepseek-tools-fetch': 'Tools fetch',
      anthropic: 'Anthropic',
      gemini: 'Gemini',
      'jina-rerank': 'Rerank',
      'image-generation': 'Image',
      embeddings: 'Embeddings',
      'openai-video': 'Video',
    })

    for (const type of STANDARD_ENDPOINT_TYPES) {
      expect(ENDPOINT_DISPLAY_NAMES[type]).toBeTruthy()
    }
  })
})

describe('getEndpointDisplayName', () => {
  test('uses the fixed name for a standard endpoint', () => {
    expect(getEndpointDisplayName('openai-response-compact')).toBe('Compact')
    expect(getEndpointDisplayName('deepseek-tools-fetch')).toBe('Tools fetch')
  })

  test('falls back to the raw type when no fixed name is declared', () => {
    expect(getEndpointDisplayName('custom-endpoint')).toBe('custom-endpoint')
  })
})

describe('selectStandardEndpoints', () => {
  test('keeps all 12 standard endpoint types, not only the templated subset', () => {
    const selected = selectStandardEndpoints(
      BACKEND_STANDARD_TYPES,
      BACKEND_ENDPOINT_MAP,
      'gpt-5'
    )

    expect(selected.map((endpoint) => endpoint.type)).toEqual(
      BACKEND_STANDARD_TYPES
    )
    for (const endpoint of selected) {
      expect(endpoint.path.startsWith('/')).toBe(true)
      expect(endpoint.method).toBe('POST')
    }
  })

  test('labels the endpoint types added after the templated subset', () => {
    const selected = selectStandardEndpoints(
      [
        'openai-response-compact',
        'openai-alpha-search',
        'deepseek-tools-search',
        'deepseek-tools-fetch',
        'openai-video',
      ],
      BACKEND_ENDPOINT_MAP
    )

    expect(selected.map((endpoint) => endpoint.label)).toEqual([
      'Compact',
      'Alpha search',
      'Tools search',
      'Tools fetch',
      'Video',
    ])
    expect(selected.map((endpoint) => endpoint.path)).toEqual([
      '/v1/responses/compact',
      '/v1/alpha/search',
      '/v1/tools/search',
      '/v1/tools/fetch',
      '/v1/videos',
    ])
  })

  test('keeps standard endpoints in model order with path, method and label', () => {
    const selected = selectStandardEndpoints(
      ['anthropic', 'openai'],
      STANDARD_MAP
    )

    expect(selected).toEqual([
      {
        type: 'anthropic',
        path: '/v1/messages',
        method: 'POST',
        label: 'Anthropic',
      },
      {
        type: 'openai',
        path: '/v1/chat/completions',
        method: 'POST',
        label: 'OpenAI',
      },
    ])
  })

  test('drops endpoint keys that are not in the catalog, including URLs', () => {
    const selected = selectStandardEndpoints([URL_KEY, 'openai'], {
      [URL_KEY]: { path: URL_KEY },
      openai: { path: '/v1/chat/completions', method: 'POST' },
    })

    expect(selected.map((endpoint) => endpoint.type)).toEqual(['openai'])
  })

  test('drops standard endpoints whose path is empty or not root-relative', () => {
    const selected = selectStandardEndpoints(
      ['openai', 'anthropic', 'gemini'],
      {
        openai: { path: '' },
        anthropic: {},
        gemini: { path: 'v1beta/models/{model}:generateContent' },
      }
    )

    expect(selected).toEqual([])
  })

  test('replaces the {model} placeholder with the requested model name', () => {
    const selected = selectStandardEndpoints(
      ['gemini'],
      {
        gemini: {
          path: '/v1beta/models/{model}:generateContent',
          method: 'POST',
        },
      },
      'gemini-3-pro'
    )

    expect(selected[0].path).toBe('/v1beta/models/gemini-3-pro:generateContent')
  })

  test('defaults the method to POST when the endpoint map omits it', () => {
    const selected = selectStandardEndpoints(['openai'], {
      openai: { path: '/v1/chat/completions' },
    })

    expect(selected[0].method).toBe('POST')
  })

  test('collapses duplicate endpoint keys so tab values stay unique', () => {
    const selected = selectStandardEndpoints(['openai', 'openai'], STANDARD_MAP)

    expect(selected.map((endpoint) => endpoint.type)).toEqual(['openai'])
  })

  test('returns an empty list when the model has no endpoint data', () => {
    expect(selectStandardEndpoints(undefined, undefined)).toEqual([])
    expect(selectStandardEndpoints([], STANDARD_MAP)).toEqual([])
  })
})
