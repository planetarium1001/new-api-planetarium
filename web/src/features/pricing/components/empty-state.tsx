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
import { Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState as EmptyStateSurface } from '@/components/empty-state'
import { Button } from '@/components/ui/button'

export interface EmptyStateProps {
  searchQuery?: string
  hasActiveFilters: boolean
  onClearFilters: () => void
}

/**
 * Empty result of the square (spec §3.6).
 *
 * Reuses the shared empty-state anatomy — icon plate, one conclusion line, one
 * way out, one action — inside a card surface so the toolbar and the filters
 * stay visible. No illustration, no third line of copy.
 */
export function EmptyState(props: EmptyStateProps) {
  const { t } = useTranslation()
  const hasSearch = Boolean(props.searchQuery?.trim())

  return (
    <div className='bg-surface-1 border-hairline rounded-card border'>
      <EmptyStateSurface
        icon={Search}
        title={t('No models found')}
        description={
          hasSearch
            ? t(
                'No results for "{{query}}". Try adjusting your search or filters.',
                { query: props.searchQuery }
              )
            : t('No models match your current filters.')
        }
        action={
          props.hasActiveFilters || hasSearch ? (
            <Button
              variant='outline'
              size='sm'
              onClick={props.onClearFilters}
              className='h-8 text-xs'
            >
              {t('Clear all filters')}
            </Button>
          ) : null
        }
        className='min-h-[280px]'
      />
    </div>
  )
}
