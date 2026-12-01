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
import { AmbientBackground } from '@/components/ambient'
import { DeepSpaceScene } from '@/components/ambient/deep-space'
import { AnimatedOutlet } from '@/components/page-transition'
import { SkipToMain } from '@/components/skip-to-main'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { LayoutProvider } from '@/context/layout-provider'
import { useThemeCustomization } from '@/context/theme-customization-provider'
import { getCookie } from '@/lib/cookies'
import type { ConsoleBackground } from '@/lib/theme-customization'
import { useAuthStore } from '@/stores/auth-store'

import { AppHeader } from './app-header'
import { AppSidebar } from './app-sidebar'
import { ConsoleCanvas } from './console-canvas'

type AuthenticatedLayoutProps = {
  children?: React.ReactNode
}

/**
 * The three mutually exclusive console backdrops (PRD ac-9).
 *
 * Kept as a function of its own instead of a nested ternary: the third rendition
 * makes the inline expression unreadable, and the lint rule forbids stacking
 * conditionals anyway.
 */
function ConsoleBackdrop(props: { background: ConsoleBackground }) {
  if (props.background === 'nebula') {
    return (
      <>
        {/* Deep space is the atmosphere *and* the star field: the softened scene
            adds its own dense field on top of the ambient sky, so the console
            reads as one layered backdrop instead of two unrelated ones. */}
        <AmbientBackground variant='app' />
        <DeepSpaceScene intensity='soft' />
      </>
    )
  }
  if (props.background === 'ambient') {
    return <AmbientBackground variant='app' />
  }
  return <ConsoleCanvas />
}

/**
 * Application shell: one full-height sidebar plus one inset column.
 *
 * The background has three mutually exclusive renditions, chosen by the theme
 * sheet's "Console background" preference (PRD ac-9):
 * - `solid` (default) → `<ConsoleCanvas />`: one static CSS layer, no canvas, no
 *   rAF and no pointer glow, so an idle console costs nothing;
 * - `ambient` → the shared `<AmbientBackground variant='app' />`, mounted exactly
 *   once at the layout boundary, behind the sidebar and the inset;
 * - `nebula` → the same ambient sky plus `<DeepSpaceScene intensity='soft' />`:
 *   the softened black-hole scene (35 % of the particles, 40 % of the speed,
 *   60 % of the opacity, no pointer interaction) as a sibling of the sky, still
 *   at z-0 so the `relative z-10` column stays above it.
 *
 * 约束（星枢 0.0.3 / U03，0.0.6 / ac-9 扩档）：这里是控制台背景的**唯一**挂载点。
 * 纯色下不得挂 `AmbientBackground` 或 `DeepSpaceScene`（否则 30fps 循环与三张
 * canvas 仍在跑）；公开页与登录页由 `PublicLayout` / `AuthBrandPanel` 各自挂星空，
 * 不在本组件范围内。
 *
 * DOM order is the keyboard order: skip link → sidebar → inset (header →
 * content). Keep it that way when adding shell-level chrome.
 */
export function AuthenticatedLayout(props: AuthenticatedLayoutProps) {
  const defaultOpen = getCookie('sidebar_state') !== 'false'
  const signedIn = useAuthStore((s) => !!s.auth.user)
  const { customization } = useThemeCustomization()
  // Unmount pages on sign-out, otherwise their queries refetch and toast "Session expired!" / "invalid access token"
  if (!signedIn) return null

  return (
    <LayoutProvider>
      <ConsoleBackdrop background={customization.consoleBackground} />

      <SidebarProvider
        defaultOpen={defaultOpen}
        className='h-svh min-h-0 overflow-hidden'
      >
        <SkipToMain />
        <AppSidebar />
        <SidebarInset
          className={[
            '@container/content',
            // The inset is the viewport column; the header stays put while
            // the content area below it owns scrolling.
            // `md:overflow-visible` lets the header trigger hang over the rail
            // by half its width; the rounded panel below keeps its own clip.
            'relative z-10 h-svh min-h-0 overflow-hidden bg-transparent md:overflow-visible',
            // 星枢 0.0.4 (ac-8): `styles/ambient.css` fades the opaque
            // sidebar into this column with an 8px `--sidebar` gradient on
            // `[data-slot='sidebar-inset']::before`, so the seam has no hard
            // edge in either theme. The width sync is the upstream 200ms
            // `transition-[width]` on the sidebar rail: the column is flex-1,
            // so it follows the animating rail frame by frame.
            // Shared horizontal gutter for the header and page layouts.
            '[--app-gutter:1rem] md:[--app-gutter:1.75rem]',
          ].join(' ')}
        >
          <AppHeader />
          {/* 星枢 0.0.8: the content area is an inset card. The outer panel
              owns the rounding, hairline border, translucent face and clip; the
              inner `#content` owns scrolling, so the native scrollbar stays
              clipped by the rounded corners instead of poking through them.
              The inner column is still the one scrollport every page-level
              `sticky` resolves against. */}
          <div
            data-slot='app-content-panel'
            className={[
              'm-2 mt-2 min-h-0 flex-1 overflow-hidden',
              'rounded-[var(--card-radius)] border border-hairline/70',
              'bg-background/70 shadow-sm backdrop-blur-md',
            ].join(' ')}
          >
            <div
              id='content'
              tabIndex={-1}
              data-slot='app-content'
              className='h-full min-h-0 overflow-y-auto outline-none'
            >
              {/* `min-h-full` keeps page layouts (SectionPageLayout and its
                  fixed-content tables) filling the scrollport instead of
                  collapsing to their intrinsic height. */}
              <div className='flex min-h-full min-w-0 flex-col'>
                {props.children ?? <AnimatedOutlet />}
              </div>
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </LayoutProvider>
  )
}
