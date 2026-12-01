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
 * Greeting tier for the overview page head.
 *
 * The local day is split into four left-closed/right-open bands:
 * 05:00–11:59 morning, 12:00–17:59 afternoon, 18:00–22:59 evening and
 * 23:00–04:59 night. 23:00 and 00:00–04:59 share one band because neither
 * Chinese nor English needs a second greeting for the small hours ("Good
 * night" is a farewell, not a hello).
 *
 * The keys are the English copy and they include the `{{name}}` placeholder, so
 * the component can pass the display name straight to `t()`. They are exported
 * from here — not declared inside the component module — both to keep the
 * component free of un-scannable key literals and to let the tiering be tested
 * as a pure function. Every key is registered in `src/i18n/static-keys.ts`
 * because the `t()` regex cannot see a value computed at runtime.
 */
export type GreetingKey =
  | 'Good morning, {{name}}'
  | 'Good afternoon, {{name}}'
  | 'Good evening, {{name}}'
  | 'Still up, {{name}}'

const MORNING_START_HOUR = 5
const AFTERNOON_START_HOUR = 12
const EVENING_START_HOUR = 18
const NIGHT_START_HOUR = 23

export function getGreetingKey(now: Date): GreetingKey {
  const hour = now.getHours()
  if (hour >= MORNING_START_HOUR && hour < AFTERNOON_START_HOUR) {
    return 'Good morning, {{name}}'
  }
  if (hour >= AFTERNOON_START_HOUR && hour < EVENING_START_HOUR) {
    return 'Good afternoon, {{name}}'
  }
  if (hour >= EVENING_START_HOUR && hour < NIGHT_START_HOUR) {
    return 'Good evening, {{name}}'
  }
  return 'Still up, {{name}}'
}
