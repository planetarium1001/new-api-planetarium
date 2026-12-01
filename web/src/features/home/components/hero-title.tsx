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
import { useMemo, type Ref } from 'react'

import { buildTitleLayout } from '../lib/title-split'

export interface HeroTitleProps {
  /** id referenced by the hero section's `aria-labelledby`. */
  id: string
  /** Slogan text, already translated. */
  text: string
  titleRef?: Ref<HTMLHeadingElement>
}

/**
 * Serif hero slogan.
 *
 * The slogan is split into per-character spans so the motion engine can nudge
 * individual glyphs near the pointer; the heading itself carries the readable
 * text as its accessible name, and the decorative glyphs are hidden from
 * assistive technology to avoid spelling the sentence out twice.
 */
export function HeroTitle(props: HeroTitleProps) {
  const layout = useMemo(() => buildTitleLayout(props.text), [props.text])

  return (
    <h1
      id={props.id}
      ref={props.titleRef}
      className={[
        'pl-title',
        '.theme-display-title',
        'pl-reveal',
        layout.split ? 'is-split' : 'is-long-form',
      ].join(' ')}
      style={{ animationDelay: '100ms' }}
      aria-label={layout.text}
    >
      {layout.lines.map((line) => (
        <span
          key={line.id}
          className='pl-title-line'
          aria-hidden='true'
          data-landing-line=''
        >
          {line.chars.map((char) => (
            <span
              key={char.id}
              data-landing-char=''
              className={[
                'pl-ch',
                char.accent ? 'is-accent' : '',
                char.punctuation === 'comma' ? 'is-comma' : '',
                char.punctuation === 'end' ? 'is-end' : '',
                char.value === ' ' ? 'is-space' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {char.value}
            </span>
          ))}
        </span>
      ))}
    </h1>
  )
}
