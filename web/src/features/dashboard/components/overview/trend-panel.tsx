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
import { AreaChart, BarChart3, ChartLine } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChartLegend, useChartLegendSelection } from '@/components/chart-legend'
import type { QuotaDataItem } from '@/features/dashboard/types'
import { toIntlLocale } from '@/i18n/languages'
import { formatCompactNumber, formatQuota } from '@/lib/format'
import { useChartPalette, useChartTheme } from '@/lib/use-chart-theme'

import { buildTrendSeriesColors } from './lib/overview-chart'
import {
  buildTrendSeries,
  type OverviewBreakdown,
  type OverviewGranularity,
  type TrendChartType,
} from './lib/overview-data'
import {
  OverviewPanel,
  OverviewPanelEmpty,
  OverviewPanelError,
  OverviewPanelSkeleton,
} from './overview-panel'
import { OverviewSegmented } from './segmented-switch'

interface TrendPanelProps {
  items: QuotaDataItem[]
  loading: boolean
  error: boolean
  onRetry: () => void
  granularity: OverviewGranularity
  onGranularityChange: (granularity: OverviewGranularity) => void
  breakdown: OverviewBreakdown
  onBreakdownChange: (breakdown: OverviewBreakdown) => void
  /**
   * Rendering of the same series: `area` (default) or `bar`. The workbench owns
   * it next to granularity/breakdown; the panel falls back to its own state when
   * a caller renders it standalone (panel-level tests, future embeds).
   */
  chartType?: TrendChartType
  onChartTypeChange?: (chartType: TrendChartType) => void
}

const TrendChart = lazy(() =>
  import('./trend-chart').then((module) => ({ default: module.TrendChart }))
)

const GRANULARITY_OPTIONS = [
  { value: 'hour', label: 'Hourly' },
  { value: 'day', label: 'Daily' },
] as const

const BREAKDOWN_OPTIONS = [
  { value: 'model', label: 'By model' },
  { value: 'total', label: 'Combined' },
] as const

// The two readings of the same series. Labels reuse the upstream `Area Chart` /
// `Bar Chart` copy the model analytics card already ships, so both chart cards
// name the option the same way in every locale.
const CHART_TYPE_OPTIONS = [
  { value: 'area', label: 'Area Chart', icon: AreaChart },
  { value: 'bar', label: 'Bar Chart', icon: BarChart3 },
] as const

/**
 * Usage trend panel: the stacked series, its chart-type switch and its legend.
 *
 * The legend is the shared `ChartLegend` fed by `useChartLegendSelection`, which
 * owns the selection rules (all → one → several → hiding the last one returns to
 * all). The visible subset is filtered out of `trend.series` *before* the spec is
 * built, so the canvas never draws a hidden series and the panel keeps a plain
 * `role='img'` text alternative instead of a chart library legend.
 */
