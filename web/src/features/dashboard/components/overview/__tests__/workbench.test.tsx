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
 * The workbench blocks that answer "what do I do next": the welcome/account
 * card and the API base address bar.
 *
 * These are the blocks that moved out of the first-run guide, so the tests keep
 * them independent of the account's data: an established account still sees the
 * address it has to call, and a brand-new account is not the only one who can
 * copy it. The four-card entry row that used to sit between them was removed in
 * 星枢 0.0.3 — the destination coverage moved to the sidebar, so there is no
 * launcher row left to assert.
 */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiBaseUrlBar } from '../api-base-url-bar'
import { WelcomeAccountCard } from '../welcome-account-card'
import {
  mockOverviewApi,
  renderWithOverviewProviders,
  resetOverviewTestState,
} from './test-utils'

const noop = () => undefined

beforeEach(() => {
  resetOverviewTestState()
})

afterEach(() => {
  resetOverviewTestState()
})

function querySlot(slot: string): HTMLElement {
  const element = document.querySelector(`[data-slot="${slot}"]`)
  if (element == null) throw new Error(`missing [data-slot="${slot}"]`)
  return element as HTMLElement
}

describe('workbench welcome card', () => {
  it('shows the balance, the used quota and the auto-refresh state', async () => {
    await renderWithOverviewProviders(
      <WelcomeAccountCard
        displayName='Planetarium'
        balance={500000}
        usedQuota={100000}
        accountReady
        refreshing={false}
        onRefresh={noop}
      />
    )

    const card = querySlot('overview-welcome')
    expect(within(card).getByText('Welcome back!')).toBeVisible()
    expect(within(card).getByText('Planetarium')).toBeVisible()
    expect(within(card).getByText('Account balance')).toBeVisible()
    expect(within(card).getByText(/Used/)).toBeVisible()
    expect(within(card).getByRole('status')).toHaveTextContent('Auto refresh')

    // The figure is the only 28–32px sans tabular number on the screen.
    const figure = card.querySelector('.tabular-nums') as HTMLElement
    expect(figure).toBeInstanceOf(HTMLElement)
    expect(figure.textContent).not.toBe('')
    expect(figure.className).toContain('text-[30px]')
    expect(figure.className).toContain('--stat-figure-family')
  })

  it('re-reads the workbench from the refresh control and locks it while running', async () => {
    const user = userEvent.setup()
    const onRefresh = vi.fn()
    await renderWithOverviewProviders(
      <WelcomeAccountCard
        displayName='Planetarium'
        balance={0}
        usedQuota={0}
        accountReady
        refreshing={false}
        onRefresh={onRefresh}
      />
    )

    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it('disables the refresh control while the workbench is refreshing', async () => {
    await renderWithOverviewProviders(
      <WelcomeAccountCard
        displayName='Planetarium'
        balance={0}
        usedQuota={0}
        accountReady
        refreshing
        onRefresh={noop}
      />
    )

    const refresh = screen.getByRole('button', { name: 'Refresh' })
    expect(refresh).toBeDisabled()
    expect(refresh).toHaveAttribute('aria-busy', 'true')
  })

  it('offers exactly one filled primary action among the three shortcuts', async () => {
    await renderWithOverviewProviders(
      <WelcomeAccountCard
        displayName='Planetarium'
        balance={0}
        usedQuota={0}
        accountReady
        refreshing={false}
        onRefresh={noop}
      />
    )

    // The project `Button` renders a router link with button semantics (same
    // pattern as the public CTAs), so the shortcuts are queried by that role.
    const quick = querySlot('overview-quick-actions')
    const recharge = within(quick).getByRole('button', { name: 'Recharge' })
    const keys = within(quick).getByRole('button', { name: 'API Keys' })
    const logs = within(quick).getByRole('button', { name: 'Usage Logs' })

    expect(recharge).toHaveAttribute('href', '/wallet')
    expect(keys).toHaveAttribute('href', '/keys')
    expect(logs).toHaveAttribute('href', '/usage-logs')
    // One rose-filled primary per screen; the other shortcuts stay outlined.
    expect(recharge.className).toContain('bg-primary')
    expect(keys.className).not.toContain('bg-primary')
    expect(logs.className).not.toContain('bg-primary')
  })
})

describe('workbench API base address bar', () => {
  it('falls back to the browser origin when no route is published', async () => {
    mockOverviewApi()
    await renderWithOverviewProviders(<ApiBaseUrlBar />)

    const bar = querySlot('overview-api-base')
    expect(await within(bar).findByText(window.location.origin)).toBeVisible()
  })

  it('shows the configured address and copies it', async () => {
    const user = userEvent.setup()
    mockOverviewApi({
      status: {
        api_info_enabled: true,
        api_info: [
          {
            route: 'Global',
            description: 'Worldwide access',
            url: 'https://api.example.com/v1',
            color: 'blue',
          },
        ],
      },
    })
    await renderWithOverviewProviders(<ApiBaseUrlBar />)

    const bar = querySlot('overview-api-base')
    expect(
      await within(bar).findByText('https://api.example.com/v1')
    ).toBeVisible()

    await user.click(within(bar).getByRole('button', { name: 'Copy base URL' }))
    expect(await navigator.clipboard.readText()).toBe(
      'https://api.example.com/v1'
    )
  })
})
