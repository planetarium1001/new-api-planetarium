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
import { useNavigate } from '@tanstack/react-router'
import { LogOut, Settings, ShieldCheck, User, Wallet } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { SignOutDialog } from '@/components/sign-out-dialog'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useSidebar } from '@/components/ui/sidebar'
import useDialogState from '@/hooks/use-dialog'
import { useIsSidebarModuleVisible } from '@/hooks/use-sidebar-config'
import { useUserDisplay } from '@/hooks/use-user-display'
import { getUserAvatarFallback, getUserAvatarStyle } from '@/lib/avatar'
import { formatQuota } from '@/lib/format'
import { ROLE } from '@/lib/roles'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

/**
 * Sidebar footer account card — the console's single identity entry point.
 *
 * 星枢 0.0.7 (PRD ac-4): the header's avatar dropdown was deleted, so this card
 * became interactive instead of decorative. It is a `DropdownMenu` whose
 * trigger is the whole card when the rail is expanded and the avatar alone when
 * it is collapsed (desktop icon rail). The menu carries the same destinations
 * as the retired `ProfileDropdown` — Profile, Security & Access, Wallet, System
 * Settings (super admins only) and the destructive Sign out that opens
 * `SignOutDialog`. The phone drawer renders the sidebar at full width, so the
 * same trigger works there (`expanded` is forced true on mobile).
 *
 * Layout (unchanged from the display-only version): avatar initial + display
 * name + role on the first two lines, then balance and used/total across the
 * full card width — a 180px sidebar leaves ~110px next to the avatar, too little
 * for the financial line. Collapsed keeps only the avatar, centered, with the
 * display name as a native tooltip. All values come from `useAuthStore`;
 * nothing about the account is hard-coded.
 *
 * The pieces other surfaces depend on are contract: `data-slot='sidebar-account'`
 * and `data-collapsed` on the trigger, and the display name being visible
 * whenever the card is expanded.
 */
export function SidebarAccountCard() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { state, isMobile } = useSidebar()
  const user = useAuthStore((store) => store.auth.user)
  const { displayName, roleLabel } = useUserDisplay(user)
  const [signOutOpen, setSignOutOpen] = useDialogState()
  const isSuperAdmin = user?.role === ROLE.SUPER_ADMIN
  const isWalletVisible = useIsSidebarModuleVisible('/wallet')
  const isSecurityVisible = useIsSidebarModuleVisible('/security')

  const expanded = state === 'expanded' || isMobile
  const avatarSeed = user?.username || user?.display_name || displayName
  const avatarStyle = useMemo(
    () => getUserAvatarStyle(avatarSeed),
    [avatarSeed]
  )

  if (!user) return null

  const balance = user.quota ?? 0
  const used = user.used_quota ?? 0
  const total = balance + used

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={
            <button
              type='button'
              data-slot='sidebar-account'
              data-collapsed={expanded ? 'false' : 'true'}
              title={expanded ? undefined : displayName}
              // The avatar glyph and the account block are not a name for the
              // control; announce the purpose instead (same contract as the
              // retired header trigger).
              aria-label={t('Account menu')}
              className={cn(
                'hover:bg-sidebar-accent/70 focus-visible:ring-ring/50 data-popup-open:bg-sidebar-accent/70 flex min-w-0 flex-col gap-1.5 text-start transition-colors focus-visible:ring-2 focus-visible:outline-none',
                expanded
                  ? 'w-full rounded-lg px-1 py-1'
                  : // Collapsed: a 40x40 circular hotspot centred on the same
                    // axis as the avatar and the nav icons, so the hover/open
                    // background no longer spills into a rounded square.
                    'mx-auto size-10 items-center justify-center rounded-full p-0'
              )}
            />
          }
        >
          <span
            className={cn(
              'flex w-full min-w-0 items-center gap-2',
              // Collapsed: centre the avatar row inside the circular hotspot so
              // its glyph shares the nav icons' x axis.
              !expanded && 'justify-center'
            )}
          >
            <Avatar className='size-8 shrink-0'>
              <AvatarFallback
                aria-hidden='true'
                className='text-[11px] font-semibold text-white'
                style={avatarStyle}
              >
                {getUserAvatarFallback(avatarSeed)}
              </AvatarFallback>
            </Avatar>

            {expanded ? (
              <span className='grid min-w-0 flex-1 gap-0.5'>
                <span className='text-sidebar-foreground block truncate text-sm font-medium'>
                  {displayName}
                </span>
                <span className='text-muted-foreground block truncate text-[11px]'>
                  {roleLabel}
                </span>
              </span>
            ) : null}
          </span>

          {expanded ? (
            <span className='text-muted-foreground grid w-full min-w-0 gap-0.5 text-[11px] tabular-nums'>
              <span className='block truncate'>
                {t('Balance')}{' '}
                <span className='text-sidebar-foreground'>
                  {formatQuota(balance)}
                </span>
              </span>
              <span className='block truncate'>
                {t('Used')} {formatQuota(used)} / {t('Total')}{' '}
                {formatQuota(total)}
              </span>
            </span>
          ) : null}
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align='start'
          side='top'
          sideOffset={8}
          className='w-56'
        >
          <div className='flex items-center gap-2 px-1.5 py-1.5'>
            <Avatar className='size-8'>
              <AvatarFallback
                aria-hidden='true'
                className='text-xs font-semibold text-white'
                style={avatarStyle}
              >
                {getUserAvatarFallback(avatarSeed)}
              </AvatarFallback>
            </Avatar>
            <div className='flex flex-1 flex-col gap-0.5 overflow-hidden'>
              <p className='text-foreground truncate text-sm font-medium'>
                {displayName}
              </p>
              <div className='flex items-center gap-1.5'>
                <span className='text-muted-foreground text-xs'>
                  {roleLabel}
                </span>
                {user.group ? (
                  <>
                    <span className='text-muted-foreground text-xs'>·</span>
                    <span className='text-muted-foreground truncate text-xs'>
                      {String(user.group)}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <DropdownMenuSeparator />

          <DropdownMenuItem onClick={() => navigate({ to: '/profile' })}>
            <User className='size-4' />
            {t('Profile')}
          </DropdownMenuItem>

          {isSecurityVisible && (
            <DropdownMenuItem onClick={() => navigate({ to: '/security' })}>
              <ShieldCheck className='size-4' />
              {t('Security & Access')}
            </DropdownMenuItem>
          )}

          {isWalletVisible && (
            <DropdownMenuItem onClick={() => navigate({ to: '/wallet' })}>
              <Wallet className='size-4' />
              {t('Wallet')}
            </DropdownMenuItem>
          )}

          {isSuperAdmin && (
            <DropdownMenuItem
              onClick={() =>
                navigate({
                  to: '/system-settings/site/$section',
                  params: { section: 'system-info' },
                })
              }
            >
              <Settings className='size-4' />
              {t('System Settings')}
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />

          <DropdownMenuItem
            variant='destructive'
            onClick={() => setSignOutOpen(true)}
          >
            <LogOut className='size-4' />
            {t('Sign out')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SignOutDialog open={!!signOutOpen} onOpenChange={setSignOutOpen} />
    </>
  )
}
