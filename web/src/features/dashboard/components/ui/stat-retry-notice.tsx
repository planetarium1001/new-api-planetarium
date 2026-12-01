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

import { Button } from '@/components/ui/button'

/**
 * The retry line under a metric group.
 *
 * Both metric groups render the same notice next to their own failure state, so
 * one failed endpoint degrades its own group instead of blanking the page. The
 * retry stays a text button: it is a repair action, never a page-level primary.
 */
export function StatRetryNotice(props: { onRetry: () => void }) {
  const { t } = useTranslation()

  return (
    <div className='text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs'>
      <span>{t('Some metrics are unavailable right now.')}</span>
      <Button
        variant='link'
        size='sm'
        className='h-auto p-0'
        onClick={props.onRetry}
      >
        {t('Retry')}
      </Button>
    </div>
  )
}
