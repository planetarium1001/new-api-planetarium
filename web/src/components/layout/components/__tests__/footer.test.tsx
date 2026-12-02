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
 * 星枢 0.0.8 UX feedback + PRD ac-3 / ac-10: the footer's right-hand 10px row
 * carries exactly two entries — the combined `source / license` link (AGPL-3.0
 * §13, upstream NOTICE §7(b)) and the `New API` attribution — and nothing else.
 *
 * 0.0.8 removed the optional `Docs` entry again (it lived here since 0.0.7 and
 * was only rendered for an absolute `docs_link` URL), stopped printing the
 * version next to the source entry, and dropped the underlines: both links are
 * plain `text-foreground/85` ink with the same size and `font-medium` weight,
 * gaining ink on hover only. The version stays machine-readable on the source
 * anchor (`data-source-version`) so support tooling can still correlate a page
 * with its release tag. The anchor texts themselves stay untranslated brands /
 * legal labels in all seven locales.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import i18n from 'i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { Footer } from '../footer'

const UPSTREAM_REPOSITORY_URL = 'https://github.com/QuantumNous/new-api'
const ATTRIBUTION_SUFFIX =
  'All rights reserved. Designed and developed by the project contributors.'
const LOCALES_DIR = path.resolve(process.cwd(), 'src/i18n/locales')
const LOCALES = ['en', 'zh', 'zh-TW', 'fr', 'ja', 'ru', 'vi'] as const

function readLocale(locale: string, overlay = false): Record<string, string> {
  const file = overlay
    ? path.join(LOCALES_DIR, '_planetarium', `${locale}.json`)
    : path.join(LOCALES_DIR, `${locale}.json`)
  return JSON.parse(readFileSync(file, 'utf8')).translation as Record<
    string,
    string
  >
}

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', {
    'footer.planetarium.brand': '© {{year}} Planetarium · 星枢',
    'footer.planetarium.motto':
      'Scattered stars become streams; gathered, they become the pivot.',
    'footer.newapi.projectAttributionSuffix': ATTRIBUTION_SUFFIX,
    'footer.planetarium.source': 'Source code',
    'footer.planetarium.license': 'License',
  })
})

beforeEach(() => {
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
})

afterEach(() => {
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
})

function renderFooter(options: { footerHtml?: string; version?: string } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const status: Record<string, unknown> = {}
  if (options.version !== undefined) {
    status.version = options.version
  }
  client.setQueryData(['status'], status)
  useSystemConfigStore.setState({
    config: {
      systemName: 'Planetarium · 星枢',
      logo: '/logo.png',
      footerHtml: options.footerHtml,
      currency: { ...DEFAULT_CURRENCY_CONFIG },
    },
  })

  render(
    <QueryClientProvider client={client}>
      <Footer />
    </QueryClientProvider>
  )

  return screen.getByRole('contentinfo')
}

