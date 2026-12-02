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
 * Reduce the machine version served by `/api/status`
 * (`v0.1.0-rc.4+up.04dfcbb`) to the release version people read
 * (`0.1.0-rc.4`): drop the `v` prefix and the `+up.<baseline>` build metadata.
 *
 * Returns `null` when there is no meaningful short form — empty or blank input,
 * or the backend's `unknown` placeholder. Callers must render nothing in that
 * case: a version is data, not a label, and no surface may fall back to an
 * "Unknown version" placeholder.
 */
export function shortReleaseVersion(raw: unknown): string | null {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (value.length === 0) {
    return null
  }

  const short = value.replace(/^v/i, '').replace(/\+up\..*$/i, '')
  if (short.length === 0 || /^unknown$/i.test(short)) {
    return null
  }

  return short
}
