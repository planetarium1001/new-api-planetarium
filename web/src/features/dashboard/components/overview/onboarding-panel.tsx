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
  ChevronDown,
  ChevronUp,
  CreditCard,
  KeyRound,
  TerminalSquare,
  type LucideIcon,
} from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { IconBadge } from '@/components/ui/icon-badge'

import {
  useApiInfo,
  useDashboardContentVisibility,
} from '../../hooks/use-status-data'
import { ApiInfoPanel } from './api-info-panel'
import { FAQPanel } from './faq-panel'
import { OverviewPanel } from './overview-panel'
import { RequestExample } from './request-example'

interface OnboardingStep {
  title: string
  description: string
  to: '/keys' | '/wallet' | '/usage-logs'
  icon: LucideIcon
}

export interface OnboardingPanelProps {
  /** True once the key list has resolved, so an unknown list never flashes the guide. */
  apiKeysLoaded: boolean
  apiKeyCount: number
  requestCount: number
}

/**
 * First-run helper, kept out of the daily dashboard.
 *
 * The whole block is absent unless the account has zero keys *and* zero
 * requests; steps, the request sample, recommended actions and FAQ/API info
 * are collapsed behind the header by default.
 *
 * This is a supplement, not the way to reach the gateway: the base address is
 * always on the page (`ApiBaseUrlBar`), so an established account never needs
 * to open this guide to find it. What remains here is the extra context a
 * brand-new account needs — the first steps, a copyable request sample, and the
 * operator's FAQ/route details when those panels are enabled.
 */
export function OnboardingPanel(props: OnboardingPanelProps) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const contentId = useId()
  const { items: apiInfoItems } = useApiInfo()
  const { apiInfo: showApiInfo, faq: showFAQ } = useDashboardContentVisibility()
  const visible =
    props.apiKeysLoaded && props.apiKeyCount === 0 && props.requestCount === 0

  if (!visible) return null

  const steps: OnboardingStep[] = [
    {
      title: t('Create API Key'),
      description: t('Create a key for your app or service'),
      to: '/keys',
      icon: KeyRound,
    },
    {
      title: t('Add credits'),
      description: t('Keep enough balance before production traffic'),
      to: '/wallet',
      icon: CreditCard,
    },
    {
      title: t('Send a request'),
      // 星枢 0.0.3：游乐场已退役（`lib/nav-modules.ts` 会拦截直连），第 3 步改为
      // 「用你自己的客户端验证请求」并落到用量日志：日志就是验证面，文案复用既有键，
      // 不新增英文硬编码，也不与第 1 步的 /keys 目的地重复。
      description: t('Usage appears after the first request.'),
      to: '/usage-logs',
      icon: TerminalSquare,
    },
  ]

  return (
    <OverviewPanel
      title={t('Get started')}
      description={t('Create a key and send your first request.')}
      actions={
        <Button
          variant='ghost'
          size='sm'
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? <ChevronUp data-icon='inline-start' /> : null}
          {expanded ? t('Hide setup guide') : t('Show setup guide')}
          {expanded ? null : <ChevronDown data-icon='inline-end' />}
        </Button>
      }
    >
      {expanded && (
        <div id={contentId} className='flex flex-col gap-3'>
          <div className='grid gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]'>
            <div className='flex min-w-0 flex-col gap-2'>
              <ol className='flex flex-col gap-2'>
                {steps.map((step, index) => {
                  const Icon = step.icon
                  return (
                    <li key={step.title}>
                      <Link
                        to={step.to}
                        className='bg-surface-2 border-hairline hover:bg-surface-3 focus-visible:ring-ring flex min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors outline-none focus-visible:ring-2'
                      >
                        <span className='text-muted-foreground font-mono text-xs tabular-nums'>
                          {index + 1}.
                        </span>
                        <IconBadge tone='chart-1' size='sm'>
                          <Icon />
                        </IconBadge>
                        <span className='flex min-w-0 flex-col'>
                          <span className='truncate text-xs font-medium'>
                            {step.title}
                          </span>
                          <span className='text-muted-foreground line-clamp-1 text-[11px]'>
                            {step.description}
                          </span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ol>
              <div className='text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs'>
                <span>{t('Recommended actions')}:</span>
                <Link to='/keys' className='text-primary hover:underline'>
                  {t('API Keys')}
                </Link>
                <Link to='/usage-logs' className='text-primary hover:underline'>
                  {t('Usage Logs')}
                </Link>
                <Link to='/pricing' className='text-primary hover:underline'>
                  {t('Pricing')}
                </Link>
              </div>
            </div>
            <RequestExample endpoint={apiInfoItems[0]?.url} />
          </div>

          {(showFAQ || showApiInfo) && (
            <div className='grid items-start gap-3 lg:grid-cols-2'>
              {showApiInfo && <ApiInfoPanel />}
              {showFAQ && <FAQPanel />}
            </div>
          )}
        </div>
      )}
    </OverviewPanel>
  )
}
