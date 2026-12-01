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
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { QuotaDataItem } from '@/features/dashboard/types'
import { useStatus } from '@/hooks/use-status'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import { useDashboardContentVisibility } from '../../hooks/use-status-data'
import { AnnouncementsPanel } from './announcements-panel'
import { ApiBaseUrlBar } from './api-base-url-bar'
import { DistributionPanel } from './distribution-panel'
import {
  useOverviewApiKeys,
  useOverviewLogStats,
  useOverviewPerformance,
  useOverviewRecentLogs,
  useOverviewUptime,
  useOverviewUsage,
} from './hooks/use-overview-data'
import { KpiGrid } from './kpi-grid'
import {
  getDefaultGranularity,
  type OverviewBreakdown,
  type OverviewGranularity,
  type OverviewRange,
  type TrendChartType,
} from './lib/overview-data'
import { OnboardingPanel } from './onboarding-panel'
import { OverviewHeader } from './overview-header'
import { PerformanceRail } from './performance-rail'
import { RecentRequestsPanel } from './recent-requests-panel'
import { ServiceStatusPanel } from './service-status-panel'
import { TrendPanel } from './trend-panel'
import { WelcomeAccountCard } from './welcome-account-card'

function useOverviewDashboardData() {
  const user = useAuthStore((state) => state.auth.user)
  const isAdmin = Boolean(user?.role && user.role >= ROLE.ADMIN)
  const [range, setRange] = useState<OverviewRange>('today')
  const [granularity, setGranularity] = useState<OverviewGranularity>(
    getDefaultGranularity('today')
  )
  const [breakdown, setBreakdown] = useState<OverviewBreakdown>('model')
  // The chart reading is a preference of the card, not of the query: it sits
  // here so the trend panel stays a controlled child like granularity/breakdown.
  const [chartType, setChartType] = useState<TrendChartType>('area')
  const args = { range, granularity, isAdmin }

  const usageQuery = useOverviewUsage(args)
  const perfQuery = useOverviewPerformance(isAdmin)
  const logStatsQuery = useOverviewLogStats(args)
  const recentLogsQuery = useOverviewRecentLogs(args)
  const apiKeysQuery = useOverviewApiKeys()
  const { status, loading: statusLoading, error: statusError } = useStatus()
  const { announcements: showAnnouncements } = useDashboardContentVisibility()
  const uptimeEnabled = Boolean(status) && status?.uptime_kuma_enabled !== false
  const uptimeQuery = useOverviewUptime(uptimeEnabled)

  const handleRangeChange = useCallback((next: OverviewRange) => {
    setRange(next)
    setGranularity(getDefaultGranularity(next))
  }, [])

  // The welcome card's refresh re-reads the whole workbench, so a reader never
  // has to guess which panel is stale. Individual panels keep their own state.
  const refreshing =
    usageQuery.isFetching ||
    perfQuery.isFetching ||
    logStatsQuery.isFetching ||
    recentLogsQuery.isFetching ||
    apiKeysQuery.isFetching ||
    uptimeQuery.isFetching

  const refreshAll = () => {
    void usageQuery.refetch()
    void perfQuery.refetch()
    void logStatsQuery.refetch()
    void recentLogsQuery.refetch()
    void apiKeysQuery.refetch()
    if (uptimeEnabled) void uptimeQuery.refetch()
  }

  return {
    user,
    isAdmin,
    range,
    granularity,
    breakdown,
    setGranularity,
    setBreakdown,
    chartType,
    setChartType,
    handleRangeChange,
    refreshing,
    refreshAll,
    usageQuery,
    perfQuery,
    logStatsQuery,
    recentLogsQuery,
    apiKeysQuery,
    status,
    statusLoading,
    statusError,
    showAnnouncements,
    uptimeEnabled,
    uptimeQuery,
  }
}

/**
 * The workbench (`/dashboard/overview`).
 *
 * Block order follows the reference layout: page head → welcome/account +
 * quick actions → API base address → usage overview → charts → first-run
 * guide. The first screen therefore answers "who am I, what is my balance,
 * how do I call the API" before it shows a single chart, and the zero-state
 * guide stays last because it only mounts for an account with no keys and no
 * requests.
 *
 * The four-card entry row was removed in 星枢 0.0.3 (it was the last in-product
 * surface for Playground/chat): the sidebar already owns every destination, so
 * the workbench does not duplicate it with a second launcher row.
 *
 * Every panel owns its loading, empty and error state, so one failed endpoint
 * degrades that panel only.
 */
