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

import { StatusBadge, type StatusVariant } from '@/components/status-badge'
import { cn } from '@/lib/utils'

import { getBillingModeLabelKey } from '../lib/billing-mode'
import { isDynamicPricingModel } from '../lib/dynamic-price'
import type { PricingModel } from '../types'

interface ModelBillingModeBadgeProps {
  model: PricingModel
  appearance?: 'default' | 'caption'
  className?: string
}

type BillingTone = 'info' | 'warning' | 'purple'

/**
 * Contrast-safe skin for the billing badge.
 *
 * The raw role colours (`text-info`, `text-warning`) only reach 1.81–3.59:1 on
 * the day/latte card faces. The flavor sheets define `--*-ink` companions that
 * clear 4.5:1 on a 12% tint of the same role, so the badge paints that pair
 * instead; the per-request (purple) tone has no ink token yet, so it falls back
 * to the foreground colour on an 8% tint — 12% drops the lightest flavor
 * (`day` foreground on the drawer background) to 4.33:1, 8% keeps it at 4.58:1.
 * The caption form keeps the ink without the tint because it sits directly on
 * the card face.
 */
const TONE_CLASS: Record<'default' | 'caption', Record<BillingTone, string>> = {
  default: {
    info: 'bg-info/12 text-info-ink',
    warning: 'bg-warning/12 text-warning-ink',
    purple: 'bg-chart-4/8 text-foreground',
  },
  caption: {
    info: 'text-info-ink',
    warning: 'text-warning-ink',
    purple: 'text-muted-foreground',
  },
}

export function ModelBillingModeBadge(props: ModelBillingModeBadgeProps) {
  const { t } = useTranslation()
  const labelKey = getBillingModeLabelKey(props.model)
  const label = t(labelKey)
  const isCaption = props.appearance === 'caption'
  let variant: StatusVariant = 'purple'
  let tone: BillingTone = 'purple'

  if (isDynamicPricingModel(props.model)) {
    variant = 'warning'
    tone = 'warning'
  } else if (labelKey === 'Token-based') {
    variant = 'info'
    tone = 'info'
  }

  return (
    <StatusBadge
      label={label}
      variant={variant}
      type={isCaption ? 'text' : undefined}
      copyable={false}
      size='sm'
      className={cn(
        isCaption && 'text-xs font-normal',
        TONE_CLASS[isCaption ? 'caption' : 'default'][tone],
        props.className
      )}
    />
  )
}
