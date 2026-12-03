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
 * Source contract of the dashboard chart colouring (U07 / ac-5).
 *
 * The behaviour tests can only see what a spec renders; they cannot prove that
 * a colour scheme was removed from the code rather than merely overridden for
 * the data at hand. This file does the mechanical part — the same evidence the
 * acceptance report is built from — so a regression (someone reintroducing
 * VChart's `dataScheme`, a hard-coded series colour or an inline legend) fails
 * a test instead of only showing up in a review.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, test } from 'vitest'

const DASHBOARD_DIR = path.resolve(process.cwd(), 'src/features/dashboard')

function readDashboardFile(relativePath: string): string {
  return readFileSync(path.join(DASHBOARD_DIR, relativePath), 'utf8')
}

/**
 * Where each chart component hands the resolved palette to its spec builder.
 * Matching the call argument (not a keyword) proves the palette is *used*.
 */
const PALETTE_WIRING: Record<string, RegExp> = {
  'components/models/consumption-distribution-chart.tsx':
    /chartRadius,\s*palette/,
  'components/models/model-charts.tsx': /chartRadius,\s*palette/,
  'components/users/user-charts.tsx': /topUserLimit,\s*palette/,
  'components/flow/flow-charts.tsx': /colorPalette: palette/,
}

describe('dashboard chart sources', () => {
  test('every chart component draws from the flavor palette hook', () => {
    for (const [file, wiring] of Object.entries(PALETTE_WIRING)) {
      const source = readDashboardFile(file)
      expect(source, file).toContain("from '@/lib/use-chart-theme'")
      expect(source, file).toContain('useChartPalette()')
      // The palette has to reach the spec builder, not just be resolved.
      expect(source, file).toMatch(wiring)
    }
  })

  test('the model and user cards render the shared legend instead of a built-in one', () => {
    for (const file of [
      'components/models/consumption-distribution-chart.tsx',
      'components/models/model-charts.tsx',
      'components/users/user-charts.tsx',
    ]) {
      const source = readDashboardFile(file)
      expect(source, file).toContain("from '@/components/chart-legend'")
      expect(source, file).toContain('<ChartLegend')
      expect(source, file).toContain('useDashboardChartLegend(')
    }
  })

  test('the spec builders keep VChart’s own legend and colour scheme out', () => {
    const charts = readDashboardFile('lib/charts.ts')

    expect(charts).not.toContain('dataScheme')
    expect(charts).not.toContain('USER_COLORS')
    expect(charts).not.toContain('selectMode')
    expect(charts).not.toMatch(/legends:\s*\{\s*visible:\s*true/)
    expect(charts).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    // The hover outlines used to be `stroke: '#000'` / `black`.
    expect(charts).not.toMatch(/stroke:\s*['"](?:#000|black)/i)
    expect(charts).toContain('resolveChartSurfaceStroke')
    // All seven model-subject specs share the palette-driven ordinal scale:
    // five original specs plus the token bar and token area (U03 / ac-10).
    expect(charts.match(/color: modelColor,/g)).toHaveLength(7)
    // The dual consumption spec colours two subjects, so it takes the palette
    // slots by name instead of the model domain (ac-12).
    expect(charts.match(/color: dualSeriesColors,/g)).toHaveLength(1)
    // And the empty/loading specs carry the palette too, not a VChart default.
    expect(charts).toContain(
      'range: getDashboardChartColors(chartPalette.length, chartPalette)'
    )
  })

  test('the flow builder has no private fallback colour and takes the palette', () => {
    const flow = readDashboardFile('lib/flow.ts')

    expect(flow).not.toContain('#1664FF')
    expect(flow).not.toContain('DEFAULT_FLOW_CHART_COLOR')
    expect(flow).toContain('getDashboardChartColors')
    expect(flow).toMatch(/legends:\s*\{\s*visible:\s*false\s*\}/)
  })
})
