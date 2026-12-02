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
import { Copy, TerminalSquare } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { IconBadge } from '@/components/ui/icon-badge'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'

import { buildCurlExample } from './lib/request-example'

function getSampleEndpoint(source?: string): string {
  if (typeof window === 'undefined') return 'https://your-gateway/v1'
  const base = source?.trim() || window.location.origin
  const trimmed = base.replace(/\/+$/, '')
  if (trimmed.endsWith('/v1/chat/completions')) {
    return trimmed
  }
  if (trimmed.endsWith('/v1')) {
    return `${trimmed}/chat/completions`
  }
  return `${trimmed}/v1/chat/completions`
}

interface RequestExampleProps {
  endpoint?: string
}

/** Collapsed onboarding helper: a copyable first-request sample. */
export function RequestExample(props: RequestExampleProps) {
  const { t } = useTranslation()
  const { copyToClipboard } = useCopyToClipboard({ notify: false })
  const [copying, setCopying] = useState(false)
  const curl = buildCurlExample(getSampleEndpoint(props.endpoint))

  const handleCopy = async () => {
    setCopying(true)
    try {
      const copied = await copyToClipboard(curl)
      if (copied) {
        toast.success(t('Copied to clipboard'))
      } else {
        toast.error(t('Failed to copy to clipboard'))
      }
    } finally {
      setCopying(false)
    }
  }

  return (
    <div className='bg-surface-2 border-hairline flex min-w-0 flex-col overflow-hidden rounded-xl border'>
      <div className='border-hairline flex items-center justify-between gap-2 border-b px-3 py-2'>
        <span className='flex min-w-0 items-center gap-2'>
          <IconBadge tone='info' size='sm'>
            <TerminalSquare />
          </IconBadge>
          <span className='truncate text-xs font-medium'>
            {t('Request example')}
          </span>
        </span>
        <Button
          variant='outline'
          size='sm'
          className='h-7 gap-1.5 px-2 text-xs'
          disabled={copying}
          onClick={handleCopy}
          aria-label={t('Copy request example')}
        >
          <Copy data-icon='inline-start' />
          {copying ? t('Loading') : t('Copy')}
        </Button>
      </div>
      <div className='px-3 py-2.5'>
        <pre className='text-muted-foreground m-0 font-mono text-[11px] leading-[1.7] break-words whitespace-pre-wrap'>
          <code>{curl}</code>
        </pre>
      </div>
    </div>
  )
}
