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
import { useEffect, useState, type ReactNode } from 'react'

import { ThemeSwitch } from '@/components/theme-switch'
import { Skeleton } from '@/components/ui/skeleton'
import { useSystemConfig } from '@/hooks/use-system-config'
import { cn } from '@/lib/utils'

import { HeaderLogo } from './header-logo'

/** Scroll offset (px) after which the bar collapses into its compact capsule. */
const SCROLLED_GLASS_OFFSET = 20

/**
 * Props of the public top bar.
 *
 * The bar is a closed whitelist (星枢 0.0.7, PRD ac-1): branding plus the theme
 * entry, nothing else. There is deliberately no prop to bring navigation,
 * notifications or an account trigger back. The old top-bar destinations, the
 * signed-in account dropdown and the sign-in button were deleted rather than
 * hidden, so a stale backend option cannot resurrect them (PRD risk 2). An
 * arbitrary "extra actions" slot would reopen exactly that hole, so callers can
 * only override the four branding/geometry inputs below.
 */
export interface PublicHeaderProps {
  /** Replaces the configured branding logo inside the brand ring. */
  logo?: ReactNode
  /** Replaces the configured site name in the shared wordmark. */
  siteName?: string
  /** Destination of the brand link. @default '/' */
  homeUrl?: string
  /** Extra classes for the fixed `<header>` element. */
  className?: string
}

/**
 * Public-page top bar: brand + theme switch.
 *
 * 星枢 0.0.7 (PRD ac-1) collapsed this bar to the two things a signed-out
 * visitor still needs. Removed in the same change: the sign-in button, the
 * signed-in account dropdown, the notification bell, the desktop destinations,
 * the mobile hamburger with its full-screen panel (focus trap, Esc/Tab
 * contract, scroll lock) and the second-confirmation sign-in prompt with its
 * countdown. The console owns navigation and identity now — the sidebar
 * exposes both, and the identity entry lives in the sidebar footer card.
 *
 * The bar itself is not a navigation landmark and renders no `<nav>`: the shell
 * sidebar is the single navigation landmark, so nothing here competes with it.
 *
 * The admin update chip also left this bar: a visitor reading the marketing page
 * has no use for a build string and an "update available" button, and ac-1 asks
 * for exactly two things. Administrators still get the chip in Settings →
 * Maintenance, which is where that action belongs.
 */
export function PublicHeader(props: PublicHeaderProps) {
  const {
    systemName,
    logo: systemLogo,
    loading,
    logoLoaded,
  } = useSystemConfig()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > SCROLLED_GLASS_OFFSET)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const displaySiteName = props.siteName || systemName
  const homeUrl = props.homeUrl ?? '/'

  let logoContent: ReactNode = (
    <HeaderLogo
      src={systemLogo}
      loading={loading}
      logoLoaded={logoLoaded}
      alt=''
      className='size-full rounded-full object-cover'
    />
  )
  if (props.logo) logoContent = props.logo
  if (loading) logoContent = <Skeleton className='size-full rounded-full' />

  return (
    <header
      data-slot='public-header'
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-50',
        props.className
      )}
    >
      <div
        className={cn(
          'pointer-events-auto mx-auto transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
          scrolled ? 'max-w-[52rem] px-3 pt-3' : 'max-w-7xl px-4 pt-0 md:px-6'
        )}
      >
        {/*
          Not a navigation landmark on purpose: the bar carries branding and the
          theme entry only. Its two children keep the row stable after the
          navigation was removed — the brand is the flexible, truncating column
          (`min-w-0 flex-1`) and the action group refuses to shrink, so the
          compact scrolled capsule cannot collapse either of them.
        */}
        <div
          className={cn(
            'flex items-center justify-between gap-2 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
            scrolled
              ? 'bg-background/60 ring-border/50 h-12 rounded-2xl pr-1.5 pl-4 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.08),0_0_0_0.5px_rgba(0,0,0,0.02)] ring-[0.5px] backdrop-blur-2xl dark:shadow-[0_2px_16px_-6px_rgba(0,0,0,0.4)]'
              : 'h-16 px-2'
          )}
        >
          {/* Brand: real logo + shared sans 星枢 wordmark (footer typing) */}
          <div
            data-slot='public-header-brand'
            className='@container/system-brand flex min-w-0 flex-1 items-center gap-1 lg:min-w-36'
          >
            <Link
              to={homeUrl}
              className='group flex min-w-0 items-center gap-2.5'
            >
              <div className='ring-primary/30 flex size-7 shrink-0 items-center justify-center rounded-full ring-1 transition-all duration-300 group-hover:scale-105 group-hover:ring-2'>
                {logoContent}
              </div>
              <span
                className='theme-wordmark max-w-48 truncate pt-[0.08em] text-[1.0625rem] leading-none font-semibold'
                title={displaySiteName}
              >
                {loading ? <Skeleton className='h-4 w-16' /> : displaySiteName}
              </span>
            </Link>
          </div>

          {/* The one remaining action: the theme entry (PRD ac-1). */}
          <div
            data-slot='public-header-actions'
            className='flex shrink-0 items-center'
          >
            <ThemeSwitch />
          </div>
        </div>
      </div>
    </header>
  )
}
