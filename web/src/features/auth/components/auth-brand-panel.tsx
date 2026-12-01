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
import { useTranslation } from 'react-i18next'

import { Skeleton } from '@/components/ui/skeleton'
import { useSystemConfig } from '@/hooks/use-system-config'

/**
 * Public entry point printed on the brand panel. It is deployment copy rather
 * than translatable UI text, and the deployment domain is whatever host the
 * visitor used, so it is read from `window.location` instead of a constant: a
 * deployment never edits source to keep the login page honest. The `typeof
 * window` guard keeps the module safe when rendered outside a browser.
 */
const SERVICE_DOMAIN = typeof window === 'undefined' ? '' : window.location.host

/**
 * Brand column of the auth split layout (design §2).
 *
 * At `lg` and up it is the left 45% panel: serif motto, service domain and the
 * brand footnote, painted over the page-level scene the shell mounts
 * (`auth-layout.tsx`). Below `lg` it collapses into a compact top bar that keeps
 * only the logo + serif wordmark, so the form below keeps the full width.
 *
 * It deliberately owns no backdrop and no divider any more: the shared ambient
 * sky and the deep-space field moved to the auth shell, and the vertical
 * `border-r` that used to cut the page in half followed them, because the form
 * half is now the same scene seen through a glass panel instead of an opaque
 * plane. The collapsed `<lg` bar lost its `border-b` in the same pass — a
 * full-width hairline across a page whose whole point is one continuous scene
 * read as a leftover of the split, and the form panel already separates itself
 * with its own border, fill and shadow.
 *
 * The motto and the footnote intentionally reuse the footer's
 * `footer.planetarium.*` keys: the login page and the site footer must never
 * drift apart.
 */
export function AuthBrandPanel() {
  const { t } = useTranslation()
  const { systemName, logo, loading } = useSystemConfig()
  const year = new Date().getFullYear()

  return (
    <aside
      data-slot='auth-brand-panel'
      className='relative flex shrink-0 items-center px-4 py-3 lg:flex-col lg:items-start lg:justify-between lg:px-12 lg:py-12'
    >
      <Link
        to='/'
        data-slot='auth-brand-wordmark'
        className='focus-visible:ring-ring focus-visible:ring-offset-background relative z-10 flex w-fit shrink-0 items-center gap-2.5 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-offset-2'
      >
        <span className='ring-primary/30 flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 lg:size-9'>
          {loading ? (
            <Skeleton className='size-full rounded-full' />
          ) : (
            <img
              src={logo}
              alt=''
              className='size-full rounded-full object-cover'
            />
          )}
        </span>
        {loading ? (
          <Skeleton className='h-5 w-20 lg:h-6' />
        ) : (
          <h1 className='theme-wordmark text-xl lg:text-2xl'>{systemName}</h1>
        )}
      </Link>

      <div
        data-slot='auth-brand-story'
        className='relative z-10 hidden lg:flex lg:flex-1 lg:flex-col lg:justify-center lg:gap-8 lg:py-10'
      >
        <div className='max-w-md'>
          <p className='theme-display-kicker text-muted-foreground'>
            {t('auth.brand.kicker')}
          </p>
          {/* Same display tokens as the home hero, scaled down so the motto fits
              the 45% column; the ink gradient uses --title-ink-* so light
              flavors keep the darkened, AA-friendly inks. */}
          <p
            data-slot='auth-brand-motto'
            className='mt-4 bg-clip-text text-balance text-transparent'
            style={{
              fontFamily: 'var(--display-title-font)',
              fontWeight: 'var(--display-title-weight)',
              lineHeight: 'var(--display-title-line-height)',
              letterSpacing: 'var(--display-title-letter-spacing)',
              fontSize: 'clamp(1.6rem, 2.1vw + 0.9rem, 2.4rem)',
              backgroundImage:
                'linear-gradient(104deg, var(--title-ink-1) 0%, color-mix(in oklab, var(--title-ink-3) var(--title-mix-3), var(--title-ink-1)) 100%)',
            }}
          >
            {t('footer.planetarium.motto')}
          </p>
        </div>

        <div
          data-slot='auth-brand-endpoint'
          className='border-primary/40 flex max-w-md flex-col gap-1.5 border-l-2 pl-4'
        >
          <span className='text-muted-foreground text-xs font-medium tracking-[0.18em] uppercase'>
            {t('auth.brand.endpoint')}
          </span>
          <span className='text-foreground font-mono text-sm'>
            {SERVICE_DOMAIN}
          </span>
        </div>
      </div>

      <p
        data-slot='auth-brand-footnote'
        className='text-muted-foreground relative z-10 hidden text-xs leading-relaxed lg:block'
      >
        <span>{t('footer.planetarium.brand', { year })}</span>
        <span aria-hidden='true' className='text-border px-1.5'>
          /
        </span>
        <span className='font-serif'>{t('footer.planetarium.motto')}</span>
      </p>
    </aside>
  )
}
