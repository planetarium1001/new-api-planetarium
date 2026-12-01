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
 * PRD ac-3 and the lifecycle half of ac-4: reduced motion paints one static
 * frame with zero rAF, a hidden page pauses the loop, and the app cadence caps
 * the frame rate at 30fps.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  AmbientMotion,
  APP_CADENCE_FPS,
  cadenceIntervalMs,
} from '../lib/ambient-motion'
import { MotionCoordinator } from '../lib/motion-coordinator'
import {
  createFrameDriver,
  installCanvasStubHooks,
  pointerEvent,
  resetDocumentHidden,
  setDocumentHidden,
} from './test-support'

installCanvasStubHooks()

const engines: AmbientMotion[] = []

afterEach(() => {
  for (const engine of engines.splice(0)) engine.destroy()
  resetDocumentHidden()
  vi.useRealTimers()
})

function createFakeRenderer() {
  return {
    ready: true,
    init: vi.fn(),
    refreshPalette: vi.fn(),
    resize: vi.fn(),
    frame: vi.fn(),
    drawStatic: vi.fn(),
    burst: vi.fn(),
    destroy: vi.fn(),
    setDensity: vi.fn(),
    setInteractive: vi.fn(),
  }
}

type FakeRenderer = ReturnType<typeof createFakeRenderer>

function createEngine(
  renderer: FakeRenderer,
  options: {
    reducedMotion?: boolean
    cadenceFps?: number
    coordinator?: MotionCoordinator
    glowTarget?: HTMLElement | null
    viewportTarget?: HTMLElement | null
    interactive?: boolean
  } = {}
): AmbientMotion {
  const engine = new AmbientMotion({
    dustCanvas: document.createElement('canvas'),
    inkCanvas: document.createElement('canvas'),
    renderer,
    coordinator: options.coordinator ?? new MotionCoordinator(),
    reducedMotion: options.reducedMotion ?? false,
    cadenceFps: options.cadenceFps,
    glowTarget: options.glowTarget ?? null,
    viewportTarget: options.viewportTarget ?? null,
    interactive: options.interactive,
  })
  engines.push(engine)
  engine.init()
  return engine
}

function dispatchVisibilityChange(): void {
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('reduced motion', () => {
  it('paints the resting frame and schedules no frame at all', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    const engine = createEngine(renderer, { reducedMotion: true })

    engine.start()

    expect(renderer.init).toHaveBeenCalledTimes(1)
    expect(driver.rafSpy).not.toHaveBeenCalled()
    expect(engine.isRunning).toBe(false)
    expect(renderer.frame).not.toHaveBeenCalled()
  })

  it('cancels a running loop when the visitor turns reduced motion on', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    const engine = createEngine(renderer, { cadenceFps: 60 })

    engine.start()
    driver.run(3)
    const framesBefore = renderer.frame.mock.calls.length
    expect(framesBefore).toBeGreaterThan(0)

    engine.setReducedMotion(true)

    expect(driver.cafSpy).toHaveBeenCalled()
    expect(renderer.drawStatic).toHaveBeenCalled()
    expect(driver.pending()).toBe(0)

    driver.run(5)
    expect(renderer.frame).toHaveBeenCalledTimes(framesBefore)
  })

  it('resumes the loop when the preference is turned off again', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    const engine = createEngine(renderer, { reducedMotion: true })
    engine.start()
    driver.run(2)
    expect(renderer.frame).not.toHaveBeenCalled()

    engine.setReducedMotion(false)
    driver.run(2)

    expect(renderer.frame).toHaveBeenCalled()
  })
})

describe('page visibility', () => {
  it('stops the loop while the document is hidden and resumes when visible', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    const engine = createEngine(renderer)
    engine.start()
    driver.run(2)
    const framesWhileVisible = renderer.frame.mock.calls.length

    setDocumentHidden(true)
    dispatchVisibilityChange()

    expect(engine.isRunning).toBe(false)
    expect(driver.pending()).toBe(0)
    driver.run(4)
    expect(renderer.frame).toHaveBeenCalledTimes(framesWhileVisible)

    setDocumentHidden(false)
    dispatchVisibilityChange()

    expect(engine.isRunning).toBe(true)
    driver.run(2)
    expect(renderer.frame.mock.calls.length).toBeGreaterThan(framesWhileVisible)
  })

  it('does not start the loop while the page is already hidden', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    setDocumentHidden(true)

    createEngine(renderer).start()

    expect(driver.rafSpy).not.toHaveBeenCalled()
  })
})

