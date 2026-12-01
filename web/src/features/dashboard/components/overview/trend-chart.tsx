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
import { VChart } from '@visactor/react-vchart'

import { useThemeCustomization } from '@/context/theme-customization-provider'
import { useThemeRadiusPx } from '@/lib/theme-radius'
import { VCHART_OPTION } from '@/lib/vchart'

import { buildTrendChartSpec, type TrendChartInput } from './lib/overview-chart'

/**
 * Input of {@link TrendChart}: the spec builder's arguments minus the bar
 * radius, which has to be measured from the live theme inside the component
 * (a CSS variable cannot be resolved in a pure builder).
 */
export type TrendChartProps = Omit<TrendChartInput, 'barRadius'>

/**
 * The VChart instance for the usage trend, kept in its own lazily imported
 * module so the dashboard does not pay for the chart engine until it renders.
 *
 * The bar corner radius follows `--radius-md` of the active theme preset — the
 * same lookup the model analytics card uses — so switching radius in the theme
 * sheet rounds the bars with the rest of the console. The measured token is
 * handed over raw: `buildTrendChartSpec` halves and clamps it (and falls back to
 * 6px while the token is still unmeasured), so the chart never rounds every
 * stacked segment or jumps from square corners on the first frame.
 */
export function TrendChart(props: TrendChartProps) {
  const { customization } = useThemeCustomization()
  const barRadius = useThemeRadiusPx(
    '--radius-md',
    `${customization.preset}:${customization.radius}`
  )

  return (
    <VChart
      spec={buildTrendChartSpec({ ...props, barRadius })}
      option={VCHART_OPTION}
    />
  )
}

export default TrendChart
