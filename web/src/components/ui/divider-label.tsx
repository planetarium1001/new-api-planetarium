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
import { cn } from '@/lib/utils'

type DividerLabelProps = {
  children: React.ReactNode
  className?: string
  labelClassName?: string
}

/**
 * A labelled rule: text centred between two hairlines.
 *
 * The label deliberately paints **no** background. The old pattern — an
 * absolutely positioned line with a `bg-background` label on top — only looks
 * right when the label's fill matches the surface behind it, and that cannot be
 * expressed with a token: 11 of the 12 flavors define `--background` darker
 * than `--card`/`--popover`, while `latte` is the opposite (its card is the
 * darker surface). So whichever token the label painted, it was a visible
 * rectangle on at least one flavor — darker than a `bg-popover` dialog or the
 * auth glass panel, lighter than a Latte card.
 *
 * Letting the rules stop short of the text keeps the divider surface-agnostic:
 * nothing here has to know whether it sits on `--background`, `--popover`, a
 * glass panel or a card face. It also means a future flavor cannot reintroduce
 * the defect by changing the relative darkness of two surface tokens.
 *
 * Both rules are decorative (`aria-hidden`), so the text stays the only thing
 * an assistive technology announces, and the component renders nothing
 * focusable.
 */
function DividerLabel(props: DividerLabelProps) {
  return (
    <div
      data-slot='divider-label'
      className={cn('flex items-center gap-2', props.className)}
    >
      <span className='flex-1 border-t' aria-hidden='true' />
      <span
        data-slot='divider-label-text'
        className={cn(
          'text-muted-foreground text-xs tracking-wide uppercase',
          props.labelClassName
        )}
      >
        {props.children}
      </span>
      <span className='flex-1 border-t' aria-hidden='true' />
    </div>
  )
}

export { DividerLabel }
export type { DividerLabelProps }
