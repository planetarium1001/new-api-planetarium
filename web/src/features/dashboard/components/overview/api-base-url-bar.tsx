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
import { Link2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { IconBadge } from '@/components/ui/icon-badge'
import { useApiInfo } from '@/features/dashboard/hooks/use-status-data'

/**
 * The first address a client needs, kept on the page instead of inside the
 * first-run guide.
 *
 * The configured route list (`/api/status` → `api_info`) wins; when the
 * operator has not published one, the browser's own origin is the address that
 * reaches this gateway, so the bar is never empty and never invents a host. It
 * stays one line: label, mono address, copy — the whole row is the message.
 */
export function ApiBaseUrlBar() {
  const { t } = useTranslation()
  const { items } = useApiInfo()
  const configured = items.find((item) => item.url?.trim())
  const url =
    configured?.url?.trim() ??
    (typeof window === 'undefined' ? '' : window.location.origin)

  return (
    <section
      data-slot='overview-api-base'
      aria-label={t('API Base URL')}
      className='bg-surface-1 border-hairline rounded-card flex min-w-0 items-center gap-2.5 border px-[var(--card-pad-x,1rem)] py-[var(--stat-pad-y,0.875rem)] sm:px-[var(--card-pad-x-lg,1.25rem)]'
    >
      <IconBadge tone='primary' size='md'>
        <Link2 />
      </IconBadge>
      <span className='text-muted-foreground shrink-0 text-xs font-medium'>
        {t('API Base URL')}
      </span>
      <code
        className='text-foreground min-w-0 flex-1 truncate font-mono text-xs sm:text-sm'
        title={url}
      >
        {url}
      </code>
      <CopyButton
        value={url}
        variant='outline'
        size='sm'
        className='h-8 gap-1.5 text-xs'
        iconClassName='size-3.5'
        tooltip={t('Copy base URL')}
        aria-label={t('Copy base URL')}
      >
        {t('Copy')}
      </CopyButton>
    </section>
  )
}
