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
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'
import { cn } from '@/lib/utils'

interface FooterProps {
  className?: string
}

const NEW_API_FOOTER_ATTRIBUTION_KEY = [
  'footer',
  'new' + 'api',
  'projectAttributionSuffix',
].join('.')

/**
 * AGPL-3.0 §13 + upstream NOTICE §7(b) entries.
 *
 * A deployment that supports remote interaction over a network must offer every
 * remote user the Corresponding Source of the exact version it runs, and the
 * upstream additional terms require the attribution to stay visible in a
 * prominent about / legal / footer location. The source/license entry below plus
 * the `New API` attribution discharge both obligations in one 10px row.
 *
 * The URL pins the release tag on purpose: `check-license-surfaces.mjs` asserts
 * that the tag of every source URL equals `PLANETARIUM_VERSION` in the
 * repository root, so a version bump that forgets one surface fails the gate.
 */
const PLANETARIUM_SOURCE_URL =
  'https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.1'
const PLANETARIUM_RELEASE_VERSION = 'v0.1.0-rc.1'

/**
 * Normalize the runtime version for the `data-source-version` attribute
 * (`/api/status` versions normally arrive bare, e.g. `0.1.0-rc.1+up.…`).
 *
 * 0.0.8 UX feedback: the version is no longer printed in the footer — it stays
 * machine-readable on the anchor so support tooling can correlate a page with
 * the release tag, without adding a second type size to the 10px row.
 */
function formatReleaseVersion(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (value.length === 0) {
    return PLANETARIUM_RELEASE_VERSION
  }
  return /^v/i.test(value) ? value : `v${value}`
}

const FOOTER_LINK_CLASS =
  'text-foreground/85 hover:text-foreground font-medium transition-colors'

// Renders User Agreement / Privacy Policy links inline with the parent's
// copyright row when either is configured in System Settings → Site. Emits
// fragmented siblings so the parent flex container's gap controls spacing.
function LegalLinks() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const items: { key: string; label: string; href: string }[] = []
  if (status?.user_agreement_enabled) {
    items.push({
      key: 'user-agreement',
      label: t('User Agreement'),
      href: '/user-agreement',
    })
  }
  if (status?.privacy_policy_enabled) {
    items.push({
      key: 'privacy-policy',
      label: t('Privacy Policy'),
      href: '/privacy-policy',
    })
  }
  if (items.length === 0) {
    return null
  }
  return (
    <>
      {items.map((item, index) => (
        <Fragment key={item.key}>
          {index > 0 && (
            <span aria-hidden='true' className='text-muted-foreground/30'>
              ·
            </span>
          )}
          <Link
            to={item.href}
            className='hover:text-foreground transition-colors duration-200'
          >
            {item.label}
          </Link>
        </Fragment>
      ))}
    </>
  )
}

/**
 * Corresponding Source + license entry (AGPL-3.0 §13, upstream NOTICE §7(b)).
 *
 * 0.0.8 UX feedback: the row keeps a single entry that names both obligations
 * (`source / license`) and points at the release tag of the published source
 * snapshot; the separate license link and the printed version were removed.
 * `data-source-version` stays on the anchor (running version from `/api/status`,
 * normalized to `v…`, falling back to the release tag in the URL) so the page,
 * the footer and the source tag can still be compared mechanically.
 */
function SourceLinks() {
  const { t } = useTranslation()
  const { status } = useStatus()

  return (
    <a
      href={PLANETARIUM_SOURCE_URL}
      target='_blank'
      rel='noopener noreferrer'
      data-source-version={formatReleaseVersion(status?.version)}
      className={FOOTER_LINK_CLASS}
    >
      {t('footer.planetarium.source')} / {t('footer.planetarium.license')}
    </a>
  )
}

