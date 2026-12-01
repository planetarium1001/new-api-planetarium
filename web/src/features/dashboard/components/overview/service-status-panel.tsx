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
import { Activity } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SystemStatus } from '@/features/auth/types'
import type { UptimeGroupResult } from '@/features/dashboard/types'
import { formatUptimePct } from '@/features/performance-metrics/lib/format'
import { cn } from '@/lib/utils'

import { OverviewPanel, OverviewPanelSkeleton } from './overview-panel'

interface ServiceStatusPanelProps {
  status: SystemStatus | null
  statusLoading: boolean
  statusError: boolean
  uptimeEnabled: boolean
  uptimeLoading: boolean
  uptimeGroups: UptimeGroupResult[]
}

// Status dots are non-text graphics (3:1): the ink tokens also clear that on
// latte, where success/warning at their raw values sit at 2.17/1.70.
const UPTIME_DOT_CLASSES: Record<number, string> = {
  0: 'bg-destructive-ink',
  1: 'bg-success-ink',
  2: 'bg-warning-ink',
  3: 'bg-info-ink',
}

function getUptimeDotClass(status: number): string {
  return UPTIME_DOT_CLASSES[status] ?? 'bg-muted-foreground'
}

function StatusRow(props: {
  label: string
  value: string
  dotClassName?: string
}) {
  return (
    <div className='flex items-center justify-between gap-2 py-1.5 text-xs'>
      <span className='flex min-w-0 items-center gap-2'>
        {props.dotClassName != null && (
          <span
            className={cn('size-1.5 shrink-0 rounded-full', props.dotClassName)}
            aria-hidden='true'
          />
        )}
        <span className='truncate'>{props.label}</span>
      </span>
      <span className='text-muted-foreground shrink-0 font-mono tabular-nums'>
        {props.value}
      </span>
    </div>
  )
}

/**
 * Gateway status plus the configured Uptime Kuma monitors.
 *
 * Only values that `/api/status` and `/api/uptime/status` actually return are
 * shown; a disabled uptime integration simply drops that section instead of
 * pretending a health check exists.
 */
export function ServiceStatusPanel(props: ServiceStatusPanelProps) {
  const { t } = useTranslation()
  const status = props.status
  const pending = props.statusLoading && !status
  const statusUnknown = props.statusError || (!props.statusLoading && !status)
  const monitors = props.uptimeGroups.flatMap((group) => group.monitors ?? [])

  let gatewayValue = t('Operational')
  let gatewayDot = 'bg-success-ink'
  if (pending) {
    gatewayValue = t('Checking service')
    gatewayDot = 'bg-muted-foreground'
  } else if (statusUnknown) {
    gatewayValue = t('Unavailable')
    gatewayDot = 'bg-destructive-ink'
  }

  let uptimeBody: React.ReactNode
  if (props.uptimeLoading && monitors.length === 0) {
    uptimeBody = <OverviewPanelSkeleton rows={2} />
  } else if (monitors.length === 0) {
    uptimeBody = (
      <p className='text-muted-foreground py-1.5 text-xs'>
        {t('No uptime monitoring configured')}
      </p>
    )
  } else {
    uptimeBody = monitors
      .slice(0, 4)
      .map((monitor) => (
        <StatusRow
          key={`${monitor.group ?? ''}-${monitor.name}`}
          label={monitor.name}
          value={formatUptimePct((monitor.uptime ?? 0) * 100)}
          dotClassName={getUptimeDotClass(monitor.status)}
        />
      ))
  }

  return (
    <OverviewPanel
      title={t('Service status')}
      description={t('Gateway health and monitored services')}
      icon={Activity}
      iconTone='success'
    >
      <div className='flex flex-col'>
        <StatusRow
          label={t('API gateway')}
          value={gatewayValue}
          dotClassName={gatewayDot}
        />
        {status?.version != null && (
          <StatusRow label={t('Version')} value={`v${status.version}`} />
        )}

        {props.uptimeEnabled && (
          <div className='border-hairline mt-1 border-t pt-1.5'>
            {uptimeBody}
          </div>
        )}
      </div>
    </OverviewPanel>
  )
}