describe('footer attribution contract', () => {
  it('keeps the upstream attribution and the visible repository link', () => {
    const footer = renderFooter()
    const currentYear = new Date().getFullYear()

    const upstreamLink = screen.getByRole('link', { name: 'New API' })
    expect(upstreamLink).toHaveAttribute('href', UPSTREAM_REPOSITORY_URL)
    expect(upstreamLink).toHaveAttribute('target', '_blank')
    expect(upstreamLink).toHaveAttribute('rel', 'noopener noreferrer')
    expect(footer).toHaveTextContent(
      `© ${currentYear} New API. ${ATTRIBUTION_SUFFIX}`
    )
  })

  it('renders the brand line and motto before a right-aligned attribution', () => {
    const footer = renderFooter()
    const currentYear = new Date().getFullYear()

    expect(footer).toHaveTextContent(
      `© ${currentYear} Planetarium · 星枢 / Scattered stars become streams; gathered, they become the pivot.`
    )
    // The separator is decorative and must stay out of the accessibility tree.
    expect(footer.querySelector('[aria-hidden="true"]')).toHaveTextContent('/')

    const brandLine = footer.querySelector('p')
    const upstreamLink = screen.getByRole('link', { name: 'New API' })
    if (!brandLine) throw new Error('footer brand line is missing')
    // Brand line first, attribution after it (right side of the same row).
    expect(
      brandLine.compareDocumentPosition(upstreamLink) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeGreaterThan(0)
    // `ml-auto` keeps the attribution right aligned once it wraps.
    expect(upstreamLink.closest('div')).toHaveClass('ml-auto')
  })

  it('wraps the attribution onto its own line below the sm breakpoint', () => {
    const footer = renderFooter()
    const row = footer.firstElementChild

    // Two lines on narrow screens, one row from `sm` up.
    expect(row).toHaveClass('flex-wrap')
    expect(row).toHaveClass('sm:flex-nowrap')
  })
})

describe('readable upstream notice (ac-3 / 0.0.8 feedback)', () => {
  it('keeps the New API anchor a plain link that gains ink on hover, not an underlined one', () => {
    renderFooter()

    const upstreamLink = screen.getByRole('link', { name: 'New API' })
    // 0.0.8 UX feedback: no underline or decoration on the attribution; hover
    // only changes the ink colour.
    expect(upstreamLink).not.toHaveClass('underline')
    expect(upstreamLink).not.toHaveClass('underline-offset-4')
    expect(upstreamLink).not.toHaveClass('decoration-foreground/40')
    expect(upstreamLink).not.toHaveClass('hover:decoration-foreground')
    // Contrast: the ink stayed at `text-foreground/85` (not the old 3:1 `70`).
    expect(upstreamLink).toHaveClass(
      'text-foreground/85',
      'hover:text-foreground'
    )
    expect(upstreamLink).not.toHaveClass('text-foreground/70')
  })

  it('keeps the anchor text as the untranslated brand in every locale', () => {
    for (const locale of LOCALES) {
      expect(readLocale(locale)['New API'], locale).toBe('New API')
    }
  })

  it('declares the brand as a fork-owned override, so the next sync cannot re-translate it', () => {
    for (const locale of LOCALES) {
      // The overlay is the source of truth; a translated value here would be
      // baked into every regenerated locale file.
      expect(readLocale(locale, true)['New API'], locale).toBe('New API')
    }
    const overrides = JSON.parse(
      readFileSync(
        path.join(LOCALES_DIR, '_planetarium', 'overrides.json'),
        'utf8'
      )
    ) as { keys: string[] }
    expect(overrides.keys).toContain('New API')
  })
})

describe('admin-provided footer html', () => {
  it('renders the configured footer html verbatim instead of the brand line', () => {
    const footer = renderFooter({
      footerHtml:
        '© 2026 Planetarium · 星枢 <span data-testid="custom-mark">/</span> 星散成流，汇而成枢。',
    })

    expect(
      footer.querySelector('[data-testid="custom-mark"]')
    ).toHaveTextContent('/')
    expect(footer).toHaveTextContent('星散成流，汇而成枢。')
    expect(footer).not.toHaveTextContent('footer.planetarium.motto')
  })

  it('still renders the upstream attribution next to the custom footer html', () => {
    const footer = renderFooter({ footerHtml: 'Custom footer' })

    expect(footer).toHaveTextContent('Custom footer')
    expect(screen.getByRole('link', { name: 'New API' })).toHaveAttribute(
      'href',
      UPSTREAM_REPOSITORY_URL
    )
  })
})

describe('combined source / license entry (ac-10 / 0.0.8 feedback)', () => {
  const SOURCE_REPOSITORY_URL =
    'https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.4'
  const COMBINED_ENTRY = /Source code \/ License/

  it('renders one external entry naming both the source and the license', () => {
    renderFooter()

    const entry = screen.getByRole('link', { name: COMBINED_ENTRY })
    expect(entry).toHaveAttribute('href', SOURCE_REPOSITORY_URL)
    expect(entry).toHaveAttribute('target', '_blank')
    expect(entry).toHaveAttribute('rel', 'noopener noreferrer')
    // The separate license link was folded into this one entry.
    expect(screen.queryByRole('link', { name: 'License' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Source code' })).toBeNull()
  })

  it('renders no docs entry anymore and keeps the row to two links', () => {
    const footer = renderFooter()

    expect(screen.queryByRole('link', { name: 'Docs' })).toBeNull()
    // Exactly the combined source/license entry + the upstream attribution.
    expect(footer.querySelectorAll('a')).toHaveLength(2)
  })

  it('keeps the running version machine-readable without printing it', () => {
    renderFooter({ version: '0.1.0-rc.4+up.04dfcbb' })

    const entry = screen.getByRole('link', { name: COMBINED_ENTRY })
    expect(entry).toHaveAttribute(
      'data-source-version',
      'v0.1.0-rc.4+up.04dfcbb'
    )
    // 0.0.8 UX feedback: the version is no longer rendered as text.
    expect(entry).not.toHaveTextContent('v0.1.0-rc.4')
    expect(entry.querySelector('.font-mono')).toBeNull()
  })

  it('falls back to the release tag in the anchor before /api/status answers', () => {
    renderFooter()

    expect(screen.getByRole('link', { name: COMBINED_ENTRY })).toHaveAttribute(
      'data-source-version',
      'v0.1.0-rc.4'
    )
  })

  it('uses the same underline-free typography as the upstream attribution', () => {
    renderFooter()

    const entry = screen.getByRole('link', { name: COMBINED_ENTRY })
    const upstreamLink = screen.getByRole('link', { name: 'New API' })
    for (const link of [entry, upstreamLink]) {
      expect(link).not.toHaveClass('underline')
      expect(link).not.toHaveClass('underline-offset-4')
      expect(link).toHaveClass(
        'text-foreground/85',
        'hover:text-foreground',
        'font-medium',
        'transition-colors'
      )
    }
    // Both live in the same right-hand 10px row: entry first, attribution last.
    const row = entry.closest('div')
    expect(row).toBe(upstreamLink.closest('div'))
    expect(row).toHaveClass('ml-auto')
    expect(row).toHaveClass('text-[0.625rem]')
    expect(
      entry.compareDocumentPosition(upstreamLink) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeGreaterThan(0)
  })

  it('keeps the entry when footer_html replaces the brand line', () => {
    renderFooter({ footerHtml: 'Custom footer' })

    expect(screen.getByRole('link', { name: COMBINED_ENTRY })).toHaveAttribute(
      'href',
      SOURCE_REPOSITORY_URL
    )
    expect(screen.getByRole('link', { name: 'New API' })).toHaveAttribute(
      'href',
      UPSTREAM_REPOSITORY_URL
    )
  })
})
