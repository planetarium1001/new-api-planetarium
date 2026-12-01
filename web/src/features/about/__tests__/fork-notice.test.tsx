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
 * PRD ac-10: the About page must expose the Corresponding Source of the running
 * deployment, keep the upstream §7(b) attribution sentence verbatim (English,
 * never translated), and keep the One API (MIT) attribution visible regardless
 * of the admin-configured about content.
 *
 * 0.1.0-rc.2 (D3): the source entry shows both version forms — the short human
 * release (`0.1.0-rc.2`) and, as small machine text, the full running string
 * (`v0.1.0-rc.2+up.04dfcbb`) that also stays on `data-source-version`.
 */
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ForkNotice } from '../components/fork-notice'

const UPSTREAM_REPOSITORY_URL = 'https://github.com/QuantumNous/new-api'
const UPSTREAM_ORGANIZATION_URL = 'https://github.com/QuantumNous'
const UPSTREAM_LICENSE_URL = `${UPSTREAM_REPOSITORY_URL}/blob/main/LICENSE`
const SOURCE_REPOSITORY_URL =
  'https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.2'
const RELEASE_VERSION = 'v0.1.0-rc.2'
const RELEASE_SHORT_VERSION = '0.1.0-rc.2'
const RUNNING_VERSION = 'v0.1.0-rc.2+up.04dfcbb'
const UPSTREAM_ATTRIBUTION_SENTENCE =
  'Frontend design and development by New API contributors.'
const ONE_API_REPOSITORY_URL = 'https://github.com/songquanpeng/one-api'

describe('fork notice on the about page', () => {
  it('keeps the upstream repository, organization, and license links', () => {
    render(<ForkNotice />)
    const notice = screen.getByRole('region', { name: 'Modification notes' })

    const repository = within(notice).getByRole('link', { name: 'New API' })
    expect(repository).toHaveAttribute('href', UPSTREAM_REPOSITORY_URL)
    expect(repository).toHaveAttribute('target', '_blank')
    expect(repository).toHaveAttribute('rel', 'noopener noreferrer')

    expect(
      within(notice).getByRole('link', { name: 'QuantumNous' })
    ).toHaveAttribute('href', UPSTREAM_ORGANIZATION_URL)

    expect(
      within(notice).getByRole('link', { name: 'AGPL v3.0 License' })
    ).toHaveAttribute('href', UPSTREAM_LICENSE_URL)
  })

  it('lists the four fork modifications', () => {
    render(<ForkNotice />)
    const notice = screen.getByRole('region', { name: 'Modification notes' })

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Modification notes'
    )
    expect(within(notice).getAllByRole('definition')).toHaveLength(4)
  })
})

describe('corresponding source entry (AGPL-3.0 §13, ac-10)', () => {
  it('links the release source tag and shows the release version by default', () => {
    render(<ForkNotice />)
    const notice = screen.getByRole('region', { name: 'Modification notes' })

    const sourceLink = within(notice).getByRole('link', {
      name: 'about.legal.correspondingSource',
    })
    expect(sourceLink).toHaveAttribute('href', SOURCE_REPOSITORY_URL)
    expect(sourceLink).toHaveAttribute('target', '_blank')
    expect(sourceLink).toHaveAttribute('rel', 'noopener noreferrer')
    // The version anchor falls back to the release tag before `/api/status`
    // answers, so the page never points at an untagged snapshot.
    expect(sourceLink).toHaveAttribute('data-source-version', RELEASE_VERSION)
    expect(
      within(notice).getByText(RELEASE_VERSION, { selector: 'span' })
    ).toBeInTheDocument()
  })

  it('shows the short release version next to the full one', () => {
    render(<ForkNotice />)
    const notice = screen.getByRole('region', { name: 'Modification notes' })

    // D3: people read `0.1.0-rc.2`; the full `v0.1.0-rc.2` stays as small
    // machine text on the same row, so neither form is hidden.
    expect(
      within(notice).getByText(RELEASE_SHORT_VERSION, { selector: 'span' })
    ).toBeInTheDocument()
    expect(
      within(notice).getByText(RELEASE_VERSION, { selector: 'span' })
    ).toBeInTheDocument()
  })

  it('anchors the source link to the running version reported by /api/status', () => {
    render(<ForkNotice runtimeVersion='0.1.0-rc.2+up.04dfcbb' />)
    const notice = screen.getByRole('region', { name: 'Modification notes' })

    const sourceLink = within(notice).getByRole('link', {
      name: 'about.legal.correspondingSource',
    })
    expect(sourceLink).toHaveAttribute('data-source-version', RUNNING_VERSION)
    expect(within(notice).getByText(RUNNING_VERSION)).toBeInTheDocument()
    expect(
      within(notice).getByText(RELEASE_SHORT_VERSION, { selector: 'span' })
    ).toBeInTheDocument()
  })

  it('does not double the v prefix when /api/status already reports one', () => {
    render(<ForkNotice runtimeVersion={RUNNING_VERSION} />)

    expect(
      screen.getByRole('link', {
        name: 'about.legal.correspondingSource',
      })
    ).toHaveAttribute('data-source-version', RUNNING_VERSION)
  })
})

describe('upstream §7(b) attribution sentence', () => {
  it('renders the exact English sentence untranslated', () => {
    render(<ForkNotice />)

    const sentence = screen.getByText(UPSTREAM_ATTRIBUTION_SENTENCE)
    expect(sentence).toBeInTheDocument()
    expect(sentence).toHaveAttribute('lang', 'en')
    // A translated value would break the NOTICE requirement; the rendered text
    // must equal the sentence byte for byte.
    expect(sentence.textContent).toBe(UPSTREAM_ATTRIBUTION_SENTENCE)
  })
})

describe('One API (MIT) attribution', () => {
  it('keeps the upstream base project attribution visible on every about page', () => {
    render(<ForkNotice />)
    const notice = screen.getByRole('region', { name: 'Modification notes' })

    const oneApi = within(notice).getByRole('link', { name: 'One API' })
    expect(oneApi).toHaveAttribute('href', ONE_API_REPOSITORY_URL)
    expect(oneApi).toHaveAttribute('target', '_blank')
    expect(oneApi).toHaveAttribute('rel', 'noopener noreferrer')
    expect(
      within(notice).getByRole('link', { name: 'JustSong' })
    ).toHaveAttribute('href', 'https://github.com/songquanpeng')
  })
})
