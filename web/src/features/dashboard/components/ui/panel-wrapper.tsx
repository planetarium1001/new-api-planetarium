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
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useCardTilt } from '@/components/card-tilt'
import { IconBadge, type IconBadgeTone } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

interface PanelWrapperProps {
  title: ReactNode
  description?: ReactNode
  /** Card-head icon plate (32×32) per the shared card anatomy. */
  icon?: LucideIcon
  iconTone?: IconBadgeTone
  loading?: boolean
  empty?: boolean
  emptyMessage?: string
  height?: string
  className?: string
  contentClassName?: string
  headerActions?: ReactNode
  children?: ReactNode
}

function PanelHeader(props: {
  title: ReactNode
  description?: ReactNode
  icon?: LucideIcon
  iconTone?: IconBadgeTone
  actions?: ReactNode
}) {
  const Icon = props.icon
  const heading = (
    <div className='flex min-w-0 items-center gap-2.5'>
      {Icon != null && (
        <IconBadge tone={props.iconTone ?? 'primary'} size='md'>
          <Icon />
        </IconBadge>
      )}
      <div className='flex min-w-0 flex-col gap-1'>
        <div className='text-sm font-semibold'>{props.title}</div>
        {props.description != null && (
          <div className='text-muted-foreground text-xs'>
            {props.description}
          </div>
        )}
      </div>
    </div>
  )

  return (
    // Card head: one hairline divider, the per-flavor head rhythm
    // (`--panel-head-pad-y`) and the same `CardAction`-style slot the overview
    // panels use, so both shells read as one anatomy.
    <div className='border-hairline flex items-start justify-between gap-2 border-b px-[var(--card-pad-x,1rem)] py-[var(--panel-head-pad-y,0.75rem)] sm:px-[var(--card-pad-x-lg,1.25rem)]'>
      {heading}
      {props.actions != null && (
        <div
          data-slot='panel-actions'
          className='flex shrink-0 flex-wrap items-center gap-1.5'
        >
          {props.actions}
        </div>
      )}
    </div>
  )
}

/**
 * Secondary panel card used by the announcements/uptime/API-info/FAQ blocks.
 *
 * Opaque `surface-1` + `hairline` border per the card contract, and the shared
 * tilt registered explicitly on the card frame (its list rows stay still).
 */
export function PanelWrapper(props: PanelWrapperProps) {
  const { t } = useTranslation()
  const tiltRef = useCardTilt()
  const resolvedEmptyMessage = props.emptyMessage ?? t('No data available')
  const height = props.height ?? 'h-64'

  let content: ReactNode
  if (props.loading) {
    content = (
      <>
        <PanelHeader
          title={props.title}
          description={props.description}
          icon={props.icon}
          iconTone={props.iconTone}
        />
        <div
          className={cn(
            'p-[var(--panel-head-pad,1rem)] sm:p-[var(--card-pad-x-lg,1.25rem)]',
            props.contentClassName
          )}
        >
          <Skeleton className={`w-full ${height}`} />
        </div>
      </>
    )
  } else if (props.empty) {
    content = (
      <>
        <PanelHeader
          title={props.title}
          description={props.description}
          icon={props.icon}
          iconTone={props.iconTone}
        />
        <div
          className={cn(
            'text-muted-foreground flex items-center justify-center px-[var(--card-pad-x,1rem)] text-sm',
            height,
            props.contentClassName
          )}
        >
          {resolvedEmptyMessage}
        </div>
      </>
    )
  } else {
    content = (
      <>
        <PanelHeader
          title={props.title}
          description={props.description}
          icon={props.icon}
          iconTone={props.iconTone}
          actions={props.headerActions}
        />
        <div
          className={cn(
            'p-[var(--panel-head-pad,1rem)] sm:p-[var(--card-pad-x-lg,1.25rem)]',
            props.contentClassName
          )}
        >
          {props.children}
        </div>
      </>
    )
  }

  return (
    <section
      ref={tiltRef}
      data-slot='panel-wrapper'
      className={cn(
        'bg-surface-1 border-hairline flex min-w-0 flex-col overflow-hidden rounded-card border',
        props.className
      )}
    >
      {content}
    </section>
  )
}
