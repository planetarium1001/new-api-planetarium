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
import { useEffect, useRef, useState } from 'react'

import { useTheme } from '@/context/theme-provider'

import { getChartPalette } from './colors'

/**
 * Lazy-load VChart's `ThemeManager` and switch its theme to follow the
 * resolved app theme (light / dark). Returns flags consumers can use to
 * defer chart rendering until the theme is ready.
 */
let themeManagerPromise: Promise<
  (typeof import('@visactor/vchart'))['ThemeManager']
> | null = null

export function useChartTheme() {
  const { resolvedTheme } = useTheme()
  const [themeReady, setThemeReady] = useState(false)
  const themeRef = useRef<
    (typeof import('@visactor/vchart'))['ThemeManager'] | null
  >(null)

  useEffect(() => {
    let cancelled = false
    const updateTheme = async () => {
      setThemeReady(false)
      if (!themeManagerPromise) {
        themeManagerPromise = import('@visactor/vchart').then(
          (m) => m.ThemeManager
        )
      }
      const ThemeManager = await themeManagerPromise
      if (cancelled) return
      themeRef.current = ThemeManager
      ThemeManager.setCurrentTheme(resolvedTheme === 'dark' ? 'dark' : 'light')
      setThemeReady(true)
    }
    updateTheme()
    return () => {
      cancelled = true
    }
  }, [resolvedTheme])

  return { resolvedTheme, themeReady }
}

const THEME_ATTRIBUTES = ['class', 'data-theme-family', 'data-theme-flavor']

/**
 * Chart palette of the active flavor, re-resolved whenever the theme changes.
 *
 * Chart libraries cannot read the CSS tokens (`oklch()` / `color-mix()`), so the
 * palette is resolved to plain colour strings here and handed to the chart. The
 * observer mirrors `useThemeColor`: the light/dark class lives on `<html>` and
 * the flavor attributes are mirrored on `<body>` by the customization provider,
 * and both must re-trigger the resolution.
 *
 * @returns the eight `--chart-N` colours of the active flavor, in drawing order
 * (`--chart-1` = `--primary`, `--chart-2` = the flavor's alternate accent).
 */
export function useChartPalette(): string[] {
  const [palette, setPalette] = useState<string[]>(getChartPalette)

  useEffect(() => {
    const update = () => setPalette(getChartPalette())
    update()

    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: THEME_ATTRIBUTES,
    })
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: THEME_ATTRIBUTES,
    })
    return () => observer.disconnect()
  }, [])

  return palette
}
