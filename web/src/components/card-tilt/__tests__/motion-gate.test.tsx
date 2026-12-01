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
 * The "Card motion" axis reaches the tilt through `<body data-card-motion>`
 * (PRD ac-8): the default is off, so cards stay still and nothing registers; an
 * explicit `on` registers every card; flipping the preference hot-swaps a card
 * that is already mounted; and a reduced-motion visitor stays still even with
 * motion enabled.
 */
import { act, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  CARD_MOTION_ATTRIBUTE,
  parseCardMotionPreference,
  readCardMotionPreference,
  useCardMotionPreference,
} from '../motion-preference'
import { tiltField } from '../tilt-field'
import { TILT_CAPABILITY_QUERY, TILT_REDUCED_MOTION_QUERY } from '../tilt-math'
import { useCardTilt } from '../use-card-tilt'

/** A card wired exactly like a production card (dashboard tiles, pricing). */
function TiltCard() {
  const tiltRef = useCardTilt()
  return (
    <div ref={tiltRef} data-testid='tilt-card'>
      card
    </div>
  )
}

/** Answer the two capability queries; everything else is `false`. */
function matchesCapability(query: string, reducedMotion: boolean): boolean {
  if (query === TILT_CAPABILITY_QUERY) return true
  if (query === TILT_REDUCED_MOTION_QUERY) return reducedMotion
  return false
}

/** Report a fine pointer with the given reduced-motion answer. */
function stubCapabilities(reducedMotion: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matchesCapability(query, reducedMotion),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }))
}

function setCardMotion(value: 'off' | 'on' | null): void {
  if (value === null) {
    document.body.removeAttribute(CARD_MOTION_ATTRIBUTE)
    return
  }
  document.body.setAttribute(CARD_MOTION_ATTRIBUTE, value)
}

beforeEach(() => {
  setCardMotion(null)
})

afterEach(() => {
  vi.unstubAllGlobals()
  setCardMotion(null)
})

describe('card motion preference parsing', () => {
  it('treats only the explicit opt-in as on', () => {
    expect(parseCardMotionPreference('on')).toBe('on')
    expect(parseCardMotionPreference('off')).toBe('off')
    expect(parseCardMotionPreference(null)).toBe('off')
    expect(parseCardMotionPreference(undefined)).toBe('off')
    expect(parseCardMotionPreference('ON')).toBe('off')
    expect(parseCardMotionPreference('')).toBe('off')
  })

  it('reads the preference from the body attribute the provider writes', () => {
    expect(readCardMotionPreference()).toBe('off')

    setCardMotion('on')
    expect(readCardMotionPreference()).toBe('on')

    setCardMotion('off')
    expect(readCardMotionPreference()).toBe('off')
  })

  it('defaults to off when the provider never mounted', () => {
    // An error route or a component rendered outside the provider has no
    // attribute at all; that must read as the theme default, not as enabled.
    expect(document.body.hasAttribute(CARD_MOTION_ATTRIBUTE)).toBe(false)
    expect(readCardMotionPreference()).toBe('off')
  })
})

describe('card tilt follows the card motion preference', () => {
  it('does not register a card while motion is off (the default)', () => {
    stubCapabilities(false)

    render(<TiltCard />)

    expect(screen.getByTestId('tilt-card')).not.toHaveAttribute(
      'data-card-tilt'
    )
    expect(tiltField.registeredCount).toBe(0)
  })

  it('registers a card once the preference is on', () => {
    stubCapabilities(false)
    setCardMotion('on')

    render(<TiltCard />)

    expect(screen.getByTestId('tilt-card')).toHaveAttribute(
      'data-card-tilt',
      ''
    )
    expect(tiltField.registeredCount).toBe(1)
  })

  it('keeps a reduced-motion visitor still even with motion on', () => {
    stubCapabilities(true)
    setCardMotion('on')

    render(<TiltCard />)

    // The capability gate outranks the preference: the sheet can say "On" and
    // the OS can still forbid motion.
    expect(screen.getByTestId('tilt-card')).not.toHaveAttribute(
      'data-card-tilt'
    )
    expect(tiltField.registeredCount).toBe(0)
  })

  it('hot-swaps an already mounted card when the preference flips', async () => {
    stubCapabilities(false)
    render(<TiltCard />)
    const card = screen.getByTestId('tilt-card')
    expect(tiltField.registeredCount).toBe(0)

    await act(async () => {
      setCardMotion('on')
    })
    expect(card).toHaveAttribute('data-card-tilt', '')
    expect(tiltField.registeredCount).toBe(1)

    await act(async () => {
      setCardMotion('off')
    })
    expect(card).not.toHaveAttribute('data-card-tilt')
    expect(tiltField.registeredCount).toBe(0)
  })

  it('re-renders consumers with the parsed preference', async () => {
    setCardMotion('on')
    const { result } = renderHook(() => useCardMotionPreference())

    expect(result.current).toBe('on')

    await act(async () => {
      setCardMotion('off')
    })
    expect(result.current).toBe('off')
  })
})
