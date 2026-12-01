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
import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  SEGMENTED_PILL_CLASS,
  SEGMENTED_TRACK_CLASS,
  segmentedActiveAttribute,
} from '@/components/ui/segmented-control'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

export interface SegmentedOption<T extends string> {
  value: T
  /** i18n key of the option label (English source string). */
  label: string
  /** Optional leading glyph; the text stays the option's accessible name. */
  icon?: LucideIcon
}

interface OverviewSegmentedProps<T extends string> {
  value: T
  options: readonly SegmentedOption<T>[]
  onChange: (value: T) => void
  ariaLabel: string
  className?: string
}

/**
 * Compact segmented control on the opaque surface track.
 *
 * Reuses the project `ToggleGroup` (aria-pressed + keyboard) instead of a
 * second custom switch, and keeps the container track + raised capsule of
 * `SegmentedTabs` so the page speaks one segmented language. The semantics stay
 * different on purpose: this control filters data, it does not switch views, so
 * it must not become a `tablist` — the workbench renders none. The capsule is
 * the only selected indicator; do not add a rule or underline back.
 *
 * An option may carry a `LucideIcon`, which is rendered `aria-hidden` next to
 * the label: the same icon-plus-text shape the model analytics card uses for its
 * chart-type switch, and the label keeps naming the button.
 */
export function OverviewSegmented<T extends string>(
  props: OverviewSegmentedProps<T>
) {
  const { t } = useTranslation()

  return (
    <ToggleGroup
      value={[props.value]}
      onValueChange={(values) => {
        const next = values.find((value) => value !== props.value)
        if (next != null) props.onChange(next as T)
      }}
      aria-label={t(props.ariaLabel)}
      spacing={1}
      className={cn(SEGMENTED_TRACK_CLASS, props.className)}
    >
      {props.options.map((option) => {
        const Icon = option.icon
        return (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            data-segmented-active={segmentedActiveAttribute(
              option.value === props.value
            )}
            className={SEGMENTED_PILL_CLASS}
          >
            {Icon != null && <Icon aria-hidden='true' className='size-3.5' />}
            {t(option.label)}
          </ToggleGroupItem>
        )
      })}
    </ToggleGroup>
  )
}