export function TrendPanel(props: TrendPanelProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const { resolvedTheme, themeReady } = useChartTheme()
  const palette = useChartPalette()
  const [ownChartType, setOwnChartType] = useState<TrendChartType>('area')
  const chartType = props.chartType ?? ownChartType

  const trend = useMemo(
    () =>
      buildTrendSeries(props.items, props.granularity, props.breakdown, {
        otherLabel: t('Other'),
      }),
    [props.breakdown, props.granularity, props.items, t]
  )

  const seriesNames = useMemo(
    () => trend.series.map((entry) => entry.name),
    [trend]
  )
  const legend = useChartLegendSelection(seriesNames)
  const seriesColors = useMemo(
    () => buildTrendSeriesColors(seriesNames, palette),
    [palette, seriesNames]
  )
  // Colours are assigned on the full series list and only *then* filtered, so a
  // series keeps its flavour colour while its neighbours are hidden.
  const visibleTrend = useMemo(
    () => ({
      ...trend,
      series: trend.series.filter((entry) =>
        legend.selected.includes(entry.name)
      ),
    }),
    [legend.selected, trend]
  )
  const visibleColors = useMemo(
    () =>
      Object.fromEntries(
        visibleTrend.series.map((entry) => [
          entry.name,
          seriesColors[entry.name],
        ])
      ),
    [seriesColors, visibleTrend]
  )
  const legendItems = useMemo(
    () => seriesNames.map((name) => ({ name, color: seriesColors[name] })),
    [seriesColors, seriesNames]
  )

  const formatValue = useMemo(
    () =>
      trend.measure === 'tokens'
        ? (value: number) => formatCompactNumber(value, locale)
        : (value: number) => formatQuota(value),
    [locale, trend.measure]
  )

  let description = t('Quota usage by model over the selected range')
  if (props.breakdown === 'total') {
    description = t('Total usage over the selected range')
  } else if (trend.measure === 'tokens') {
    description = t('Token usage by model over the selected range')
  }

  // The range total sits beside the title so reading a peak never requires
  // jumping to another panel (reference-spec §3.9).
  const totalLabel =
    trend.measure === 'tokens' ? t('Total tokens') : t('Total quota')
  const totalValue =
    trend.measure === 'tokens'
      ? formatCompactNumber(trend.total, locale)
      : formatQuota(trend.total)
  description = `${description} · ${totalLabel}: ${totalValue}`

  const handleChartTypeChange = (next: TrendChartType) => {
    if (props.onChartTypeChange) props.onChartTypeChange(next)
    else setOwnChartType(next)
  }

  // The canvas has no text of its own, so the wrapper names what is drawn: the
  // panel, the reading ("Area Chart" / "Bar Chart") and the measured range.
  const chartTypeLabel = t(chartType === 'bar' ? 'Bar Chart' : 'Area Chart')
  const chartLabel = `${t('Usage trend')} — ${chartTypeLabel} — ${description}`

  // 256px keeps the panel at the v5 332px height, which is what makes the
  // first recent-request row visible inside a 1440×900 first screen. The legend
  // rides on top of that fixed height (the plot flexes below it), so switching
  // the legend on does not grow the card.
  let body: React.ReactNode = (
    <div className='flex h-56 flex-col gap-1 sm:h-64'>
      {seriesNames.length > 1 && (
        <ChartLegend
          items={legendItems}
          selected={legend.selected}
          onToggle={legend.toggle}
          ariaLabel={t('Series')}
          className='shrink-0 px-1'
        />
      )}
      {/*
       * The wrapper is the chart's text alternative: the VChart canvas is
       * unlabelled. The legend stays outside it on purpose — `role='img'` would
       * flatten the toggle buttons out of the accessibility tree.
       */}
      <div
        role='img'
        aria-label={chartLabel}
        data-slot='overview-trend-chart'
        className='min-h-0 flex-1'
      >
        {themeReady && (
          <Suspense fallback={<OverviewPanelSkeleton rows={5} />}>
            <TrendChart
              trend={visibleTrend}
              colors={visibleColors}
              chartType={chartType}
              formatValue={formatValue}
              theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
            />
          </Suspense>
        )}
      </div>
    </div>
  )
  if (props.loading) {
    body = <OverviewPanelSkeleton rows={5} className='h-56 sm:h-64' />
  } else if (props.error) {
    body = <OverviewPanelError onRetry={props.onRetry} />
  } else if (trend.buckets.length === 0) {
    body = (
      <OverviewPanelEmpty
        title={t('No usage data yet')}
        description={t('Usage appears after the first request.')}
      />
    )
  }

  return (
    <OverviewPanel
      title={t('Usage trend')}
      description={description}
      icon={ChartLine}
      iconTone='chart-1'
      actions={
        <>
          <OverviewSegmented
            value={props.granularity}
            options={GRANULARITY_OPTIONS}
            onChange={props.onGranularityChange}
            ariaLabel='Granularity'
          />
          <OverviewSegmented
            value={props.breakdown}
            options={BREAKDOWN_OPTIONS}
            onChange={props.onBreakdownChange}
            ariaLabel='Breakdown'
          />
          <OverviewSegmented
            value={chartType}
            options={CHART_TYPE_OPTIONS}
            onChange={handleChartTypeChange}
            ariaLabel='Chart type'
          />
        </>
      }
      contentClassName='px-2 pt-2 pb-3 sm:px-3 sm:pb-4'
    >
      {body}
    </OverviewPanel>
  )
}
