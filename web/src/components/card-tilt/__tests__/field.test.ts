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
 * PRD ac-6, DOM half: one registry, one pointer, one rAF, cached rects.
 *
 * The field must never read layout on `pointermove`, must batch the rect
 * re-reads it cannot avoid (scroll, resize, ResizeObserver) and must also recover
 * when a card *moves without resizing*, because a stale centre tilts towards the
 * wrong side. It must stop the loop once every card is at rest and must zero the
 * cards on pointer leave, blur, `pointercancel` and a hidden document.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TiltField, TILT_RECT_VALIDATION_MS } from '../tilt-field'
import type { TiltRect } from '../tilt-math'
import {
  createFrameDriver,
  pointerEvent,
  resetDocumentHidden,
  setDocumentHidden,
  type FrameDriver,
} from './test-support'

const fields: TiltField[] = []
const elements: HTMLElement[] = []

afterEach(() => {
  for (const field of fields.splice(0)) field.destroy()
  for (const element of elements.splice(0)) element.remove()
  resetDocumentHidden()
  vi.unstubAllGlobals()
})

function createField(): TiltField {
  const field = new TiltField()
  fields.push(field)
  return field
}

interface CardHandle {
  element: HTMLElement
  rect: ReturnType<typeof vi.fn>
  moveTo(rect: TiltRect): void
}

function createCard(
  initial: TiltRect = { left: 100, top: 100, width: 200, height: 120 }
): CardHandle {
  const element = document.createElement('div')
  element.setAttribute('data-card-tilt', '')
  document.body.appendChild(element)
  elements.push(element)
  let rect = initial
  const read = vi.fn((): DOMRect => {
    const value = {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      x: rect.left,
      y: rect.top,
      toJSON: () => rect,
    }
    return value as DOMRect
  })
  element.getBoundingClientRect = read
  return {
    element,
    rect: read,
    moveTo(next) {
      rect = next
    },
  }
}

function rx(element: HTMLElement): number {
  return Number.parseFloat(element.style.getPropertyValue('--tilt-rx') || '0')
}

function ry(element: HTMLElement): number {
  return Number.parseFloat(element.style.getPropertyValue('--tilt-ry') || '0')
}

/** Run frames until the field stops asking for more (max ~2s of frames). */
function runUntilIdle(driver: FrameDriver): void {
  for (let index = 0; index < 140; index += 1) {
    if (driver.pending() === 0) return
    driver.step(1000 / 60)
  }
}

function dispatchPointerCancel(): void {
  window.dispatchEvent(new Event('pointercancel'))
}

describe('tilt field registry', () => {
  it('tracks explicitly registered cards only', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    const unregistered = document.createElement('div')
    unregistered.setAttribute('data-testid', 'table-row')
    document.body.appendChild(unregistered)
    elements.push(unregistered)
    unregistered.getBoundingClientRect = () =>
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

    field.register(card.element)
    field.setPointer(200, 140)
    driver.run(4)

    expect(field.registeredCount).toBe(1)
    expect(field.isRegistered(unregistered)).toBe(false)
    expect(field.isRegistered(card.element)).toBe(true)
    // A row that never registered keeps a clean inline style: no global
    // selector can opt it into the tilt.
    expect(unregistered.style.getPropertyValue('--tilt-rx')).toBe('')
    expect(rx(card.element)).toBeLessThan(0)
  })

  it('caps the registry to keep the frame budget bounded', () => {
    const field = createField()
    for (let index = 0; index < 30; index += 1) {
      field.register(createCard().element)
    }

    expect(field.registeredCount).toBe(24)
  })

  it('unregisters a card and drops its inline transform state', () => {
    const field = createField()
    const driver = createFrameDriver()
    const card = createCard()
    const registration = field.register(card.element)
    field.setPointer(200, 160)
    driver.run(3)

    registration.unregister()

    expect(field.registeredCount).toBe(0)
    expect(card.element.style.getPropertyValue('--tilt-rx')).toBe('')
    expect(card.element.hasAttribute('data-tilt-active')).toBe(false)
  })

  it('stops listening to global pointer events after the last unregister', () => {
    const driver = createFrameDriver()
    const field = createField()
    const registration = field.register(createCard().element)
    registration.unregister()

    window.dispatchEvent(pointerEvent('pointermove', 200, 160))

    expect(driver.rafSpy).not.toHaveBeenCalled()
  })
})

