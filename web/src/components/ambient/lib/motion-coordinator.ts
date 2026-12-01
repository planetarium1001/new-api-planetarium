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
 * Single-loop coordinator for every backdrop engine in the document.
 *
 * The app-wide ambient engine (mounted once by the layouts) and the landing
 * hero engine share the same canvases and would otherwise both schedule a
 * `requestAnimationFrame` loop. Registering them here guarantees exactly one
 * looping engine at a time: the most recently registered runner owns the loop
 * and every older runner is suspended (it keeps its last painted frame). When
 * the active runner unregisters — a route change just swapped the layout — the
 * next newest runner resumes, so the backdrop never goes dark.
 *
 * The coordinator is deliberately free of DOM access so it can be unit tested
 * with plain objects.
 */

/** A loop owner that can be suspended and resumed by the coordinator. */
export interface MotionRunner {
  /**
   * Grant (or revoke) the permission to run the animation loop.
   *
   * Implementations must keep their own "wants to run" state: a runner that was
   * suspended because another one took over resumes from the same state when it
   * becomes active again.
   */
  setMotionEnabled(enabled: boolean): void
}

export class MotionCoordinator {
  private readonly runners: MotionRunner[] = []

  /** Number of registered runners; the single-instance guard tests read it. */
  get size(): number {
    return this.runners.length
  }

  /** The runner currently allowed to animate, or null when nothing is mounted. */
  get active(): MotionRunner | null {
    return this.runners.at(-1) ?? null
  }

  /** Register a runner as the new loop owner; returns the unregister function. */
  register(runner: MotionRunner): () => void {
    if (this.runners.includes(runner)) return () => undefined
    this.runners.push(runner)
    this.sync()
    return () => this.unregister(runner)
  }

  private unregister(runner: MotionRunner): void {
    const index = this.runners.indexOf(runner)
    if (index === -1) return
    this.runners.splice(index, 1)
    this.sync()
  }

  private sync(): void {
    const active = this.active
    for (const runner of this.runners) {
      runner.setMotionEnabled(runner === active)
    }
  }
}

/** Process-wide coordinator used by the ambient and landing engines. */
export const motionCoordinator = new MotionCoordinator()
