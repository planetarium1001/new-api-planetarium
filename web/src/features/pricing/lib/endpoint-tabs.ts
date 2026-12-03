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
// ----------------------------------------------------------------------------
// Model square endpoint tabs
// ----------------------------------------------------------------------------
//
// `model.supported_endpoint_types` comes straight from the backend, which
// appends whatever keys a site stored in `models.endpoints` — including URL
// keys from dirty data. The model square only renders and samples endpoints it
// knows from the backend's standard endpoint list, so both the API tab and the
// status page filter the list through this module instead of trusting the
// payload.
import { replaceModelInPath } from './model-helpers'

/**
 * Standard endpoint types the backend can report for a model.
 *
 * This is the frontend mirror of `relaykit/types/endpoint_type.go` (12 types),
 * whose default request paths live in `common/endpoint_defaults.go`. The two
 * languages cannot import each other, so the list is written out explicitly:
 * **when the backend declares a new standard endpoint type, add it here too**,
 * otherwise the model square silently drops that endpoint from both the API
 * tab and the status page.
 *
 * It deliberately does *not* derive from `features/models/constants.ts`'s
 * `ENDPOINT_TEMPLATES`: those are the admin code-sample templates, a subset of
 * only the 7 standard types that happen to ship a sample. Deriving the
 * whitelist from them dropped `openai-response-compact`, `openai-alpha-search`,
 * `deepseek-tools-search`, `deepseek-tools-fetch` and `openai-video` — the
 * endpoints Sub2API / NewAPI / Codex channels and the DeepSeek search/fetch and
 * Sora models actually serve. `features/pricing/constants.ts`'s
 * `ENDPOINT_TYPES` is the *filter* vocabulary (it carries an `all` pseudo value
 * and predates four of these types), so it is not the whitelist either.
 */
export const STANDARD_ENDPOINT_TYPES: readonly string[] = [
  'openai',
  'openai-response',
  'openai-response-compact',
  'openai-alpha-search',
  'deepseek-tools-search',
  'deepseek-tools-fetch',
  'anthropic',
  'gemini',
  'jina-rerank',
  'image-generation',
  'embeddings',
  'openai-video',
]

/**
 * Fixed display names for the endpoint tabs.
 *
 * These are technical product names (OpenAI, Anthropic, …) that read better
 * untranslated, so they deliberately stay out of the i18n catalog. Anything
 * missing here falls back to the raw endpoint type.
 */
export const ENDPOINT_DISPLAY_NAMES: Readonly<Record<string, string>> = {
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
}

/** Endpoint metadata served by `/api/pricing`'s `supported_endpoint` map. */
export type EndpointInfo = { path?: string; method?: string }

/** A renderable endpoint row / tab: standard type plus its request target. */
export type StandardEndpoint = {
  type: string
  path: string
  method: string
  label: string
}

function isStandardEndpointType(type: string): boolean {
  return STANDARD_ENDPOINT_TYPES.includes(type)
}

/** Display name of a standard endpoint, falling back to the raw type. */
export function getEndpointDisplayName(type: string): string {
  return ENDPOINT_DISPLAY_NAMES[type] ?? type
}

/**
 * Keep only standard backend endpoints with a usable request path, in model
 * order.
 *
 * Drops, in order: unknown keys (URL dirty data such as
 * `https://api.deepseek.com`), entries whose endpoint map has no path (e.g. a
 * standard type the backend ships no default path for, unless the site
 * configured one), and paths that are not root-relative (another form of URL
 * dirty data — these are what produced the missing-`/v1` curl samples).
 * `{model}` stays resolved by the shared `replaceModelInPath` helper, same as
 * before.
 */
export function selectStandardEndpoints(
  types: readonly string[] | null | undefined,
  endpointMap: Record<string, EndpointInfo> | null | undefined,
  modelName = ''
): StandardEndpoint[] {
  if (!Array.isArray(types)) {
    return []
  }

  const map = endpointMap ?? {}
  const selected: StandardEndpoint[] = []
  const seen = new Set<string>()

  for (const type of types) {
    if (!isStandardEndpointType(type) || seen.has(type)) {
      continue
    }

    const info = map[type] ?? {}
    const path = info.path ?? ''
    if (!path.startsWith('/')) {
      continue
    }

    seen.add(type)
    selected.push({
      type,
      path: path.includes('{model}')
        ? replaceModelInPath(path, modelName)
        : path,
      method: info.method || 'POST',
      label: getEndpointDisplayName(type),
    })
  }

  return selected
}
