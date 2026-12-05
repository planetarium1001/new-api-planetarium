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
 * The service state dot in the page head (PRD 20261205-03 ac-2).
 *
 * The workbench already breathes on the welcome card's "Auto refresh" dot. The
 * service dot joins it only while the service is operational: the halo is a
 * live cue, so "checking" and "unavailable" must stay one static dot and never
 * suggest the service is up. The halo paints `currentColor`, which makes the
 * wrapper's text tone part of the contract — a dot with only `bg-*` would draw
 * the halo in the inherited muted text colour.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { OverviewHeader, type OverviewServiceState } from '../overview-header'

const noop = () => undefined

function renderHeader(state: OverviewServiceState): void {
  render(
    <OverviewHeader
      displayName='Planetarium'
      range='today'
      onRangeChange={noop}
      serviceState={state}
    />
  )
}

/** The accessible service status: `role='status'` plus its visible copy. */
function status(): HTMLElement {
  return screen.getByRole('status')
}

function halo(): Element | null {
  return status().querySelector('[class*="pl-live-dot__halo"]')
}

describe('overview service status dot', () => {
  it('breathes with the live halo while the service is operational', () => {
    renderHeader('operational')

    expect(screen.getByText('Service operational')).toBeVisible()
    expect(halo()).not.toBeNull()
    // The halo paints `currentColor`, so it only reads as the success ink when
    // the live-dot wrapper carries that tone; the core dot keeps its fill.
    expect(halo()?.parentElement?.className).toContain('text-success-ink')
    expect(status().querySelector('[class*="bg-success-ink"]')).not.toBeNull()
  })

  it('keeps a single static dot when the service is unavailable', () => {
    renderHeader('unavailable')

    expect(screen.getByText('Service unavailable')).toBeVisible()
    expect(halo()).toBeNull()
  })

  it('keeps a single static dot while the service state is loading', () => {
    renderHeader('loading')

    expect(screen.getByText('Checking service')).toBeVisible()
    expect(halo()).toBeNull()
  })
})