describe('tilt field frames', () => {
  it('does not schedule a frame before the pointer moves', () => {
    const driver = createFrameDriver()
    const field = createField()
    field.register(createCard().element)

    expect(driver.rafSpy).not.toHaveBeenCalled()
    expect(field.isAnimating).toBe(false)
  })

  it('shares one rAF across every card and every pointer move', () => {
    const driver = createFrameDriver()
    const field = createField()
    const first = createCard({ left: 100, top: 100, width: 200, height: 120 })
    const second = createCard({ left: 160, top: 240, width: 200, height: 120 })
    const third = createCard({ left: 240, top: 100, width: 200, height: 120 })
    field.register(first.element)
    field.register(second.element)
    field.register(third.element)

    for (let step = 0; step < 6; step += 1) {
      window.dispatchEvent(pointerEvent('pointermove', 200 + step, 160))
    }

    expect(driver.rafSpy).toHaveBeenCalledTimes(1)
    driver.run(1)
    expect(first.element.style.getPropertyValue('--tilt-rx')).not.toBe('')
    expect(second.element.style.getPropertyValue('--tilt-ry')).not.toBe('')
    expect(third.element.style.getPropertyValue('--tilt-rx')).not.toBe('')
  })

  it('tilts a card when the pointer is merely near it, not over it', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard({ left: 300, top: 300, width: 200, height: 120 })
    field.register(card.element)

    field.setPointer(200, 300)
    driver.run(2)

    expect(rx(card.element)).toBeLessThan(0)
    expect(Math.abs(rx(card.element))).toBeLessThanOrEqual(2)
    expect(card.element.getAttribute('data-tilt-active')).toBe('true')
  })

  it('stays neutral for a pointer outside the neighbouring field', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard({ left: 300, top: 300, width: 200, height: 120 })
    field.register(card.element)

    field.setPointer(600, 600)
    driver.run(3)

    expect(card.element.style.getPropertyValue('--tilt-rx')).toBe('')
    expect(card.element.hasAttribute('data-tilt-active')).toBe(false)
  })

  it('clamps the rendered rotation to two degrees', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)

    field.setPointer(100, 160)
    driver.run(120)

    expect(Math.abs(rx(card.element))).toBeLessThanOrEqual(2)
    expect(Math.abs(ry(card.element))).toBeLessThanOrEqual(2)
  })

  it('stops the loop once every card is at rest', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)
    field.setPointer(200, 160)

    runUntilIdle(driver)

    expect(field.isAnimating).toBe(false)
    expect(driver.pending()).toBe(0)

    field.setPointer(210, 165)
    expect(field.isAnimating).toBe(true)
  })
})

describe('tilt field rect cache', () => {
  it('reads the layout once and never again on pointer moves', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)

    for (let step = 0; step < 12; step += 1) {
      field.setPointer(120 + step * 4, 160 + step)
      driver.run(1)
    }

    expect(card.rect).toHaveBeenCalledTimes(1)
  })

  it('re-reads the rect on scroll and on resize', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)
    field.setPointer(200, 160)
    driver.run(1)
    expect(card.rect).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new Event('scroll'))
    driver.run(1)
    expect(card.rect).toHaveBeenCalledTimes(2)

    window.dispatchEvent(new Event('resize'))
    driver.run(1)
    expect(card.rect).toHaveBeenCalledTimes(3)
  })

  it('re-reads the rect when the card itself resizes', () => {
    const callbacks: (() => void)[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          callbacks.push(callback)
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)
    field.setPointer(200, 160)
    driver.run(1)
    expect(card.rect).toHaveBeenCalledTimes(1)

    for (const callback of callbacks) callback()
    driver.run(1)

    expect(card.rect).toHaveBeenCalledTimes(2)
  })

  it('drops a card that scrolled out of the viewport back to rest', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard({ left: 100, top: 100, width: 200, height: 120 })
    field.register(card.element)
    field.setPointer(200, 140)
    driver.run(60)
    expect(Math.abs(rx(card.element))).toBeGreaterThan(0)

    card.moveTo({ left: 100, top: -600, width: 200, height: 120 })
    window.dispatchEvent(new Event('scroll'))
    runUntilIdle(driver)

    expect(rx(card.element)).toBe(0)
    expect(card.element.hasAttribute('data-tilt-active')).toBe(false)
  })
})

