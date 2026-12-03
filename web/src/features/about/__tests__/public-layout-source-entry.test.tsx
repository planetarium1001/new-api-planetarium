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
 * PRD ac-10 + AGPL-3.0 §13: every public page shell must expose the
 * Corresponding Source, the license text and the upstream attribution, because a
 * deployment that supports remote interaction has to offer the source of the
 * exact version it runs, and the upstream NOTICE §7(b) requires the attribution
 * to stay visible in a prominent about / legal / footer location.
 *
 * These cases protect the shell half of the contract: `PublicLayout` appends the
 * footer to every rendition it owns, and it defers to the page for the one
 * `landing` page (the home hero renders the same footer inside its single-screen
 * column), so the compliance row is never missing and never duplicated.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { installCanvasStubHooks } from '@/components/ambient/__tests__/test-support'
import { Footer } from '@/components/layout/components/footer'
import { PublicLayout } from '@/components/layout/components/public-layout'

// The public header pulls in router state and site config; the shell contract
// under test only needs it to be a sibling of the page content.
vi.mock('@/components/layout/components/public-header', () => ({
  PublicHeader: () => <header data-testid='public-header' />,
}))

installCanvasStubHooks()

const SOURCE_REPOSITORY_URL =
  'https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.6'
const UPSTREAM_REPOSITORY_URL = 'https://github.com/QuantumNous/new-api'

/** The footer reads `/api/status` from the shared cache; seed it, do not fetch. */
function renderShell(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], {})
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe('public layout compliance footer (ac-10)', () => {
  it('mounts the combined source/license entry and the upstream attribution', () => {
    const { container } = renderShell(
      <PublicLayout>
        <div>Pricing</div>
      </PublicLayout>
    )

    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    // 0.0.8 UX feedback: one combined source/license link plus the `New API`
    // attribution, and nothing else (no docs entry, no separate license link).
    const sourceEntry = container.querySelector<HTMLAnchorElement>(
      `a[href="${SOURCE_REPOSITORY_URL}"]`
    )
    expect(sourceEntry).not.toBeNull()
    expect(sourceEntry).toHaveAttribute('data-source-version')
    expect(
      container.querySelector(`a[href="${UPSTREAM_REPOSITORY_URL}"]`)
    ).not.toBeNull()
    expect(container.querySelectorAll('footer a')).toHaveLength(2)
  })

  it('defers the landing rendition footer to the page that renders it', () => {
    renderShell(
      <PublicLayout ambientVariant='landing' showMainContainer={false}>
        <div>Hero</div>
      </PublicLayout>
    )

    // The home hero owns the footer inside its single-screen column; the layout
    // must not render a second row under it.
    expect(screen.queryByRole('contentinfo')).toBeNull()
  })

  it('renders exactly one footer when the landing page provides its own', () => {
    renderShell(
      <PublicLayout ambientVariant='landing' showMainContainer={false}>
        <Footer />
      </PublicLayout>
    )

    expect(screen.getAllByRole('contentinfo')).toHaveLength(1)
  })
})
