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
import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import {
  AVAILABILITY_HEALTHY_RATE,
  getModelPerfTiles,
  type ModelPerfSample,
} from '../lib/model-perf'

export interface ModelPerfGridProps {
  /** One `/api/perf-metrics/summary` entry for this model, or `undefined`. */
  perf: ModelPerfSample | undefined
  className?: string
}

/**
 * The card's 2×2 performance row (PRD ac-11).
 *
 * Availability / success rate / latency / throughput, always in that order so
 * neighbouring cards line up. A metric the endpoint did not report renders
 * `—` — the grid never fills a gap with a zero, a placeholder bar or a guess.
 * Table rows and list rows must not use this component: the square's card is
 * the only place these four numbers are the primary content.
 */
export const ModelPerfGrid = memo(function ModelPerfGrid(
  props: ModelPerfGridProps
) {
  const { t } = useTranslation()
  const tiles = useMemo(() => getModelPerfTiles(props.perf), [props.perf])

  return (
    <dl
      aria-label={t('Performance metrics for the last 24 hours')}
      data-slot='model-perf-grid'
      className={cn('grid grid-cols-2 gap-x-4 gap-y-1', props.className)}
    >
      {tiles.map((tile) => (
        <div
          key={tile.key}
          className='flex min-w-0 items-baseline justify-between gap-2'
        >
          <dt
            title={
              tile.key === 'availability'
                ? t(
                    'Share of reported hours at or above {{rate}}% success rate.',
                    { rate: AVAILABILITY_HEALTHY_RATE }
                  )
                : undefined
            }
            className='text-muted-foreground truncate text-[11px] leading-4'
          >
            {t(tile.labelKey)}
          </dt>
          <dd
            className={cn(
              'shrink-0 font-mono text-[12.5px] leading-4 font-semibold tabular-nums',
              !tile.hasData && 'text-muted-foreground font-normal'
            )}
          >
            {tile.value}
          </dd>
        </div>
      ))}
    </dl>
  )
})
