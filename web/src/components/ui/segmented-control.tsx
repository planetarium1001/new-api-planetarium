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
 * Shared visual language of every segmented control.
 *
 * The family has exactly one selected indicator: the capsule. The track is a
 * recessed `surface-3` well and the selected segment lifts onto the card face
 * (`surface-1`) behind a strong hairline and a soft shadow — reference console's
 * segmented reading (muted track, raised selection) without a filled accent
 * pill: the rose stays reserved for one primary action per screen.
 *
 * The old 1.5px rose rule inside the pill was deleted on the user's call: a
 * raised capsule plus an underline stated the same "selected" twice, and the
 * rule also competed with the `ui/tabs.tsx` underline of the non-segmented
 * tabs. Do not add a second marker back. `SegmentedTabs` is a tablist, so it
 * zeroes the `Tabs` own underline on its `TabsTrigger` instead of stacking two
 * signals; `ui/tabs.tsx` keeps that underline for the `variant='line'` tabs
 * that are not segmented controls.
 *
 * The selected state is expressed with our own `data-segmented-active`
 * attribute instead of a primitive-specific selector, so one set of classes
 * styles `data-active` and `data-pressed` items identically. `aria-pressed` is
 * accepted as an equivalent marker for the `Toggle`/`ToggleGroup` consumers
 * that predate the attribute (`PluginKindSwitch` and the model-square sort
 * switch), so every segmented option lifts the same capsule from one class set.
 */
export const SEGMENTED_TRACK_CLASS =
  'bg-surface-3 border-hairline flex h-8 max-w-full shrink-0 items-center overflow-x-auto rounded-lg border p-[3px]'

export const SEGMENTED_PILL_CLASS =
  'text-muted-foreground hover:text-foreground relative inline-flex h-full min-w-0 shrink-0 items-center gap-1 rounded-md px-3 text-xs font-medium whitespace-nowrap hover:bg-transparent data-[segmented-active=true]:!bg-surface-1 data-[segmented-active=true]:font-semibold data-[segmented-active=true]:text-foreground data-[segmented-active=true]:ring-1 data-[segmented-active=true]:ring-hairline-strong data-[segmented-active=true]:shadow-xs aria-pressed:!bg-surface-1 aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-hairline-strong aria-pressed:shadow-xs'

/** Value of the shared selected marker; `undefined` omits the attribute. */
export function segmentedActiveAttribute(active: boolean): 'true' | undefined {
  return active ? 'true' : undefined
}
