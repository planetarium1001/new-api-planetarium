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
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useAmbientCanvasRefs } from '@/components/ambient-canvas-context'
import { useMediaQuery } from '@/hooks/use-media-query'

import { useLandingMotion } from '../../hooks/use-landing-motion'
import { getLandingConfig } from '../../lib/landing.config'
import { HeroButtons } from '../hero-buttons'
import { HeroTitle } from '../hero-title'

export interface HeroProps {
  isAuthenticated: boolean
}

/**
 * Single-screen landing hero.
 *
 * Structure (design §6): kicker → serif slogan → description → single primary
 * call to action, over the five decorative background layers. The whole page
 * fits one viewport on desktop (`Home` sizes the column to `100dvh`); narrow
 * viewports scroll instead of clipping the call to action.
 *
 * The backdrop itself belongs to `PublicLayout` (`ambientVariant='landing'`):
 * the hero reads that layout-owned canvas pair from context and drives the
 * single landing loop on it, so the document keeps one sky and one engine
 * (PRD ac-1). Rendering the hero outside a landing layout is safe — the
 * detached refs keep it static instead of mounting a second backdrop.
 */
export function Hero(props: HeroProps) {
  const { t } = useTranslation()
  const config = getLandingConfig()
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const ambientCanvases = useAmbientCanvasRefs()
  const heroRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  useLandingMotion(
    {
      heroRef,
      titleRef,
      dustCanvasRef: ambientCanvases.dustCanvasRef,
      inkCanvasRef: ambientCanvases.inkCanvasRef,
    },
    !reduceMotion
  )

  return (
    <main id='main' className='relative z-10 flex flex-1 items-center'>
      <section aria-labelledby='landing-title' className='pl-hero'>
        <div ref={heroRef} className='pl-copy'>
          <p className='pl-kicker pl-reveal' style={{ animationDelay: '40ms' }}>
            <span className='pl-kicker-rule' aria-hidden='true' />
            <span
              className='pl-kicker-word theme-display-kicker'
              lang={config.copy.kickerLanguage}
            >
              {t(config.copy.kickerKey)}
            </span>
            <span className='pl-kicker-dot' aria-hidden='true' />
          </p>

          <HeroTitle
            id='landing-title'
            text={t(config.copy.titleKey)}
            titleRef={titleRef}
          />

          <div
            className='pl-desc pl-reveal'
            style={{ animationDelay: '200ms' }}
          >
            <p className='pl-lede'>{t(config.copy.descriptionKey)}</p>
          </div>

          <HeroButtons isAuthenticated={props.isAuthenticated} />
        </div>
      </section>
    </main>
  )
}
