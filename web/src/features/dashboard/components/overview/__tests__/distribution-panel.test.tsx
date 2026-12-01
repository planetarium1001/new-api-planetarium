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
 * Palette wiring of the model distribution ring (PRD ac-4).
 *
 * The ring and its hand-written legend are the second chart on the workbench, so
 * they have to read from the same eight flavor slots as the trend chart: the arc
 * of the nth model and the dot next to its name are `--chart-N`, and no
 * hard-coded fallback list may survive behind them (the panel used to carry a
 * five-entry `hsl()` list that could never be reached once `useChartPalette`
 * always resolves all eight slots).
 */
import { describe, expect, it } from 'vitest'

import type { QuotaDataItem } from '@/features/dashboard/types'
import { CHART_PALETTE_FALLBACK } from '@/lib/colors'

import { DistributionPanel } from '../distribution-panel'
import { renderWithOverviewProviders } from './test-utils'

/** jsdom resolves the flavor tokens to nothing, so the hook uses this list. */
const PALETTE = CHART_PALETTE_FALLBACK

/** Normalise a hex through the same css pipeline jsdom uses for inline styles. */
function cssColor(hex: string): string {
  const probe = document.createElement('span')
  probe.style.backgroundColor = hex
  return probe.style.backgroundColor
}

/** Three models, ranked by tokens: gpt-5-mini > claude-sonnet > gemini-pro. */
function threeModelRows(): QuotaDataItem[] {
  const now = Math.floor(Date.now() / 1000)
  return [
    {
      created_at: now - 3600,
      model_name: 'gpt-5-mini',
      count: 30,
      quota: 1200,
      token_used: 5000,
      cache_read_tokens: 0,
      cache_creation_tokens: 0,
    },
    {
      created_at: now - 3600,
      model_name: 'claude-sonnet',
      count: 20,
      quota: 900,
      token_used: 2000,
      cache_read_tokens: 0,
      cache_creation_tokens: 0,
    },
    {
      created_at: now - 3600,
      model_name: 'gemini-pro',
      count: 10,
      quota: 400,
      token_used: 1000,
      cache_read_tokens: 0,
      cache_creation_tokens: 0,
    },
  ]
}

async function renderDistribution() {
  return renderWithOverviewProviders(
    <DistributionPanel
      items={threeModelRows()}
      loading={false}
      error={false}
      onRetry={() => undefined}
    />
  )
}

describe('model distribution palette', () => {
  it('paints the ring arcs with the flavor palette in ranking order', async () => {
    const { result } = await renderDistribution()

    const arcs = [
      ...result.container.querySelectorAll('svg circle[stroke]'),
    ] as SVGElement[]

    expect(arcs.map((arc) => arc.getAttribute('stroke'))).toEqual([
      PALETTE[0],
      PALETTE[1],
      PALETTE[2],
    ])
    // The removed fallback list was five `hsl()` literals; nothing may paint with
    // an ad-hoc palette any more.
    expect(result.container.innerHTML).not.toContain('hsl(')
  })

  it('paints the legend dots with the same colours as their arcs', async () => {
    const { result } = await renderDistribution()

    const dots = [
      ...result.container.querySelectorAll('li span[aria-hidden="true"]'),
    ] as HTMLElement[]

    expect(dots).toHaveLength(3)
    expect(dots.map((dot) => dot.style.backgroundColor)).toEqual([
      cssColor(PALETTE[0]),
      cssColor(PALETTE[1]),
      cssColor(PALETTE[2]),
    ])
  })
})
