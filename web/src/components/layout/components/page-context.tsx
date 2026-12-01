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
import { Fragment } from 'react'

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

import { usePageContext } from '../lib/use-page-context'

/**
 * Header breadcrumb: ancestors are hidden on phones, the page title stays.
 */
export function PageContextBreadcrumb() {
  const context = usePageContext()
  if (!context) return null

  const ancestors = context.trail.slice(0, -1)

  return (
    <Breadcrumb data-slot='page-context' className='min-w-0'>
      <BreadcrumbList className='gap-1.5 text-xs sm:text-sm'>
        {ancestors.map((label, index) => (
          <Fragment key={context.trail.slice(0, index + 1).join(' / ')}>
            <BreadcrumbItem className='hidden max-w-40 sm:inline-flex'>
              <span className='truncate'>{label}</span>
            </BreadcrumbItem>
            <BreadcrumbSeparator className='hidden sm:flex' />
          </Fragment>
        ))}
        <BreadcrumbItem className='min-w-0'>
          <BreadcrumbPage className='max-w-[15rem] truncate font-medium sm:max-w-[24rem]'>
            {context.title}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}
