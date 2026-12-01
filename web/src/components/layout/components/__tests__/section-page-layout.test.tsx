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
 * Page-title and main-landmark contracts of the shared section page frame.
 *
 * Pages supply a `.Title` slot only; the frame owns the actual heading so every
 * console page starts its outline at `h1` and the shell never nests a second
 * `main`. Overview-style pages that own their editorial header omit the slot.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SectionPageLayout } from '../section-page-layout'

describe('SectionPageLayout page title', () => {
  it('renders the page title as the h1 by default', () => {
    render(
      <SectionPageLayout>
        <SectionPageLayout.Title>API Keys</SectionPageLayout.Title>
        <SectionPageLayout.Content>content</SectionPageLayout.Content>
      </SectionPageLayout>
    )

    expect(
      screen.getByRole('heading', { level: 1, name: 'API Keys' })
    ).toBeInTheDocument()
  })

  it('lets a page opt into another heading level', () => {
    render(
      <SectionPageLayout>
        <SectionPageLayout.Title as='h2'>Overview</SectionPageLayout.Title>
      </SectionPageLayout>
    )

    expect(
      screen.getByRole('heading', { level: 2, name: 'Overview' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('renders no title row when no title is supplied', () => {
    render(
      <SectionPageLayout>
        <SectionPageLayout.Content>content</SectionPageLayout.Content>
      </SectionPageLayout>
    )

    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(screen.getByText('content')).toBeInTheDocument()
  })
})

describe('SectionPageLayout main landmark', () => {
  it('renders exactly one labelled main landmark', () => {
    render(
      <SectionPageLayout>
        <SectionPageLayout.Title>Wallet</SectionPageLayout.Title>
        <SectionPageLayout.Content>content</SectionPageLayout.Content>
      </SectionPageLayout>
    )

    const mains = screen.getAllByRole('main')
    expect(mains).toHaveLength(1)
    expect(mains[0]).toHaveAccessibleName('Main content')
  })
})

describe('SectionPageLayout scroll containment (sticky 方案 A)', () => {
  it('keeps the section body out of the scrollport chain of flowing pages', () => {
    render(
      <SectionPageLayout>
        <SectionPageLayout.Title>Wallet</SectionPageLayout.Title>
        <SectionPageLayout.Content>content</SectionPageLayout.Content>
      </SectionPageLayout>
    )

    // 星枢 0.0.8 (PRD ac-7): `sticky` resolves against the nearest ancestor with
    // `overflow != visible`. The section body used to claim that role without
    // ever scrolling (its height followed the content; `#content` in the shell
    // is the real scroller), which silently disabled every sticky card under it.
    const main = screen.getByRole('main')
    expect(main).toHaveClass('overflow-visible')

    const body = document.querySelector('[data-slot="section-page-content"]')
    expect(body).not.toBeNull()
    expect(body).toHaveClass('overflow-visible')
    expect(body).not.toHaveClass('overflow-auto', 'overflow-hidden')
  })

  it('keeps clipping for fixed-content pages', () => {
    render(
      <SectionPageLayout fixedContent>
        <SectionPageLayout.Title>API Keys</SectionPageLayout.Title>
        <SectionPageLayout.Content>table</SectionPageLayout.Content>
      </SectionPageLayout>
    )

    // The table/plugin pages own their internal scrolling and were never part of
    // the sticky fix; their clipping must not regress into an overflow leak.
    expect(screen.getByRole('main')).toHaveClass('overflow-hidden')
    expect(
      document.querySelector('[data-slot="section-page-content"]')
    ).toHaveClass('overflow-hidden')
  })
})
