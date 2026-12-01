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
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { OnboardingPanel } from '../onboarding-panel'
import {
  mockOverviewApi,
  renderWithOverviewProviders,
  resetOverviewTestState,
} from './test-utils'

beforeEach(() => {
  resetOverviewTestState()
  mockOverviewApi()
})

afterEach(() => {
  resetOverviewTestState()
})

describe('overview onboarding condition', () => {
  it('does not mount for an account that already has a key', async () => {
    await renderWithOverviewProviders(
      <OnboardingPanel apiKeysLoaded apiKeyCount={1} requestCount={0} />
    )

    expect(screen.queryByText('Get started')).not.toBeInTheDocument()
  })

  it('does not mount for an account that already sent requests', async () => {
    await renderWithOverviewProviders(
      <OnboardingPanel apiKeysLoaded apiKeyCount={0} requestCount={3} />
    )

    expect(screen.queryByText('Get started')).not.toBeInTheDocument()
  })

  it('does not flash before the key list has resolved', async () => {
    await renderWithOverviewProviders(
      <OnboardingPanel apiKeysLoaded={false} apiKeyCount={0} requestCount={0} />
    )

    expect(screen.queryByText('Get started')).not.toBeInTheDocument()
  })

  it('mounts collapsed for a brand-new account and toggles with the keyboard', async () => {
    const user = userEvent.setup()
    await renderWithOverviewProviders(
      <OnboardingPanel apiKeysLoaded apiKeyCount={0} requestCount={0} />
    )

    const toggle = await screen.findByRole('button', {
      name: 'Show setup guide',
    })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Request example')).not.toBeInTheDocument()

    await user.click(toggle)
    expect(
      screen.getByRole('button', { name: 'Hide setup guide' })
    ).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Request example')).toBeVisible()
    expect(screen.getByRole('link', { name: /Create API Key/ })).toBeVisible()
    // 星枢 0.0.3: the guide no longer sends a first-time account to the retired
    // playground. The third step verifies the client's request and links to the
    // usage logs, so no Playground copy may remain anywhere in the panel.
    expect(
      screen.getByRole('link', { name: /Send a request/ })
    ).toHaveAttribute('href', '/usage-logs')
    expect(screen.queryByText(/Playground/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Hide setup guide' }))
    expect(screen.queryByText('Request example')).not.toBeInTheDocument()
  })
})
