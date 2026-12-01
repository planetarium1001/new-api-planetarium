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
import { Link } from '@tanstack/react-router'
import { ExternalLink, KeyRound } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'

/**
 * Actions a visitor needs right after reading a model's price: create a key and
 * open the documentation.
 *
 * Rendered by the drawer and the standalone detail page rather than by
 * `ModelDetailsContent`, because the router `Link` requires router context and
 * the content component stays reusable without one. The key page always exists;
 * the documentation button appears only when the site configured an absolute
 * documentation URL (`/docs` is not an app route, so the old in-app fallback was
 * a dead link — public navigation no longer renders one either).
 */
export function ModelDetailsActions() {
  const { t } = useTranslation()
  const { status } = useStatus()

  // Only an absolute documentation URL is a real destination; anything else
  // (unset, or a relative path that no route serves) hides the button instead of
  // linking to a 404.
  const docs = useMemo(() => {
    const raw = (status as Record<string, unknown> | null)?.docs_link
    if (typeof raw !== 'string') return null
    const href = raw.trim()
    return /^https?:\/\//.test(href) ? { href } : null
  }, [status])

  return (
    <div className='border-hairline flex flex-wrap items-center gap-2 border-t pt-4'>
      <Button size='sm' className='gap-1.5' render={<Link to='/keys' />}>
        <KeyRound aria-hidden className='size-3.5' />
        {t('Create API key')}
      </Button>

      {docs ? (
        <Button
          variant='outline'
          size='sm'
          className='gap-1.5'
          render={
            <a href={docs.href} target='_blank' rel='noreferrer noopener' />
          }
        >
          {t('Docs')}
          <ExternalLink aria-hidden className='size-3' />
        </Button>
      ) : null}
    </div>
  )
}
