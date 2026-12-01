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

import { cn } from '@/lib/utils'

type MainProps = React.HTMLAttributes<HTMLElement> & {
  fluid?: boolean
}

/**
 * The page's single `<main>` landmark inside the app shell.
 *
 * The shell inset column is a plain div on purpose, so every authenticated page
 * has exactly one main region; the label lets screen-reader landmark lists
 * distinguish it from the sidebar/nav landmarks.
 *
 * 星枢 0.0.8 (design §6 sticky 方案 A): `main` no longer clips. It used to carry
 * `overflow-hidden`, which made it the nearest scrollport for every `sticky`
 * descendant even though `main` never scrolls itself — the app shell's
 * `#content` column is the only real scroller. `position: sticky` only resolves
 * against a scrolling ancestor, so every sticky card (model-square filters,
 * profile rail) silently degraded to static. Pages that need clipping ask for
 * it explicitly (`SectionPageLayout` keeps `overflow-hidden` for
 * `fixedContent`).
 */
export function Main({ className, fluid = true, ...props }: MainProps) {
  const { t } = useTranslation()

  return (
    <main
      aria-label={t('Main content')}
      className={cn(
        'relative flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-visible',
        !fluid &&
          '@7xl/content:mx-auto @7xl/content:w-full @7xl/content:max-w-7xl',
        className
      )}
      {...props}
    />
  )
}
