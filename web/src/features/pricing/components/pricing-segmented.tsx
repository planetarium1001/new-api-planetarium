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
import {
  SEGMENTED_PILL_CLASS,
  SEGMENTED_TRACK_CLASS,
  segmentedActiveAttribute,
} from '@/components/ui/segmented-control'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

export interface PricingSegmentedOption<T extends string> {
  value: T
  label: string
}

export interface PricingSegmentedProps<T extends string> {
  value: T
  options: readonly PricingSegmentedOption<T>[]
  onChange: (value: T) => void
  /** Accessible name of the group; each item keeps its own visible label. */
  label: string
  className?: string
}

/**
 * Containerised segmented control of the square's toolbar (spec §3.2).
 *
 * Track, height (32px), radius, padding and selected capsule all come from
 * `@/components/ui/segmented-control`, the same visual implementation the
 * dashboard view switch and the workbench time range use. The pressed pill is
 * opaque on `surface-3` with a strong hairline — a step above the card face this
 * toolbar sits on — and never a primary fill: the rose is reserved for one
 * primary action per screen. The capsule is the only selected indicator; the
 * pill no longer carries a rule or underline inside it.
 *
 * `ToggleGroup` keeps the native toggle semantics (`aria-pressed`) that the
 * screen reader and the existing tests rely on.
 */
export function PricingSegmented<T extends string>(
  props: PricingSegmentedProps<T>
) {
  return (
    <ToggleGroup
      value={[props.value]}
      onValueChange={(values) => {
        // Clicking the pressed item clears the group; stay on the current value
        // instead of rendering a control with no selection at all.
        const next = values[0]
        if (typeof next === 'string' && next !== props.value) {
          props.onChange(next as T)
        }
      }}
      aria-label={props.label}
      // `spacing={1}` keeps the capsule shape: `ToggleGroupItem` joins segments
      // (`rounded-none` on the middle items) whenever spacing is 0, which would
      // silently outrank the pill's radius and leave square capsules here.
      spacing={1}
      className={cn(SEGMENTED_TRACK_CLASS, props.className)}
    >
      {props.options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          data-segmented-active={segmentedActiveAttribute(
            option.value === props.value
          )}
          className={SEGMENTED_PILL_CLASS}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
