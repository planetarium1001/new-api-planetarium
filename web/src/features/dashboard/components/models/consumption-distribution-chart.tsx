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
import { AreaChart, BarChart3, WalletCards } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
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
  CONSUMPTION_DISTRIBUTION_CHART_OPTIONS,
  CONSUMPTION_DISTRIBUTION_SUBJECT_OPTIONS,
  DEFAULT_TIME_GRANULARITY,
  consumptionMetricSelection,
  toggleConsumptionMetricSubject,
} from '@/features/dashboard/constants'
import {
  DASHBOARD_MODEL_SERIES_FIELD,
  getDashboardChartColors,
  getSavedChartPreferences,
  processChartData,
  useDashboardChartLegend,
} from '@/features/dashboard/lib'
import type {
  ConsumptionDistributionChartType,
  ConsumptionDistributionMetric,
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

/** The dual subject plots exactly two series: the amount and the Tokens. */
const DUAL_SUBJECT_COLORS = 2

/**
 * Fixed widths of the two card-head pill groups (PRD ac-12).
 *
 * Each group gives both of its pills one literal min-width — wide enough for the
 * group's longest copy, never text padded with spaces — and centres the copy.
 * Pressing a pill, opening the dual subject or switching the chart shape
 * therefore changes neither a pill width nor the head width.
 *
 * The subject pills hold the short `Amount` / `Tokens` copy. Measured in the
 * project's `text-xs` (12px) system sans, the widest dashboard copies are English
 * `Amount` (44.3px) and `Tokens` (41.3px); Chinese is two 12px glyphs. A 3.75rem
 * (52px) box with 6px inner padding therefore holds the copy with room to spare
 * and keeps both pills at exactly 52px at weight 500 and 600 (the pressed pill's
 * `font-semibold` never widens the head), replacing the over-long 4.75rem.
 * Longer translations (Vietnamese `Mã thông báo`) grow their pill by their own
 * text as before, and the track scrolls horizontally rather than reflowing the
 * head. The gap between two pills comes from the track's `gap-1`, not from their
 * padding, which leaves a visible slot between the two pressed pills' 1px rings.
 */
const METRIC_PILL_CLASS = cn(
  SEGMENTED_PILL_CLASS,
  'min-w-[3.25rem] justify-center px-1.5'
)
// The shape pills keep the overview card's content-sized capsule (see
// `overview/segmented-switch.tsx`): `SEGMENTED_PILL_CLASS` alone, so the pair
// is as short as its copy and matches the workbench's usage-trend switcher.
const SHAPE_PILL_CLASS = cn(SEGMENTED_PILL_CLASS, 'justify-center')

/** One visible slot between two pills, so their pressed rings never meet. */
const PILL_TRACK_CLASS = cn(SEGMENTED_TRACK_CLASS, 'gap-1')

interface ConsumptionDistributionChartProps {
  data: QuotaDataItem[]
  loading?: boolean
  timeGranularity?: TimeGranularity
  defaultChartType?: ConsumptionDistributionChartType
  /** Saved default subject; falls back to the stored preference. */
  defaultMetric?: ConsumptionDistributionMetric
}

const CHART_TYPE_ICONS: Record<
  ConsumptionDistributionChartType,
  typeof BarChart3
> = {
  bar: BarChart3,
  area: AreaChart,
}

/** The stored preference is typed, but a stale record can still be anything. */
function normalizeMetric(
  metric: ConsumptionDistributionMetric | undefined
): ConsumptionDistributionMetric {
  if (metric === 'tokens' || metric === 'both') return metric
  return 'quota'
}

/** The subject the card opens on: explicit prop first, then the saved default. */
function resolveDefaultMetric(
  fallback?: ConsumptionDistributionMetric
): ConsumptionDistributionMetric {
  return normalizeMetric(
    fallback ?? getSavedChartPreferences().consumptionDistributionMetric
  )
}

/**
 * Two static dots explain the dual subject: the model legend cannot be reused,
 * because the dual data blocks carry no `Model` field and filtering by model
 * would empty both total series.
 */
function DualSubjectKey(props: {
  colors: string[]
  amountTotal: string
  tokensTotal: string
}) {
  const { t } = useTranslation()

  return (
    <div
      data-slot='consumption-dual-key'
      className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1'
    >
      <span className='flex items-center gap-1.5'>
        <span
          aria-hidden='true'
          className='size-2 shrink-0 rounded-full'
          style={{ backgroundColor: props.colors[0] }}
        />
        <span className='text-muted-foreground text-xs'>{t('Amount')}</span>
        <span className='font-mono text-xs font-semibold tabular-nums'>
          {props.amountTotal}
        </span>
      </span>
      <span className='flex items-center gap-1.5'>
        <span
          aria-hidden='true'
          className='size-2 shrink-0 rounded-full'
          style={{ backgroundColor: props.colors[1] }}
        />
        <span className='text-muted-foreground text-xs'>{t('Tokens')}</span>
        <span className='font-mono text-xs font-semibold tabular-nums'>
          {props.tokensTotal}
        </span>
      </span>
    </div>
  )
}

export function ConsumptionDistributionChart(
  props: ConsumptionDistributionChartProps
) {
  const { t } = useTranslation()
  const { resolvedTheme } = useTheme()
  const { customization } = useThemeCustomization()
  const chartRadius = useThemeRadiusPx(
    '--radius-md',
    `${customization.preset}:${customization.radius}`
  )
  const [chartType, setChartType] = useState<ConsumptionDistributionChartType>(
    props.defaultChartType ?? 'bar'
  )
  const [metric, setMetric] = useState<ConsumptionDistributionMetric>(() =>
    resolveDefaultMetric(props.defaultMetric)
  )
  const palette = useChartPalette()
  // The dashboard's own number-unit scope: charts, totals and tooltips of this
  // page follow it, never the workbench preference.
  const numberUnits = useNumberUnits('dashboard')
  const [themeReady, setThemeReady] = useState(false)
  const themeManagerRef = useRef<
    (typeof import('@visactor/vchart'))['ThemeManager'] | null
  >(null)
  const timeGranularity = props.timeGranularity ?? DEFAULT_TIME_GRANULARITY

  useEffect(() => {
    if (props.defaultChartType) setChartType(props.defaultChartType)
  }, [props.defaultChartType])

  useEffect(() => {
    if (props.defaultMetric) setMetric(normalizeMetric(props.defaultMetric))
  }, [props.defaultMetric])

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
        numberUnits,
        // One shape switch serves both subjects: bars are stacked per model for
        // a single subject and side by side for the dual subject.
        chartType
      ),
    [
      props.data,
      props.loading,
      timeGranularity,
      t,
      chartRadius,
      palette,
      numberUnits,
      chartType,
    ]
  )
  // Amount and Token are the same per-model chart with a different subject, so
  // both share one spec colour scale: bar/area switching and the model legend
  // keep working whichever subject is on screen.
  let modelSpec = chartData.spec_line
  if (metric === 'tokens') {
    modelSpec =
      chartType === 'bar'
        ? chartData.spec_line_tokens
        : chartData.spec_area_tokens
  } else if (chartType === 'area') {
    modelSpec = chartData.spec_area
  }
  const legend = useDashboardChartLegend(
    modelSpec,
    DASHBOARD_MODEL_SERIES_FIELD
  )
  // The two pressed subject pills are the source of truth; the stored metric is
  // their derived three-state form (`quota` / `tokens` / `both`).
  const selection = consumptionMetricSelection(metric)
  // The dual subject has no model dimension: it renders its own spec as built,
  // without the legend filter that would empty the two total series.
  const isDual = metric === 'both'
  const spec = isDual ? chartData.spec_consumption_dual : legend.spec
  const totalDisplay =
    metric === 'tokens'
      ? chartData.totalTokensDisplay
      : chartData.totalQuotaDisplay
  const dualColors = getDashboardChartColors(
    DUAL_SUBJECT_COLORS,
    palette ?? undefined
  )
  const specType = typeof spec?.type === 'string' ? spec.type : chartType
  const chartKey = [
    metric,
    chartType,
    specType,
    props.loading ? 'loading' : 'ready',
    props.data.length,
    resolvedTheme,
    customization.preset,
    legend.isAllSelected ? 'all' : legend.selected.join('+'),
  ].join('-')

  return (
    // 图表卡统一表面：与 overview 面板逐字一致，档位只切换 --card-face token。
    <div
      data-slot='chart-card'
      className='bg-surface-1 border-hairline rounded-card flex min-w-0 flex-col overflow-hidden border'
    >
      <div className='border-hairline flex w-full flex-col gap-1.5 border-b px-3 py-2 sm:gap-3 sm:px-5 sm:py-3 lg:flex-row lg:items-center lg:justify-between'>
        <div className='flex min-w-0 flex-wrap items-center gap-2'>
          <IconBadge tone='success' size='sm'>
            <WalletCards />
          </IconBadge>
          <div className='text-sm font-semibold'>{t('Quota Distribution')}</div>
          {isDual ? (
            <DualSubjectKey
              colors={dualColors}
              amountTotal={chartData.totalQuotaDisplay}
              tokensTotal={chartData.totalTokensDisplay}
            />
          ) : (
            <span
              data-slot='consumption-total'
              className='text-muted-foreground text-xs'
            >
              {t('Total:')} {totalDisplay}
            </span>
          )}
        </div>

        <div className='flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:justify-end'>
          {/* 指标区是两枚可多选胶囊（金额 / Token）：只按一个 = 单指标，两个都按
              = 金额与 Token 双指标，至少保留一个（再按唯一已选项不取消）。 */}
          <div
            role='group'
            aria-label={t('Value metric')}
            className={cn(PILL_TRACK_CLASS, 'w-full sm:w-auto')}
          >
            {CONSUMPTION_DISTRIBUTION_SUBJECT_OPTIONS.map((option) => {
              const selected = selection[option.value]
              return (
                <button
                  key={option.value}
                  type='button'
                  onClick={() =>
                    setMetric((current) =>
                      toggleConsumptionMetricSubject(current, option.value)
                    )
                  }
                  aria-pressed={selected}
                  data-segmented-active={segmentedActiveAttribute(selected)}
                  className={METRIC_PILL_CLASS}
                >
                  {t(option.labelKey)}
                </button>
              )
            })}
          </div>

          {/* 形状区始终保留「柱状图 / 面积图」两枚胶囊：单指标下是堆叠柱 / 覆盖
              面积，双指标下是并排细柱 / 两条半透明面积。两枚与指标区一样固定等宽、
              居中，因此切换指标组合或形状时卡头不抖动。 */}
          <div
            role='group'
            aria-label={t('Bar shape')}
            className={cn(PILL_TRACK_CLASS, 'w-full sm:w-auto')}
          >
            {CONSUMPTION_DISTRIBUTION_CHART_OPTIONS.map((item) => {
              const Icon = CHART_TYPE_ICONS[item.value]
              return (
                <button
                  key={item.value}
                  type='button'
                  onClick={() => setChartType(item.value)}
                  aria-pressed={chartType === item.value}
                  data-segmented-active={segmentedActiveAttribute(
                    chartType === item.value
                  )}
                  className={SHAPE_PILL_CLASS}
                >
                  <Icon aria-hidden='true' className='size-3.5' />
                  {t(item.labelKey)}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* 图例在画布外：VChart 内置 legend 已关闭，交由共享 ChartLegend 过滤系列。
          双指标没有模型细分，卡头改用两枚静态色点说明科目。 */}
      {!isDual && legend.items.length > 0 && (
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
        {themeReady && spec && (
          <VChart
            key={chartKey}
            spec={{
              ...spec,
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
