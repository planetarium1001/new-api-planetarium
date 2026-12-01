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
import { Monitor, MoonStar, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  SEGMENTED_PILL_CLASS,
  SEGMENTED_TRACK_CLASS,
  segmentedActiveAttribute,
} from '@/components/ui/segmented-control'
import { useThemeCustomization } from '@/context/theme-customization-provider'
import { useTheme } from '@/context/theme-provider'
import {
  DEFAULT_THEME_FAMILY,
  DEFAULT_THEME_FLAVOR,
  getThemeFamily,
  getThemeFlavor,
  type ThemeMode,
} from '@/lib/theme-customization'
import { cn } from '@/lib/utils'

const MODE_OPTIONS: {
  value: ThemeMode
  label: 'System' | 'Light' | 'Dark'
  Icon: typeof Monitor
}[] = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: MoonStar },
]

/**
 * Compact appearance switcher.
 *
 * Kept in sync with the family/flavor model: it shows the active family and
 * flavor next to the mode radios and only drives the appearance mode (the
 * provider resolves the matching flavor of the current family). The full
 * selector lives in the theme sheet (`ThemeSettingsSheet`).
 *
 * The mode buttons form a labelled `radiogroup` whose active segment wears the
 * shared segmented capsule — the exact `surface-3` track + raised `surface-1`
 * pill every other segmented control uses, imported from
 * `@/components/ui/segmented-control` instead of copied. Only the visual
 * language is shared: these are radios (`aria-checked`), not tabs or toggles.
 */
export function ThemeQuickSwitcher() {
  const { t } = useTranslation()
  const { theme, setTheme } = useTheme()
  const { customization } = useThemeCustomization()
  const family =
    getThemeFamily(customization.family) ?? getThemeFamily(DEFAULT_THEME_FAMILY)
  const flavor =
    getThemeFlavor(customization.flavor) ?? getThemeFlavor(DEFAULT_THEME_FLAVOR)
  const currentLabel = [
    family ? t(family.labelKey) : '',
    flavor ? t(flavor.labelKey) : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className='px-2 pt-1.5 pb-1'>
      <div className='flex w-full items-center justify-between gap-3'>
        <div className='min-w-0'>
          <span
            id='theme-switcher-label'
            className='text-muted-foreground block text-sm select-none'
          >
            {t('Theme')}
          </span>
          <span className='text-muted-foreground/80 block truncate text-xs select-none'>
            {currentLabel}
          </span>
        </div>
        <div
          role='radiogroup'
          aria-labelledby='theme-switcher-label'
          className={cn(SEGMENTED_TRACK_CLASS, 'w-auto gap-1')}
        >
          {MODE_OPTIONS.map((option) => {
            const active = theme === option.value
            return (
              <Button
                key={option.value}
                variant='ghost'
                role='radio'
                aria-label={t(option.label)}
                aria-checked={active}
                data-segmented-active={segmentedActiveAttribute(active)}
                onClick={() => setTheme(option.value)}
                className={cn(
                  SEGMENTED_PILL_CLASS,
                  'h-full w-7 justify-center px-0'
                )}
              >
                <option.Icon
                  aria-hidden='true'
                  className='size-[0.9rem]'
                  strokeWidth={1.75}
                />
              </Button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
