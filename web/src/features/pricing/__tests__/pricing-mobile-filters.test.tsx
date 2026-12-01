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
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { PricingMobileFilters } from '../components/pricing-mobile-filters'
import type { PricingSidebarProps } from '../components/pricing-sidebar'

function sidebarProps(
  overrides: Partial<PricingSidebarProps> = {}
): PricingSidebarProps {
  return {
    quotaTypeFilter: 'all',
    endpointTypeFilter: 'all',
    vendorFilter: 'all',
    groupFilter: 'all',
    tagFilter: 'all',
    onQuotaTypeChange: vi.fn(),
    onEndpointTypeChange: vi.fn(),
    onVendorChange: vi.fn(),
    onGroupChange: vi.fn(),
    onTagChange: vi.fn(),
    vendors: [],
    groups: ['default', 'premium'],
    groupRatios: { default: 1, premium: 3 },
    tags: [],
    models: [],
    hasActiveFilters: false,
    onClearFilters: vi.fn(),
    ...overrides,
  }
}

describe('mobile filters', () => {
  it('opens the filter sidebar from the left with the shared controls', async () => {
    render(
      <PricingMobileFilters
        open
        onOpenChange={vi.fn()}
        sidebar={sidebarProps()}
      />
    )

    const dialog = await screen.findByRole('dialog', { name: 'Filter' })
    expect(dialog).toHaveAttribute('data-side', 'left')
    expect(within(dialog).getByRole('button', { name: 'Reset' })).toBeDisabled()
  })

  it('selects a group and resets every filter from the sheet', async () => {
    const user = userEvent.setup()
    const props = sidebarProps({ hasActiveFilters: true })
    render(<PricingMobileFilters open onOpenChange={vi.fn()} sidebar={props} />)

    const dialog = await screen.findByRole('dialog', { name: 'Filter' })
    await user.click(within(dialog).getByRole('button', { name: /premium/ }))
    expect(props.onGroupChange).toHaveBeenCalledWith('premium')

    await user.click(within(dialog).getByRole('button', { name: 'Reset' }))
    expect(props.onClearFilters).toHaveBeenCalledOnce()
  })

  it('keeps the pressed filter marked once a group is selected', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const { rerender } = render(
      <PricingMobileFilters
        open
        onOpenChange={onOpenChange}
        sidebar={sidebarProps()}
      />
    )

    const dialog = await screen.findByRole('dialog', { name: 'Filter' })
    await user.click(within(dialog).getByRole('button', { name: /premium/ }))

    rerender(
      <PricingMobileFilters
        open
        onOpenChange={onOpenChange}
        sidebar={sidebarProps({
          groupFilter: 'premium',
          hasActiveFilters: true,
        })}
      />
    )

    expect(
      screen.getByRole('button', { name: /premium/, pressed: true })
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled()
  })

  it('closes through the sheet when the trigger asks for it', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    render(
      <PricingMobileFilters
        open
        onOpenChange={onOpenChange}
        sidebar={sidebarProps()}
      />
    )

    await user.keyboard('{Escape}')
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false)
  })
})
