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
 * Mount registry for the app-wide backdrop.
 *
 * The design invariant is "one ambient backdrop per layout, one canvas in the
 * document" (PRD ac-1). Layouts render `<AmbientBackground>` once, so tracking
 * mounts here turns a second accidental mount into an observable condition for
 * tests and diagnostics instead of two silently compositing engines.
 */
const mounts = new Set<symbol>()

/** Claim an ambient mount; returns the release function. */
export function registerAmbientMount(): () => void {
  const token = Symbol('ambient-mount')
  mounts.add(token)
  return () => {
    mounts.delete(token)
  }
}

/** Number of currently mounted, self-driving ambient backdrops. */
export function getAmbientMountCount(): number {
  return mounts.size
}

/** Clear the registry (test isolation only). */
export function resetAmbientMounts(): void {
  mounts.clear()
}
