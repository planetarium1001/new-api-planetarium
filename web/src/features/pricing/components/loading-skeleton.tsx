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
import { Skeleton } from '@/components/ui/skeleton'

import { VIEW_MODES, type ViewMode } from '../constants'

export interface LoadingSkeletonProps {
  viewMode?: ViewMode
}

/**
 * First paint of the square: the same 280px + content grid the loaded page
 * uses, so the toolbar and cards do not jump when the data arrives.
 *
 * The page head (title, description, search) is real content and is rendered
 * by the page itself, not repeated as a placeholder.
 */
export function LoadingSkeleton(props: LoadingSkeletonProps) {
  return (
    <div
      aria-busy='true'
      data-slot='pricing-skeleton'
      className='grid min-h-0 gap-3 sm:gap-4 xl:grid-cols-[280px_minmax(0,1fr)]'
    >
      <div className='bg-surface-1 border-hairline rounded-card hidden self-start border p-3 xl:block'>
        <Skeleton className='mb-3 h-5 w-24' />
        <Skeleton className='mb-4 h-3 w-full' />
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className='border-hairline border-b py-3 last:border-0'
          >
            <Skeleton className='mb-2 h-4 w-24' />
            <div className='flex flex-wrap gap-1.5'>
              <Skeleton className='h-8 w-24 rounded-lg' />
              <Skeleton className='h-8 w-20 rounded-lg' />
              <Skeleton className='h-8 w-28 rounded-lg' />
            </div>
          </div>
        ))}
      </div>

      <div className='flex min-w-0 flex-col gap-3 sm:gap-4'>
        <div className='bg-surface-1 border-hairline rounded-card flex flex-wrap items-center justify-between gap-3 border px-3 py-2'>
          <Skeleton className='h-6 w-20' />
          <div className='flex flex-wrap gap-2'>
            <Skeleton className='h-8 w-32 rounded-lg' />
            <Skeleton className='h-8 w-20 rounded-lg' />
            <Skeleton className='h-8 w-24 rounded-lg' />
            <Skeleton className='h-8 w-16 rounded-lg' />
          </div>
        </div>

        {props.viewMode === VIEW_MODES.TABLE ? (
          <div className='border-hairline rounded-card overflow-hidden border'>
            {Array.from({ length: 10 }, (_, index) => (
              <div
                key={index}
                className='flex gap-4 border-b p-4 last:border-0'
              >
                <Skeleton className='h-5 w-40 max-w-full' />
                <Skeleton className='h-5 flex-1' />
                <Skeleton className='h-5 w-20' />
              </div>
            ))}
          </div>
        ) : (
          <div className='grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3'>
            {Array.from({ length: 6 }, (_, index) => (
              <div
                key={index}
                className='bg-surface-1 border-hairline rounded-card flex flex-col gap-3 border p-4'
              >
                <div className='flex gap-2.5'>
                  <Skeleton className='size-9 shrink-0 rounded-lg' />
                  <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
                    <Skeleton className='h-4 w-40 max-w-full' />
                    <Skeleton className='h-3 w-20' />
                  </div>
                  <Skeleton className='size-7 shrink-0' />
                </div>
                <Skeleton className='h-3.5 w-4/5' />
                <div className='grid grid-cols-3 gap-3'>
                  <Skeleton className='h-10 rounded-lg' />
                  <Skeleton className='h-10 rounded-lg' />
                  <Skeleton className='h-10 rounded-lg' />
                </div>
                <div className='bg-surface-2 border-hairline rounded-xl border px-3 py-2'>
                  <Skeleton className='mb-2 h-1.5 w-full rounded-full' />
                  <div className='flex flex-col gap-1.5'>
                    {Array.from({ length: 2 }, (_, row) => (
                      <div key={row} className='flex justify-between gap-3'>
                        <Skeleton className='h-3.5 w-14' />
                        <Skeleton className='h-3.5 w-10' />
                        <Skeleton className='h-3.5 w-14' />
                        <Skeleton className='h-3.5 w-10' />
                      </div>
                    ))}
                  </div>
                </div>
                <div className='border-hairline mt-auto flex items-center justify-between gap-3 border-t pt-2.5'>
                  <Skeleton className='h-3.5 w-20' />
                  <Skeleton className='h-6 w-16' />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
