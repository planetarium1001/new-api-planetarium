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
 * Contrast and accessible-name contracts of the model square
 * (a11y-audit P1-4 / P1-5 / P1-7).
 *
 * jsdom cannot cascade the ten `html[data-theme-flavor]` blocks or resolve
 * `color-mix()`, so the flavour-level ink tokens are covered by the shared
 * `design-tokens.test.ts`; this file protects the consumer side:
 *
 * - the billing badge never paints the raw role colour, it uses the ink token
 *   on a 12% tint (or the foreground fallback where no ink token exists);
 * - chart containers expose `role="img"` with a translated name;
 * - no pricing caption falls back to an alpha-diluted muted token.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ModelBillingModeBadge } from '../components/model-billing-mode-badge'
import {
  LatencyTrendChart,
  ThroughputBarChart,
  UptimeTrendChart,
} from '../components/model-details-charts'
import {
  getSuccessRateInkDotClass,
  getSuccessRateInkTextClass,
} from '../lib/model-perf'
import type { PricingModel } from '../types'

// The chart engine is a browser-only dependency; these cases only assert the
// surrounding container's accessible name.
vi.mock('@visactor/react-vchart', () => ({
  VChart: () => null,
}))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

const SRC_DIR = path.resolve(process.cwd(), 'src')
const PRICING_DIR = path.join(SRC_DIR, 'features/pricing')

function pricingModel(overrides: Partial<PricingModel> = {}): PricingModel {
  return {
    id: 1,
    model_name: 'example-model',
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 1,
    enable_groups: ['default'],
    ...overrides,
  }
}

function listTsxFiles(directory: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...listTsxFiles(full))
      continue
    }
    if (full.endsWith('.tsx')) files.push(full)
  }
  return files
}

function stripComments(source: string): string {
  return source
    .replaceAll(/\/\*[\s\S]*?\*\//g, '')
    .replaceAll(/^\s*\/\/.*$/gm, '')
}

describe('billing mode badge contrast', () => {
  it('paints token-based billing with the info ink on a 12% tint', () => {
    const { container } = render(
      <ModelBillingModeBadge model={pricingModel()} />
    )
    const badge = container.querySelector('[data-slot="status-badge"]')
    expect(screen.getByText('Token-based')).toBeVisible()
    expect(badge).toHaveClass('bg-info/12', 'text-info-ink')
    expect(badge).not.toHaveClass('text-info')
  })

  it('paints dynamic pricing with the warning ink on a 12% tint', () => {
    const { container } = render(
      <ModelBillingModeBadge
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", p * 1)',
        })}
      />
    )
    const badge = container.querySelector('[data-slot="status-badge"]')
    expect(screen.getByText('Dynamic Pricing')).toBeVisible()
    expect(badge).toHaveClass('bg-warning/12', 'text-warning-ink')
    expect(badge).not.toHaveClass('text-warning')
  })

  it('falls back to the foreground colour for the per-request pill', () => {
    const { container } = render(
      <ModelBillingModeBadge
        model={pricingModel({ quota_type: 1, model_price: 0.4 })}
      />
    )
    const badge = container.querySelector('[data-slot="status-badge"]')
    expect(screen.getByText('Per Request')).toBeVisible()
    expect(badge).toHaveClass('bg-chart-4/8', 'text-foreground')
    expect(badge).not.toHaveClass('text-chart-4')
  })

  it('keeps the caption ink without a tint', () => {
    const { container } = render(
      <ModelBillingModeBadge model={pricingModel()} appearance='caption' />
    )
    const badge = container.querySelector('[data-slot="status-badge"]')
    expect(badge).toHaveClass('text-info-ink')
    expect(badge).not.toHaveClass('bg-info/12')
    expect(badge).not.toHaveClass('text-info')
  })
})

describe('success-rate grading inks', () => {
  it.each([
    { rate: 100, text: 'text-success-ink', dot: 'bg-success-ink' },
    { rate: 95, text: 'text-success-ink', dot: 'bg-success-ink' },
    { rate: 80, text: 'text-warning-ink', dot: 'bg-warning-ink' },
    { rate: 40, text: 'text-destructive-ink', dot: 'bg-destructive-ink' },
    {
      rate: Number.NaN,
      text: 'text-muted-foreground',
      dot: 'bg-muted-foreground',
    },
  ])(
    'grades the success rate $rate with $text / $dot',
    ({ rate, text, dot }) => {
      expect(getSuccessRateInkTextClass(rate)).toBe(text)
      expect(getSuccessRateInkDotClass(rate)).toBe(dot)
    }
  )
})

describe('chart accessible names', () => {
  const latencySeries = [
    {
      timestamp: new Date(Date.now() - 60_000).toISOString(),
      group: 'default',
      ttft_ms: 320,
    },
  ]
  const uptimeSeries = [
    {
      date: new Date(Date.now() - 60_000).toISOString(),
      uptime_pct: 99.95,
      incidents: 0,
      outage_minutes: 0,
    },
  ]

  it('labels the latency trend chart', () => {
    render(<LatencyTrendChart series={latencySeries} />)
    expect(
      screen.getByRole('img', { name: 'Latency trend (last 24h)' })
    ).toBeVisible()
  })

  it('labels the uptime trend chart', () => {
    render(<UptimeTrendChart series={uptimeSeries} />)
    expect(
      screen.getByRole('img', { name: 'Availability (last 24h)' })
    ).toBeVisible()
  })

  it('labels the throughput chart', () => {
    render(
      <ThroughputBarChart rows={[{ group: 'default', throughput_tps: 58.2 }]} />
    )
    expect(
      screen.getByRole('img', { name: 'Throughput by group' })
    ).toBeVisible()
  })
})

describe('pricing contrast token hygiene', () => {
  const sources = [
    ...listTsxFiles(path.join(PRICING_DIR, 'components')),
    path.join(PRICING_DIR, 'index.tsx'),
  ].map((file) => ({
    file: path.relative(SRC_DIR, file),
    source: readFileSync(file, 'utf8'),
  }))

  it('keeps every pricing caption on the solid muted token', () => {
    const violations = sources
      .filter(({ source }) => /text-muted-foreground\/\d/.test(source))
      .map(({ file }) => file)
    expect(violations).toEqual([])
  })

  it('never paints text with the raw status colours', () => {
    const violations = sources
      .filter(({ source }) =>
        /text-(?:info|warning|success|destructive)(?![\w/-])/.test(
          stripComments(source)
        )
      )
      .map(({ file }) => file)
    expect(violations).toEqual([])
  })
})
