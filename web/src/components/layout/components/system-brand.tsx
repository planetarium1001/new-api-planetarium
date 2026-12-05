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
import { useTranslation } from 'react-i18next'

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'
import { shortReleaseVersion } from '@/lib/release-version'
import { cn } from '@/lib/utils'

type SystemBrandProps = {
  defaultName?: string
  /**
   * Visual layout:
   * - 'sidebar': stacked card style (used inside the sidebar header).
   * - 'inline': compact horizontal pill (used inside the top app bar).
   */
  variant?: 'sidebar' | 'inline'
  className?: string
}

/**
 * System brand component
 * Displays the current system logo + name only.
 * - inline: compact pill in the top app bar; clicking navigates to home (/)
 * - sidebar: stacked card in the sidebar header (display only)
 *
 * 星枢 0.1.0-rc.7: the sidebar card carries the running version as its second
 * line, under the logo and site name — the one place in the console where the
 * release identity is visible (the top bar has no version element). The line is
 * a link to `/about` showing only the short form (`0.1.0-rc.7`), with the full
 * `/api/status` string on `title`/`aria-label`; an empty or unknown version
 * renders no line at all, never an "Unknown version" placeholder.
 */
export function SystemBrand(props: SystemBrandProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const { logo } = useSystemConfig()

  const variant = props.variant ?? 'sidebar'
  const name = status?.system_name || props.defaultName || 'New API'
  const rawVersion =
    typeof status?.version === 'string' ? status.version.trim() : ''
  const shortVersion = shortReleaseVersion(rawVersion)

  if (variant === 'inline') {
    return (
      <Link
        to='/'
        aria-label={t('Go to home')}
        className={cn(
          'text-foreground inline-flex h-7 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-sm font-medium transition-colors outline-none select-none',
          'hover:bg-accent focus-visible:ring-sidebar-ring focus-visible:ring-2',
          props.className
        )}
      >
        <div className='flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-md'>
          <img
            src={logo}
            alt={t('Logo')}
            className='size-full rounded-md object-cover'
          />
        </div>
        <span className='max-w-[12rem] truncate'>{name}</span>
      </Link>
    )
  }

  return (
    <SidebarMenu className={props.className}>
      <SidebarMenuItem>
        <SidebarMenuButton
          size='lg'
          // Brand row is display-only: no hover/active fill. `p-1.5` + `gap-1.5`
          // (instead of the size token's `p-2`/`gap-2`) keep as much of the
          // 180px rail as possible for the name; `h-auto` lets the two-line
          // stack define the height instead of the fixed `h-12`.
          className='hover:text-sidebar-foreground active:text-sidebar-foreground h-auto cursor-default items-center gap-1.5 p-1.5 group-data-[collapsible=icon]:mx-auto hover:bg-transparent active:bg-transparent'
          render={<div />}
        >
          {/* 24px mark: small enough to leave ~122px for the name at 13px. */}
          <div className='flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md'>
            <img
              src={logo}
              alt={t('Logo')}
              // `object-contain` keeps the whole mark visible; `object-cover`
              // cropped wide/non-square logos.
              className='size-full rounded-md object-contain'
            />
          </div>
          <div className='flex min-w-0 flex-1 flex-col gap-0.5 text-start group-data-[collapsible=icon]:hidden'>
            {/* Full name, one line, no truncation: the sidebar header no longer
                shares its width with the collapse trigger, so the site name
                must not fall back to an ellipsis (or wrap mid-word, which used
                to leave an orphan `·`). `title` stays for extra-long names. */}
            <span
              className='text-[13px] leading-tight font-semibold whitespace-nowrap'
              title={name}
            >
              {name}
            </span>
            {/* Running version, second line: a lightweight link, not a badge or
                a button. `w-fit` keeps the hover target on the text instead of
                spanning the empty half of the rail; the short form is what
                people read, while the full `/api/status` string stays on
                `title`/`aria-label` (the About page prints it as machine text
                next to the Corresponding Source entry). No short form means no
                line at all — never an empty row or a placeholder. */}
            {shortVersion ? (
              <Link
                to='/about'
                title={rawVersion}
                aria-label={rawVersion}
                className='text-muted-foreground hover:text-sidebar-foreground focus-visible:ring-sidebar-ring w-fit max-w-full truncate rounded-sm font-mono text-[10px] leading-tight tabular-nums transition-colors outline-none focus-visible:ring-2'
              >
                {shortVersion}
              </Link>
            ) : null}
          </div>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