describe('tilt field stale rectangles', () => {
  it('never reads layout inside the pointer listener itself', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)

    window.dispatchEvent(pointerEvent('pointermove', 200, 140))

    expect(card.rect).not.toHaveBeenCalled()

    driver.run(1)
    expect(card.rect).toHaveBeenCalledTimes(1)
  })

  it('tilts to a shifted card when the pointer enters its neighbouring field', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard({ left: 100, top: 100, width: 200, height: 120 })
    field.register(card.element)
    field.setPointer(200, 140)
    driver.run(1)
    expect(card.rect).toHaveBeenCalledTimes(1)
    expect(rx(card.element)).toBeLessThan(0)

    // The card is pushed 200px down without changing its size and without a
    // scroll or a window resize: only a rect re-read can notice the new centre.
    card.moveTo({ left: 100, top: 300, width: 200, height: 120 })
    driver.step(TILT_RECT_VALIDATION_MS + 50)
    field.setPointer(200, 340)
    driver.run(2)

    // The stale centre (200,160) would point the tilt down while the fresh centre
    // (200,360) points it up; the validation pass must run before the target is
    // resolved so the very first frame already uses the new rectangle.
    expect(card.rect).toHaveBeenCalledTimes(2)
    expect(rx(card.element)).toBeLessThan(0)
  })

  it('caps the speculative re-reads while the pointer keeps moving', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)

    const frames = 180
    for (let index = 0; index < frames; index += 1) {
      field.setPointer(140 + (index % 40), 140 + (index % 24))
      driver.step(1000 / 60)
    }

    const elapsedMs = frames * (1000 / 60)
    const maxPasses = 1 + Math.ceil(elapsedMs / TILT_RECT_VALIDATION_MS)
    const reads = card.rect.mock.calls.length

    // A quarter second of stale geometry is acceptable; an unbounded re-read on
    // every frame is not.
    expect(reads).toBeGreaterThan(1)
    expect(reads).toBeLessThanOrEqual(maxPasses)
  })

  it('re-reads when the document box resizes under a still pointer', () => {
    const observers: FakeResizeObserver[] = []
    class FakeResizeObserver {
      readonly targets: Element[] = []
      constructor(private readonly callback: () => void) {
        observers.push(this)
      }
      observe(target: Element): void {
        this.targets.push(target)
      }
      unobserve(): void {}
      disconnect(): void {}
      trigger(): void {
        this.callback()
      }
    }
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)

    const driver = createFrameDriver()
    const field = createField()
    const card = createCard({ left: 100, top: 100, width: 200, height: 120 })
    field.register(card.element)
    field.setPointer(200, 140)
    driver.run(1)
    expect(card.rect).toHaveBeenCalledTimes(1)

    // Content above the card grows: the card is pushed 320px out of the pointer's
    // field without resizing, and the pointer does not move. The document box
    // changing is the only hint, so it must be enough to request a validation.
    card.moveTo({ left: 100, top: 420, width: 200, height: 120 })
    driver.step(TILT_RECT_VALIDATION_MS + 50)
    const contentObserver = observers.find((observer) =>
      observer.targets.includes(document.body)
    )
    expect(contentObserver).toBeDefined()
    contentObserver?.trigger()
    driver.run(2)

    expect(card.rect).toHaveBeenCalledTimes(2)
    runUntilIdle(driver)
    expect(rx(card.element)).toBe(0)
  })

  it('re-reads the cached rectangles when the tab becomes visible again', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)
    field.setPointer(200, 140)
    driver.run(1)
    expect(card.rect).toHaveBeenCalledTimes(1)

    setDocumentHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    card.moveTo({ left: 100, top: 300, width: 200, height: 120 })

    setDocumentHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    driver.run(1)

    expect(card.rect).toHaveBeenCalledTimes(2)
  })
})

describe('tilt field resets', () => {
  it('returns to rest when the pointer leaves the window', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)
    field.setPointer(200, 140)
    driver.run(4)
    expect(Math.abs(rx(card.element))).toBeGreaterThan(0)

    window.dispatchEvent(new Event('pointerleave'))
    runUntilIdle(driver)

    expect(rx(card.element)).toBe(0)
  })

  it('returns to rest when the window loses focus', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)
    field.setPointer(200, 140)
    driver.run(4)

    window.dispatchEvent(new Event('blur'))
    runUntilIdle(driver)

    expect(rx(card.element)).toBe(0)
  })

  it('returns to rest on pointercancel', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)
    field.setPointer(200, 140)
    driver.run(4)

    dispatchPointerCancel()
    runUntilIdle(driver)

    expect(rx(card.element)).toBe(0)
    expect(field.isAnimating).toBe(false)
  })

  it('zeroes the cards immediately when the document becomes hidden', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    field.register(card.element)
    field.setPointer(200, 140)
    driver.run(4)
    expect(Math.abs(rx(card.element))).toBeGreaterThan(0)

    setDocumentHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))

    expect(rx(card.element)).toBe(0)
    expect(field.isAnimating).toBe(false)
    expect(driver.pending()).toBe(0)
  })
})

describe('tilt field accessibility', () => {
  it('leaves click and keyboard focus untouched', () => {
    const driver = createFrameDriver()
    const field = createField()
    const card = createCard()
    const onClick = vi.fn()
    card.element.addEventListener('click', onClick)
    card.element.tabIndex = 0
    field.register(card.element)

    card.element.focus()
    card.element.click()
    driver.run(3)

    expect(onClick).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(card.element)
    expect(card.element.style.getPropertyValue('--tilt-rx')).toBe('')
  })
})
