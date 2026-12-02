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

const UPSTREAM_REPOSITORY_URL = 'https://github.com/QuantumNous/new-api'
const UPSTREAM_ORGANIZATION_URL = 'https://github.com/QuantumNous'
const UPSTREAM_LICENSE_URL =
  'https://github.com/QuantumNous/new-api/blob/main/LICENSE'
const ONE_API_REPOSITORY_URL = 'https://github.com/songquanpeng/one-api'
const ONE_API_AUTHOR_URL = 'https://github.com/songquanpeng'

/**
 * Corresponding Source entry (AGPL-3.0 §13, PRD ac-10).
 *
 * Pins the release tag of the published source snapshot. The visible short
 * version (`0.1.0-rc.4`) is what people read; the exact running string from
 * `/api/status` (`v0.1.0-rc.4+up.04dfcbb`, falling back to the release tag) is
 * kept beside it as small machine text and on `data-source-version`, so the
 * page, the footer and the source tag can be compared directly.
 * `check-license-surfaces.mjs` asserts the tag matches `PLANETARIUM_VERSION`.
 */
const PLANETARIUM_SOURCE_URL =
  'https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.4'
const PLANETARIUM_RELEASE_VERSION = 'v0.1.0-rc.4'

/**
 * Upstream NOTICE §7(b) requires this exact English sentence to stay visible in
 * a prominent about / legal / footer / attribution location. It is a legal
 * notice, not interface copy: keep it untranslated and outside `t()`, and keep
 * the sentence on one line so `check-license-surfaces.mjs` can assert it.
 */
const UPSTREAM_ATTRIBUTION_SENTENCE =
  'Frontend design and development by New API contributors.'

const UPSTREAM_LINK_CLASS =
  'text-primary font-medium underline-offset-4 hover:underline'

interface ForkNoticeProps {
  /** Running version from `/api/status`, e.g. `v0.1.0-rc.4+up.04dfcbb`. */
  runtimeVersion?: string
}

/** `/api/status` versions normally arrive bare; normalize the display to `v…`. */
function formatReleaseVersion(raw: string | undefined): string {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (value.length === 0) {
    return PLANETARIUM_RELEASE_VERSION
  }
  return /^v/i.test(value) ? value : `v${value}`
}

/**
 * `v0.1.0-rc.4+up.04dfcbb` → `0.1.0-rc.4`: the release form people read, with
 * the `v` prefix and the `+up.<baseline>` build metadata removed.
 */
function formatShortVersion(version: string): string {
  return version.replace(/^v/i, '').replace(/\+up\..*$/i, '')
}

/**
 * Fork modifications notice for the About page.
 *
 * Keeps the AGPL obligations visible: states that this deployment is a fork of
 * `QuantumNous/new-api`, lists what the fork changes, and links the upstream
 * repository, organization and license. Rendered on the About page in addition
 * to whatever content the administrator configured.
 */
export function ForkNotice(props: ForkNoticeProps) {
  const { t } = useTranslation()
  const version = formatReleaseVersion(props.runtimeVersion)
  const shortVersion = formatShortVersion(version)

  const modifications = [
    {
      title: t('Brand identity'),
      description: t(
        'Planetarium · 星枢 branding replaces the upstream name, logo, and site metadata.'
      ),
    },
    {
      title: t('Theme system'),
      description: t(
        'Four theme families (Planetarium, Catppuccin, Tokyo Night, and Terracotta), each with light and dark flavors, persisted in a cookie.'
      ),
    },
    {
      title: t('Application shell and navigation'),
      description: t(
        'The public top bar keeps only the brand and the theme switch; the documentation entry lives in the footer and renders only when an absolute external link is configured; the console identity entry points (profile, security, wallet, system settings, and sign out) are consolidated into the sidebar account card.'
      ),
    },
    {
      title: t('Home page'),
      description: t(
        'The home page is a single-screen hero with the slogan, a one-line description, and one call to action that opens the console.'
      ),
    },
  ]

  return (
    <section
      aria-labelledby='fork-notice-title'
      className='border-border/60 mx-auto w-full max-w-6xl border-t px-4 py-8'
    >
      <h2 id='fork-notice-title' className='text-lg font-semibold'>
        {t('Modification notes')}
      </h2>
      <p className='text-muted-foreground mt-2 text-sm leading-relaxed'>
        {t(
          'This site runs a customized fork of New API. The following changes are applied on top of the upstream project.'
        )}
      </p>

      <dl className='mt-4 grid gap-3 sm:grid-cols-2'>
        {modifications.map((item) => (
          <div
            key={item.title}
            className='border-border/60 bg-muted/20 rounded-xl border px-4 py-3'
          >
            <dt className='text-sm font-medium'>{item.title}</dt>
            <dd className='text-muted-foreground mt-1 text-sm leading-relaxed'>
              {item.description}
            </dd>
          </div>
        ))}
      </dl>

      <p className='text-muted-foreground mt-6 text-sm leading-relaxed'>
        {t(
          'This project is a fork of QuantumNous/new-api and follows the AGPLv3 license.'
        )}
      </p>
      <ul className='mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm'>
        <li>
          <a
            href={UPSTREAM_REPOSITORY_URL}
            target='_blank'
            rel='noopener noreferrer'
            className={UPSTREAM_LINK_CLASS}
          >
            {t('New API')}
          </a>
        </li>
        <li>
          <a
            href={UPSTREAM_ORGANIZATION_URL}
            target='_blank'
            rel='noopener noreferrer'
            className={UPSTREAM_LINK_CLASS}
          >
            {t('QuantumNous')}
          </a>
        </li>
        <li>
          <a
            href={UPSTREAM_LICENSE_URL}
            target='_blank'
            rel='noopener noreferrer'
            className={UPSTREAM_LINK_CLASS}
          >
            {t('AGPL v3.0 License')}
          </a>
        </li>
      </ul>

      {/* Legal notices stay outside the admin-configured about content: the
          corresponding-source entry, the §7(b) attribution sentence (English,
          untranslated) and the One API (MIT) attribution are rendered on every
          About page. */}
      <div className='border-border/60 bg-muted/20 mt-6 rounded-xl border px-4 py-3'>
        <p className='flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm leading-relaxed'>
          <a
            href={PLANETARIUM_SOURCE_URL}
            target='_blank'
            rel='noopener noreferrer'
            data-source-version={version}
            className={UPSTREAM_LINK_CLASS}
          >
            {t('about.legal.correspondingSource')}
          </a>{' '}
          <span className='text-foreground font-mono text-xs'>
            {shortVersion}
          </span>
          <span className='text-muted-foreground font-mono text-[0.6875rem]'>
            {version}
          </span>
        </p>
        <p
          lang='en'
          className='text-muted-foreground mt-2 text-sm leading-relaxed'
        >
          {UPSTREAM_ATTRIBUTION_SENTENCE}
        </p>
        <p className='text-muted-foreground mt-1 text-sm leading-relaxed'>
          <a
            href={ONE_API_REPOSITORY_URL}
            target='_blank'
            rel='noopener noreferrer'
            className={UPSTREAM_LINK_CLASS}
          >
            {t('One API')}
          </a>{' '}
          © 2023{' '}
          <a
            href={ONE_API_AUTHOR_URL}
            target='_blank'
            rel='noopener noreferrer'
            className={UPSTREAM_LINK_CLASS}
          >
            {t('JustSong')}
          </a>{' '}
          (MIT)
        </p>
      </div>
    </section>
  )
}
