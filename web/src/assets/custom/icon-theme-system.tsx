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
import { useId, type SVGProps } from 'react'

/**
 * "System" appearance of the theme sheet.
 *
 * The card sits in the same radiogroup as {@link IconThemeLight} and
 * {@link IconThemeDark}, so it has to be the *same* mini window: one rounded page
 * plate (`#d9d9d9` shell, `rx 3.5`), one inset content area and the same dashboard
 * glyphs. What makes it "system" is the light/dark split: the page is painted in
 * the light palette, then the same page is painted again in the dark palette and
 * clipped to the right half, so one glance reads "light *and* dark". The split is
 * vertical rather than diagonal on purpose: a diagonal leaves a thin light
 * triangle in one corner, which at 24px reads as a folded page corner instead of
 * a second appearance.
 *
 * Everything is a fixed neutral from the two sibling icons — no `primary`
 * tokens, no `rounded-md` crop, no `group-data-unchecked:` colour flip — which is
 * what keeps the three cards isomorphic at the 24px (`h-6`) sheet size. The only
 * dark ink is the night icon's own palette (`#1d2b3f` shell, `#0d1628` content,
 * `#2a62bc` bars, `#2f5491` pie, `#17273f` plate).
 */
export function IconThemeSystem(props: SVGProps<SVGSVGElement>) {
  // Clip ids must stay unique: the sheet can render this card more than once
  // (and both the page plate and the half-page split need their own clip).
  const uid = useId().replaceAll(/[^a-zA-Z0-9_-]/g, '')
  const pageClipId = `icon-theme-system-page-${uid}`
  const nightClipId = `icon-theme-system-night-${uid}`

  return (
    <svg
      data-name='icon-theme-system'
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 79.86 51.14'
      {...props}
    >
      <defs>
        <clipPath id={pageClipId}>
          <rect x={0.03} y={0} width={79.83} height={51.14} rx={4} ry={4} />
        </clipPath>
        <clipPath id={nightClipId}>
          {/* Right half of the page: the night appearance takes over from the
              vertical centre, so both halves show the same window. */}
          <rect x={39.93} y={0} width={39.93} height={51.14} />
        </clipPath>
      </defs>
      <g fill='#d9d9d9'>
        <rect x={0.53} y={0.5} width={78.83} height={50.14} rx={3.5} ry={3.5} />
        <path d='M75.86 1c1.65 0 3 1.35 3 3v43.14c0 1.65-1.35 3-3 3H4.03c-1.65 0-3-1.35-3-3V4c0-1.65 1.35-3 3-3h71.83m0-1H4.03c-2.21 0-4 1.79-4 4v43.14c0 2.21 1.79 4 4 4h71.83c2.21 0 4-1.79 4-4V4c0-2.21-1.79-4-4-4z' />
      </g>
      <path
        d='M22.88 0h52.97c2.21 0 4 1.79 4 4v43.14c0 2.21-1.79 4-4 4H22.88V0z'
        fill='#ecedef'
      />
      <circle cx={6.7} cy={7.04} r={3.54} fill='#fff' />
      <path
        d='M18.12 6.39h-5.87c-.6 0-1.09-.45-1.09-1s.49-1 1.09-1h5.87c.6 0 1.09.45 1.09 1s-.49 1-1.09 1zM16.55 9.77h-4.24c-.55 0-1-.45-1-1s.45-1 1-1h4.24c.55 0 1 .45 1 1s-.45 1-1 1zM18.32 17.37H4.59c-.69 0-1.25-.47-1.25-1.05s.56-1.05 1.25-1.05h13.73c.69 0 1.25.47 1.25 1.05s-.56 1.05-1.25 1.05zM15.34 21.26h-11c-.55 0-1-.41-1-.91s.45-.91 1-.91h11c.55 0 1 .41 1 .91s-.45.91-1 .91zM16.46 25.57H4.43c-.6 0-1.09-.44-1.09-.98s.49-.98 1.09-.98h12.03c.6 0 1.09.44 1.09.98s-.49.98-1.09.98z'
        fill='#fff'
      />
      <g fill='#c0c4c4'>
        <rect
          x={33.36}
          y={19.73}
          width={2.75}
          height={3.42}
          rx={0.33}
          ry={0.33}
          opacity={0.32}
        />
        <rect
          x={29.64}
          y={16.57}
          width={2.75}
          height={6.58}
          rx={0.33}
          ry={0.33}
          opacity={0.44}
        />
        <rect
          x={37.16}
          y={14.44}
          width={2.75}
          height={8.7}
          rx={0.33}
          ry={0.33}
          opacity={0.53}
        />
        <rect
          x={41.19}
          y={10.75}
          width={2.75}
          height={12.4}
          rx={0.33}
          ry={0.33}
          opacity={0.53}
        />
      </g>
      <circle cx={62.74} cy={16.32} r={8} fill='#fff' />
      <g fill='#d9d9d9'>
        <path d='M63.62 15.82L67 10.15c.93.64 1.7 1.48 2.26 2.47.56.98.89 2.08.96 3.21h-6.6z' />
        <path d='M67.14 10.88a6.977 6.977 0 012.52 4.44h-5.17l2.65-4.44m-.31-1.43l-4.1 6.87h8c0-1.39-.36-2.75-1.04-3.95s-1.67-2.21-2.86-2.92z' />
      </g>
      <rect
        x={29.64}
        y={27.75}
        width={41.62}
        height={18.62}
        rx={1.69}
        ry={1.69}
        fill='#fff'
      />
      <g clipPath={`url(#${pageClipId})`}>
        <g clipPath={`url(#${nightClipId})`}>
          <rect x={0} y={0} width={79.86} height={51.14} fill='#1d2b3f' />
          <path
            d='M22.88 0h52.97c2.21 0 4 1.79 4 4v43.14c0 2.21-1.79 4-4 4H22.88V0z'
            fill='#0d1628'
          />
          <g fill='#2a62bc'>
            <rect
              x={33.36}
              y={19.73}
              width={2.75}
              height={3.42}
              rx={0.33}
              ry={0.33}
              opacity={0.32}
            />
            <rect
              x={29.64}
              y={16.57}
              width={2.75}
              height={6.58}
              rx={0.33}
              ry={0.33}
              opacity={0.44}
            />
            <rect
              x={37.16}
              y={14.44}
              width={2.75}
              height={8.7}
              rx={0.33}
              ry={0.33}
              opacity={0.53}
            />
            <rect
              x={41.19}
              y={10.75}
              width={2.75}
              height={12.4}
              rx={0.33}
              ry={0.33}
              opacity={0.53}
            />
          </g>
          <circle cx={62.74} cy={16.32} r={8} fill='#2f5491' opacity={0.5} />
          <path
            d='M62.74 16.32l4.1-6.87c1.19.71 2.18 1.72 2.86 2.92s1.04 2.57 1.04 3.95h-8z'
            fill='#2f5491'
            opacity={0.74}
          />
          <rect
            x={29.64}
            y={27.75}
            width={41.62}
            height={18.62}
            rx={1.69}
            ry={1.69}
            fill='#17273f'
          />
        </g>
      </g>
    </svg>
  )
}
