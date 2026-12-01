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
import { useTranslation } from 'react-i18next'

import {
  SEGMENTED_PILL_CLASS,
  SEGMENTED_TRACK_CLASS,
  segmentedActiveAttribute,
} from '@/components/ui/segmented-control'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import {
  PLUGIN_KIND_LABELS,
  PLUGIN_KINDS,
  type PluginKind,
} from '../lib/plugin-kinds'

type PluginKindSwitchProps = {
  value: PluginKind
  counts: Record<PluginKind, number>
  onValueChange: (kind: PluginKind) => void
}

/**
 * A segmented switch: the chosen item is the raised capsule on a muted track.
 *
 * Both class names re-export the shared segmented language and are kept as
 * named exports because the marketplace group switch and the model-square sort
 * switch render the same control shape from here. Those two only set
 * `aria-pressed` (no `data-segmented-active`), which is why the shared pill
 * accepts `aria-pressed` as an equivalent selection marker — otherwise they
 * would need a second, hand-rolled style set and the app would show two
 * different "selected" languages again.
 */
export const SEGMENTED_SWITCH_CLASS = SEGMENTED_TRACK_CLASS
export const SEGMENTED_SWITCH_ITEM_CLASS = SEGMENTED_PILL_CLASS

/** Task / Provider / Request processing, each with its plugin count. */
export function PluginKindSwitch(props: PluginKindSwitchProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  return (
    <ToggleGroup
      value={[props.value]}
      onValueChange={(value) => {
        const next = PLUGIN_KINDS.find(
          (kind) => kind !== props.value && value.includes(kind)
        )
        if (next) props.onValueChange(next)
      }}
      aria-label={t('Plugin kind')}
      spacing={1}
      className={SEGMENTED_SWITCH_CLASS}
    >
      {PLUGIN_KINDS.map((kind) => (
        <ToggleGroupItem
          key={kind}
          value={kind}
          data-segmented-active={segmentedActiveAttribute(kind === props.value)}
          className={SEGMENTED_SWITCH_ITEM_CLASS}
        >
          {t(PLUGIN_KIND_LABELS[kind])}{' '}
          <span className='bg-foreground/[0.06] group-aria-pressed/toggle:bg-primary/10 group-aria-pressed/toggle:text-primary min-w-5 rounded-full px-1.5 text-center text-xs tabular-nums'>
            {formatNumber(props.counts[kind], locale)}
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
