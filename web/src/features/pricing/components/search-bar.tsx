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
import { Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  onClear: () => void
  placeholder?: string
  className?: string
}

/**
 * Page-level search field of the model square.
 *
 * It is a plain filter input on purpose: it only narrows the catalogue in
 * place. The console shell has no global search entry or chord of its own
 * (星枢 0.0.6 retired the header field and its ⌘K command palette), so this
 * field must not claim a shell-wide shortcut either.
 */
export function SearchBar(props: SearchBarProps) {
  const { t } = useTranslation()

  return (
    <div className={cn('relative', props.className)}>
      <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2' />
      <input
        type='text'
        placeholder={props.placeholder || t('Search models...')}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        className={cn(
          'border-hairline bg-surface-2 placeholder:text-muted-foreground',
          'hover:border-hairline-strong',
          'focus-visible:border-ring focus-visible:ring-ring focus-visible:ring-3',
          'h-8 w-full rounded-lg border pr-9 pl-8 text-xs transition-colors outline-none'
        )}
        aria-label={t('Search models')}
      />
      {props.value ? (
        <Button
          variant='ghost'
          size='icon'
          onClick={props.onClear}
          className='text-muted-foreground hover:text-foreground absolute top-1/2 right-1 size-6 -translate-y-1/2'
          aria-label={t('Clear search')}
        >
          <X className='size-3.5' />
        </Button>
      ) : null}
    </div>
  )
}
