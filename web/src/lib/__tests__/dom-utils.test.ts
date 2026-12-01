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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { applyFaviconToDom } from '../dom-utils'

/**
 * Guards the favicon handoff contract: an admin-configured logo may replace the
 * bundled icon, but only after that image actually decoded — a broken URL must
 * never leave the document without a working icon.
 */

const BUNDLED_ICON = '/favicon.ico'
const BRAND_ICON = 'https://example.test/favicon.ico'

let preloads: ImageProbe[] = []

/** Stands in for the image preload so a test decides when it settles. */
class ImageProbe {
  private requestedSrc = ''
  private loadListener: (() => void) | null = null
  private errorListener: (() => void) | null = null

  set src(value: string) {
    this.requestedSrc = value
    preloads.push(this)
  }

  get src(): string {
    return this.requestedSrc
  }

  addEventListener(type: string, listener: () => void): void {
    if (type === 'load') this.loadListener = listener
    if (type === 'error') this.errorListener = listener
  }

  /** Fire the registered `load` handler, like a decoded image would. */
  settleLoad(): void {
    this.loadListener?.()
  }

  /** Fire the registered `error` handler, like a broken URL would. */
  settleError(): void {
    this.errorListener?.()
  }
}

function absolutePath(path: string): string {
  return new URL(path, window.location.href).href
}

function faviconHrefs(): string[] {
  const links = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
  return [...links].map((link) => link.href)
}

function seedFavicon(href = BUNDLED_ICON): void {
  const link = document.createElement('link')
  link.rel = 'icon'
  link.href = href
  document.head.appendChild(link)
}

beforeEach(() => {
  preloads = []
  vi.stubGlobal('Image', ImageProbe)
  document.head.replaceChildren()
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.head.replaceChildren()
})

describe('applyFaviconToDom', () => {
  it('swaps the bundled icon in only after the configured image loads', () => {
    seedFavicon()

    applyFaviconToDom(BRAND_ICON)

    // The preload starts first; the document icon is still the bundled one.
    expect(preloads.map((probe) => probe.src)).toEqual([BRAND_ICON])
    expect(faviconHrefs()).toEqual([absolutePath(BUNDLED_ICON)])

    preloads[0].settleLoad()

    expect(faviconHrefs()).toEqual([BRAND_ICON])
  })

  it('keeps the bundled icon when the configured image fails', () => {
    seedFavicon()

    applyFaviconToDom('https://offline.example/logo.png')
    preloads[0].settleError()

    expect(faviconHrefs()).toEqual([absolutePath(BUNDLED_ICON)])
  })

  it('keeps the bundled icon and starts no preload for a malformed URL', () => {
    seedFavicon()

    applyFaviconToDom('http://[invalid')

    expect(preloads).toHaveLength(0)
    expect(faviconHrefs()).toEqual([absolutePath(BUNDLED_ICON)])
  })

  it('does nothing when the requested icon is already applied', () => {
    seedFavicon(BRAND_ICON)

    applyFaviconToDom(BRAND_ICON)

    expect(preloads).toHaveLength(0)
    expect(faviconHrefs()).toEqual([BRAND_ICON])
  })

  it('adds an icon when the document has none yet', () => {
    applyFaviconToDom(BRAND_ICON)
    preloads[0].settleLoad()

    expect(faviconHrefs()).toEqual([BRAND_ICON])
  })

  it('ignores a slow preload once a newer icon has been applied', () => {
    const staleIcon = 'https://stale.example/logo.png'
    const freshIcon = 'https://fresh.example/logo.png'

    applyFaviconToDom(staleIcon)
    applyFaviconToDom(freshIcon)
    preloads[1].settleLoad()
    preloads[0].settleLoad()

    expect(faviconHrefs()).toEqual([freshIcon])
  })

  it('ignores an empty URL', () => {
    seedFavicon()

    applyFaviconToDom('')

    expect(preloads).toHaveLength(0)
    expect(faviconHrefs()).toEqual([absolutePath(BUNDLED_ICON)])
  })
})
