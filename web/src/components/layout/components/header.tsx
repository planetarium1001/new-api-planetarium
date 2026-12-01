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
import { SidebarTrigger } from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'

type HeaderProps = React.HTMLAttributes<HTMLElement>

/**
 * Sticky shell header.
 *
 * Lives inside `SidebarInset`; the content area below scrolls under it. The
 * trigger sits left of the breadcrumb and is the single collapse affordance
 * outside the sidebar: it collapses the desktop rail and opens the phone
 * drawer. The sidebar header deliberately renders no trigger (plus ⌘/Ctrl+B
 * and the rail stay available).
 *
 * 星枢 0.0.8: the 0.0.4 top light band was removed. Its `::before/::after`
 * beam ran forever and read as a stuck loading bar; the only top-edge
 * indicator is now the real route progress bar mounted by `routes/__root.tsx`
 * (`components/navigation-progress.tsx`). This header paints nothing extra —
 * no node, class or listener is added here. The shell column keeps the
 * upstream `transition-[width] duration-200 ease-linear` on the sidebar
 * (`components/ui/sidebar.tsx`), so the inset follows a collapse frame by
 * frame without a second transition (ac-8).
 */
export function Header({ className, children, ...props }: HeaderProps) {
  return (
    <header
      className={cn(
        'sticky top-0 z-30 flex h-[var(--app-header-height,3rem)] w-full shrink-0 items-center gap-1.5',
        // 星枢 0.0.8: one continuous top strip — the header paints the same
        // `--sidebar` face as the rail's brand row, and both share the
        // `border-border/60` bottom rule, so no colour step at the seam.
        // `sticky` is already a positioned element, so the trigger can anchor
        // to it — no `relative` here (tailwind-merge would drop `sticky`).
        'border-border/60 bg-sidebar border-b px-[var(--app-gutter,0.75rem)]',
        'sm:gap-2',
        className
      )}
      {...props}
    >
      <SidebarTrigger
        variant='ghost'
        // Desktop: the handle sits just right of the actual rail/content edge so
        // it never covers the brand row. Its `top` is a deterministic pixel
        // value — no `top-1/2` + `-translate-y-1/2`, because the button's
        // `active:translate-y-px` would replace that translate and make it jump
        // on press. `active:translate-y-0!` keeps the press perfectly still.
        className='text-muted-foreground hover:text-foreground size-8 shrink-0 active:translate-y-0! md:absolute md:top-[calc((var(--app-header-height)-2rem)/2)] md:left-1 md:z-40'
      />
      {/* Desktop reserves the handle's width so the breadcrumb never hugs it;
          mobile keeps the flow gap it always had. */}
      <div className='flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2 md:ps-3'>
        {children}
      </div>
    </header>
  )
}
