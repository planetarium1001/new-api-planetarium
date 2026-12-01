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
 * PRD ac-6: the constellation links are interactive, painted on the shared
 * star-dust canvas.
 *
 * The layer is a pure canvas painter: pointer parallax, proximity highlight and
 * the soft push away from the cursor all happen in `draw`, using the pointer
 * sample the engine already owns. No DOM node is touched and no frame is
 * scheduled from here, so a resting or coarse-pointer visitor gets a still,
 * budget-sized field.
 */
import { describe, expect, it, vi } from 'vitest'

import { constellationPlacements } from '../lib/constellations'
import type { PointerSnapshot } from '../lib/pointer-field'
import { SkyConstellationLayer } from '../lib/sky-constellation-layer'
import { createStubCanvasContext, type StubCanvasContext } from './test-support'

const STEP_MS = 1000 / 60

interface RecordingContext extends StubCanvasContext {
  arcCalls: { x: number; y: number; r: number }[]
  strokeAlphas: number[]
  fills: number
  strokes: number
  beginPaths: number
}

function createRecordingContext(): RecordingContext {
  const context = createStubCanvasContext() as RecordingContext
  context.arcCalls = []
  context.strokeAlphas = []
  context.fills = 0
  context.strokes = 0
  context.beginPaths = 0
  context.beginPath = () => {
    context.beginPaths += 1
  }
  context.moveTo = () => undefined
  context.lineTo = () => undefined
  context.stroke = () => {
    context.strokes += 1
    context.strokeAlphas.push(context.globalAlpha)
  }
  context.arc = (x: number, y: number, r: number) => {
    context.arcCalls.push({ x, y, r })
  }
  context.fill = () => {
    context.fills += 1
  }
  return context
}

function pointerAt(x: number, y: number): PointerSnapshot {
  return { x, y, ex: x, ey: y, v: 0, last: 1 }
}

function createLayer(width = 1440, height = 900): SkyConstellationLayer {
  const layer = new SkyConstellationLayer()
  layer.setPalette('10,20,30')
  layer.resize(width, height)
  return layer
}

function drawResting(layer: SkyConstellationLayer, context: RecordingContext) {
  layer.draw(context as unknown as CanvasRenderingContext2D, {
    pointer: null,
    step: STEP_MS,
    moving: false,
  })
}

function drawFrames(
  layer: SkyConstellationLayer,
  context: RecordingContext,
  pointer: PointerSnapshot,
  frames = 12
) {
  for (let frame = 0; frame < frames; frame += 1) {
    layer.draw(context as unknown as CanvasRenderingContext2D, {
      pointer,
      step: STEP_MS,
      moving: true,
    })
  }
}

/** Centre of the first node of the first group, in canvas coordinates. */
function firstNodeCentre(width: number, height: number) {
  const [placement] = constellationPlacements(width, height)
  const node = { x: 40 / 260, y: 150 / 200 }
  return {
    x: placement.x + node.x * placement.width,
    y: placement.y + node.y * placement.height,
  }
}

describe('constellation canvas layer', () => {
  it('paints every link and node of the three groups on the resting frame', () => {
    const layer = createLayer()
    const context = createRecordingContext()

    drawResting(layer, context)

    // 6 links stroked as three group paths, 17 nodes with halo + core.
    expect(context.strokes).toBe(3)
    expect(context.fills).toBe(34)
    expect(context.beginPaths).toBe(3 + 34)
  })

  it('allocates no animation frame and touches no DOM node', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')
    const setAttribute = vi.spyOn(HTMLElement.prototype, 'setAttribute')
    const layer = createLayer()

    drawResting(layer, createRecordingContext())

    expect(rafSpy).not.toHaveBeenCalled()
    expect(setAttribute).not.toHaveBeenCalled()
  })

  it('highlights the group whose node sits under the pointer', () => {
    const layer = createLayer()
    const resting = createRecordingContext()
    drawResting(layer, resting)
    const restingAlpha = Math.max(...resting.strokeAlphas)

    const active = createRecordingContext()
    const node = firstNodeCentre(1440, 900)
    drawFrames(layer, active, pointerAt(node.x, node.y), 14)

    expect(Math.max(...active.strokeAlphas)).toBeGreaterThan(restingAlpha * 1.4)
  })

  it('moves the groups against the pointer (parallax) while it is active', () => {
    const layer = createLayer()
    const near = createRecordingContext()
    drawFrames(layer, near, pointerAt(0, 0), 2)
    const anchored = near.arcCalls[0]

    const other = createLayer()
    const far = createRecordingContext()
    drawFrames(other, far, pointerAt(1440, 900), 2)
    const shifted = far.arcCalls[0]

    // Same node, different pointer position: the group drifted.
    expect(shifted.x).not.toBeCloseTo(anchored.x, 2)
    expect(shifted.y).not.toBeCloseTo(anchored.y, 2)
  })

  it('keeps a coarse pointer (or reduced motion) perfectly still', () => {
    const layer = createLayer()
    layer.setInteractive(false)
    const context = createRecordingContext()
    const node = firstNodeCentre(1440, 900)

    drawFrames(layer, context, pointerAt(node.x, node.y), 14)

    // No parallax, no highlight: every frame paints the same three group
    // alphas (0.78 / 0.72 / 0.52 × the resting line opacity).
    const lastFrame = context.strokeAlphas.slice(-3)
    expect(lastFrame[0]).toBeCloseTo(0.78 * 0.3, 5)
    expect(lastFrame[1]).toBeCloseTo(0.72 * 0.3, 5)
    expect(lastFrame[2]).toBeCloseTo(0.52 * 0.3, 5)
    const nodesPerFrame = 34
    expect(context.arcCalls[0].x).toBeCloseTo(node.x, 5)
    expect(context.arcCalls[nodesPerFrame].x).toBeCloseTo(node.x, 5)
  })

  it('compensates the dimmed light-flavor canvas opacity', () => {
    const layer = createLayer()
    layer.setOpacityCompensation(1 / 0.52)
    const context = createRecordingContext()

    drawResting(layer, context)

    // 0.78 × 0.3 line alpha × 1.92 ≈ 0.45 instead of the halved 0.23.
    expect(context.strokeAlphas[0]).toBeCloseTo(0.78 * 0.3 * (1 / 0.52), 5)
  })

  it('clamps an absurd compensation factor', () => {
    const layer = createLayer()
    layer.setOpacityCompensation(50)
    const context = createRecordingContext()

    drawResting(layer, context)

    expect(context.strokeAlphas[0]).toBeLessThanOrEqual(1)
    expect(context.strokeAlphas[0]).toBeCloseTo(0.78 * 0.3 * 3, 5)
  })

  it('rests without constellations on a canvas too short to hold them', () => {
    const layer = createLayer(390, 56)
    const context = createRecordingContext()

    drawResting(layer, context)

    expect(context.strokes).toBe(0)
    expect(context.fills).toBe(0)
  })
})
