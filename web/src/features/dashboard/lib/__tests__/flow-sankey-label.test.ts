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
import { describe, expect, test } from 'vitest'

import type { FlowQuotaDataItem, VChartSpec } from '@/features/dashboard/types'

import { buildDashboardFlowData, buildFlowSankeySpec } from '../flow'

// One root-role flow that reaches the channel stage, i.e. the last Sankey layer
// that sits flush with the right edge under `nodeAlign: 'justify'`. That edge is
// what pushes the `outside` label into its `left` fallback placement.
const rows: FlowQuotaDataItem[] = [
  {
    user_id: 1,
    username: 'alice',
    node_name: 'node-a',
    token_id: 11,
    token_name: 'primary',
    use_group: 'vip',
    channel_id: 101,
    channel_name: 'east',
    model_name: 'gpt-4.1',
    quota: 100,
    token_used: 40,
    count: 2,
  },
]

function buildSpec(): VChartSpec {
  const result = buildDashboardFlowData(rows, 'quota', { role: 'root' })
  return buildFlowSankeySpec(result.flow, 'Flow')
}

describe('flow sankey label spacing', () => {
  test('keeps at least an 8px gap so labels never fall back to the zero default', () => {
    const spec = buildSpec()

    expect(spec.label.offset).toBeGreaterThanOrEqual(8)
  })

  test('labels sit outside the node bar so the gap applies to the fallback side', () => {
    const spec = buildSpec()

    expect(spec.label.position).toBe('outside')
  })
})

describe('flow sankey chart chrome', () => {
  test('hides the built-in legend because the dashboard renders its own', () => {
    const spec = buildSpec()

    expect(spec.legends.visible).toBe(false)
  })

  test('keeps the node bar geometry contract at nodeWidth 16 and nodeGap 14', () => {
    const spec = buildSpec()

    expect(spec.nodeWidth).toBe(16)
    expect(spec.nodeGap).toBe(14)
  })
})