// inline=true returns just the inner span for composition in a parent flex
// row. inline=false wraps in a centered/right-aligned block (default).
function ProjectAttribution(props: { currentYear: number; inline?: boolean }) {
  const { t } = useTranslation()
  // The upstream notice stays a readable link without an underline (0.0.8 UX
  // feedback: the row is one 10px line, and a themed underline made the brand
  // and the source entry look like form controls). It keeps the foreground-mixed
  // ink and gains ink on hover, with the same size and weight as the combined
  // source/license entry. The anchor text is the brand itself and is never
  // translated; href/target/rel and the inline order are unchanged.
  const content = (
    <span>
      &copy; {props.currentYear}{' '}
      <a
        href='https://github.com/QuantumNous/new-api'
        target='_blank'
        rel='noopener noreferrer'
        className={FOOTER_LINK_CLASS}
      >
        {t('New API')}
      </a>
      . {t(NEW_API_FOOTER_ATTRIBUTION_KEY)}
    </span>
  )
  if (props.inline) {
    return content
  }
  return (
    <div className='text-center text-[0.625rem] leading-relaxed text-[color-mix(in_oklab,var(--muted-foreground)_74%,var(--foreground))] sm:text-right'>
      {content}
    </div>
  )
}

/**
 * Single-row site footer.
 *
 * Left: `© {year} Planetarium · 星枢` (13px) followed by the serif motto
 * 星散成流，汇而成枢。 (14px). Right: the optional legal links, the combined
 * corresponding-source / license entry and the upstream attribution
 * `© {year} New API. 版权所有，由项目贡献者设计与开发。` (10px, right aligned,
 * linking to the upstream repository). Desktop keeps one row ≈40.9px tall;
 * below `sm` the attribution wraps onto its own right-aligned line.
 *
 * 星枢 0.0.7 (PRD ac-2) put a 「文档」 entry in this row when `docs_link` was an
 * absolute URL; 0.0.8 UX feedback removed it again — the row is reserved for the
 * legal / source obligations, which must never be pushed out by an optional link.
 *
 * 星枢 0.0.8 (PRD ac-10): `PublicLayout` mounts this footer on every public page
 * (about, legal pages, rankings) instead of only the home page, and the row now
 * carries the Corresponding Source and license entries required by AGPL-3.0 §13
 * and the upstream NOTICE §7(b). The home page keeps rendering its own copy
 * inside the single-screen hero column, so `PublicLayout` skips the layout
 * footer for the `landing` rendition to avoid a duplicate row.
 *
 * An admin-provided `footer_html` still replaces the brand/motto segment and
 * is rendered verbatim, so custom footers keep working; the attribution row is
 * always rendered because the AGPL notice must stay visible.
 */
export function Footer(props: FooterProps) {
  const { t } = useTranslation()
  const { footerHtml } = useSystemConfig()
  const currentYear = new Date().getFullYear()

  return (
    <footer
      className={cn('border-border/40 relative z-10 border-t', props.className)}
    >
      <div className='mx-auto flex w-full max-w-6xl flex-wrap items-start justify-between gap-x-3 gap-y-0.5 px-4 py-[0.5625rem] sm:flex-nowrap sm:items-center sm:px-6 sm:py-[0.6875rem]'>
        {footerHtml ? (
          <div
            className='custom-footer text-muted-foreground max-w-full min-w-0 text-[13px] leading-snug [overflow-wrap:anywhere]'
            dangerouslySetInnerHTML={{ __html: footerHtml }}
          />
        ) : (
          <p className='flex min-w-0 flex-wrap items-baseline gap-x-[0.42em] gap-y-0.5 text-[0.8125rem] leading-[1.3] tracking-[0.02em] text-[color-mix(in_oklab,var(--foreground)_85%,var(--muted-foreground))] sm:flex-nowrap sm:whitespace-nowrap'>
            <span>{t('footer.planetarium.brand', { year: currentYear })}</span>{' '}
            <span
              aria-hidden='true'
              className='text-[color-mix(in_oklab,var(--primary)_56%,var(--muted-foreground))] opacity-[0.78]'
            >
              /
            </span>{' '}
            <span className='font-serif text-[0.875rem] leading-[1.28] tracking-[0.045em] text-[color-mix(in_oklab,var(--muted-foreground)_80%,var(--foreground))]'>
              {t('footer.planetarium.motto')}
            </span>
          </p>
        )}

        <div className='ml-auto flex max-w-full flex-wrap items-center justify-end gap-x-2 gap-y-0.5 text-[0.625rem] leading-[1.45] tracking-[0.025em] text-[color-mix(in_oklab,var(--muted-foreground)_74%,var(--foreground))]'>
          <LegalLinks />
          <SourceLinks />
          <ProjectAttribution currentYear={currentYear} inline />
        </div>
      </div>
    </footer>
  )
}
