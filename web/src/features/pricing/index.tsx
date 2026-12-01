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
import { Filter } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

import {
  EmptyState,
  LoadingSkeleton,
  ModelCardGrid,
  PricingMobileFilters,
  PricingSidebar,
  PricingTable,
  PricingToolbar,
  SearchBar,
  ModelDetailsDrawer,
} from './components'
import type { PricingSidebarProps } from './components/pricing-sidebar'
import { EXCLUDED_GROUPS, VIEW_MODES } from './constants'
import { useFilters } from './hooks/use-filters'
import { usePricingData } from './hooks/use-pricing-data'
import type { MarketSearch } from './lib/search-schema'

export interface PricingProps {
  /** Validated `/market` search params (deep link start state). */
  search?: MarketSearch
}

/**
 * The model square, rendered inside the console shell (`/market`).
 *
 * Structure follows the reference spec P2: an in-shell page head (title,
 * description, search + filter on the right), a 280px filter column, a 32px
 * toolbar row, and a 1/2/3-column card grid. The page never mounts the public
 * layout — the sidebar, breadcrumb and ambient backdrop come from
 * `AuthenticatedLayout`.
 */
export function Pricing(props: PricingProps) {
  const { t } = useTranslation()
  const [selectedModelName, setSelectedModelName] = useState<string | null>(
    null
  )
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  const {
    models,
    vendors,
    groupRatio,
    usableGroup,
    endpointMap,
    autoGroups,
    modelOrder,
    isLoading,
    priceRate,
    usdExchangeRate,
  } = usePricingData()

  const {
    searchInput,
    sortBy,
    vendorFilter,
    groupFilter,
    quotaTypeFilter,
    endpointTypeFilter,
    tagFilter,
    tokenUnit,
    viewMode,
    showRechargePrice,
    setSearchInput,
    setSortBy,
    setVendorFilter,
    setGroupFilter,
    setQuotaTypeFilter,
    setEndpointTypeFilter,
    setTagFilter,
    setTokenUnit,
    setViewMode,
    setShowRechargePrice,
    filteredModels,
    hasActiveFilters,
    activeFilterCount,
    availableTags,
    clearFilters,
    clearSearch,
  } = useFilters(models || [], modelOrder, props.search)

  const handleModelClick = useCallback((modelName: string) => {
    setSelectedModelName(modelName)
  }, [])

  const selectedModel = useMemo(
    () =>
      selectedModelName
        ? (models || []).find(
            (model) => model.model_name === selectedModelName
          ) || null
        : null,
    [models, selectedModelName]
  )

  const availableGroups = useMemo(
    () =>
      Object.keys(usableGroup || {}).filter(
        (g) => !EXCLUDED_GROUPS.includes(g)
      ),
    [usableGroup]
  )

  const handleClearAll = useCallback(() => {
    clearFilters()
    clearSearch()
  }, [clearFilters, clearSearch])

  const sidebarProps: PricingSidebarProps = {
    quotaTypeFilter,
    endpointTypeFilter,
    vendorFilter,
    groupFilter,
    tagFilter,
    onQuotaTypeChange: setQuotaTypeFilter,
    onEndpointTypeChange: setEndpointTypeFilter,
    onVendorChange: setVendorFilter,
    onGroupChange: setGroupFilter,
    onTagChange: setTagFilter,
    vendors: vendors || [],
    groups: availableGroups,
    groupRatios: groupRatio,
    tags: availableTags,
    models: models || [],
    hasActiveFilters,
    onClearFilters: clearFilters,
  }

  const renderPricingContent = () => {
    if (filteredModels.length === 0) {
      return (
        <EmptyState
          searchQuery={searchInput}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={handleClearAll}
        />
      )
    }

    if (viewMode === VIEW_MODES.CARD) {
      return (
        <ModelCardGrid
          models={filteredModels}
          onModelClick={handleModelClick}
          priceRate={priceRate}
          usdExchangeRate={usdExchangeRate}
          tokenUnit={tokenUnit}
          showRechargePrice={showRechargePrice}
          selectedGroup={groupFilter}
        />
      )
    }

    return (
      <PricingTable
        models={filteredModels}
        priceRate={priceRate}
        usdExchangeRate={usdExchangeRate}
        tokenUnit={tokenUnit}
        showRechargePrice={showRechargePrice}
        selectedGroup={groupFilter}
        onModelClick={handleModelClick}
      />
    )
  }

  return (
    <SectionPageLayout>
      <SectionPageLayout.Content>
        <div className='flex min-h-0 flex-col gap-3 sm:gap-4'>
          <header className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4'>
            <div className='min-w-0'>
              <h1 className='font-serif text-xl leading-tight font-medium tracking-tight sm:text-2xl'>
                {t('Model Square')}
              </h1>
              <p className='text-muted-foreground mt-1 max-w-2xl text-xs leading-relaxed sm:text-sm'>
                {t(
                  'Discover curated AI models, compare pricing and capabilities, and choose the right model for every scenario.'
                )}
              </p>
            </div>
            <div className='flex w-full shrink-0 items-center gap-2 sm:w-auto'>
              <SearchBar
                value={searchInput}
                onChange={setSearchInput}
                onClear={clearSearch}
                placeholder={t(
                  'Search model name, provider, endpoint, or tag...'
                )}
                className='min-w-0 flex-1 sm:w-72 sm:flex-none'
              />
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => setMobileFiltersOpen(true)}
                className='h-8 shrink-0 gap-1.5 px-2.5 text-xs xl:hidden'
              >
                <Filter className='size-3.5' />
                {t('Filter')}
                {activeFilterCount > 0 && (
                  <Badge className='ml-0.5 size-5 justify-center p-0 text-[10px] tabular-nums'>
                    {activeFilterCount}
                  </Badge>
                )}
              </Button>
            </div>
          </header>

          {isLoading ? (
            <LoadingSkeleton viewMode={viewMode} />
          ) : (
            <div className='grid min-h-0 gap-3 sm:gap-4 xl:grid-cols-[280px_minmax(0,1fr)]'>
              {/* 星枢 0.0.8 (design §6 sticky 方案 A): the filter card is pinned
                  against the shell's `#content` scrollport and its height budget
                  is the real viewport minus the app header only — the old
                  `calc(100dvh-9rem)` reserved a page header and a footer that
                  this page does not have, wasting ~6rem of list height. It now
                  keeps a 1rem gap below the header (`top-4`) and a 1rem gap at
                  the bottom (`-2rem` total), so the card reads as a floating
                  rail instead of touching both edges. Its own `overflow-y-auto`
                  still scrolls the filters when they exceed that budget. */}
              <PricingSidebar
                {...sidebarProps}
                className='hover-scrollbar sticky top-4 hidden max-h-[calc(100svh_-_var(--app-header-height,3rem)_-_2rem)] self-start overflow-y-auto xl:block'
              />

              <div className='flex min-w-0 flex-col gap-3 sm:gap-4'>
                <PricingToolbar
                  filteredCount={filteredModels.length}
                  totalCount={models?.length}
                  sortBy={sortBy}
                  onSortChange={setSortBy}
                  tokenUnit={tokenUnit}
                  onTokenUnitChange={setTokenUnit}
                  showRechargePrice={showRechargePrice}
                  onRechargePriceChange={setShowRechargePrice}
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                />

                {renderPricingContent()}
              </div>
            </div>
          )}

          <PricingMobileFilters
            open={mobileFiltersOpen}
            onOpenChange={setMobileFiltersOpen}
            sidebar={sidebarProps}
          />

          {selectedModel && (
            <ModelDetailsDrawer
              open={Boolean(selectedModel)}
              onOpenChange={(open) => {
                if (!open) setSelectedModelName(null)
              }}
              model={selectedModel}
              groupRatio={groupRatio || {}}
              usableGroup={usableGroup || {}}
              endpointMap={
                (endpointMap as Record<
                  string,
                  { path?: string; method?: string }
                >) || {}
              }
              autoGroups={autoGroups || []}
              priceRate={priceRate ?? 1}
              usdExchangeRate={usdExchangeRate ?? 1}
              tokenUnit={tokenUnit}
              showRechargePrice={showRechargePrice}
            />
          )}
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
