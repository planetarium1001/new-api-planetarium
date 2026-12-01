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
import { describe, expect, it } from 'vitest'

import { getGreetingKey } from '../lib/greeting'

function at(hour: number, minute = 0): Date {
  // Local-time constructor: the bands are defined on the user's local clock.
  return new Date(2026, 11, 1, hour, minute, 0, 0)
}

describe('getGreetingKey', () => {
  it('keeps the 05:00–11:59 band on the morning greeting', () => {
    expect(getGreetingKey(at(5))).toBe('Good morning, {{name}}')
    expect(getGreetingKey(at(8, 30))).toBe('Good morning, {{name}}')
    expect(getGreetingKey(at(11, 59))).toBe('Good morning, {{name}}')
  })

  it('switches to the afternoon greeting at 12:00 up to 17:59', () => {
    expect(getGreetingKey(at(12))).toBe('Good afternoon, {{name}}')
    expect(getGreetingKey(at(17, 59))).toBe('Good afternoon, {{name}}')
  })

  it('switches to the evening greeting at 18:00 up to 22:59', () => {
    expect(getGreetingKey(at(18))).toBe('Good evening, {{name}}')
    expect(getGreetingKey(at(22, 59))).toBe('Good evening, {{name}}')
  })

  it('uses the late-night greeting from 23:00 through 04:59', () => {
    expect(getGreetingKey(at(23))).toBe('Still up, {{name}}')
    expect(getGreetingKey(at(0))).toBe('Still up, {{name}}')
    expect(getGreetingKey(at(3, 30))).toBe('Still up, {{name}}')
    expect(getGreetingKey(at(4, 59))).toBe('Still up, {{name}}')
  })

  it('treats the last minute before midnight as late night, not evening', () => {
    expect(getGreetingKey(at(23, 59))).toBe('Still up, {{name}}')
  })
})
