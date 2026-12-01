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
import type { NavGroup, NavItem } from '../types'
import { normalizeHref, urlToString } from './url-utils'

/**
 * Page context derived from the same navigation registry the sidebar renders.
 *
 * The app header only shows where the user is — it does not own a second route
 * table. Resolving the breadcrumb from the sidebar nav keeps labels, ordering
 * and role/config visibility in sync with the actual navigation.
 */
export type PageContext = {
  /** Localized ancestor labels, root first. The last entry is the page title. */
  trail: string[]
  /** Localized section/workspace label (first trail entry). */
  section: string
  /** Localized title of the current page (last trail entry). */
  title: string
}

type Candidate = {
  trail: string[]
  /** Normalized pathname + optional search of the nav entry. */
  url: string
}

/** Build every breadcrumb candidate from the root navigation groups. */
function collectCandidates(navGroups: NavGroup[]): Candidate[] {
  const candidates: Candidate[] = []

  for (const group of navGroups) {
    for (const item of group.items) {
      collectItemCandidates(candidates, group.title, item)
    }
  }

  return candidates
}

function collectItemCandidates(
  candidates: Candidate[],
  section: string,
  item: NavItem
): void {
  if ('type' in item && item.type === 'chat-presets') return

  const itemUrls = [item.url, ...(item.activeUrls ?? [])]
  for (const rawUrl of itemUrls) {
    const url = rawUrl ? normalizeHref(urlToString(rawUrl) ?? '') : ''
    if (url) candidates.push({ trail: [section, item.title], url })
  }

  if (!item.items) return
  for (const subItem of item.items) {
    const subUrls = [subItem.url, ...(subItem.activeUrls ?? [])]
    for (const rawUrl of subUrls) {
      const url = normalizeHref(urlToString(rawUrl) ?? '')
      if (!url) continue
      candidates.push({
        trail: [section, item.title, subItem.title],
        url,
      })
    }
  }
}

/**
 * Score how well one nav URL identifies the current page.
 *
 * Exact matches always beat prefix matches; within the same kind, the longest
 * URL wins so `/dashboard/overview` never resolves to a generic `/dashboard`.
 */
function scoreCandidate(candidate: Candidate, target: string): number {
  if (candidate.url === target) return 10_000 + candidate.url.length
  if (candidate.url === '/' || !target.startsWith(`${candidate.url}/`)) {
    return -1
  }
  return 1_000 + candidate.url.length
}

/**
 * Resolve the breadcrumb trail for `pathname` from the navigation groups.
 *
 * Returns `null` when the route is not represented in the navigation (for
 * example a plugin callback or an error page), so the header can stay empty
 * instead of inventing a label.
 */
export function resolvePageContext(
  pathname: string,
  navGroups: NavGroup[]
): PageContext | null {
  const target = normalizeHref(pathname)
  if (!target) return null

  let best: Candidate | null = null
  let bestScore = -1

  for (const candidate of collectCandidates(navGroups)) {
    const score = scoreCandidate(candidate, target)
    if (score < 0) continue
    if (score > bestScore) {
      best = candidate
      bestScore = score
    }
  }

  if (!best) return null

  const trail = [...best.trail]
  return {
    trail,
    section: trail[0],
    title: trail.at(-1) ?? '',
  }
}
