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
  sideDrawerContentClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
} from '@/components/drawer-layout'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

import { PricingSidebar, type PricingSidebarProps } from './pricing-sidebar'

export interface PricingMobileFiltersProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sidebar: PricingSidebarProps
}

/**
 * The square's filter sidebar as a left sheet below `xl`.
 *
 * The page header owns the trigger, so the sheet keeps the same sidebar
 * component as the desktop column instead of a second filter implementation.
 */
export function PricingMobileFilters(props: PricingMobileFiltersProps) {
  const { t } = useTranslation()

  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent
        side='left'
        className={sideDrawerContentClassName('sm:max-w-md')}
      >
        <SheetHeader className={sideDrawerHeaderClassName()}>
          <SheetTitle>{t('Filter')}</SheetTitle>
          <SheetDescription>
            {t('Filter models by provider, group, type, endpoint, and tags.')}
          </SheetDescription>
        </SheetHeader>
        <div className={sideDrawerFormClassName('gap-0')}>
          <PricingSidebar
            {...props.sidebar}
            className='border-0 bg-transparent p-0 shadow-none'
          />
        </div>
      </SheetContent>
    </Sheet>
  )
}
