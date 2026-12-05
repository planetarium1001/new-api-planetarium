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
 * Longest log range a site accepts when `/api/status` gives no usable cap.
 *
 * Mirrors `MaxRangeDays` in `setting/operation_setting/log_setting.go`; the
 * backend rejects a longer `start_timestamp` with HTTP 400, so the dashboard
 * clamps to this value whenever `log_max_range_days` is missing or unusable.
 */
export const DEFAULT_MAX_RANGE_DAYS = 365

/**
 * The usable cap: a positive finite `maxDays`, else the 365-day default.
 *
 * A `0`, negative, `NaN` or absent cap must not disable the clamp — that would
 * send the very range the backend refuses.
 */
export function resolveMaxRangeDays(maxDays?: number | null): number {
  if (typeof maxDays === 'number' && Number.isFinite(maxDays) && maxDays > 0) {
    return maxDays
  }
  return DEFAULT_MAX_RANGE_DAYS
}

/**
 * Clamp a selected range to the longest range the log endpoints accept.
 *
 * Used by every dashboard range picker so the one-year preset degrades to the
 * site cap instead of asking for data the backend will refuse with a 400.
 */
export function clampRangeDays(days: number, maxDays?: number | null): number {
  return Math.min(days, resolveMaxRangeDays(maxDays))
}
