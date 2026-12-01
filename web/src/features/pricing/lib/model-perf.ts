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
 * Performance numbers of the model square, derived from the existing
 * `/api/perf-metrics/summary` payload.
 *
 * The backend exposes success rate, latency and throughput per model. It has no
 * separate "availability" field, so the square's availability tile is a
 * *derived* view of the same samples: the time-weighted share of hourly buckets
 * whose success rate is at or above `AVAILABILITY_HEALTHY_RATE`. That is a real
 * measurement over the reported traffic (not an invented number), and it stays
 * `—` whenever the endpoint reports nothing.
 *
 * Everything here is a pure function so the card and the drawer render exactly
 * the same numbers and the tests can pin the contract.
 */
import {
  getSuccessRateLevel,
  type SuccessRateLevel,
} from '@/features/performance-metrics/lib/format'
import type { SuccessRatePoint } from '@/features/performance-metrics/types'

/** Tiles of the card's 2×2 performance row, in reading order. */
export type ModelPerfTileKey = 'availability' | 'success' | 'latency' | 'tps'

export type ModelPerfTile = {
  key: ModelPerfTileKey
  /** i18n key of the tile caption. */
  labelKey: string
  /** Pre-formatted value, or `—` when the source has no data. */
  value: string
  /** Whether the tile carries a real measurement. */
  hasData: boolean
}

/**
 * Hourly samples at or above this success rate count as "serving" for the
 * availability tile. 95% keeps a single rough hour from reading as an outage
 * while still surfacing a model that is broadly failing.
 */
export const AVAILABILITY_HEALTHY_RATE = 95

/** Empty placeholder used everywhere a metric is missing. */
export const PERF_MISSING = '—'

/** Minimal shape the square needs from one `/api/perf-metrics/summary` entry. */
export type ModelPerfSample = {
  avg_latency_ms?: number | null
  success_rate?: number | null
  avg_tps?: number | null
  recent_success_series?: SuccessRatePoint[] | null
}

