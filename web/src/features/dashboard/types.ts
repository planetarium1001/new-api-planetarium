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
import type { QuantityUnitSystem } from '@/lib/quantity-units'
import type { TimeGranularity } from '@/lib/time'

// ============================================================================
// Quota & Usage Data Types
// ============================================================================

export interface QuotaDataItem {
  id?: number
  user_id?: number
  username?: string
  model_name?: string
  created_at: number
  cache_read_tokens?: number
  cache_creation_tokens?: number
  token_used?: number
  count?: number
  quota?: number
}

export interface FlowQuotaDataItem {
  user_id?: number
  username?: string
  node_name?: string
  use_group?: string
  token_id?: number
  token_name?: string
  channel_id?: number
  channel_name?: string
  model_name?: string
  token_used?: number
  count?: number
  quota?: number
}

export type FlowMetric = 'quota' | 'tokens' | 'requests'

export type FlowOverflowMode = 'aggregate' | 'hide'

export type FlowRole = 'user' | 'admin' | 'root'

export type FlowNodeKind =
  | 'user'
  | 'node'
  | 'token'
  | 'group'
  | 'model'
  | 'channel'

export interface FlowNodeFilter {
  kind: FlowNodeKind
  id: string
}

export interface FlowLinkSelection {
  source: string
  target: string
}

export interface FlowBuildOptions {
  role?: FlowRole
  selectedUsers?: string[]
  selectedNodes?: FlowNodeFilter[]
  activeNode?: FlowNodeFilter
  activeLink?: FlowLinkSelection
  colorPalette?: readonly string[]
  visibleStages?: FlowNodeKind[]
  topNodeLimit?: number
  overflowMode?: FlowOverflowMode
  // When true, sensitive node labels (users, tokens, nodes, groups, channels)
  // are partially masked in the rendered graph while keeping node identity so
  // the Sankey shape stays intact.
  maskSensitive?: boolean
  // Resolves the label for a token whose record no longer exists (deleted).
  // Lets the caller inject a localized string such as "Deleted (123)".
  deletedTokenLabel?: (tokenId: number) => string
  otherNodeLabel?: (kind: FlowNodeKind) => string
}

export interface DashboardFlowNode {
  id: string
  label: string
  kind: FlowNodeKind
  value: number
  requests: number
  quota: number
  tokens: number
  color: string
  colorKey: string
  highlighted?: boolean
  dimmed?: boolean
}

export interface DashboardFlowLink {
  source: string
  target: string
  value: number
  requests: number
  quota: number
  tokens: number
  sourceLabel: string
  targetLabel: string
  color: string
  linkColor: string
  linkAlpha: number
  hoverColor: string
  colorKey: string
  share: number
  highlighted?: boolean
  dimmed?: boolean
}

export interface DashboardFlowGraph {
  nodes: DashboardFlowNode[]
  links: DashboardFlowLink[]
}

export interface FlowUserFilterOption {
  value: string
  label: string
  valueLabel: string
  valueRaw: number
  color: string
}

export interface FlowNodeFilterOption {
  kind: FlowNodeKind
  value: string
  label: string
  valueLabel: string
  valueRaw: number
  color: string
}

export interface FlowFilterOptions {
  users: FlowUserFilterOption[]
  nodes: FlowNodeFilterOption[]
}

export interface FlowSummary {
  quota: number
  tokens: number
  requests: number
}

export interface ProcessedFlowData {
  summary: FlowSummary
  flow: DashboardFlowGraph
  filterOptions: FlowFilterOptions
}

// ============================================================================
// Uptime Monitoring Types
// ============================================================================

export interface UptimeMonitor {
  name: string
  uptime: number
  status: number
  group?: string
}

export interface UptimeGroupResult {
  categoryName: string
  monitors: UptimeMonitor[]
}

// ============================================================================
// Dashboard Filter Types
// ============================================================================

export interface DashboardFilters {
  start_timestamp?: Date
  end_timestamp?: Date
  time_granularity?: TimeGranularity
  username?: string
}

/**
 * How the consumption-distribution card is drawn (PRD ac-12).
 *
 * One switch serves both subjects: with a single subject it picks the stacked
 * model bars or the overlay model areas; with the dual subject it picks two
 * side-by-side bars or two translucent overlays. The card head always shows the
 * two pills, so the choice never disappears.
 */
export type ConsumptionDistributionChartType = 'bar' | 'area'

