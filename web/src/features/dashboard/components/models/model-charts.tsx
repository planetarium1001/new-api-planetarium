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
import { PieChart as PieChartIcon } from 'lucide-react'
import { useEffect, useMemo, useState, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { ChartLegend } from '@/components/chart-legend'
import { IconBadge } from '@/components/ui/icon-badge'
import {
  SEGMENTED_PILL_CLASS,
  SEGMENTED_TRACK_CLASS,
  segmentedActiveAttribute,
} from '@/components/ui/segmented-control'
import { useThemeCustomization } from '@/context/theme-customization-provider'
import { useTheme } from '@/context/theme-provider'
import {
  DEFAULT_TIME_GRANULARITY,
  MODEL_ANALYTICS_CHART_OPTIONS,
} from '@/features/dashboard/constants'
import {
  DASHBOARD_MODEL_SERIES_FIELD,
  processChartData,
  useDashboardChartLegend,
} from '@/features/dashboard/lib'
import type {
  ModelAnalyticsChartTab,
  QuotaDataItem,
} from '@/features/dashboard/types'
import { useNumberUnits } from '@/hooks'
import { useThemeRadiusPx } from '@/lib/theme-radius'
import type { TimeGranularity } from '@/lib/time'
import { useChartPalette } from '@/lib/use-chart-theme'
import { cn } from '@/lib/utils'
import { VCHART_OPTION } from '@/lib/vchart'

let themeManagerPromise: Promise<
  (typeof import('@visactor/vchart'))['ThemeManager']
> | null = null

type ChartSpecKey = 'spec_model_line' | 'spec_pie' | 'spec_rank_bar'

const CHART_SPEC_KEYS: Record<ModelAnalyticsChartTab, ChartSpecKey> = {
  trend: 'spec_model_line',
  proportion: 'spec_pie',
  top: 'spec_rank_bar',
}

interface ModelChartsProps {
  data: QuotaDataItem[]
  loading?: boolean
  timeGranularity?: TimeGranularity
  defaultChartTab?: ModelAnalyticsChartTab
}

export function ModelCharts(props: ModelChartsProps) {
  const { t } = useTranslation()
  const { resolvedTheme } = useTheme()
  const { customization } = useThemeCustomization()
  const chartRadius = useThemeRadiusPx(
    '--radius-md',
    `${customization.preset}:${customization.radius}`
  )
  const [activeTab, setActiveTab] = useState<ModelAnalyticsChartTab>(
    props.defaultChartTab ?? 'trend'
  )
  const palette = useChartPalette()
  // The dashboard owns its number-unit scope; the spec factory only formats
  // through what is injected here, so every axis, tooltip and total agrees.
  const numberUnits = useNumberUnits('dashboard')
  const [themeReady, setThemeReady] = useState(false)
  const themeManagerRef = useRef<
    (typeof import('@visactor/vchart'))['ThemeManager'] | null
  >(null)
  const timeGranularity = props.timeGranularity ?? DEFAULT_TIME_GRANULARITY

  useEffect(() => {
    if (props.defaultChartTab) setActiveTab(props.defaultChartTab)
  }, [props.defaultChartTab])

  useEffect(() => {
    const updateTheme = async () => {
      setThemeReady(false)

      if (!themeManagerPromise) {
        themeManagerPromise = import('@visactor/vchart').then(
          (m) => m.ThemeManager
        )
      }

      const ThemeManager = await themeManagerPromise
      themeManagerRef.current = ThemeManager
      ThemeManager.setCurrentTheme(resolvedTheme === 'dark' ? 'dark' : 'light')
      setThemeReady(true)
    }

    updateTheme()
  }, [resolvedTheme])

  const chartData = useMemo(
    () =>
      processChartData(
        props.loading ? [] : props.data,
        timeGranularity,
        t,
        chartRadius,
        palette,
        numberUnits
      ),
    [
      props.data,
      props.loading,
      timeGranularity,
      t,
      chartRadius,
      palette,
      numberUnits,
    ]
  )

  // Trend/proportion/ranking all key their series on the same datum field, so
  // one legend selection follows the reader across the three tabs.
  const spec = chartData[CHART_SPEC_KEYS[activeTab]]
  const legend = useDashboardChartLegend(spec, DASHBOARD_MODEL_SERIES_FIELD)
  const specType = typeof spec?.type === 'string' ? spec.type : activeTab
  const chartKey = [
    activeTab,
    specType,
    props.loading ? 'loading' : 'ready',
    props.data.length,
    resolvedTheme,
    customization.preset,
    legend.isAllSelected ? 'all' : legend.selected.join('+'),
  ].join('-')

  return (
    // 图表卡统一表面：`bg-surface-1` 即 `--card-face`，由 body[data-theme-card-surface]
    // 在 opaque/translucent 两档间切换；class 本身不随档位、hover、焦点变化。
    // 禁止 bg-card（`--card` 不跟随档位）、backdrop-blur 与任何透明度 utility。
    <div
      data-slot='chart-card'
      className='bg-surface-1 border-hairline rounded-card flex min-w-0 flex-col overflow-hidden border'
    >
      <div className='border-hairline flex w-full flex-col gap-1.5 border-b px-3 py-2 sm:gap-3 sm:px-5 sm:py-3 lg:flex-row lg:items-center lg:justify-between'>
        <div className='flex items-center gap-2'>
          <IconBadge tone='chart-4' size='sm'>
            <PieChartIcon />
          </IconBadge>
          <div className='text-sm font-semibold'>
            {t('Model Call Analytics')}
          </div>
          <span className='text-muted-foreground text-xs'>
            {t('Total:')} {chartData.totalCountDisplay}
          </span>
        </div>

        {/* 卡头 tab 条复用共享分段控件表面：轨道/选中块跟随卡片面层级，
            半透明档下选中块不再比卡片更实（原 bg-background 方案会）。 */}
        <div className={cn(SEGMENTED_TRACK_CLASS, 'w-full sm:w-auto')}>
          {MODEL_ANALYTICS_CHART_OPTIONS.map((tab) => (
            <button
              key={tab.value}
              type='button'
              onClick={() => setActiveTab(tab.value)}
              aria-pressed={activeTab === tab.value}
              data-segmented-active={segmentedActiveAttribute(
                activeTab === tab.value
              )}
              className={SEGMENTED_PILL_CLASS}
            >
              {t(tab.labelKey)}
            </button>
          ))}
        </div>
      </div>

      {/* 图例在画布外：内置 legend 已关闭，扇区/系列由共享 ChartLegend 过滤。 */}
      {legend.items.length > 0 && (
        <div className='px-2 pt-1.5 sm:px-4 sm:pt-2'>
          <ChartLegend
            items={legend.items}
            selected={legend.selected}
            onToggle={legend.toggle}
            ariaLabel={t('Models')}
          />
        </div>
      )}

      <div className='h-[300px] p-1.5 sm:h-96 sm:p-2'>
        {themeReady && legend.spec && (
          <VChart
            key={chartKey}
            spec={{
              ...legend.spec,
              theme: resolvedTheme === 'dark' ? 'dark' : 'light',
              background: 'transparent',
            }}
            option={VCHART_OPTION}
          />
        )}
      </div>
    </div>
  )
}
