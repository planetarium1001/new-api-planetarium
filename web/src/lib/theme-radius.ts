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
import { useEffect, useState } from 'react'

export function resolveThemeRadiusPx(
  cssVariable = '--radius-md'
): number | undefined {
  if (typeof document === 'undefined') return undefined

  const probe = document.createElement('div')
  probe.style.borderRadius = `var(${cssVariable})`
  probe.style.pointerEvents = 'none'
  probe.style.position = 'absolute'
  probe.style.visibility = 'hidden'

  document.documentElement.appendChild(probe)
  const resolvedRadius = getComputedStyle(probe).borderTopLeftRadius
  probe.remove()

  const parsedRadius = Number.parseFloat(resolvedRadius)
  return Number.isFinite(parsedRadius) ? parsedRadius : undefined
}

/** Bar radius the charts paint before `--radius-md` can be measured. */
const CHART_BAR_CORNER_RADIUS_FALLBACK_PX = 6
const CHART_BAR_CORNER_RADIUS_MIN_PX = 3
const CHART_BAR_CORNER_RADIUS_MAX_PX = 8

/** Sector radius the charts paint before `--radius-md` can be measured. */
const CHART_PIE_CORNER_RADIUS_FALLBACK_PX = 6
const CHART_PIE_CORNER_RADIUS_MIN_PX = 2
const CHART_PIE_CORNER_RADIUS_MAX_PX = 6

function clampRadius(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Corner radius of a chart bar segment, in px.
 *
 * The chart bars are far shorter than a card, so they take half of the resolved
 * `--radius-md` instead of the token itself: the token is ~12.8px in the
 * default theme, which turned every bar segment into a capsule. The 3–8px clamp
 * keeps the radius visible at the small end and the bars from looking like
 * pills at the large end.
 *
 * A missing or non-finite value is the state before `useThemeRadiusPx` has
 * measured the token (first paint, jsdom). It returns the fallback the default
 * theme maps to, so the first frame is already rounded and the bars do not jump
 * from square to rounded once the effect resolves.
 */
export function chartBarCornerRadiusPx(resolvedRadiusPx?: number): number {
  if (resolvedRadiusPx == null || !Number.isFinite(resolvedRadiusPx)) {
    return CHART_BAR_CORNER_RADIUS_FALLBACK_PX
  }
  return clampRadius(
    Math.round(resolvedRadiusPx * 0.5),
    CHART_BAR_CORNER_RADIUS_MIN_PX,
    CHART_BAR_CORNER_RADIUS_MAX_PX
  )
}

/**
 * Corner radius of a pie / donut sector, in px.
 *
 * The arc mark takes a scalar radius only, and the dashboard pies keep
 * `padAngle: 0.6`, so the value is clamped to 6px: a larger corner makes
 * neighbouring sectors bite into each other instead of leaving their gap.
 * A missing or non-finite value falls back to the same 6px the default theme
 * maps to, which keeps the first frame from jumping.
 */
export function chartPieCornerRadiusPx(resolvedRadiusPx?: number): number {
  if (resolvedRadiusPx == null || !Number.isFinite(resolvedRadiusPx)) {
    return CHART_PIE_CORNER_RADIUS_FALLBACK_PX
  }
  return clampRadius(
    Math.round(resolvedRadiusPx * 0.5),
    CHART_PIE_CORNER_RADIUS_MIN_PX,
    CHART_PIE_CORNER_RADIUS_MAX_PX
  )
}

export function useThemeRadiusPx(
  cssVariable = '--radius-md',
  refreshKey?: string
): number | undefined {
  const [radius, setRadius] = useState<number | undefined>()

  useEffect(() => {
    setRadius(resolveThemeRadiusPx(cssVariable))
  }, [cssVariable, refreshKey])

  return radius
}