function isUsableRate(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/**
 * Time-weighted availability from the hourly success samples.
 *
 * Returns `null` when there is no usable sample, so the caller renders `—`
 * instead of a made-up 100%. Samples are equally weighted because the backend
 * emits one point per non-empty hour.
 */
export function getAvailabilityRate(
  series: SuccessRatePoint[] | null | undefined
): number | null {
  if (!series || series.length === 0) return null

  let samples = 0
  let healthy = 0
  for (const point of series) {
    if (!isUsableRate(point?.success_rate)) continue
    samples += 1
    if (point.success_rate >= AVAILABILITY_HEALTHY_RATE) healthy += 1
  }
  if (samples === 0) return null

  return (healthy / samples) * 100
}

/** Percentage text with two decimals, or `—`. */
export function formatRatePct(value: number | null | undefined): string {
  if (!isUsableRate(value)) return PERF_MISSING
  return `${value.toFixed(2)}%`
}

/**
 * Average latency in seconds, matching the square's previous card badge
 * (`1.20s`) rather than switching units mid-grid.
 */
export function formatLatencySeconds(ms: number | null | undefined): string {
  if (!isUsableRate(ms) || ms <= 0) return PERF_MISSING
  return `${(ms / 1000).toFixed(2)}s`
}

/** Throughput in tokens per second, or `—`. */
export function formatTps(value: number | null | undefined): string {
  if (!isUsableRate(value) || value <= 0) return PERF_MISSING
  return `${value.toFixed(1)}t/s`
}

/**
 * The card's 2×2 performance row: availability, success rate, latency and
 * throughput, always in that order so grids line up across cards.
 *
 * Missing metrics render `—`; the caller must not substitute defaults.
 */
export function getModelPerfTiles(
  sample: ModelPerfSample | undefined
): ModelPerfTile[] {
  const availability = getAvailabilityRate(sample?.recent_success_series)
  const successRate = isUsableRate(sample?.success_rate)
    ? sample.success_rate
    : null
  const latency = isUsableRate(sample?.avg_latency_ms)
    ? sample.avg_latency_ms
    : null
  const tps = isUsableRate(sample?.avg_tps) ? sample.avg_tps : null

  return [
    {
      key: 'availability',
      labelKey: 'Availability',
      value: formatRatePct(availability),
      hasData: availability != null,
    },
    {
      key: 'success',
      labelKey: 'Success rate',
      value: formatRatePct(successRate),
      hasData: successRate != null,
    },
    {
      key: 'latency',
      labelKey: 'Latency',
      value: formatLatencySeconds(latency),
      hasData: latency != null && latency > 0,
    },
    {
      key: 'tps',
      labelKey: 'Throughput',
      value: formatTps(tps),
      hasData: tps != null && tps > 0,
    },
  ]
}

/** Whether any tile of the row carries a measurement. */
export function hasModelPerfData(sample: ModelPerfSample | undefined): boolean {
  return getModelPerfTiles(sample).some((tile) => tile.hasData)
}

/**
 * Order the hourly samples oldest-first and keep the most recent `limit`.
 *
 * The backend already returns at most 24 points in chronological order, but the
 * summary merges hot buckets and persisted rows, so the drawer sorts before it
 * charts or aggregates them.
 */
export function normalizeSuccessSeries(
  series: SuccessRatePoint[] | null | undefined,
  limit = 24
): SuccessRatePoint[] {
  if (!series || series.length === 0) return []
  return [...series]
    .filter(
      (point) => isUsableRate(point?.ts) && isUsableRate(point?.success_rate)
    )
    .sort((a, b) => a.ts - b.ts)
    .slice(-limit)
}

/** Aggregate of the hourly samples, used by the drawer's status band. */
export type AvailabilitySummary = {
  /** Time-weighted availability percentage, or `null` without samples. */
  availability: number | null
  /** Mean success rate across samples, or `null` without samples. */
  averageSuccessRate: number | null
  /** Samples whose success rate sat below the healthy threshold. */
  degradedSamples: number
  /** Hours covered by the samples (each point is one hour). */
  hours: number
  /** Oldest and newest sample timestamps (seconds), or `null`. */
  window: { start: number; end: number } | null
}

export function summarizeAvailability(
  series: SuccessRatePoint[] | null | undefined
): AvailabilitySummary {
  const samples = normalizeSuccessSeries(series)
  if (samples.length === 0) {
    return {
      availability: null,
      averageSuccessRate: null,
      degradedSamples: 0,
      hours: 0,
      window: null,
    }
  }

  let total = 0
  let degraded = 0
  for (const sample of samples) {
    total += sample.success_rate
    if (sample.success_rate < AVAILABILITY_HEALTHY_RATE) degraded += 1
  }

  return {
    availability: getAvailabilityRate(samples),
    averageSuccessRate: total / samples.length,
    degradedSamples: degraded,
    hours: samples.length,
    window: {
      start: samples[0].ts,
      end: samples.at(-1)?.ts ?? samples[0].ts,
    },
  }
}

/**
 * Contrast-safe colours for a success-rate level.
 *
 * The shared `features/performance-metrics` classes use the Tailwind
 * emerald/amber palette, which only reaches ~2.2–3.8:1 on the light flavor
 * card faces (a11y-audit P1-6 class of defect). The flavor sheets already
 * define `--*-ink` companions that clear 4.5:1 text and 3:1 non-text, so the
 * model square grades its rate with those instead.
 */
const SUCCESS_LEVEL_TEXT_CLASS: Record<SuccessRateLevel, string> = {
  excellent: 'text-success-ink',
  good: 'text-success-ink',
  warning: 'text-warning-ink',
  critical: 'text-destructive-ink',
  unknown: 'text-muted-foreground',
}

const SUCCESS_LEVEL_DOT_CLASS: Record<SuccessRateLevel, string> = {
  excellent: 'bg-success-ink',
  good: 'bg-success-ink',
  warning: 'bg-warning-ink',
  critical: 'bg-destructive-ink',
  unknown: 'bg-muted-foreground',
}

/**
 * Fill of the card's status bar.
 *
 * A progress bar is a non-text indicator, so it paints the role colour itself
 * (`--success` / `--warning` / `--destructive`) instead of the `-ink` text
 * companion; the rose is never used to grade health (spec §3.4).
 */
const SUCCESS_LEVEL_BAR_CLASS: Record<SuccessRateLevel, string> = {
  excellent: 'bg-success',
  good: 'bg-success',
  warning: 'bg-warning',
  critical: 'bg-destructive',
  unknown: 'bg-transparent',
}

export function getSuccessRateInkTextClass(
  rate: number | null | undefined
): string {
  return SUCCESS_LEVEL_TEXT_CLASS[getSuccessRateLevel(rate ?? Number.NaN)]
}

export function getSuccessRateInkDotClass(
  rate: number | null | undefined
): string {
  return SUCCESS_LEVEL_DOT_CLASS[getSuccessRateLevel(rate ?? Number.NaN)]
}

export function getSuccessRateInkBarClass(
  rate: number | null | undefined
): string {
  return SUCCESS_LEVEL_BAR_CLASS[getSuccessRateLevel(rate ?? Number.NaN)]
}
