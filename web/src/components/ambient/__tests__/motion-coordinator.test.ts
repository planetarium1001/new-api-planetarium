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
 * The document never runs two backdrop loops: the newest runner owns the loop,
 * older runners are suspended and resume when the newest unmounts. This is the
 * "路由切换不重建 canvas / 单实例" invariant (PRD ac-1) at its smallest unit.
 */
import { describe, expect, it, vi } from 'vitest'

import { MotionCoordinator, type MotionRunner } from '../lib/motion-coordinator'

function createRunner() {
  return { setMotionEnabled: vi.fn() } satisfies MotionRunner
}

describe('motion coordinator', () => {
  it('grants the loop to the first registered runner', () => {
    const coordinator = new MotionCoordinator()
    const runner = createRunner()

    coordinator.register(runner)

    expect(coordinator.size).toBe(1)
    expect(coordinator.active).toBe(runner)
    expect(runner.setMotionEnabled).toHaveBeenCalledWith(true)
  })

  it('suspends the older runner when a newer one registers', () => {
    const coordinator = new MotionCoordinator()
    const first = createRunner()
    const second = createRunner()

    coordinator.register(first)
    coordinator.register(second)

    expect(first.setMotionEnabled).toHaveBeenLastCalledWith(false)
    expect(second.setMotionEnabled).toHaveBeenLastCalledWith(true)
    expect(coordinator.active).toBe(second)
  })

  it('resumes the previous runner when the active one unregisters', () => {
    const coordinator = new MotionCoordinator()
    const first = createRunner()
    const second = createRunner()
    coordinator.register(first)
    const unregisterSecond = coordinator.register(second)

    unregisterSecond()

    expect(coordinator.size).toBe(1)
    expect(coordinator.active).toBe(first)
    expect(first.setMotionEnabled).toHaveBeenLastCalledWith(true)
  })

  it('leaves the active runner untouched when a suspended one unregisters', () => {
    const coordinator = new MotionCoordinator()
    const first = createRunner()
    const second = createRunner()
    const unregisterFirst = coordinator.register(first)
    coordinator.register(second)
    first.setMotionEnabled.mockClear()

    unregisterFirst()

    expect(first.setMotionEnabled).not.toHaveBeenCalled()
    expect(second.setMotionEnabled).toHaveBeenLastCalledWith(true)
  })

  it('ignores a duplicate registration of the same runner', () => {
    const coordinator = new MotionCoordinator()
    const runner = createRunner()

    coordinator.register(runner)
    coordinator.register(runner)

    expect(coordinator.size).toBe(1)
  })
})
