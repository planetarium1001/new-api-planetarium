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
import {
  Children,
  isValidElement,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react'

import { Main } from './main'
import { PageFooterProvider } from './page-footer'

type SlotProps = { children?: ReactNode }

type SectionHeadingLevel = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'

type SectionPageLayoutTitleProps = SlotProps & {
  /**
   * Heading level of the page title. Defaults to `h1`: every page built on
   * `SectionPageLayout` must expose exactly one top-level heading.
   */
  as?: SectionHeadingLevel
}

function SectionPageLayoutTitle(_props: SectionPageLayoutTitleProps) {
  return null
}
SectionPageLayoutTitle.displayName = 'SectionPageLayout.Title'

function SectionPageLayoutActions(_props: SlotProps) {
  return null
}
SectionPageLayoutActions.displayName = 'SectionPageLayout.Actions'

function SectionPageLayoutContent(_props: SlotProps) {
  return null
}
SectionPageLayoutContent.displayName = 'SectionPageLayout.Content'

function SectionPageLayoutBreadcrumb(_props: SlotProps) {
  return null
}
SectionPageLayoutBreadcrumb.displayName = 'SectionPageLayout.Breadcrumb'

export type SectionPageLayoutProps = {
  children: ReactNode
  fixedContent?: boolean
  stackActionsOnMobile?: boolean
}

export function SectionPageLayout(props: SectionPageLayoutProps) {
  const [footerContainer, setFooterContainer] = useState<HTMLDivElement | null>(
    null
  )

  let title: ReactNode = null
  let titleAs: SectionHeadingLevel = 'h1'
  let actions: ReactNode = null
  let content: ReactNode = null
  let breadcrumb: ReactNode = null

  Children.forEach(props.children, (node) => {
    if (!isValidElement(node)) return
    const child = node as ReactElement<SlotProps>
    if (child.type === SectionPageLayoutTitle) {
      const titleChild = child as ReactElement<SectionPageLayoutTitleProps>
      title = titleChild.props.children
      titleAs = titleChild.props.as ?? 'h1'
    } else if (child.type === SectionPageLayoutActions) {
      actions = child.props.children
    } else if (child.type === SectionPageLayoutContent) {
      content = child.props.children
    } else if (child.type === SectionPageLayoutBreadcrumb) {
      breadcrumb = child.props.children
    }
  })

  const hasHeader = breadcrumb != null || title != null || actions != null
  const TitleTag = titleAs

  return (
    <PageFooterProvider container={footerContainer}>
      {/* `Main` is `overflow-visible` by default (sticky 方案 A, 星枢 0.0.8);
          fixed-content pages keep their historical clipping explicitly so the
          table/plugin pages do not start letting content spill. */}
      <Main className={props.fixedContent ? 'overflow-hidden' : undefined}>
        {hasHeader && (
          <div className='shrink-0 px-[var(--app-gutter,0.75rem)] pt-3 pb-2.5 sm:pt-5 sm:pb-3'>
            {breadcrumb != null && (
              <div className='mb-2 sm:mb-3'>{breadcrumb}</div>
            )}
            <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:gap-x-4'>
              {title != null && (
                <div
                  className={
                    props.stackActionsOnMobile
                      ? 'min-w-0 flex-1 max-sm:basis-full'
                      : 'min-w-0 flex-1'
                  }
                >
                  <TitleTag className='truncate text-base font-bold tracking-tight sm:text-lg'>
                    {title}
                  </TitleTag>
                </div>
              )}
              {actions != null && (
                <div className='flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 sm:gap-x-4'>
                  {actions}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 星枢 0.0.8 (design §6 sticky 方案 A): the section body is not a scroll
            column — `#content` in the shell is the only scroller. The old
            `overflow-auto` never scrolled (height followed the content), yet it
            became the nearest scrollport and disabled every `sticky` card under
            it. Fixed-content pages keep `overflow-hidden` so tables still clip. */}
        <div
          data-slot='section-page-content'
          className={
            props.fixedContent
              ? 'min-h-0 flex-1 overflow-hidden px-[var(--app-gutter,0.75rem)] pt-1 pb-3 sm:pt-1.5 sm:pb-4'
              : 'min-h-0 flex-1 overflow-visible px-[var(--app-gutter,0.75rem)] pt-1 pb-3 sm:pt-1.5 sm:pb-4'
          }
        >
          {content}
        </div>

        <div
          ref={setFooterContainer}
          className='bg-background/80 shrink-0 border-t px-[var(--app-gutter,0.75rem)] py-2.5 backdrop-blur-sm empty:hidden sm:py-3'
        />
      </Main>
    </PageFooterProvider>
  )
}

SectionPageLayout.Title = SectionPageLayoutTitle
SectionPageLayout.Actions = SectionPageLayoutActions
SectionPageLayout.Content = SectionPageLayoutContent
SectionPageLayout.Breadcrumb = SectionPageLayoutBreadcrumb
