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
 * Presentation tokens shared by the two chart legends.
 *
 * `ChartLegend` renders the interactive filter chips and `ChartLegendKey` the
 * static key. Both sit in the same slot above a chart canvas, so the colour dot,
 * the dot↔label gap and the label type size have to come from one place —
 * otherwise a tweak to one legend silently shifts the other and the two modes of
 * the same card no longer line up.
 */

/** The series swatch: same size in the filter chips and in the static key. */
export const CHART_LEGEND_DOT_CLASS = 'size-2 shrink-0 rounded-full'

/** Gap between a colour dot and the label that follows it. */
export const CHART_LEGEND_ITEM_GAP_CLASS = 'gap-1.5'

/** Type size of a legend label. */
export const CHART_LEGEND_LABEL_CLASS = 'text-xs'
