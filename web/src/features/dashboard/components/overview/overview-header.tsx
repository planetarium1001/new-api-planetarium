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
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'
import { cn } from '@/lib/utils'

import { useHourlyNow } from './hooks/use-hourly-now'
import { getGreetingKey } from './lib/greeting'
import {
  OVERVIEW_RANGES,
  OVERVIEW_RANGE_LABEL_KEYS,
  type OverviewRange,
} from './lib/overview-data'
import { OverviewSegmented } from './segmented-switch'

export type OverviewServiceState = 'loading' | 'operational' | 'unavailable'

interface OverviewHeaderProps {
  displayName: string
  range: OverviewRange
  onRangeChange: (range: OverviewRange) => void
  serviceState: OverviewServiceState
}

const SERVICE_STATE_KEYS: Record<OverviewServiceState, string> = {
  loading: 'Checking service',
  operational: 'Service operational',
  unavailable: 'Service unavailable',
}

const SERVICE_DOT_CLASSES: Record<OverviewServiceState, string> = {
  loading: 'bg-muted-foreground',
  operational: 'bg-success-ink',
  unavailable: 'bg-destructive-ink',
}

/**
 * Text tone paired with each dot fill. `.pl-live-dot__halo` paints
 * `background: currentColor`, so the wrapper's `text-*` decides the halo colour;
 * without it the halo would inherit the muted date row and read as a grey smudge
 * instead of the success ink.
 */
const SERVICE_DOT_TONES: Record<OverviewServiceState, string> = {
  loading: 'text-muted-foreground',
  operational: 'text-success-ink',
  unavailable: 'text-destructive-ink',
}

/**
 * The service dot. Only "Service operational" breathes: the halo is the live
 * cue, so a checking or unavailable dot stays one static dot and never claims
 * the service is up. The halo reuses the welcome card's `.pl-live-dot` beacon
 * (theme tokens + reduced-motion fallback), it is not a second animation.
 */
function ServiceStatusDot(props: { state: OverviewServiceState }) {
  if (props.state !== 'operational') {
    return (
      <span
        className={cn(
          'size-1.5 rounded-full',
          SERVICE_DOT_CLASSES[props.state]
        )}
        aria-hidden='true'
      />
    )
  }

  return (
    <span
      className={cn(
        'pl-live-dot relative flex size-1.5',
        SERVICE_DOT_TONES[props.state]
      )}
      aria-hidden='true'
    >
      <span className='pl-live-dot__halo absolute inset-0 rounded-full' />
      <span
        className={cn(
          'relative inline-flex size-1.5 rounded-full',
          SERVICE_DOT_CLASSES[props.state]
        )}
      />
    </span>
  )
}

function formatHeaderDate(date: Date, locale?: string): string {
  const formatted = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date)
  const weekday = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
  }).format(date)
  return `${formatted} · ${weekday}`
}

/**
 * Daily-state page head: kicker, serif greeting, date + service state and the
 * time range that drives every range-scoped overview query. The workbench is
 * its own sidebar destination, so it renders no view switch here — the only
 * control in the head is the range. The greeting is the page `<h1>`; the shell
 * renders no title row above it.
 */
export function OverviewHeader(props: OverviewHeaderProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  // The clock ticks on the hour so a tab left open across 23:00 / 05:00 keeps
  // the greeting (and the date) current instead of freezing on the old band.
  const now = useHourlyNow()
  const greeting = t(getGreetingKey(now), { name: props.displayName })
  const date = formatHeaderDate(now, locale)

  return (
    <header
      data-slot='overview-header'
      className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'
    >
      <div className='flex min-w-0 flex-col gap-1.5'>
        {/* v5 page-head order: kicker → serif greeting → date · service. The
         * kicker text stays muted (primary fails 4.5:1 on latte cards) while
         * the 18px rule keeps the rose accent as decoration. */}
        <p className='text-muted-foreground flex items-center gap-2 text-[9.5px] leading-none font-medium tracking-[0.3em] uppercase'>
          <span aria-hidden='true' className='bg-primary h-px w-[18px]' />
          {t('Overview')}
        </p>
        <h1 className='font-serif text-2xl leading-tight font-medium tracking-tight sm:text-3xl'>
          {greeting}
        </h1>
        <div className='text-muted-foreground flex flex-wrap items-center gap-2 text-xs'>
          <time dateTime={now.toISOString()}>{date}</time>
          <span aria-hidden='true'>·</span>
          <span className='inline-flex items-center gap-1.5' role='status'>
            <ServiceStatusDot state={props.serviceState} />
            {t(SERVICE_STATE_KEYS[props.serviceState])}
          </span>
        </div>
      </div>

      <div className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 sm:justify-end'>
        <OverviewSegmented
          value={props.range}
          options={OVERVIEW_RANGES.map((range) => ({
            value: range,
            label: OVERVIEW_RANGE_LABEL_KEYS[range],
          }))}
          onChange={props.onRangeChange}
          ariaLabel='Time range'
        />
      </div>
    </header>
  )
}