describe('frame cadence', () => {
  it('caps the app backdrop at 30fps', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    const engine = createEngine(renderer, { cadenceFps: APP_CADENCE_FPS })
    engine.start()

    driver.run(60, 1000 / 60)

    expect(renderer.frame.mock.calls.length).toBeGreaterThanOrEqual(27)
    expect(renderer.frame.mock.calls.length).toBeLessThanOrEqual(32)
  })

  it('renders more frames per second when the cadence is raised', () => {
    const slow = createFrameDriver()
    const slowRenderer = createFakeRenderer()
    createEngine(slowRenderer, { cadenceFps: 30 }).start()
    slow.run(60, 1000 / 60)

    const fast = createFrameDriver()
    const fastRenderer = createFakeRenderer()
    createEngine(fastRenderer, { cadenceFps: 60 }).start()
    fast.run(60, 1000 / 60)

    expect(fastRenderer.frame.mock.calls.length).toBeGreaterThan(
      slowRenderer.frame.mock.calls.length
    )
  })

  it('reports a 30fps interval of about 33ms', () => {
    expect(cadenceIntervalMs(30)).toBeCloseTo(1000 / 30, 5)
    expect(cadenceIntervalMs(0)).toBe(1000)
    expect(cadenceIntervalMs(1000)).toBeCloseTo(1000 / 120, 5)
  })
})

describe('scoped canvas box', () => {
  /** A target element that measures like the auth brand column. */
  function scopedTarget(width: number, height: number, left = 0, top = 0) {
    const target = document.createElement('div')
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({
      x: left,
      y: top,
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
      toJSON: () => ({}),
    } as DOMRect)
    return target
  }

  it('initialises the renderer with the target box, not the window', () => {
    const renderer = createFakeRenderer()
    const target = scopedTarget(648, 900)
    createEngine(renderer, { viewportTarget: target })

    expect(renderer.init).toHaveBeenCalledWith(648, 900)
  })

  it('maps client pointer samples into the target box', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    const target = scopedTarget(648, 900, 20, 10)
    const engine = createEngine(renderer, { viewportTarget: target })
    engine.start()
    driver.run(1)

    engine.handlePointerDown(pointerEvent('pointerdown', 120, 240))

    expect(renderer.burst).toHaveBeenCalledWith(100, 230)
  })

  it('re-measures the target box when it resizes', () => {
    vi.useFakeTimers()
    const renderer = createFakeRenderer()
    const target = scopedTarget(648, 900)
    const engine = createEngine(renderer, { viewportTarget: target })
    renderer.resize.mockClear()

    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 400,
      bottom: 700,
      width: 400,
      height: 700,
      toJSON: () => ({}),
    } as DOMRect)
    engine.handleResize()
    vi.advanceTimersByTime(200)

    expect(renderer.resize).toHaveBeenCalledWith(400, 700)
  })
})

describe('pointer interaction of the constellation layer', () => {
  it('forwards the fine-pointer flag to the renderer', () => {
    const renderer = createFakeRenderer()
    const engine = createEngine(renderer, { interactive: false })

    expect(renderer.setInteractive).toHaveBeenCalledWith(false)

    engine.setInteractive(true)
    expect(renderer.setInteractive).toHaveBeenLastCalledWith(true)
  })
})

describe('idle cadence', () => {
  it('drops the app backdrop to the idle rate after the pointer rests', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    const engine = createEngine(renderer, { cadenceFps: APP_CADENCE_FPS })
    engine.start()

    // 20s at a 60Hz callback clock: the first IDLE_SLOWDOWN_MS run at 30fps,
    // the rest at the idle rate — clearly below a continuous 30fps.
    driver.run(1200, 1000 / 60)
    const frames = renderer.frame.mock.calls.length

    expect(frames).toBeGreaterThan(420)
    expect(frames).toBeLessThan(520)
  })
})

