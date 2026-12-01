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
  CreditCard,
  KeyRound,
  RefreshCw,
  ScrollText,
  Wallet,
  Zap,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useCardTilt } from '@/components/card-tilt'
import { Button } from '@/components/ui/button'
import { IconBadge } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatQuota } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface WelcomeAccountCardProps {
  displayName: string
  balance: number
  usedQuota: number
  /** Replaced by a skeleton until the account payload resolves. */
  accountReady: boolean
  refreshing: boolean
  onRefresh: () => void
}

/**
 * The workbench welcome block: the account on the wide column, the three
 * shortcuts on the narrow one (8 + 4 of a twelve-column row).
 *
 * This is the page's **only** `bg-primary` card (ac-6): one filled orange face
 * carrying the money, with the breathing dot and the 1px footnote rule that
 * reference console uses for its "today's requests" tile. Every piece of text on the face
 * stays on the solid `primary-foreground` token — no `/70` caption — because the
 * pair is contrast-checked per flavor while a diluted caption would not be (the
 * design token audit flags alpha-diluted muted text for exactly this reason).
 * The quick actions stay a plain surface card so the highlight remains unique.
 *
 * The refresh control re-reads every workbench query at once; the dot reports
 * whether that read is in flight, and the caption states the interval the
 * recent-request panel already polls at instead of promising a second timer.
 */
export function WelcomeAccountCard(props: WelcomeAccountCardProps) {
  const { t } = useTranslation()
  const tiltRef = useCardTilt()
  const balance = formatQuota(props.balance)
  const used = formatQuota(props.usedQuota)

  return (
    <div
      data-slot='overview-welcome-row'
      className='grid min-w-0 gap-3 lg:grid-cols-12'
    >
      <article
        ref={tiltRef}
        data-slot='overview-welcome'
        aria-busy={!props.accountReady}
        className='bg-primary text-primary-foreground border-primary rounded-card flex min-w-0 flex-col gap-[var(--card-gap,0.75rem)] border px-[var(--card-pad-x,1rem)] py-[var(--stat-pad-y,0.875rem)] sm:px-[var(--card-pad-x-lg,1.25rem)] lg:col-span-8'
      >
        <div className='flex flex-wrap items-start justify-between gap-2'>
          <div className='flex min-w-0 items-center gap-2.5'>
            <span
              className='bg-primary-foreground/15 flex size-8 shrink-0 items-center justify-center rounded-lg'
              aria-hidden='true'
            >
              <Wallet className='size-4' />
            </span>
            <div className='flex min-w-0 flex-col'>
              <span className='text-[11px] font-medium'>
                {t('Welcome back!')}
              </span>
              <span className='truncate text-sm font-semibold'>
                {props.displayName}
              </span>
            </div>
          </div>
          <div className='flex shrink-0 items-center gap-2'>
            <span role='status' className='inline-flex items-center gap-1.5'>
              <span
                className={cn(
                  'pl-live-dot text-primary-foreground relative flex size-2',
                  props.refreshing && 'pl-live-dot--busy'
                )}
                aria-hidden='true'
              >
                <span className='pl-live-dot__halo absolute inset-0 rounded-full' />
                <span className='bg-primary-foreground relative inline-flex size-2 rounded-full' />
              </span>
              <span className='text-[11px] font-medium'>
                {t('Auto refresh')}
              </span>
            </span>
            <Button
              variant='outline'
              onClick={props.onRefresh}
              disabled={props.refreshing}
              aria-busy={props.refreshing}
              className='border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground h-8'
            >
              <RefreshCw
                data-icon='inline-start'
                className={cn(props.refreshing && 'animate-spin')}
                aria-hidden='true'
              />
              {t('Refresh')}
            </Button>
          </div>
        </div>

        <div className='border-primary-foreground/10 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-t pt-3'>
          <div className='flex min-w-0 flex-col gap-1'>
            <span className='text-[11px] font-medium'>
              {t('Account balance')}
            </span>
            {props.accountReady ? (
              <div
                className='font-[family-name:var(--stat-figure-family,var(--font-sans))] text-[30px] leading-none font-semibold tracking-tight tabular-nums sm:text-[36px]'
                title={balance}
              >
                {balance}
              </div>
            ) : (
              <Skeleton className='bg-primary-foreground/25 h-8 w-32' />
            )}
            <span className='text-[11px] font-medium'>
              {t('Used')} {used}
            </span>
          </div>
          <span className='text-[11px] font-medium'>
            {t('Auto-refreshes every 30 seconds')}
          </span>
        </div>
      </article>

      <article
        data-slot='overview-quick-actions'
        className='bg-surface-1 border-hairline rounded-card flex min-w-0 flex-col gap-[var(--card-gap,0.75rem)] border px-[var(--card-pad-x,1rem)] py-[var(--stat-pad-y,0.875rem)] sm:px-[var(--card-pad-x-lg,1.25rem)] lg:col-span-4'
      >
        <div className='flex items-center gap-2.5'>
          <IconBadge tone='primary' size='md'>
            <Zap />
          </IconBadge>
          <h2 className='text-sm font-semibold'>{t('Quick actions')}</h2>
        </div>
        <div className='flex min-w-0 flex-col gap-2'>
          {/* One filled primary per screen: the money action. */}
          <Button
            size='lg'
            className='w-full justify-start'
            render={<Link to='/wallet' />}
          >
            <CreditCard data-icon='inline-start' aria-hidden='true' />
            {t('Recharge')}
          </Button>
          <Button
            variant='outline'
            className='w-full justify-start'
            render={<Link to='/keys' />}
          >
            <KeyRound data-icon='inline-start' aria-hidden='true' />
            {t('API Keys')}
          </Button>
          <Button
            variant='outline'
            className='w-full justify-start'
            render={<Link to='/usage-logs' />}
          >
            <ScrollText data-icon='inline-start' aria-hidden='true' />
            {t('Usage Logs')}
          </Button>
        </div>
      </article>
    </div>
  )
}
