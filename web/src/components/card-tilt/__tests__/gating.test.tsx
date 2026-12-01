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
/**
 * Gating half of the tilt (PRD ac-8): the tilt is opt-in per card, it only
 * registers when the theme's "Card motion" preference is on, the device reports
 * `(hover: hover) and (pointer: fine)` and the visitor did not ask for reduced
 * motion. The reduced-motion answer wins over the preference, and the hook never
 * takes clicks, focus or keyboard interaction away.
 */
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CARD_MOTION_ATTRIBUTE } from '../motion-preference'
import { tiltField } from '../tilt-field'
import { TILT_CAPABILITY_QUERY, TILT_REDUCED_MOTION_QUERY } from '../tilt-math'
import {
  isCardTiltEnabled,
  useCardTilt,
  type CardTiltOptions,
} from '../use-card-tilt'
import {
  createFrameDriver,
  pointerEvent,
  type FrameDriver,
} from './test-support'

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.removeAttribute(CARD_MOTION_ATTRIBUTE)
})

function matchesCapability(
  query: string,
  input: { finePointer: boolean; reducedMotion: boolean }
): boolean {
  if (query === TILT_CAPABILITY_QUERY) return input.finePointer
  if (query === TILT_REDUCED_MOTION_QUERY) return input.reducedMotion
  return false
}

/** Report exactly the given media features, nothing else. */
function stubCapabilities(input: {
  finePointer: boolean
  reducedMotion: boolean
}): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matchesCapability(query, input),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }))
}

/**
 * Mirror what `ThemeCustomizationProvider` writes on `<body>`. The tilt reads the
 * attribute rather than a React context, so every test that expects motion has
 * to opt in the same way the sheet does.
 */
function stubCardMotion(value: 'off' | 'on'): void {
  document.body.setAttribute(CARD_MOTION_ATTRIBUTE, value)
}

interface TiltCardProps {
  options?: CardTiltOptions
  onClick?: () => void
}

function TiltCard(props: TiltCardProps) {
  const tiltRef = useCardTilt(props.options)
  return (
    <div
      ref={tiltRef}
      role='button'
      tabIndex={0}
      onClick={props.onClick}
      data-testid='tilt-card'
    >
      card
    </div>
  )
}

function tiltRect(element: HTMLElement): void {
  element.getBoundingClientRect = () =>
    ({
      left: 100,
      top: 100,
      width: 200,
      height: 120,
      right: 300,
      bottom: 220,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    }) as DOMRect
}

function rotateX(element: HTMLElement): number {
  return Number.parseFloat(element.style.getPropertyValue('--tilt-rx') || '0')
}

describe('tilt capability gating', () => {
  it('requires motion on, a fine pointer and no reduced-motion preference', () => {
    expect(
      isCardTiltEnabled({
        motionOn: true,
        finePointer: true,
        reducedMotion: false,
      })
    ).toBe(true)
    // The theme default is `off`: the card must not move unless asked.
    expect(
      isCardTiltEnabled({
        motionOn: false,
        finePointer: true,
        reducedMotion: false,
      })
    ).toBe(false)
    expect(
      isCardTiltEnabled({
        motionOn: true,
        finePointer: false,
        reducedMotion: false,
      })
    ).toBe(false)
    expect(
      isCardTiltEnabled({
        motionOn: true,
        finePointer: true,
        reducedMotion: true,
      })
    ).toBe(false)
    expect(
      isCardTiltEnabled({
        motionOn: true,
        finePointer: true,
        reducedMotion: false,
        disabled: true,
      })
    ).toBe(false)
  })

  it('does not register the card for a reduced-motion visitor', () => {
    stubCapabilities({ finePointer: true, reducedMotion: true })
    stubCardMotion('on')

    render(<TiltCard />)

    expect(screen.getByTestId('tilt-card')).not.toHaveAttribute(
      'data-card-tilt'
    )
    expect(tiltField.registeredCount).toBe(0)
  })

  it('does not register the card on a coarse pointer', () => {
    stubCapabilities({ finePointer: false, reducedMotion: false })
    stubCardMotion('on')

    render(<TiltCard />)

    expect(screen.getByTestId('tilt-card')).not.toHaveAttribute(
      'data-card-tilt'
    )
    expect(tiltField.registeredCount).toBe(0)
  })

  it('does not register the card while the motion preference is off', () => {
    stubCapabilities({ finePointer: true, reducedMotion: false })
    stubCardMotion('off')

    render(<TiltCard />)

    expect(screen.getByTestId('tilt-card')).not.toHaveAttribute(
      'data-card-tilt'
    )
    expect(tiltField.registeredCount).toBe(0)
  })

  it('registers and releases the card on a fine pointer', () => {
    stubCapabilities({ finePointer: true, reducedMotion: false })
    stubCardMotion('on')
    const { unmount } = render(<TiltCard />)

    expect(screen.getByTestId('tilt-card')).toHaveAttribute(
      'data-card-tilt',
      ''
    )
    expect(tiltField.registeredCount).toBe(1)

    unmount()

    expect(tiltField.registeredCount).toBe(0)
  })

  it('honours the per-card disabled option', () => {
    stubCapabilities({ finePointer: true, reducedMotion: false })
    stubCardMotion('on')

    render(<TiltCard options={{ disabled: true }} />)

    expect(screen.getByTestId('tilt-card')).not.toHaveAttribute(
      'data-card-tilt'
    )
    expect(tiltField.registeredCount).toBe(0)
  })
})

describe('tilt interaction safety', () => {
  it('keeps the card clickable and focusable', () => {
    stubCapabilities({ finePointer: true, reducedMotion: false })
    stubCardMotion('on')
    const onClick = vi.fn()
    render(<TiltCard onClick={onClick} />)
    const card = screen.getByRole('button')

    card.focus()
    card.click()

    expect(onClick).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(card)
  })

  it('does not tilt a card that is only keyboard focused', () => {
    stubCapabilities({ finePointer: true, reducedMotion: false })
    stubCardMotion('on')
    const driver: FrameDriver = createFrameDriver()
    render(<TiltCard />)
    const card = screen.getByRole('button')
    tiltRect(card)

    card.focus()
    driver.run(4)

    expect(rotateX(card)).toBe(0)
    expect(card).not.toHaveAttribute('data-tilt-active')
    expect(driver.rafSpy).not.toHaveBeenCalled()
  })

  it('tilts a registered card once the pointer enters the neighbouring field', () => {
    stubCapabilities({ finePointer: true, reducedMotion: false })
    stubCardMotion('on')
    const driver = createFrameDriver()
    render(<TiltCard />)
    const card = screen.getByRole('button')
    tiltRect(card)

    window.dispatchEvent(pointerEvent('pointermove', 200, 140))
    driver.run(4)

    expect(rotateX(card)).toBeLessThan(0)
    expect(card).toHaveAttribute('data-tilt-active', 'true')
  })

  it('stops listening to the pointer after the card unmounts', () => {
    stubCapabilities({ finePointer: true, reducedMotion: false })
    stubCardMotion('on')
    const driver = createFrameDriver()
    const { unmount } = render(<TiltCard />)

    unmount()
    window.dispatchEvent(pointerEvent('pointermove', 200, 140))

    expect(driver.rafSpy).not.toHaveBeenCalled()
    expect(tiltField.registeredCount).toBe(0)
  })
})
