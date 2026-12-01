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
import { ArrowRight, ScrollText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { UsageLog } from '@/features/usage-logs/data/schema'
import { toIntlLocale } from '@/i18n/languages'
import dayjs from '@/lib/dayjs'
import { formatCompactNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import {
  OverviewPanel,
  OverviewPanelEmpty,
  OverviewPanelError,
  OverviewPanelSkeleton,
} from './overview-panel'

const LOG_TYPE_ERROR = 5

interface RecentRequestsPanelProps {
  items: UsageLog[]
  loading: boolean
  error: boolean
  onRetry: () => void
}

function formatRowTime(timestamp: number): string {
  if (!timestamp) return '—'
  return dayjs(timestamp * 1000).format('HH:mm:ss')
}

function getRowTokens(log: UsageLog): number | null {
  const tokens =
    (Number(log.prompt_tokens) || 0) + (Number(log.completion_tokens) || 0)
  return tokens > 0 ? tokens : null
}

function formatRowDuration(log: UsageLog): string {
  const seconds = Number(log.use_time)
  if (!Number.isFinite(seconds) || seconds <= 0) return '—'
  return `${seconds.toFixed(seconds < 10 ? 2 : 1)}s`
}

function RequestStatus(props: { type: number }) {
  const { t } = useTranslation()
  const failed = props.type === LOG_TYPE_ERROR
  return (
    <span
      className={cn(
        // Ink tokens clear 4.5:1 on the 12% tint in every flavor (the raw role
        // colours drop to 2.0–3.0:1 on day/latte cards), 11px at this size.
        'inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium',
        failed
          ? 'bg-destructive/12 text-destructive-ink'
          : 'bg-success/12 text-success-ink'
      )}
    >
      {failed ? t('Failed') : t('Success')}
    </span>
  )
}

/** Latest five request rows plus the entry to the full usage log. */
export function RecentRequestsPanel(props: RecentRequestsPanelProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  let body: React.ReactNode
  if (props.loading) {
    body = <OverviewPanelSkeleton rows={5} />
  } else if (props.error) {
    body = <OverviewPanelError onRetry={props.onRetry} />
  } else if (props.items.length === 0) {
    body = (
      <OverviewPanelEmpty
        title={t('No recent requests')}
        description={t('Requests will appear here after the first call.')}
      />
    )
  } else {
    body = (
      <div className='-mx-1 overflow-x-auto'>
        <table className='w-full min-w-[430px] border-collapse text-left text-xs'>
          <thead>
            <tr className='text-muted-foreground text-[10px] font-medium tracking-[0.1em] uppercase'>
              <th className='border-hairline w-20 border-b px-1 py-1.5 font-medium'>
                {t('Time')}
              </th>
              <th className='border-hairline border-b px-1 py-1.5 font-medium'>
                {t('Model')}
              </th>
              <th className='border-hairline border-b px-1 py-1.5 text-right font-medium'>
                {t('Tokens')}
              </th>
              <th className='border-hairline border-b px-1 py-1.5 text-right font-medium'>
                {t('Duration')}
              </th>
              <th className='border-hairline border-b px-1 py-1.5 text-right font-medium'>
                {t('Status')}
              </th>
            </tr>
          </thead>
          <tbody>
            {props.items.slice(0, 5).map((log, index) => (
              <tr key={log.request_id || log.id || index}>
                <td className='border-hairline text-muted-foreground border-b px-1 py-2.5 font-mono tabular-nums'>
                  {formatRowTime(log.created_at)}
                </td>
                <td className='border-hairline max-w-[10rem] truncate border-b px-1 py-2.5 font-medium'>
                  {log.model_name || '—'}
                </td>
                <td
                  className='border-hairline border-b px-1 py-2.5 text-right font-mono tabular-nums'
                  title={
                    getRowTokens(log) == null
                      ? undefined
                      : String(getRowTokens(log))
                  }
                >
                  {getRowTokens(log) == null
                    ? '—'
                    : formatCompactNumber(getRowTokens(log), locale)}
                </td>
                <td className='border-hairline text-muted-foreground border-b px-1 py-2.5 text-right font-mono tabular-nums'>
                  {formatRowDuration(log)}
                </td>
                <td className='border-hairline border-b px-1 py-2.5 text-right'>
                  <RequestStatus type={log.type} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <OverviewPanel
      title={t('Recent requests')}
      description={t('Latest requests from your account')}
      icon={ScrollText}
      iconTone='chart-1'
      actions={
        // List-card action slot: the "see everything" entry belongs in the
        // header, next to the title, instead of floating under the table.
        <Link
          to='/usage-logs'
          className='text-primary inline-flex items-center gap-1 rounded-md text-xs font-medium hover:underline'
        >
          {t('All logs')}
          <ArrowRight className='size-3' aria-hidden='true' />
        </Link>
      }
      contentClassName='pt-2 pb-[var(--panel-pad-b,1rem)]'
    >
      <div className='flex flex-col gap-2'>
        {body}
        <p className='border-hairline text-muted-foreground border-t pt-2 text-[11px]'>
          {t('Auto-refreshes every 30 seconds')}
        </p>
      </div>
    </OverviewPanel>
  )
}
