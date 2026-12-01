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
import { Radio as RadioPrimitive } from '@base-ui/react/radio'
import { RadioGroup as Radio } from '@base-ui/react/radio-group'
import { CircleCheck } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'

import {
  getThemeFamilyFlavors,
  type ThemeFamily,
  type ThemeFlavor,
} from '@/lib/theme-customization'
import { cn } from '@/lib/utils'

/**
 * Chrome shared by every selectable card of the theme sheet (mode, family,
 * palette, font, radius, density, content width, direction, sidebar).
 *
 * The Planetarium surface stack (design §C) replaces the upstream ring + large
 * shadow treatment: a card is an opaque `surface-1` plate separated by a 1px
 * `hairline`, steps to `surface-2` with a `hairline-strong` border on hover, and
 * uses the rose `card-wash` face plus a primary border when selected. Nothing
 * glows — a card never paints a light halo behind its own content (§12.1).
 */
const themeOptionClassName = cn(
  'group relative flex min-w-0 flex-col gap-1.5 rounded-lg border p-1.5 outline-none',
  'bg-surface-1 border-hairline transition-colors',
  'hover:bg-surface-2 hover:border-hairline-strong',
  'data-checked:bg-card-wash data-checked:border-primary/60',
  'focus-visible:ring-ring focus-visible:ring-2'
)

/** Inset plate that previews an option (swatches, glyph, mini page, …). */
const themeOptionPreviewClassName = cn(
  'border-hairline bg-surface-2 flex items-center justify-center overflow-hidden rounded-md border'
)

/** Label row of an option card. */
const themeOptionLabelClassName = cn(
  'text-foreground flex min-w-0 items-center gap-1 px-0.5 text-[0.625rem] leading-tight'
)

/** Check mark shown on the selected option card. */
export function ThemeOptionCheck(props: { className?: string }) {
  return (
    <CircleCheck
      aria-hidden='true'
      className={cn(
        'fill-primary stroke-primary-foreground pointer-events-none ms-auto size-3 shrink-0 opacity-0',
        'group-data-checked:opacity-100',
        props.className
      )}
    />
  )
}

/**
 * Palette dots used as the colour preview of a family or flavor card.
 *
 * The values are the catalog swatches (`[canvas, accent, alternate accent]`) of
 * the ten flavors, so the dots preview the real palette instead of a token that
 * changes with the active theme.
 */
export function ThemeSwatchDots(props: {
  colors: readonly string[]
  className?: string
}) {
  return (
    <span
      aria-hidden='true'
      className={cn('inline-flex items-center gap-1', props.className)}
    >
      {props.colors.map((color) => (
        <span
          key={color}
          data-swatch={color}
          className='ring-foreground/15 size-2 rounded-full ring-1'
          style={{ backgroundColor: color }}
        />
      ))}
    </span>
  )
}

type ThemeOptionCardProps = {
  value: string
  /** Accessible name; also rendered as the visible label. */
  label: string
  preview: ReactNode
  /** Extra classes for the preview plate (height, alignment, …). */
  previewClassName?: string
  /** Small trailing tag rendered before the check (e.g. Light/Dark). */
  tag?: string
}

/**
 * One option of a theme radiogroup: a framed preview above its label.
 *
 * The whole card is the radio itself (Base UI `Radio.Root`), so clicking,
 * Space/Enter and the group's arrow keys all work without extra handlers.
 */
export function ThemeOptionCard(props: ThemeOptionCardProps) {
  return (
    <RadioPrimitive.Root
      value={props.value}
      className={themeOptionClassName}
      aria-label={props.label}
    >
      <span
        aria-hidden='true'
        className={cn(themeOptionPreviewClassName, props.previewClassName)}
      >
        {props.preview}
      </span>
      <span className={themeOptionLabelClassName}>
        <span className='truncate font-medium'>{props.label}</span>
        {props.tag ? (
          <span className='text-muted-foreground ms-auto shrink-0 text-[0.5625rem] tracking-wide uppercase'>
            {props.tag}
          </span>
        ) : (
          <ThemeOptionCheck />
        )}
      </span>
    </RadioPrimitive.Root>
  )
}

type ThemeFlavorGridProps = {
  family: ThemeFamily
  value: ThemeFlavor
  onValueChange: (flavor: ThemeFlavor) => void
  /**
   * Ref to the currently checked card. The drawer hands it to the sheet's
   * `initialFocus`, so opening the sheet lands the focus on the active flavor.
   */
  activeFlavorRef?: Ref<HTMLSpanElement>
}

/**
 * Section 03 of the theme sheet: the color cards of one family.
 *
 * Rendered as a real `radiogroup` (Base UI radio group) so arrow keys, roving
 * tab order and `aria-checked` all come from the platform instead of manual
 * keyboard handling. Picking a card applies it immediately.
 */
export function ThemeFlavorGrid(props: ThemeFlavorGridProps) {
  const { t } = useTranslation()
  const flavors = getThemeFamilyFlavors(props.family)

  return (
    <Radio
      value={props.value}
      onValueChange={(value) => props.onValueChange(value as ThemeFlavor)}
      className='grid w-full grid-cols-2 gap-1.5'
      aria-label={t('Select palette')}
    >
      {flavors.map((flavor) => {
        const checked = flavor.value === props.value
        const modeLabel = t(flavor.mode === 'light' ? 'Light' : 'Dark')
        return (
          <RadioPrimitive.Root
            key={flavor.value}
            value={flavor.value}
            ref={checked ? props.activeFlavorRef : undefined}
            className={themeOptionClassName}
            aria-label={`${t(flavor.labelKey)} — ${modeLabel}`}
          >
            <span
              aria-hidden='true'
              className={cn(themeOptionPreviewClassName, 'h-7 bg-surface-3')}
            >
              <ThemeSwatchDots colors={flavor.swatches} />
            </span>
            <span className={themeOptionLabelClassName}>
              <span className='truncate font-medium'>{t(flavor.labelKey)}</span>
              <span className='text-muted-foreground ms-auto shrink-0 text-[0.5625rem] tracking-wide uppercase'>
                {modeLabel}
              </span>
              <ThemeOptionCheck className='ms-1' />
            </span>
          </RadioPrimitive.Root>
        )
      })}
    </Radio>
  )
}
