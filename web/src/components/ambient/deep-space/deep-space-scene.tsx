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
 * Interactive deep-space scene: layered star field, accretion disk, event
 * horizon and a screen-space gravitational lens, painted with Canvas2D only
 * (no dependency, no WebGL, no SVG).
 *
 * Contract:
 * - **sibling of `AmbientBackground`, never inside it.** The shared ambient sky
 *   keeps its "one canvas pair per layout" budget, so the scene mounts next to it
 *   (`AuthenticatedLayout`, `PublicLayout`, `AuthLayout`) and the canvas counters
 *   in the existing suites gain exactly one entry.
 * - **decoration only** — `aria-hidden`, `pointer-events: none`, no focusable
 *   node inside, and it only ever *reads* the pointer.
 * - **`intensity`** picks the rendition: `full` for the public pages and the auth
 *   page, `soft` for the console "Deep space" background (35 % of the particles,
 *   40 % of the speed, 60 % of the opacity, no interaction).
 * - **`scoped`** fills the nearest positioned ancestor instead of the viewport and
 *   the loop measures that box. No shipped layout passes it since 0.0.7 — the
 *   auth page mounts one page-level scene (PRD ac-6) — so it survives for custom
 *   column-scoped scenes only.
 * - **device tier** (`data-deep-space-tier`): `compact` on a phone, `medium` on a
 *   tablet, `wide` from 1200px up. It selects the tier's horizon anchor/radius
 *   (they are interpolated across the breakpoints) and the phone particle budget.
 * - **`placement`** (`data-deep-space-placement`): `hero` composes the horizon
 *   against the page copy, `brand` moves it out from under the auth glass panel
 *   (above the single centred column, inside the 45 % brand column from 1024px).
 * - **graceful degradation**: without a 2d context the component renders nothing
 *   at all, so a browser (or test double) without canvas support never shows an
 *   empty rectangle and the DOM keeps the ambient pair only.
 */
import { useRef, useState } from 'react'

import type { DeepSpaceIntensity, DeepSpacePlacement } from './deep-space-field'
import { supportsDeepSpaceCanvas, useDeepSpace } from './use-deep-space'

import './deep-space.css'

export interface DeepSpaceSceneProps {
  /** `full` (default) for the hero/auth renditions, `soft` for the console. */
  intensity?: DeepSpaceIntensity
  /** Fill the nearest positioned ancestor instead of the viewport. */
  scoped?: boolean
  /** Which layout the scene dresses; defaults to `hero`. */
  placement?: DeepSpacePlacement
  /** Extra classes for the container (layout-level spacing/stacking hooks). */
  className?: string
}

/** Decorative Canvas2D backdrop; see the module comment for the contract. */
export function DeepSpaceScene(props: DeepSpaceSceneProps) {
  const intensity = props.intensity ?? 'full'
  const scoped = props.scoped === true
  const placement = props.placement ?? 'hero'
  // Probed once during the first render: a visitor without a 2d context gets no
  // canvas element and no engine, instead of an empty box with a running loop.
  const [supported] = useState(supportsDeepSpaceCanvas)
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const tier = useDeepSpace({
    intensity,
    scoped,
    placement,
    enabled: supported,
    containerRef,
    canvasRef,
  })

  if (!supported) return null

  const classes = ['pl-deep-space']
  if (scoped) classes.push('pl-deep-space--scoped')
  if (props.className) classes.push(props.className)

  return (
    <div
      ref={containerRef}
      className={classes.join(' ')}
      aria-hidden='true'
      data-deep-space=''
      data-deep-space-intensity={intensity}
      data-deep-space-scope={scoped ? 'container' : 'viewport'}
      data-deep-space-tier={tier}
      data-deep-space-placement={placement}
    >
      <canvas
        ref={canvasRef}
        className='pl-deep-space__canvas'
        data-deep-space-canvas=''
      />
    </div>
  )
}