/**
 * The single subject of the consumption-distribution card (PRD ac-12).
 *
 * The card head renders these two as independently pressed pills: one pressed
 * means that subject alone, both pressed mean the dual chart. The stored
 * preference keeps the third, derived state `both` (see
 * `ConsumptionDistributionMetric`), so reading or saving a metric always goes
 * through the set ↔ `quota | tokens | both` mapping.
 */
export type ConsumptionDistributionSubject = 'quota' | 'tokens'

/**
 * Selection of the two subject pills: at least one entry stays `true`.
 *
 * `quota` is the amount subject, `tokens` the Token subject.
 */
export type ConsumptionDistributionSelection = Record<
  ConsumptionDistributionSubject,
  boolean
>

/**
 * What the consumption-distribution card plots.
 *
 * - `quota` — the amount subject only (the historical chart).
 * - `tokens` — the Token subject only.
 * - `both` — one common chart: amount and tokens on the left/right axes,
 *   overlay areas or side-by-side bars (see `ConsumptionDistributionChartType`),
 *   never stacked, totals only.
 *
 * The card derives this from its two pressed subject pills; the preference
 * record stores it verbatim.
 */
export type ConsumptionDistributionMetric = 'quota' | 'tokens' | 'both'

export type ModelAnalyticsChartTab = 'trend' | 'proportion' | 'top'

export interface DashboardChartPreferences {
  consumptionDistributionChart: ConsumptionDistributionChartType
  consumptionDistributionMetric: ConsumptionDistributionMetric
  modelAnalyticsChart: ModelAnalyticsChartTab
  defaultTimeRangeDays: number
  defaultTimeGranularity: TimeGranularity
}

// User analytics selections are held by the dashboard parent so they survive
// switching between dashboard sub-sections, matching the model/flow filters.
export interface UserChartsFilters {
  timeGranularity: TimeGranularity
  selectedRange: number
  topUserLimit: number
}

// ============================================================================
// API Info Types
// ============================================================================

export interface ApiInfoItem {
  url: string
  route: string
  description: string
  color: string
}

export interface PingStatus {
  latency: number | null
  testing: boolean
  error: boolean
}

export type PingStatusMap = Record<string, PingStatus>

// ============================================================================
// Chart Types
// ============================================================================

/**
 * A VChart spec, as produced by the dashboard's spec builders.
 *
 * The dashboard reads spec fields dynamically — tooltip callbacks receive
 * datum records, colour scales are walked by the legend helpers — so the shape
 * stays permissive on purpose instead of mirroring VChart's generic types.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type VChartSpec = Record<string, any>

/**
 * Quantity-unit settings injected into the chart spec builders.
 *
 * `useNumberUnits('dashboard')` has already resolved the preference and the
 * interface language, so the builders never resolve either themselves: they
 * only format through the injected locale and system. `enabled: false` (or
 * `system: 'off'`) writes the plain grouped number (`2,497,294`).
 */
export interface ChartNumberUnits {
  enabled: boolean
  system: QuantityUnitSystem
  locale?: string
}

export interface ProcessedChartData {
  spec_pie: VChartSpec
  spec_line: VChartSpec
  spec_area: VChartSpec
  spec_model_line: VChartSpec
  spec_rank_bar: VChartSpec
  /** Token-subject twin of `spec_line` (`yField: 'Tokens'`, stacked bars). */
  spec_line_tokens: VChartSpec
  /** Token-subject twin of `spec_area` (`yField: 'Tokens'`, overlay area). */
  spec_area_tokens: VChartSpec
  /**
   * Amount and Token totals on one `common` chart: amount on the left axis,
   * Tokens on the right axis, no model breakdown. One shared shape switch picks
   * two translucent overlays (`area`) or two side-by-side bars (`bar`).
   */
  spec_consumption_dual: VChartSpec
  totalQuotaDisplay: string
  totalCountDisplay: string
  totalTokensDisplay: string
}

export interface ProcessedUserChartData {
  spec_user_rank: VChartSpec
  spec_user_trend: VChartSpec
}

// ============================================================================
// Announcement Types
// ============================================================================

export interface AnnouncementItem {
  id?: number
  content: string
  publishDate?: string
  type?: 'default' | 'ongoing' | 'success' | 'warning' | 'error'
  extra?: string
}

// ============================================================================
// FAQ Types
// ============================================================================

export interface FAQItem {
  id?: number
  question: string
  answer: string
}
