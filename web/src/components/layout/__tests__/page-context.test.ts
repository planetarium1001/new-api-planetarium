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
 * The header breadcrumb is derived from the navigation registry. These tests
 * pin the resolver contract (root, nested, alias, longest-match, unknown) so
 * the header never grows a second route table.
 */
import { describe, expect, it } from 'vitest'

import { resolvePageContext } from '../lib/page-context'
import type { NavGroup } from '../types'

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'general',
    title: 'Console',
    items: [
      {
        title: 'Overview',
        url: '/dashboard/overview',
        icon: () => null,
      },
      {
        title: 'Dashboard',
        url: '/dashboard',
        icon: () => null,
      },
      {
        title: 'Usage Logs',
        url: '/usage-logs/common',
        activeUrls: ['/usage-logs/audit'],
        icon: () => null,
      },
      {
        title: 'API Keys',
        url: '/keys',
        icon: () => null,
      },
    ],
  },
  {
    id: 'personal',
    title: 'Account Info',
    items: [{ title: 'Wallet', url: '/wallet', icon: () => null }],
  },
  {
    id: 'admin',
    title: 'Administration',
    items: [
      {
        title: 'System Settings',
        icon: () => null,
        items: [
          {
            title: 'Site & Branding',
            url: '/system-settings/site/system-info',
          },
          {
            title: 'Authentication',
            url: '/system-settings/auth/basic',
          },
        ],
      },
    ],
  },
]

describe('resolvePageContext', () => {
  it('resolves a root page to section + title', () => {
    expect(resolvePageContext('/dashboard/overview', NAV_GROUPS)).toEqual({
      trail: ['Console', 'Overview'],
      section: 'Console',
      title: 'Overview',
    })
  })

  it('resolves a nested workspace to a three-level trail', () => {
    expect(
      resolvePageContext('/system-settings/site/system-info', NAV_GROUPS)
    ).toEqual({
      trail: ['Administration', 'System Settings', 'Site & Branding'],
      section: 'Administration',
      title: 'Site & Branding',
    })
  })

  it('honours activeUrls aliases', () => {
    expect(resolvePageContext('/usage-logs/audit', NAV_GROUPS)?.title).toBe(
      'Usage Logs'
    )
  })

  it('prefers the most specific URL when candidates overlap', () => {
    expect(resolvePageContext('/dashboard/overview', NAV_GROUPS)?.title).toBe(
      'Overview'
    )
    expect(resolvePageContext('/dashboard/other', NAV_GROUPS)?.title).toBe(
      'Dashboard'
    )
  })

  it('ignores query strings and trailing slashes', () => {
    expect(resolvePageContext('/keys/?p=2', NAV_GROUPS)?.title).toBe('API Keys')
  })

  it('returns null for routes that are not in the navigation', () => {
    expect(resolvePageContext('/oauth/plugin/callback', NAV_GROUPS)).toBeNull()
    expect(resolvePageContext('', NAV_GROUPS)).toBeNull()
  })

  it('does not match a partial path segment', () => {
    expect(resolvePageContext('/dashboard-overview', NAV_GROUPS)).toBeNull()
  })
})
