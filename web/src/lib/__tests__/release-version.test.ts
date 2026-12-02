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
 * 星枢 0.1.0-rc.4: the sidebar brand block prints the short release version
 * (`0.1.0-rc.4`) while its link keeps the full `/api/status` string. The
 * formatter is shared, so its edge cases are asserted here instead of through
 * the shell: the `v` prefix and `+up.<baseline>` metadata are machine forms, an
 * unknown or empty version has no short form, and callers must render nothing
 * for `null` rather than an "Unknown version" placeholder.
 */
import { describe, expect, it } from 'vitest'

import { shortReleaseVersion } from '../release-version'

describe('shortReleaseVersion', () => {
  it('strips the v prefix and the upstream baseline metadata', () => {
    expect(shortReleaseVersion('v0.1.0-rc.4+up.04dfcbb')).toBe('0.1.0-rc.4')
  })

  it('normalizes a machine string that arrives without the v prefix', () => {
    expect(shortReleaseVersion('0.1.0-rc.4+up.04dfcbb')).toBe('0.1.0-rc.4')
  })

  it('keeps a release version that carries no build metadata', () => {
    expect(shortReleaseVersion('v0.2.0')).toBe('0.2.0')
  })

  it('trims surrounding whitespace before shortening', () => {
    expect(shortReleaseVersion('  v0.1.0-rc.4+up.04dfcbb  ')).toBe('0.1.0-rc.4')
  })

  it('ignores the case of the machine markers', () => {
    expect(shortReleaseVersion('V0.1.0-RC.1+UP.04dfcbb')).toBe('0.1.0-RC.1')
  })

  it.each([
    ['missing', undefined],
    ['null', null],
    ['empty', ''],
    ['blank', '   '],
    ['unknown placeholder', 'unknown'],
    ['v-prefixed unknown placeholder', 'vUnknown'],
    ['metadata only', 'v+up.04dfcbb'],
  ])('has no short form when the version is %s', (_case, raw) => {
    expect(shortReleaseVersion(raw)).toBeNull()
  })
})
