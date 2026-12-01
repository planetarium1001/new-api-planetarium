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
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  DEFAULT_HEADER_NAV_MODULES,
  getModuleAccessFromStatus,
  isRetiredRoute,
  isRetiredSidebarModule,
  isSidebarModuleEnabled,
  parseHeaderNavModules,
  parseHeaderNavModulesFromStatus,
  RETIRED_SIDEBAR_MODULES,
} from '../nav-modules'
import { STATUS_STORAGE_KEY } from '../status-query'

function storeStatus(status: Record<string, unknown>) {
  window.localStorage.setItem(STATUS_STORAGE_KEY, JSON.stringify(status))
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  window.localStorage.clear()
})

describe('default header navigation modules', () => {
  it('ships the reduced top bar: docs and console only', () => {
    expect(DEFAULT_HEADER_NAV_MODULES).toEqual({
      home: false,
      console: true,
      pricing: { enabled: true, requireAuth: false },
      rankings: { enabled: false, requireAuth: false },
      docs: true,
      about: false,
    })
  })
})

describe('parseHeaderNavModules', () => {
  it.each([undefined, null, '', '   '])(
    'keeps the fork defaults when the stored setting is absent or blank (%j)',
    (raw) => {
      expect(parseHeaderNavModules(raw)).toEqual(DEFAULT_HEADER_NAV_MODULES)
    }
  )

  it('keeps the fork defaults when the stored setting is not valid JSON', () => {
    expect(parseHeaderNavModules('{oops')).toEqual(DEFAULT_HEADER_NAV_MODULES)
  })

  it('applies stored overrides on top of the fork defaults', () => {
    const parsed = parseHeaderNavModules(
      JSON.stringify({
        home: true,
        about: true,
        rankings: { enabled: true, requireAuth: true },
      })
    )

    expect(parsed.home).toBe(true)
    expect(parsed.about).toBe(true)
    expect(parsed.rankings).toEqual({ enabled: true, requireAuth: true })
    // Entries the operator did not touch keep the fork defaults.
    expect(parsed.console).toBe(true)
    expect(parsed.docs).toBe(true)
    expect(parsed.pricing).toEqual({ enabled: true, requireAuth: false })
  })

  it('accepts an already-parsed stored object', () => {
    const parsed = parseHeaderNavModules({ home: true, pricing: false })

    expect(parsed.home).toBe(true)
    expect(parsed.pricing).toEqual({ enabled: false, requireAuth: false })
    expect(parsed.rankings).toEqual({ enabled: false, requireAuth: false })
  })

  it('returns a detached copy so callers cannot mutate the exported defaults', () => {
    const parsed = parseHeaderNavModules({ home: true })

    parsed.home = false
    parsed.pricing.enabled = true

    expect(DEFAULT_HEADER_NAV_MODULES.home).toBe(false)
    expect(DEFAULT_HEADER_NAV_MODULES.pricing.enabled).toBe(true)
  })
})

describe('module access from a status payload', () => {
  it('falls back to the fork defaults when the payload is missing', () => {
    expect(parseHeaderNavModulesFromStatus(null)).toEqual(
      DEFAULT_HEADER_NAV_MODULES
    )
    expect(getModuleAccessFromStatus(null, 'pricing')).toEqual({
      enabled: true,
      requireAuth: false,
    })
    expect(getModuleAccessFromStatus(null, 'rankings')).toEqual({
      enabled: false,
      requireAuth: false,
    })
  })

  it('reads the stored setting from the status payload', () => {
    const status = {
      HeaderNavModules: JSON.stringify({
        rankings: { enabled: true, requireAuth: false },
      }),
    }

    expect(getModuleAccessFromStatus(status, 'rankings')).toEqual({
      enabled: true,
      requireAuth: false,
    })
  })

  it('still parses an operator-enabled pricing module', () => {
    const status = {
      HeaderNavModules: JSON.stringify({
        pricing: { enabled: true, requireAuth: true },
      }),
    }

    // The public bar no longer renders a pricing link, but the stored switch is
    // still readable so the settings page round-trips it unchanged.
    expect(getModuleAccessFromStatus(status, 'pricing')).toEqual({
      enabled: true,
      requireAuth: true,
    })
  })
})

describe('isSidebarModuleEnabled fail-open behaviour', () => {
  it('keeps entries visible when no status snapshot is cached', () => {
    expect(isSidebarModuleEnabled('admin', 'channel')).toBe(true)
  })

  it('keeps entries visible when the stored config cannot be parsed', () => {
    storeStatus({ SidebarModulesAdmin: '{oops' })

    expect(isSidebarModuleEnabled('admin', 'channel')).toBe(true)
  })

  it('keeps entries visible when the stored config has no entry for them', () => {
    storeStatus({ SidebarModulesAdmin: JSON.stringify({ console: {} }) })

    expect(isSidebarModuleEnabled('admin', 'channel')).toBe(true)
  })

  it('hides an entry the stored config disables explicitly', () => {
    storeStatus({
      SidebarModulesAdmin: JSON.stringify({
        admin: { enabled: true, channel: false },
      }),
    })

    expect(isSidebarModuleEnabled('admin', 'channel')).toBe(false)
  })
})

describe('retired sidebar modules', () => {
  it('lists playground and chat as the only retired modules', () => {
    expect([...RETIRED_SIDEBAR_MODULES]).toEqual([
      'chat.playground',
      'chat.chat',
    ])
  })

  it.each(['chat.playground', 'chat.chat'])('reports %s as retired', (key) => {
    const [section, module] = key.split('.')

    expect(isRetiredSidebarModule(section, module)).toBe(true)
    expect(isSidebarModuleEnabled(section, module)).toBe(false)
  })

  it('keeps playground disabled even when the stored config enables the chat area', () => {
    // A private install that saved the old defaults still has this object in
    // its settings; the retired set has to win over it (ac-2 hard block).
    storeStatus({
      SidebarModulesAdmin: JSON.stringify({
        chat: { enabled: true, playground: true, chat: true },
      }),
    })

    expect(isSidebarModuleEnabled('chat', 'playground')).toBe(false)
    expect(isSidebarModuleEnabled('chat', 'chat')).toBe(false)
  })

  it('does not affect modules that are merely disabled by the operator', () => {
    storeStatus({
      SidebarModulesAdmin: JSON.stringify({
        console: { enabled: true, token: false },
      }),
    })

    expect(isRetiredSidebarModule('console', 'token')).toBe(false)
    expect(isSidebarModuleEnabled('console', 'token')).toBe(false)
  })
})

describe('isRetiredRoute', () => {
  it.each([
    '/playground',
    '/playground/',
    '/chat',
    '/chat/',
    '/chat/1',
    '/chat/42/',
  ])('retires %s', (pathname) => {
    expect(isRetiredRoute(pathname)).toBe(true)
  })

  it.each([
    '/dashboard',
    '/market',
    '/chat2link',
    '/playgrounds',
    '/playground/extra',
    '/usage-logs/common',
  ])('keeps %s reachable', (pathname) => {
    expect(isRetiredRoute(pathname)).toBe(false)
  })
})
