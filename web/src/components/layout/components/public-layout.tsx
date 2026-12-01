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
import { QueryClientContext } from '@tanstack/react-query'
import { useContext, useRef } from 'react'

import { AmbientBackground, type AmbientVariant } from '@/components/ambient'
import { AmbientCanvasProvider } from '@/components/ambient-canvas-context'
import { DeepSpaceScene } from '@/components/ambient/deep-space'

import { Footer } from './footer'
import { PublicHeader } from './public-header'

type PublicLayoutProps = {
  children: React.ReactNode
  showMainContainer?: boolean
  logo?: React.ReactNode
  siteName?: string
  /**
   * Mount the interactive deep-space scene above the shared sky (PRD ac-10).
   *
   * Only the home page's default hero branch asks for it: the scene is the
   * subject of the landing page, so the static logo aura steps aside there
   * (`[data-deep-space-host]` in `styles/ambient.css`) while the galaxy, fog and
   * vignette layers stay as atmosphere. Every other public page (pricing, about,
   * legal, rankings) keeps the plain starfield.
   */
  deepSpace?: boolean
  /**
   * Backdrop rendition (default `app`).
   *
   * - `app`: the backdrop mounts its own loop, like every other public page
   *   (pricing, custom home page content, loading states). Use this whenever the
   *   page has no hero that would drive the canvas pair.
   * - `landing`: the layout owns the canvas pair and publishes it through
   *   `AmbientCanvasProvider`; the landing hero drives the single loop on those
   *   canvases instead of mounting a second backdrop (PRD ac-1, design §A). Only
   *   the home page's default hero branch may use it — anywhere else the two
   *   canvases would never be painted.
   */
  ambientVariant?: AmbientVariant
}

/**
 * Layout-level site footer (PRD ac-10).
 *
 * Every public page has to expose the Corresponding Source, the license text and
 * the upstream attribution (AGPL-3.0 §13, upstream NOTICE §7(b)), so the shell
 * owns the footer instead of each page mounting it. `Footer` reads `/api/status`
 * and the system config through the shared query cache; shell-only tests mount
 * `PublicLayout` without a `QueryClientProvider`, so the footer is skipped when
 * no client is present instead of throwing. The app always installs one
 * (`main.tsx`), so production public pages always render it.
 */
function PublicFooter() {
  const queryClient = useContext(QueryClientContext)
  if (!queryClient) {
    return null
  }
  return <Footer />
}

/**
 * Public (unauthenticated) page shell with the shared ambient backdrop.
 *
 * Exactly one `<AmbientBackground>` is rendered per layout instance, and the
 * page content sits in a `relative z-10` column so the fixed sky and paper
 * layers always stay behind it (design §D). A page that also asks for
 * `deepSpace` gets the interactive scene as a *sibling* of the sky — never inside
 * it — so the ambient "one canvas pair per layout" budget stays intact and the
 * scene stacks above the sky but below the content column.
 *
 * The footer is appended to that content column for every rendition except
 * `landing`: the home page renders `Footer` itself inside its single-screen hero
 * column (it is the only landing page), and a second layout-level copy would
 * duplicate the row.
 */
export function PublicLayout(props: PublicLayoutProps) {
  const landing = props.ambientVariant === 'landing'
  const deepSpace = props.deepSpace === true
  // Landing pages share the layout-owned canvas pair with their content, so the
  // refs live here and the backdrop only renders the DOM shell for those pages.
  const dustCanvasRef = useRef<HTMLCanvasElement>(null)
  const inkCanvasRef = useRef<HTMLCanvasElement>(null)

  const content = (
    <div className='relative z-10 min-h-svh'>
      <PublicHeader logo={props.logo} siteName={props.siteName} />

      {props.showMainContainer !== false ? (
        <main className='container px-4 py-6 pt-20 md:px-4'>
          {props.children}
        </main>
      ) : (
        props.children
      )}

      {landing ? null : <PublicFooter />}
    </div>
  )

  return (
    <div
      className='bg-background text-foreground relative min-h-svh overflow-x-clip'
      data-deep-space-host={deepSpace ? 'true' : undefined}
    >
      {landing ? (
        <AmbientBackground
          variant='landing'
          dustCanvasRef={dustCanvasRef}
          inkCanvasRef={inkCanvasRef}
        />
      ) : (
        <AmbientBackground variant='app' />
      )}
      {deepSpace ? <DeepSpaceScene intensity='full' /> : null}

      {/* The provider stays mounted across renditions so a page switching from
          `app` to `landing` (home loading → hero) never remounts the header and
          page subtree. With the `app` rendition the refs stay detached, exactly
          like rendering the context without a provider. */}
      <AmbientCanvasProvider
        dustCanvasRef={dustCanvasRef}
        inkCanvasRef={inkCanvasRef}
      >
        {content}
      </AmbientCanvasProvider>
    </div>
  )
}
