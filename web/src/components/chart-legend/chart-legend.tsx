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
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import {
  CHART_LEGEND_DOT_CLASS,
  CHART_LEGEND_ITEM_GAP_CLASS,
  CHART_LEGEND_LABEL_CLASS,
} from './legend-style'

/** One series the legend can show/hide. */
export interface ChartLegendItem {
  /** Series name: rendered as the label and reported back through `onToggle`. */
  name: string
  /** Series colour, painted as the swatch dot (hex from the flavor palette). */
  color: string
}

export interface ChartLegendProps {
  items: readonly ChartLegendItem[]
  /** Names of the visible series — matches `useChartLegendSelection().selected`. */
  selected: readonly string[]
  /** Called with the clicked series name; wire it to the hook's `toggle`. */
  onToggle: (name: string) => void
  className?: string
  /**
   * Accessible name of the group (`aria-label`). Pass a translated string —
   * the page resolves the i18n key, this component owns no copy — so the group
   * is not announced as an unnamed cluster of buttons.
   */
  ariaLabel?: string
}

/**
 * Shared interactive legend for the dashboard charts.
 *
 * Why this is a new component instead of a reuse: the two legends already in the
 * tree cannot express the interaction this product needs. VChart's built-in
 * legend has no "clearing the last series falls back to showing everything"
 * (design §1), and `components/ui/chart.tsx`'s `ChartLegendContent` is a static
 * recharts payload renderer — no pressed state, no click contract, and it needs a
 * recharts `ChartContainer` context that the VChart panels do not have. This
 * component is the presentation half of the shared state machine: a
 * `role='group'` of toggle chips, controlled from the outside so a page can share
 * one selection across charts or keep separate ones.
 *
 * Each chip is the shared `Button` in its smallest ghost form, so the project's
 * focus ring, press feedback and hit target come for free; the control is a
 * button (not a checkbox or a link), which is what `aria-pressed` describes. The
 * colour dot is decorative (`aria-hidden`) — the series name is the label.
 */
export function ChartLegend(props: ChartLegendProps) {
  return (
    <div
      role='group'
      aria-label={props.ariaLabel}
      data-slot='chart-legend'
      className={cn(
        'flex flex-wrap items-center gap-x-1 gap-y-1',
        props.className
      )}
    >
      {props.items.map((item) => {
        const visible = props.selected.includes(item.name)
        return (
          <Button
            key={item.name}
            type='button'
            variant='ghost'
            size='xs'
            aria-pressed={visible}
            onClick={() => props.onToggle(item.name)}
            className={cn(
              // `h-auto` keeps the chip on the caption's line box instead of the
              // button's fixed control height.
              'h-auto px-1.5 py-0.5 font-normal',
              CHART_LEGEND_ITEM_GAP_CLASS,
              CHART_LEGEND_LABEL_CLASS,
              visible ? 'text-foreground' : 'text-muted-foreground'
            )}
          >
            <span
              aria-hidden='true'
              className={cn(
                CHART_LEGEND_DOT_CLASS,
                visible ? 'opacity-100' : 'opacity-45'
              )}
              style={{ backgroundColor: item.color }}
            />
            <span className='max-w-40 truncate'>{item.name}</span>
          </Button>
        )
      })}
    </div>
  )
}
