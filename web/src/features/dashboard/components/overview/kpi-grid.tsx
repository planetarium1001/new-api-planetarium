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
import { Link } from '@tanstack/react-router'
import {
  Activity,
  ArrowUpRight,
  Flame,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import type { QuotaDataItem } from '@/features/dashboard/types'
import { formatUptimePct } from '@/features/performance-metrics/lib/format'
import { useNumberUnits } from '@/hooks/use-number-units'
import { formatQuota } from '@/lib/format'

import { StatRetryNotice } from '../ui/stat-retry-notice'
import { StatTile } from '../ui/stat-tile'
import {
  buildUsageSparkline,
  getTodayStartTimestamp,
  summarizeUsage,
} from './lib/overview-data'

interface KpiGridProps {
  items: QuotaDataItem[]
  usageLoading: boolean
  usageError: boolean
  onUsageRetry: () => void
  successRate: number | null
  perfLoading: boolean
  perfError: boolean
  onPerfRetry: () => void
  balance: number
  usedQuota: number
  requestCount: number
  accountReady: boolean
}

/**
 * The usage-overview group: four daily-state metrics (balance, today's usage,
 * today's requests, success rate) on the shared stat tile.
 *
 * Each tile is the reference console KPI anatomy: icon plate + label + header action slot
 * on top, one 30–34px tabular figure, then a supporting chip (the metric the
 * value alone does not answer) beside the footnote. One trend line only — the
 * usage card — because four sparklines read as noise and the reference keeps the
 * figure as the protagonist (reference-spec §3.5).
 *
 * The balance is deliberately *not* the highlight card: the account card above
 * already paints the single `bg-primary` face of this page, and the KPI row has
 * to stay scannable as four peers (ac-6: one highlight card per page).
 */
export function KpiGrid(props: KpiGridProps) {
  const { t } = useTranslation()
  const { formatQuantity } = useNumberUnits('workbench')
  const todayStart = useMemo(() => getTodayStartTimestamp(), [])
  const today = useMemo(
    () => summarizeUsage(props.items, todayStart),
    [props.items, todayStart]
  )
  const quotaSparkline = useMemo(
    () =>
      buildUsageSparkline(props.items, {
        sinceTimestamp: todayStart,
        metric: 'quota',
      }),
    [props.items, todayStart]
  )
  const usageLoading = props.usageLoading && props.items.length === 0
  const perfLoading = props.perfLoading && props.successRate == null
  const hasRetry = props.usageError || props.perfError

  return (
    <section
      data-slot='overview-kpi-grid'
      className='flex flex-col gap-2'
      aria-label={t('Key metrics')}
    >
      <div className='grid grid-cols-2 gap-2.5 lg:grid-cols-4'>
        <StatTile
          asGroup
          label={t('Account balance')}
          value={formatQuota(props.balance)}
          badge={`${t('Used')} ${formatQuota(props.usedQuota)}`}
          icon={Wallet}
          loading={!props.accountReady}
          error={false}
        />
        <StatTile
          asGroup
          label={t("Today's usage")}
          value={formatQuota(today.quota)}
          badge={`${formatQuantity(today.tokens)} ${t('Tokens')}`}
          note={t('Since midnight')}
          icon={Flame}
          loading={usageLoading}
          error={props.usageError}
          sparkline={quotaSparkline}
        />
        {/* The chip is the account's lifetime request count while the figure is
         * today's; a "Since midnight" footnote under both read as a mismatch, so
         * this tile keeps the chip alone (PRD 20261205-03 ac-1). */}
        <StatTile
          asGroup
          label={t("Today's requests")}
          value={formatQuantity(today.requests)}
          badge={t('Total requests: {{count}}', {
            count: formatQuantity(props.requestCount),
          })}
          icon={Activity}
          loading={usageLoading}
          error={props.usageError}
          action={
            <Link
              to='/usage-logs'
              aria-label={t('Usage Logs')}
              className='text-muted-foreground hover:text-primary inline-flex size-5 items-center justify-center rounded-md transition-colors'
            >
              <ArrowUpRight className='size-3.5' aria-hidden='true' />
            </Link>
          }
        />
        <StatTile
          asGroup
          label={t('Success rate')}
          value={
            props.successRate == null ? '—' : formatUptimePct(props.successRate)
          }
          badge={t('Last 24 hours')}
          icon={ShieldCheck}
          loading={perfLoading}
          error={props.perfError}
        />
      </div>

      {hasRetry && (
        <StatRetryNotice
          onRetry={props.usageError ? props.onUsageRetry : props.onPerfRetry}
        />
      )}
    </section>
  )
}
