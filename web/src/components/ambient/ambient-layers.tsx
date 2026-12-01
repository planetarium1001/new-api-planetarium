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
 * Decorative layers of the shared backdrop.
 *
 * The same DOM contract serves three renditions:
 * - `landing`: the hero layers (aura, galaxy, fog, ink, dust, vignette) plus the
 *   light-only paper grain. This is the original home backdrop, kept
 *   byte-compatible so the landing page does not regress.
 * - `app`: the same sky without the logo aura; it adds the pointer glow that
 *   lives under every card face (`--glow-a`).
 * - scoped: either rendition can fill a container instead of the viewport (the
 *   auth brand column), so the login page paints the same sky, stars and
 *   constellations with the same engine.
 *
 * The aura used to be a raster watermark of the old private logo; that asset left
 * the repository in 星枢 0.0.6 (PRD ac-11), so the layer is the same box painted
 * as a pink-purple gradient by `styles/ambient.css` instead. The `.pl-sky-aura`
 * selector is part of the DOM contract and stays.
 *
 * The constellations used to be decorative SVG here; they are painted by the
 * star-dust canvas now (`lib/sky-constellation-layer.ts`), so the pointer can
 * move them without writing DOM styles or triggering React renders.
 *
 * Every layer is `aria-hidden`: nothing here carries information.
 */
import type { RefObject } from 'react'

export type AmbientVariant = 'app' | 'landing'

/**
 * Legacy `data-landing-*` attributes.
 *
 * The landing rendition keeps them so existing markup contracts (tests, Q&A
 * selectors) stay valid while the component moves into the shared module.
 */
function legacyLandingAttribute(
  variant: AmbientVariant,
  name: string,
  value = ''
): Record<string, string> {
  return variant === 'landing' ? { [name]: value } : {}
}

export interface AmbientSkyProps {
  variant: AmbientVariant
  dustCanvasRef: RefObject<HTMLCanvasElement | null>
  inkCanvasRef: RefObject<HTMLCanvasElement | null>
  skyRef?: RefObject<HTMLDivElement | null>
  /** Fill the nearest positioned ancestor instead of the viewport. */
  scoped?: boolean
}

/** The layered sky itself: aura → galaxy → fog → ink → dust → vignette. */
export function AmbientSky(props: AmbientSkyProps) {
  const variant = props.variant
  return (
    <div
      ref={props.skyRef}
      className={props.scoped ? 'pl-sky pl-sky--scoped' : 'pl-sky'}
      aria-hidden='true'
      data-ambient-sky=''
      data-ambient-variant={variant}
      data-ambient-scope={props.scoped ? 'container' : 'viewport'}
      {...legacyLandingAttribute(variant, 'data-landing-sky')}
    >
      {variant === 'landing' ? <div className='pl-sky-aura' /> : null}
      <div className='pl-sky-galaxy' />
      <div className='pl-sky-fog' />
      <canvas
        ref={props.inkCanvasRef}
        className='pl-ink'
        data-ambient-ink=''
        {...legacyLandingAttribute(variant, 'data-landing-ink')}
      />
      <canvas
        ref={props.dustCanvasRef}
        className='pl-dust'
        data-ambient-dust=''
        {...legacyLandingAttribute(variant, 'data-landing-dust')}
      />
      <div className='pl-sky-vignette' />
      {variant === 'app' ? (
        <div className='pl-sky-glow' data-ambient-glow='' />
      ) : null}
    </div>
  )
}

/** Light-only paper grain; dark flavors never composite it (see ambient.css). */
export function AmbientPaper(props: {
  variant: AmbientVariant
  scoped?: boolean
}) {
  return (
    <div
      className={props.scoped ? 'pl-paper pl-paper--scoped' : 'pl-paper'}
      aria-hidden='true'
      data-ambient-paper=''
      {...legacyLandingAttribute(props.variant, 'data-landing-paper')}
    />
  )
}
