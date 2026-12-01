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
/**
 * The card shell shared by every overview panel.
 *
 * Surface rules from `design.md` §B/§C are enforced here once: an opaque
 * `surface-1` face, a single `hairline` border, no translucent layer and no
 * backdrop blur. The tilt is registered explicitly with the shared field (rows
 * and list items never register), and loading/empty/error states reuse the
 * project state components so each panel degrades on its own.
 */
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { useCardTilt } from '@/components/card-tilt'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { IconBadge, type IconBadgeTone } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export interface OverviewPanelProps {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  /** Card-head icon plate (32×32) shared by every overview panel. */
  icon?: LucideIcon
  iconTone?: IconBadgeTone
  children: ReactNode
  className?: string
  contentClassName?: string
}

export function OverviewPanel(props: OverviewPanelProps) {
  const tiltRef = useCardTilt()
  const Icon = props.icon

  return (
    <section
      ref={tiltRef}
      data-slot='overview-panel'
      className={cn(
        'bg-surface-1 border-hairline flex min-w-0 flex-col overflow-hidden rounded-card border',
        props.className
      )}
    >
      <header
        data-slot='panel-header'
        className='flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-[var(--card-pad-x,1rem)] pt-[var(--panel-head-pad,1rem)] sm:px-[var(--card-pad-x-lg,1.25rem)]'
      >
        <div className='flex min-w-0 items-center gap-2.5'>
          {Icon != null && (
            <IconBadge tone={props.iconTone ?? 'chart-1'} size='md'>
              <Icon />
            </IconBadge>
          )}
          <div className='flex min-w-0 flex-col gap-0.5'>
            <h3 className='text-sm font-semibold tracking-tight'>
              {props.title}
            </h3>
            {props.description != null && (
              <p className='text-muted-foreground text-xs'>
                {props.description}
              </p>
            )}
          </div>
        </div>
        {/* Card action slot: the panel's control belongs in its header, not
            floating above the card (reference console `CardAction`, design §3). */}
        {props.actions != null && (
          <div
            data-slot='panel-actions'
            className='flex shrink-0 flex-wrap items-center gap-1.5'
          >
            {props.actions}
          </div>
        )}
      </header>
      {props.children != null && (
        <div
          data-slot='panel-body'
          className={cn(
            'min-w-0 flex-1 px-[var(--card-pad-x,1rem)] pt-3 pb-[var(--panel-pad-b,1rem)] sm:px-[var(--card-pad-x-lg,1.25rem)]',
            props.contentClassName
          )}
        >
          {props.children}
        </div>
      )}
    </section>
  )
}

export function OverviewPanelSkeleton(props: {
  rows?: number
  className?: string
}) {
  const rows = props.rows ?? 3
  return (
    <div
      className={cn('flex flex-col gap-2', props.className)}
      aria-hidden='true'
    >
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton
          key={index}
          className={index === 0 ? 'h-7 w-2/3' : 'h-4 w-full'}
        />
      ))}
    </div>
  )
}

export function OverviewPanelEmpty(props: {
  title?: string
  description?: string
  action?: ReactNode
}) {
  return (
    <EmptyState
      className='min-h-[168px] border-0'
      title={props.title}
      description={props.description}
      action={props.action}
    />
  )
}

export function OverviewPanelError(props: { onRetry?: () => void }) {
  return (
    <ErrorState className='min-h-[168px] border-0' onRetry={props.onRetry} />
  )
}
