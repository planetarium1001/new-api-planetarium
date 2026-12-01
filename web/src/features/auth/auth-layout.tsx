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

import { AuthBrandPanel } from './components/auth-brand-panel'

type AuthLayoutProps = {
  children: React.ReactNode
}

/**
 * Split layout shared by sign-in, sign-up, password recovery, OTP and OAuth
 * callback screens (design §2).
 *
 * - **One page-level scene.** The shared ambient sky and the deep-space field
 *   are mounted once, on the shell's backdrop layer, and both are measured
 *   against the *viewport*: `AmbientBackground` gets no `containerRef` and
 *   `DeepSpaceScene` no `scoped`. They used to live inside the brand column,
 *   where `overflow-hidden` clipped them, so the form half had no background of
 *   its own and had to be separated by a 1px border — the structural split this
 *   revision removes. Because the scene is viewport-sized it also survives the
 *   `<lg` collapse, where the brand column is only ~56px tall and a column-scoped
 *   scene would drop its horizon entirely.
 * - `lg` and up: 45% brand column + form column; below `lg`: single column.
 * - The form sits on a translucent glass panel (`--auth-glass-*` tokens), so the
 *   scene reads through without taking contrast away from labels and inputs.
 *   The horizon is composed away from that panel (`placement='brand'`): from
 *   `lg` it lives inside the brand column, below it in the band above the
 *   centred column, so the panel's backdrop is only sky and nebula.
 *
 * Only the shell is owned here; fields, validation, error mapping and the OAuth
 * flows keep living in the page components that render inside `children`.
 */
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div
      data-slot='auth-shell'
      className='bg-background relative flex min-h-svh flex-col'
    >
      {/* Page-level backdrop. Decoration only: hidden from assistive tech,
          never focusable and pointer-events-none, so it cannot swallow a click
          meant for the form. Both children are fixed to the viewport, which is
          why this layer can stay an `absolute inset-0` marker in the shell. */}
      <div
        data-slot='auth-backdrop'
        aria-hidden='true'
        className='pointer-events-none absolute inset-0'
      >
        <AmbientBackground variant='app' />
        {/* Sibling of the sky — never a child — so the ambient pair keeps its
            own "one canvas pair" budget and the sky stays behind the field.
            `placement='brand'` composes the horizon for this page instead of the
            hero: from `lg` it sits inside the 45% brand column, below it rises
            into the free band above the centred form panel, so the glass never
            has the event horizon behind it. Still viewport-measured — no
            `scoped`, no `containerRef`. */}
        <DeepSpaceScene intensity='full' placement='brand' />
      </div>

      <div
        data-slot='auth-content'
        className='relative z-10 flex flex-1 flex-col lg:grid lg:grid-cols-[45%_minmax(0,1fr)]'
      >
        <AuthBrandPanel />
        <main
          data-slot='auth-form-region'
          className='flex flex-1 justify-center px-4 py-8 sm:p-8 lg:px-10'
        >
          <div
            data-slot='auth-glass-panel'
            className='my-auto w-full max-w-[480px] rounded-2xl border border-[var(--auth-glass-border)] bg-[var(--auth-glass-fill)] p-(--auth-glass-pad) shadow-[var(--auth-glass-shadow)] backdrop-blur-(--auth-glass-blur) sm:w-[480px] lg:p-(--auth-glass-pad-lg)'
          >
            <div data-slot='auth-form-column' className='w-full'>
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
