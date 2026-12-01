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
import { ArrowRight } from 'lucide-react'
import { useCallback, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useMediaQuery } from '@/hooks/use-media-query'

import { getLandingConfig, getPrimaryActionTarget } from '../lib/landing.config'

export interface HeroButtonsProps {
  isAuthenticated: boolean
}

const MAGNET_RATIO = 0.12
const MAGNET_LIMIT_X = 4
const MAGNET_LIMIT_Y = 3

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Magnetic hover for the call-to-action button.
 *
 * The button is pulled a few pixels towards the cursor and the sweep/glow focus
 * follows the pointer. `prefers-reduced-motion: reduce` and touch input skip it
 * entirely, so the button stays perfectly still for those visitors.
 */
function useMagneticPointerHandlers(reduceMotion: boolean) {
  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (reduceMotion || event.pointerType === 'touch') return
      const element = event.currentTarget
      const rect = element.getBoundingClientRect()
      const offsetX = clamp(
        (event.clientX - (rect.left + rect.width / 2)) * MAGNET_RATIO,
        -MAGNET_LIMIT_X,
        MAGNET_LIMIT_X
      )
      const offsetY = clamp(
        (event.clientY - (rect.top + rect.height / 2)) * MAGNET_RATIO,
        -MAGNET_LIMIT_Y,
        MAGNET_LIMIT_Y
      )
      element.style.setProperty('--pl-bx', `${offsetX.toFixed(2)}px`)
      element.style.setProperty('--pl-by', `${offsetY.toFixed(2)}px`)
      element.style.setProperty(
        '--pl-mxp',
        `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`
      )
      element.style.setProperty(
        '--pl-myp',
        `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`
      )
    },
    [reduceMotion]
  )

  const handlePointerLeave = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      event.currentTarget.style.setProperty('--pl-bx', '0px')
      event.currentTarget.style.setProperty('--pl-by', '0px')
    },
    []
  )

  return {
    onPointerMove: handlePointerMove,
    onPointerLeave: handlePointerLeave,
  }
}

/**
 * The single landing call to action: the console entry, whose target depends on
 * the session (signed in → console, anonymous → sign-in).
 *
 * 星枢 0.0.3 removed the second "View Pricing" button: the model square lives
 * inside the console now, so the landing carries exactly one destination.
 *
 * 星枢 0.0.8: the anonymous destination is sign-in, and the link carries the
 * console as `redirect` so signing in continues to where the button promised.
 */
export function HeroButtons(props: HeroButtonsProps) {
  const { t } = useTranslation()
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const magnetic = useMagneticPointerHandlers(reduceMotion)
  const config = getLandingConfig()
  const primaryTarget = getPrimaryActionTarget(props.isAuthenticated)

  // Sign-in validates `redirect`; the console does not (yet) declare a search
  // schema, so the two branches stay separate for type safety.
  const primaryLink = props.isAuthenticated ? (
    <Link to={primaryTarget} />
  ) : (
    <Link
      to='/sign-in'
      search={{ redirect: config.primaryAction.authenticatedTarget }}
    />
  )

  return (
    <div className='pl-actions pl-reveal' style={{ animationDelay: '300ms' }}>
      <Button
        className='pl-btn pl-btn-primary'
        render={primaryLink}
        {...magnetic}
      >
        {t(config.primaryAction.labelKey)}
        <ArrowRight aria-hidden='true' />
      </Button>
    </div>
  )
}