describe('density and pointer', () => {
  it('re-seeds both layers when the phone density takes over', () => {
    const renderer = createFakeRenderer()
    const engine = createEngine(renderer)
    renderer.resize.mockClear()

    engine.setDensity(0.6)

    expect(renderer.setDensity).toHaveBeenCalledWith(0.6)
    expect(renderer.resize).toHaveBeenCalled()
  })

  it('bursts ink at the press position only while animating', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    const engine = createEngine(renderer)

    engine.handlePointerDown(pointerEvent('pointerdown', 120, 240))
    expect(renderer.burst).not.toHaveBeenCalled()

    engine.start()
    driver.run(1)
    engine.handlePointerDown(pointerEvent('pointerdown', 120, 240))

    expect(renderer.burst).toHaveBeenCalledWith(120, 240)
  })

  it('follows the pointer in the glow custom properties while animating', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    const glowTarget = document.createElement('div')
    const engine = createEngine(renderer, { glowTarget })
    engine.start()

    window.dispatchEvent(pointerEvent('pointermove', 320, 180))
    driver.run(40)

    expect(glowTarget.style.getPropertyValue('--pl-pointer-x')).toMatch(/px$/)
    expect(glowTarget.style.getPropertyValue('--pl-pointer-y')).toMatch(/px$/)
  })

  it('debounces the resize handler before re-measuring the layers', () => {
    vi.useFakeTimers()
    const renderer = createFakeRenderer()
    const engine = createEngine(renderer)
    renderer.resize.mockClear()

    engine.handleResize()
    engine.handleResize()
    expect(renderer.resize).not.toHaveBeenCalled()

    vi.advanceTimersByTime(200)
    expect(renderer.resize).toHaveBeenCalledTimes(1)
  })
})

describe('frame subscribers', () => {
  it('notifies subscribers per frame until they unsubscribe', () => {
    const driver = createFrameDriver()
    const listener = vi.fn()
    const engine = createEngine(createFakeRenderer(), { cadenceFps: 60 })
    const unsubscribe = engine.onFrame(listener)
    engine.start()

    driver.run(2)
    expect(listener).toHaveBeenCalledTimes(2)
    expect(listener.mock.calls[0][0].deltaMs).toBeGreaterThan(0)

    unsubscribe()
    driver.run(2)
    expect(listener).toHaveBeenCalledTimes(2)
  })
})

describe('single backdrop loop', () => {
  it('lets only the newest engine animate and resumes the older one on unmount', () => {
    const driver = createFrameDriver()
    const coordinator = new MotionCoordinator()
    const firstRenderer = createFakeRenderer()
    const secondRenderer = createFakeRenderer()
    const first = createEngine(firstRenderer, { coordinator })
    const second = createEngine(secondRenderer, { coordinator })

    first.start()
    second.start()
    driver.run(3)

    expect(secondRenderer.frame).toHaveBeenCalled()
    expect(firstRenderer.frame).not.toHaveBeenCalled()

    const framesBeforeResume = firstRenderer.frame.mock.calls.length
    engines.splice(engines.indexOf(second), 1)
    second.destroy()
    driver.run(3)

    expect(firstRenderer.frame.mock.calls.length).toBeGreaterThan(
      framesBeforeResume
    )
    expect(first.isRunning).toBe(true)
  })

  it('detaches every listener and the renderer on destroy', () => {
    const driver = createFrameDriver()
    const renderer = createFakeRenderer()
    const coordinator = new MotionCoordinator()
    const engine = createEngine(renderer, { coordinator })
    engine.start()
    driver.run(1)

    engines.splice(engines.indexOf(engine), 1)
    engine.destroy()

    expect(renderer.destroy).toHaveBeenCalled()
    expect(coordinator.size).toBe(0)
    expect(driver.pending()).toBe(0)
  })
})