export function OverviewDashboard() {
  const { t } = useTranslation()
  const data = useOverviewDashboardData()
  const usageItems: QuotaDataItem[] = data.usageQuery.data?.data ?? []
  const usageLoading = data.usageQuery.isLoading
  const usageError = data.usageQuery.isError
  const perfLoading = data.perfQuery.isLoading
  const perfError = data.perfQuery.isError
  const summary = data.perfQuery.data?.data.summary ?? null
  const logStats = data.logStatsQuery.data ?? null
  const recentLogs = data.recentLogsQuery.data ?? []
  const requestCount = Number(data.user?.request_count ?? 0)

  let serviceState: 'loading' | 'operational' | 'unavailable' = 'operational'
  if (data.statusError || (!data.statusLoading && !data.status)) {
    serviceState = 'unavailable'
  } else if (data.statusLoading && !data.status) {
    serviceState = 'loading'
  }

  return (
    <div
      className='flex flex-col gap-3 pt-1 sm:gap-4 sm:pt-3'
      data-slot='dashboard-overview'
    >
      <OverviewHeader
        displayName={
          data.user?.display_name || data.user?.username || t('Guest')
        }
        range={data.range}
        onRangeChange={data.handleRangeChange}
        serviceState={serviceState}
      />

      <WelcomeAccountCard
        displayName={
          data.user?.display_name || data.user?.username || t('Guest')
        }
        balance={Number(data.user?.quota ?? 0)}
        usedQuota={Number(data.user?.used_quota ?? 0)}
        accountReady={Boolean(data.user)}
        refreshing={data.refreshing}
        onRefresh={data.refreshAll}
      />

      <ApiBaseUrlBar />

      <KpiGrid
        items={usageItems}
        usageLoading={usageLoading}
        usageError={usageError}
        onUsageRetry={() => void data.usageQuery.refetch()}
        successRate={summary?.success_rate ?? null}
        perfLoading={perfLoading}
        perfError={perfError}
        onPerfRetry={() => void data.perfQuery.refetch()}
        balance={Number(data.user?.quota ?? 0)}
        usedQuota={Number(data.user?.used_quota ?? 0)}
        requestCount={requestCount}
        accountReady={Boolean(data.user)}
      />

      <PerformanceRail
        items={usageItems}
        usageLoading={usageLoading}
        usageError={usageError}
        onUsageRetry={() => void data.usageQuery.refetch()}
        summary={summary}
        perfLoading={perfLoading}
        perfError={perfError}
        onPerfRetry={() => void data.perfQuery.refetch()}
        logStats={logStats}
      />

      <div className='grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.85fr)_minmax(280px,1fr)]'>
        <div className='flex min-w-0 flex-col gap-3'>
          <TrendPanel
            items={usageItems}
            loading={usageLoading}
            error={usageError}
            onRetry={() => void data.usageQuery.refetch()}
            granularity={data.granularity}
            onGranularityChange={data.setGranularity}
            breakdown={data.breakdown}
            onBreakdownChange={data.setBreakdown}
            chartType={data.chartType}
            onChartTypeChange={data.setChartType}
          />
          <RecentRequestsPanel
            items={recentLogs}
            loading={data.recentLogsQuery.isLoading}
            error={data.recentLogsQuery.isError}
            onRetry={() => void data.recentLogsQuery.refetch()}
          />
        </div>
        <div className='flex min-w-0 flex-col gap-3'>
          <DistributionPanel
            items={usageItems}
            loading={usageLoading}
            error={usageError}
            onRetry={() => void data.usageQuery.refetch()}
          />
          {data.showAnnouncements && <AnnouncementsPanel />}
          <ServiceStatusPanel
            status={data.status}
            statusLoading={data.statusLoading}
            statusError={data.statusError != null}
            uptimeEnabled={data.uptimeEnabled}
            uptimeLoading={data.uptimeQuery.isLoading}
            uptimeGroups={data.uptimeQuery.data ?? []}
          />
        </div>
      </div>

      <OnboardingPanel
        apiKeysLoaded={data.apiKeysQuery.isSuccess}
        apiKeyCount={data.apiKeysQuery.data?.length ?? 0}
        requestCount={requestCount}
      />
    </div>
  )
}
