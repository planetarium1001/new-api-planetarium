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
 * Shared ambient backdrop.
 *
 * Contract:
 * - **single instance** — rendered exactly once per layout (`AuthenticatedLayout`,
 *   `PublicLayout`) so the document owns one canvas pair and one animation loop,
 *   and route changes inside a layout never rebuild the canvases (PRD ac-1). The
 *   landing rendition uses `variant='landing'`, which restores the original hero
 *   layers; the in-app rendition drops the logo aura and adds the pointer glow
 *   that lives under the card faces. The auth page renders a third, *scoped*
 *   instance inside its brand column: same engine, same layers, same budget,
 *   measured against the column instead of the window.
 * - **external refs** — when `dustCanvasRef`/`inkCanvasRef` are supplied this
 *   component is a *shell*: it renders the same DOM into the caller's canvases
 *   but starts no loop and registers no mount, so the owner of those refs (the
 *   public layout hands them to the landing hero through
 *   `AmbientCanvasProvider`) stays the single driver. Without the refs the
 *   component drives the loop itself and publishes its frames on
 *   `ambientFrameBus` for page-level motion.
 * - **scoped container** — `containerRef` points at the element whose box the
 *   sky fills (the auth brand panel). The engine measures that element, maps
 *   pointer samples into it and re-measures on box resize, so a column-scoped
 *   sky needs no second renderer.
 */
import { useEffect, useRef } from 'react'

import { ambientFrameBus } from './ambient-context'
import { AmbientPaper, AmbientSky, type AmbientVariant } from './ambient-layers'
import { APP_CADENCE_FPS } from './lib/ambient-motion'
import { registerAmbientMount } from './lib/ambient-mount-registry'
import { useAmbientMotion } from './use-ambient-motion'

export type { AmbientVariant }

export interface AmbientBackgroundProps {
  /** `app` (default) is the in-shell backdrop; `landing` restores the hero sky. */
  variant?: AmbientVariant
  /** Particle density multiplier; phones are halved by the hook. */
  density?: number
  /** Frame rate of the loop; app runs at 30fps. */
  cadenceFps?: number
  /** External canvas refs: when set, their owner drives the loop (shell mode). */
  dustCanvasRef?: React.RefObject<HTMLCanvasElement | null>
  inkCanvasRef?: React.RefObject<HTMLCanvasElement | null>
  /**
   * Element the sky fills. Set it for a scoped backdrop (the auth brand
   * column); omit it for the fixed, viewport-sized shell backdrop.
   */
  containerRef?: React.RefObject<HTMLElement | null>
}

export function AmbientBackground(props: AmbientBackgroundProps) {
  const variant = props.variant ?? 'app'
  const scoped = Boolean(props.containerRef)
  const internalSkyRef = useRef<HTMLDivElement>(null)
  const internalDustRef = useRef<HTMLCanvasElement>(null)
  const internalInkRef = useRef<HTMLCanvasElement>(null)

  const externalDustRef = props.dustCanvasRef
  const externalInkRef = props.inkCanvasRef
  const drivenExternally = Boolean(externalDustRef || externalInkRef)
  const dustCanvasRef = externalDustRef ?? internalDustRef
  const inkCanvasRef = externalInkRef ?? internalInkRef

  useAmbientMotion(
    {
      dustCanvasRef,
      inkCanvasRef,
      glowRef: internalSkyRef,
      viewportRef: props.containerRef,
    },
    {
      enabled: !drivenExternally,
      cadenceFps: props.cadenceFps ?? APP_CADENCE_FPS,
      density: props.density,
      onFrame: drivenExternally ? null : ambientFrameBus.emit,
    }
  )

  useEffect(() => {
    if (drivenExternally) return
    return registerAmbientMount()
  }, [drivenExternally])

  return (
    <>
      <AmbientSky
        variant={variant}
        scoped={scoped}
        skyRef={internalSkyRef}
        dustCanvasRef={dustCanvasRef}
        inkCanvasRef={inkCanvasRef}
      />
      <AmbientPaper variant={variant} scoped={scoped} />
    </>
  )
}
