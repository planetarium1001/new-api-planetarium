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
import { cn } from '@/lib/utils'

import {
  CHART_LEGEND_DOT_CLASS,
  CHART_LEGEND_ITEM_GAP_CLASS,
  CHART_LEGEND_LABEL_CLASS,
} from './legend-style'

/** One series the static key explains. */
export interface ChartLegendKeyItem {
  /** Series name, rendered as the label. */
  name: string
  /** Series colour, painted as the swatch dot (hex from the flavor palette). */
  color: string
  /**
   * Optional trailing figure for the series (e.g. its total). Rendered in
   * tabular digits so two entries keep their digits in the same columns.
   */
  value?: string
}

export interface ChartLegendKeyProps {
  items: readonly ChartLegendKeyItem[]
  /**
   * Accessible name of the list (`aria-label`). Pass a translated string — the
   * page resolves the i18n key, this component owns no copy. Leave it out when
   * the surrounding copy already names the series and a name would only repeat
   * another landmark on the page.
   */
  ariaLabel?: string
  className?: string
  /**
   * `data-slot` hook of the root list. Callers keep their own DOM contract
   * (tests and CSS anchors query the slot), so the shared component does not
   * hard-code one feature's slot name.
   */
  dataSlot?: string
}

/**
 * Static legend key: explains which series a chart paints, without offering a
 * filter.
 *
 * Why this is a new component instead of a reuse of `ChartLegend`: that one is
 * the presentation half of the series-filter state machine — `selected` and
 * `onToggle` are required props and every entry is a focusable `Button` carrying
 * `aria-pressed`. A key that only *names* the marks (the dual consumption card's
 * `Amount` / `Tokens` subjects have no model dimension to filter, so there is
 * nothing to toggle) has no such state, and reusing `ChartLegend` would either
 * push dead controls into the tab order or force the caller to fake a selection.
 * `components/ui/chart.tsx`'s `ChartLegendContent` cannot help either: it is a
 * recharts payload renderer that needs a recharts `ChartContainer` context the
 * VChart panels do not have.
 *
 * So this is plain semantic markup — a `ul` of `li`s — that carries the same
 * visual language as the chips: the dot size, the dot↔label gap and the label
 * type size come from the shared `legend-style` tokens, and the colour dot stays
 * decorative (`aria-hidden`) because the label text is the meaning. Nothing in
 * the list is focusable or clickable.
 */
export function ChartLegendKey(props: ChartLegendKeyProps) {
  return (
    <ul
      data-slot={props.dataSlot ?? 'chart-legend-key'}
      aria-label={props.ariaLabel}
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1',
        props.className
      )}
    >
      {props.items.map((item) => (
        <li
          key={item.name}
          className={cn('flex items-center', CHART_LEGEND_ITEM_GAP_CLASS)}
        >
          <span
            aria-hidden='true'
            className={CHART_LEGEND_DOT_CLASS}
            style={{ backgroundColor: item.color }}
          />
          <span
            className={cn('text-muted-foreground', CHART_LEGEND_LABEL_CLASS)}
          >
            {item.name}
          </span>
          {item.value !== undefined && (
            <span className='font-mono text-xs font-semibold tabular-nums'>
              {item.value}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
