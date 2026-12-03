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
import { RadioGroup as Radio } from '@base-ui/react/radio-group'
import { MousePointer2, Palette, RotateCcw } from 'lucide-react'
import { useRef, useState, type SVGProps } from 'react'
import { useTranslation } from 'react-i18next'

import { IconThemeDark } from '@/assets/custom/icon-theme-dark'
import { IconThemeLight } from '@/assets/custom/icon-theme-light'
import { IconThemeSystem } from '@/assets/custom/icon-theme-system'
import {
  sideDrawerContentClassName,
  sideDrawerFooterClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
} from '@/components/drawer-layout'
import {
  ThemeFlavorGrid,
  ThemeOptionCard,
  ThemeSwatchDots,
} from '@/components/theme-flavor-grid'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { useThemeCustomization } from '@/context/theme-customization-provider'
import { useTheme } from '@/context/theme-provider'
import { useMediaQuery } from '@/hooks'
import { toIntlLocale } from '@/i18n/languages'
import { formatQuantity, resolveQuantityUnitSystem } from '@/lib/format'
import {
  type CardSurface,
  type ConsoleBackground,
  type ContentLayout,
  DEFAULT_THEME_CUSTOMIZATION,
  getThemeFamily,
  type NumberUnitsPreference,
  resolveThemeFont,
  THEME_FAMILIES,
  type ThemeFamily,
  type ThemeFont,
  type ThemeMode,
  type ThemeMotion,
  type ThemeRadius,
  type ThemeScale,
} from '@/lib/theme-customization'
import { cn } from '@/lib/utils'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { useSidebarOptional } from './ui/sidebar'

type ThemeSettingsSheetProps = {
  /** Element that opens the sheet (must be a single interactive element). */
  trigger: React.ReactElement
}

/**
 * The theme sheet shared by the app header (`ConfigDrawer`) and the public
 * header (`ThemeSwitch`).
 *
 * Layout: right-hand sheet on desktop (`≥lg`), bottom sheet on phones. The
 * sheet is the only editor of the theme preference — it drives the two existing
 * providers (`ThemeProvider` for appearance/`html.dark`,
 * `ThemeCustomizationProvider` for family + flavor and the other axes), so there
 * is never a second copy of the theme state.
 *
 * Sections mirror the model: 01 appearance → 02 family → 03 palette, then font,
 * radius, density, card opacity, card motion, console background and (inside the
 * app shell) the expanded ↔ icon-rail sidebar switch. The left-to-right /
 * right-to-left direction switch was removed in 0.0.3: the site is locked to LTR
 * (see `context/direction-provider.tsx`). Opening focuses the active palette
 * card; Esc closes and returns focus to the trigger (both handled by the
 * dialog).
 */
export function ThemeSettingsSheet(props: ThemeSettingsSheetProps) {
  const { t } = useTranslation()
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  // Public pages (landing, auth) mount this sheet without an app shell, so the
  // sidebar context may be absent; shell-only controls render only when it
  // exists instead of throwing inside `useSidebar`.
  const sidebar = useSidebarOptional()
  const { defaultTheme, resetTheme, setTheme, theme } = useTheme()
  const { resetCustomization } = useThemeCustomization()
  const activeFlavorRef = useRef<HTMLSpanElement | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const handleReset = () => {
    sidebar?.setOpen(true)
    resetTheme()
    resetCustomization()
  }

  return (
    <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
      <SheetTrigger render={props.trigger} />
      <SheetContent
        data-theme-sheet=''
        side={isDesktop ? 'right' : 'bottom'}
        initialFocus={() => activeFlavorRef.current}
        className={
          isDesktop
            ? sideDrawerContentClassName('sm:max-w-md')
            : sideDrawerContentClassName('h-auto max-h-[88dvh] rounded-t-xl')
        }
      >
        {!isDesktop && (
          <span
            aria-hidden='true'
            className='bg-muted-foreground/30 mx-auto mt-2 h-1 w-8 shrink-0 rounded-full'
          />
        )}
        <SheetHeader className={sideDrawerHeaderClassName('gap-2.5')}>
          <ThemeSheetBrand />
          <div className='flex min-w-0 flex-col gap-1'>
            <SheetTitle className='font-serif text-lg leading-tight font-semibold tracking-[0.06em]'>
              {t('Theme Settings')}
            </SheetTitle>
            <SheetDescription
              id='config-drawer-description'
              className='text-xs leading-relaxed'
            >
              {t(
                'Choose a mode, family, and palette. Changes apply instantly.'
              )}
            </SheetDescription>
          </div>
        </SheetHeader>
        <div className={sideDrawerFormClassName('gap-5')}>
          <ThemeModeConfig
            defaultTheme={defaultTheme}
            theme={theme}
            onThemeChange={setTheme}
          />
          <ThemeFamilyConfig />
          <ThemeFlavorConfig activeFlavorRef={activeFlavorRef} />
          <FontConfig />
          <RadiusConfig />
          <ScaleConfig />
          <CardSurfaceConfig />
          <CardMotionConfig />
          <ConsoleBackgroundConfig />
          <NumberUnitsConfig />
          <SidebarConfig />
          <ContentLayoutConfig />
        </div>
        <SheetFooter className={sideDrawerFooterClassName('grid-cols-1')}>
          <Button
            variant='outline'
            className='w-full sm:w-auto'
            onClick={handleReset}
            aria-label={t('Reset all settings to default values')}
          >
            <RotateCcw aria-hidden='true' className='size-3.5' />
            {t('Reset')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

/**
 * Palette button used in the app header.
 *
 * Visible at every width: on phones the sheet opens as a bottom sheet, which is
 * the only theme entry point in the shell (the public header has `ThemeSwitch`
 * instead), so hiding it below `md` left mobile users without any way to change
 * the theme.
 */
export function ConfigDrawer() {
  const { t } = useTranslation()

  return (
    <ThemeSettingsSheet
      trigger={
        <Button
          size='icon'
          variant='ghost'
          aria-label={t('Open theme settings')}
        >
          <Palette className='size-[1.2rem]' aria-hidden='true' />
        </Button>
      }
    />
  )
}

/**
 * Sheet masthead: the real site logo from the system config store (so it keeps
 * following `/api/status`) beside the brand wordmark — the same brand pair the
 * sidebar and the auth panel render, and the same typography as the site
 * footer's brand line (`.theme-wordmark`). Decorative, because the dialog title
 * below already names the panel for assistive tech.
 */
function ThemeSheetBrand() {
  const { t } = useTranslation()
  const systemName = useSystemConfigStore((state) => state.config.systemName)
  const logo = useSystemConfigStore((state) => state.config.logo)

  return (
    <div data-slot='theme-brand' className='flex min-w-0 items-center gap-2.5'>
      <span className='border-hairline bg-surface-3 flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border'>
        <img
          src={logo}
          alt=''
          aria-hidden='true'
          className='size-full object-cover'
        />
      </span>
      <span className='flex min-w-0 flex-col gap-1'>
        <span className='theme-display-kicker text-muted-foreground'>
          {t('Theme')}
        </span>
        <span className='theme-wordmark truncate text-base'>{systemName}</span>
      </span>
    </div>
  )
}

function SectionTitle(props: {
  title: string
  /** Two-digit step shown before the title (theme sections only). */
  index?: string
  showReset?: boolean
  onReset?: () => void
}) {
  const { t } = useTranslation()

  return (
    <div className='mb-2 flex min-w-0 items-center gap-2'>
      {props.index ? (
        <span
          aria-hidden='true'
          className='text-muted-foreground/60 font-mono text-[0.625rem] tabular-nums'
        >
          {props.index}
        </span>
      ) : null}
      <span className='text-muted-foreground text-[0.625rem] font-semibold tracking-[0.16em] uppercase'>
        {props.title}
      </span>
      {props.showReset && props.onReset ? (
        <Button
          size='icon'
          variant='ghost'
          className='ms-auto size-5'
          onClick={props.onReset}
          aria-label={t('Reset {{section}}', { section: props.title })}
        >
          <RotateCcw className='size-3' aria-hidden='true' />
        </Button>
      ) : null}
    </div>
  )
}

/** 01 — light/dark/system appearance. */
function ThemeModeConfig(props: {
  theme: ThemeMode
  defaultTheme: ThemeMode
  onThemeChange: (mode: ThemeMode) => void
}) {
  const { t } = useTranslation()
  const options: {
    value: ThemeMode
    label: string
    Icon: (props: SVGProps<SVGSVGElement>) => React.ReactElement
  }[] = [
    { value: 'system', label: t('System'), Icon: IconThemeSystem },
    { value: 'light', label: t('Light'), Icon: IconThemeLight },
    { value: 'dark', label: t('Dark'), Icon: IconThemeDark },
  ]

  return (
    <div>
      <SectionTitle
        index='01'
        title={t('Mode')}
        showReset={props.theme !== props.defaultTheme}
        onReset={() => props.onThemeChange(props.defaultTheme)}
      />
      <Radio
        value={props.theme}
        onValueChange={(value) => props.onThemeChange(value as ThemeMode)}
        className='grid w-full grid-cols-3 gap-2'
        aria-label={t('Select theme mode')}
        aria-describedby='theme-mode-description'
      >
        {options.map((option) => (
          <ThemeOptionCard
            key={option.value}
            value={option.value}
            label={option.label}
            previewClassName='h-9'
            preview={<option.Icon aria-hidden='true' className='h-6 w-auto' />}
          />
        ))}
      </Radio>
      <div id='theme-mode-description' className='sr-only'>
        {t('Choose between system preference, light mode, or dark mode')}
      </div>
    </div>
  )
}

/** 02 — color family (Planetarium / Catppuccin / Tokyo Night / Terracotta). */
function ThemeFamilyConfig() {
  const { t } = useTranslation()
  const { customization, defaults, setFamily } = useThemeCustomization()
  const selected = getThemeFamily(customization.family) ?? THEME_FAMILIES[0]

  return (
    <div>
      <SectionTitle
        index='02'
        title={t('Family')}
        showReset={customization.family !== defaults.family}
        onReset={() => setFamily(defaults.family)}
      />
      {/* Four families do not fit three columns in the sheet: phones and the
          narrow drawer show a 2×2 block, wider sheets a single row of four. */}
      <Radio
        value={customization.family}
        onValueChange={(value) => setFamily(value as ThemeFamily)}
        className='grid w-full grid-cols-2 gap-2 sm:grid-cols-4'
        aria-label={t('Select color family')}
        aria-describedby='theme-family-description'
      >
        {THEME_FAMILIES.map((family) => (
          <ThemeOptionCard
            key={family.value}
            value={family.value}
            label={t(family.labelKey)}
            previewClassName='h-8'
            preview={<ThemeSwatchDots colors={family.swatches} />}
          />
        ))}
      </Radio>
      <p
        id='theme-family-description'
        className='text-muted-foreground mt-2 text-[0.625rem] leading-relaxed'
        aria-live='polite'
      >
        {t(selected.descriptionKey)}
      </p>
    </div>
  )
}

/** 03 — the flavor cards of the active family. */
function ThemeFlavorConfig(props: {
  activeFlavorRef: React.Ref<HTMLSpanElement>
}) {
  const { t } = useTranslation()
  const { customization, setFlavor } = useThemeCustomization()

  return (
    <div>
      <SectionTitle index='03' title={t('Palette')} />
      <ThemeFlavorGrid
        family={customization.family}
        value={customization.flavor}
        onValueChange={setFlavor}
        activeFlavorRef={props.activeFlavorRef}
      />
    </div>
  )
}

/**
 * Font options. Each option previews the font it selects, including Auto, whose
 * preview resolves from the active preset.
 */
const FONT_OPTIONS: {
  value: ThemeFont
  label: string
  // Auto resolves its preview from the active preset.
  preview?: string
}[] = [
  { value: 'default', label: 'Auto', preview: undefined },
  { value: 'sans', label: 'Sans', preview: 'var(--font-public-sans)' },
  { value: 'serif', label: 'Serif', preview: 'var(--font-serif)' },
]

function FontConfig() {
  const { t } = useTranslation()
  const { defaults, customization, setFont } = useThemeCustomization()
  const autoFont = resolveThemeFont(
    'default',
    DEFAULT_THEME_CUSTOMIZATION.preset
  )
  const autoFontFamily =
    autoFont === 'serif' ? 'var(--font-serif)' : 'sans-serif'

  return (
    <div>
      <SectionTitle
        title={t('Font')}
        showReset={customization.font !== defaults.font}
        onReset={() => setFont(defaults.font)}
      />
      <Radio
        value={customization.font}
        onValueChange={(v) => setFont(v as ThemeFont)}
        className='grid w-full grid-cols-3 gap-2'
        aria-label={t('Select body font')}
      >
        {FONT_OPTIONS.map((option) => (
          <ThemeOptionCard
            key={option.value}
            value={option.value}
            label={option.label}
            previewClassName='h-9'
            preview={
              <span
                aria-hidden='true'
                className='text-foreground text-base leading-none font-medium'
                style={{ fontFamily: option.preview ?? autoFontFamily }}
              >
                Aa
              </span>
            }
          />
        ))}
      </Radio>
    </div>
  )
}

const RADIUS_OPTIONS: {
  value: ThemeRadius
  label: string
  // CSS border-radius value used to render the visual preview corner.
  preview: string
}[] = [
  { value: 'default', label: 'Auto', preview: '1rem' },
  { value: 'none', label: '0', preview: '0' },
  { value: 'sm', label: '0.3', preview: '0.3rem' },
  { value: 'md', label: '0.5', preview: '0.5rem' },
  { value: 'lg', label: '0.75', preview: '0.75rem' },
  { value: 'xl', label: '1.0', preview: '1rem' },
]

function RadiusConfig() {
  const { t } = useTranslation()
  const { defaults, customization, setRadius } = useThemeCustomization()

  return (
    <div>
      <SectionTitle
        title={t('Border radius')}
        showReset={customization.radius !== defaults.radius}
        onReset={() => setRadius(defaults.radius)}
      />
      <Radio
        value={customization.radius}
        onValueChange={(v) => setRadius(v as ThemeRadius)}
        className='grid w-full grid-cols-3 gap-2'
        aria-label={t('Select border radius')}
      >
        {RADIUS_OPTIONS.map((option) => (
          <ThemeOptionCard
            key={option.value}
            value={option.value}
            label={
              option.value === 'default' ? t('System default') : option.label
            }
            previewClassName='h-8'
            preview={
              <span
                aria-hidden='true'
                className='border-foreground/60 size-4 border-t-2 border-l-2'
                style={{ borderTopLeftRadius: option.preview }}
              />
            }
          />
        ))}
      </Radio>
    </div>
  )
}

/**
 * Visual preview rows for the density preset. Each row's height represents the
 * relative line-height density (compact = tight rows, comfortable = wide).
 */
function ScalePreview(props: { rows: number; rowGap: string }) {
  return (
    <span
      aria-hidden='true'
      className='flex w-full flex-col justify-center px-2'
      style={{ gap: props.rowGap }}
    >
      {Array.from({ length: props.rows }, (_, index) => 85 - index * 10).map(
        (width) => (
          <span
            key={width}
            className='bg-foreground/50 block h-[2px] rounded-full'
            style={{ width: `${width}%` }}
          />
        )
      )}
    </span>
  )
}

function ScaleConfig() {
  const { t } = useTranslation()
  const { defaults, customization, setScale } = useThemeCustomization()
  const scaleOptions: {
    value: ThemeScale
    label: string
    rows: number
    rowGap: string
  }[] = [
    { value: 'sm', label: t('Compact'), rows: 4, rowGap: '2px' },
    { value: 'default', label: t('Default'), rows: 3, rowGap: '4px' },
    { value: 'lg', label: t('Comfortable'), rows: 2, rowGap: '6px' },
    { value: 'xl', label: t('Super Large'), rows: 1, rowGap: '8px' },
  ]

  return (
    <div>
      <SectionTitle
        title={t('Density')}
        showReset={customization.scale !== defaults.scale}
        onReset={() => setScale(defaults.scale)}
      />
      <Radio
        value={customization.scale}
        onValueChange={(v) => setScale(v as ThemeScale)}
        className='grid w-full grid-cols-2 gap-2'
        aria-label={t('Select interface density')}
      >
        {scaleOptions.map((option) => (
          <ThemeOptionCard
            key={option.value}
            value={option.value}
            label={option.label}
            previewClassName='h-8'
            preview={<ScalePreview rows={option.rows} rowGap={option.rowGap} />}
          />
        ))}
      </Radio>
    </div>
  )
}

/**
 * Mini card plate used as the visual preview of a card-opacity option.
 *
 * The star dots stand in for the ambient backdrop; the plate is painted from the
 * *flavor* surface (`--surface-1`) rather than the live `--card-face`, so the
 * two options always preview their own value instead of echoing the current
 * preference.
 */
function CardSurfacePreview(props: { translucent: boolean }) {
  return (
    <span
      aria-hidden='true'
      className='bg-surface-3 relative flex h-full w-full items-center justify-center overflow-hidden rounded-sm'
      style={{
        backgroundImage:
          'radial-gradient(circle, color-mix(in oklab, var(--foreground) 32%, transparent) 0.5px, transparent 0.6px)',
        backgroundSize: '5px 5px',
      }}
    >
      <span
        className='border-hairline flex h-4 w-9 items-center justify-center rounded-sm border'
        style={{
          backgroundColor: props.translucent
            ? 'color-mix(in oklab, var(--surface-1) 84%, transparent)'
            : 'var(--surface-1)',
        }}
      >
        <span className='bg-foreground/25 block h-1 w-5 rounded-full' />
      </span>
    </span>
  )
}

/**
 * Section: card-face opacity.
 *
 * The two options are the whole state machine: `translucent` (the default) paints
 * the flavor's solid surface at 84 % alpha so the starfield shows faintly behind
 * cards, and `opaque` keeps that surface fully solid for visitors who never want
 * the backdrop to touch a card. Hover and focus never change the face, so a card
 * keeps one opacity from rest to interaction. Tables are exempt by construction:
 * they paint `--table-row`, which stays opaque in both options.
 */
function CardSurfaceConfig() {
  const { t } = useTranslation()
  const { defaults, customization, setCardSurface } = useThemeCustomization()
  const options: { value: CardSurface; label: string }[] = [
    { value: 'opaque', label: t('Opaque') },
    { value: 'translucent', label: t('Translucent') },
  ]

  return (
    <div>
      <SectionTitle
        title={t('Card opacity')}
        showReset={customization.cardSurface !== defaults.cardSurface}
        onReset={() => setCardSurface(defaults.cardSurface)}
      />
      <Radio
        value={customization.cardSurface}
        onValueChange={(v) => setCardSurface(v as CardSurface)}
        className='grid w-full grid-cols-2 gap-2'
        aria-label={t('Select card opacity')}
      >
        {options.map((option) => (
          <ThemeOptionCard
            key={option.value}
            value={option.value}
            label={option.label}
            previewClassName='h-8'
            preview={
              <CardSurfacePreview
                translucent={option.value === 'translucent'}
              />
            }
          />
        ))}
      </Radio>
    </div>
  )
}

/**
 * Section: decorative card motion (PRD ac-8).
 *
 * A two-choice Radio like every other axis — the sheet deliberately has no
 * Switch. `Off` (the default) keeps cards perfectly still; `On` lets a card tilt
 * a couple of degrees toward the pointer. The switch only owns *card* motion:
 * the console backdrop and the deep-space scene keep their own settings, and the
 * helper line says so. A reduced-motion visitor or a touch device stays still
 * even with `On` — that gate lives in `components/card-tilt`, not here, because
 * it must apply to every consumer of `useCardTilt`.
 */
function CardMotionConfig() {
  const { t } = useTranslation()
  const { defaults, customization, setMotion } = useThemeCustomization()
  const options: { value: ThemeMotion; label: string }[] = [
    { value: 'off', label: t('Off') },
    { value: 'on', label: t('On') },
  ]

  return (
    <div>
      <SectionTitle
        title={t('Card motion')}
        showReset={customization.motion !== defaults.motion}
        onReset={() => setMotion(defaults.motion)}
      />
      <Radio
        value={customization.motion}
        onValueChange={(v) => setMotion(v as ThemeMotion)}
        className='grid w-full grid-cols-2 gap-2'
        aria-label={t('Select card motion')}
        aria-describedby='card-motion-description'
      >
        {options.map((option) => (
          <ThemeOptionCard
            key={option.value}
            value={option.value}
            label={option.label}
            previewClassName='h-9'
            preview={<CardMotionPreview active={option.value === 'on'} />}
          />
        ))}
      </Radio>
      <p
        id='card-motion-description'
        className='text-muted-foreground mt-2 text-[0.625rem] leading-relaxed'
      >
        {t(
          'Cards tilt toward the pointer. Background effects keep their own settings.'
        )}
      </p>
    </div>
  )
}

/**
 * Mini card used as the visual preview of a motion option.
 *
 * `off` draws the plate dead flat; `on` tilts it around its bottom edge and adds
 * a pointer arrow, so the two options read as "still card" versus "card
 * following the cursor". The tilt is a static transform on purpose: a preview
 * that animates by itself would contradict a switch that is currently off.
 */
function CardMotionPreview(props: { active: boolean }) {
  return (
    <span
      aria-hidden='true'
      className='relative flex h-full w-full items-center justify-center'
    >
      {props.active ? (
        <MousePointer2 className='text-foreground/45 absolute top-0.5 left-1/2 ml-2.5 size-2.5' />
      ) : null}
      <span
        className='border-hairline bg-surface-1 flex h-4 w-9 items-center justify-center rounded-sm border'
        style={{
          transform: props.active ? 'rotate(-8deg)' : undefined,
          transformOrigin: '50% 100%',
        }}
      >
        <span className='bg-foreground/25 block h-1 w-5 rounded-full' />
      </span>
    </span>
  )
}

/**
 * Section: console backdrop (PRD ac-6, ac-9).
 *
 * 约束（星枢 0.0.3 / U03 + 0.0.6 / U02，改动前先读）：
 * - 三个选项就是全部状态机：`solid`（默认）、`ambient`（星河）与 `nebula`
 *   （深空）；文案 key 用英文原文（`Console background` / `Solid color` /
 *   `Dynamic starfield` / `Deep space`），与 `Card opacity` 同风格，翻译由
 *   `_planetarium` overlay 统一提供。
 * - 只作用于登录后的控制台：首页与登录页的星空由 `PublicLayout` /
 *   `AuthBrandPanel` 结构性地保持，不经过本偏好，所以本 section 在公开页也显示
 *   （与 `Content width` 的“持久偏好在公开页可改”先例一致），由标题自我限定。
 * - `reset` 回 `solid` 并清掉存储键（由 provider 负责）。
 * - 预览必须“一眼可辨”：`solid` 是“纯色画布 + 极淡 wash”（不画星星），
 *   `ambient` 画星点，`nebula` 画深空（黑洞圆点 + 吸积盘 + 稀疏星点）。三卡在
 *   手机竖排、`sm` 以上并排，标签过长时按 `truncate` 收尾，绝不互相挤压。
 */
function ConsoleBackgroundConfig() {
  const { t } = useTranslation()
  const { defaults, customization, setConsoleBackground } =
    useThemeCustomization()
  const options: { value: ConsoleBackground; label: string }[] = [
    { value: 'solid', label: t('Solid color') },
    { value: 'ambient', label: t('Dynamic starfield') },
    { value: 'nebula', label: t('Deep space') },
  ]

  return (
    <div>
      <SectionTitle
        title={t('Console background')}
        showReset={
          customization.consoleBackground !== defaults.consoleBackground
        }
        onReset={() => setConsoleBackground(defaults.consoleBackground)}
      />
      <Radio
        value={customization.consoleBackground}
        onValueChange={(v) => setConsoleBackground(v as ConsoleBackground)}
        className='grid w-full grid-cols-1 gap-2 sm:grid-cols-3'
        aria-label={t('Select console background')}
        aria-describedby='console-background-description'
      >
        {options.map((option) => (
          <ThemeOptionCard
            key={option.value}
            value={option.value}
            label={option.label}
            previewClassName='h-9'
            preview={<ConsoleBackgroundPreview value={option.value} />}
          />
        ))}
      </Radio>
      <div id='console-background-description' className='sr-only'>
        {t(
          'Applies inside the console only. The home and sign-in pages keep their starfield.'
        )}
      </div>
    </div>
  )
}

/**
 * The four states both scopes offer. `Off` / `On` style labels are stored as
 * i18n keys (registered in `i18n/static-keys.ts`) because the label is resolved
 * from this table rather than from a literal translation call.
 */
const NUMBER_UNITS_OPTIONS: {
  value: NumberUnitsPreference
  labelKey: string
}[] = [
  { value: 'off', labelKey: 'Off' },
  { value: 'auto', labelKey: 'Follow language' },
  { value: 'zh', labelKey: 'Chinese units' },
  { value: 'en', labelKey: 'English units' },
]

/** Sample count every option previews, so the four writing styles are visible. */
const NUMBER_UNITS_PREVIEW_VALUE = 12_345

/**
 * One number-unit scope: its title, four state cards and the one-line
 * description (PRD ac-5).
 *
 * Each card previews the *same* sample count in its own writing style, so the
 * difference between "12,345", "12.35K" and "1.23万" is visible without leaving
 * the sheet. `Follow language` previews whatever the interface language would
 * resolve to right now, which is why the section passes the converted locale in
 * rather than reading the language itself.
 */
function NumberUnitsGroup(props: {
  id: string
  title: string
  description: string
  value: NumberUnitsPreference
  onChange: (value: NumberUnitsPreference) => void
  locale: string | undefined
}) {
  const { t } = useTranslation()

  return (
    <div>
      <span className='text-muted-foreground mb-1.5 block text-[0.625rem] leading-none font-medium'>
        {props.title}
      </span>
      <Radio
        value={props.value}
        onValueChange={(v) => props.onChange(v as NumberUnitsPreference)}
        className='grid w-full grid-cols-2 gap-2'
        aria-label={props.title}
        aria-describedby={`${props.id}-description`}
      >
        {NUMBER_UNITS_OPTIONS.map((option) => (
          <ThemeOptionCard
            key={option.value}
            value={option.value}
            label={t(option.labelKey)}
            previewClassName='h-8'
            preview={
              <span className='text-foreground text-sm leading-none font-medium tabular-nums'>
                {formatQuantity(NUMBER_UNITS_PREVIEW_VALUE, {
                  locale: props.locale,
                  system: resolveQuantityUnitSystem(option.value, props.locale),
                })}
              </span>
            }
          />
        ))}
      </Radio>
      <p
        id={`${props.id}-description`}
        className='text-muted-foreground mt-1.5 text-[0.625rem] leading-relaxed'
      >
        {props.description}
      </p>
    </div>
  )
}

/**
 * Section: number units (PRD ac-1, ac-4, ac-5).
 *
 * 约束（改动前先读）：
 * - 两个粒度就是一个 section 里的两组：工作台默认 `auto`（跟随界面语言，中文
 *   万/亿/万亿、其余语言 K/M/B/T），数据看板默认 `off`（完整数字 + 千分位）。
 *   两组各自落盘、互不影响，由 provider 的两个 setter 负责。
 * - `SectionTitle` 不带 `index`：只有 01/02/03 是主题步骤，其余分节都不带序号，
 *   这里沿用后者，避免把既有编号整体重排。
 * - 组级可访问名称用组标题自身（`Workbench numbers` / `Dashboard numbers`），
 *   说明文案走 `aria-describedby`；`Off` 复用既有键，不新增同义文案。
 * - 重置只回本 section 的两个值；全局 `Reset` 由 provider 统一清键。
 */
function NumberUnitsConfig() {
  const { t, i18n } = useTranslation()
  const {
    defaults,
    customization,
    setNumberUnitsDashboard,
    setNumberUnitsWorkbench,
  } = useThemeCustomization()
  // The interface code (`zhCN` / `zhTW`) is not a BCP-47 tag: convert it once
  // here so the preview text never hands a raw code to `Intl`.
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const isDefault =
    customization.numberUnitsWorkbench === defaults.numberUnitsWorkbench &&
    customization.numberUnitsDashboard === defaults.numberUnitsDashboard

  return (
    <div>
      <SectionTitle
        title={t('Number units')}
        showReset={!isDefault}
        onReset={() => {
          setNumberUnitsWorkbench(defaults.numberUnitsWorkbench)
          setNumberUnitsDashboard(defaults.numberUnitsDashboard)
        }}
      />
      <div className='flex flex-col gap-3'>
        <NumberUnitsGroup
          id='number-units-workbench'
          title={t('Workbench numbers')}
          description={t('Choose how the workbench writes large numbers')}
          value={customization.numberUnitsWorkbench}
          onChange={setNumberUnitsWorkbench}
          locale={locale}
        />
        <NumberUnitsGroup
          id='number-units-dashboard'
          title={t('Dashboard numbers')}
          description={t('Choose how the dashboard writes large numbers')}
          value={customization.numberUnitsDashboard}
          onChange={setNumberUnitsDashboard}
          locale={locale}
        />
      </div>
    </div>
  )
}

/**
 * Mini viewport used as the visual preview of a console-background option.
 *
 * `solid` paints the flavor canvas plus the same two-stop wash the CSS layer
 * uses, so the option previews a flat colour instead of echoing the current
 * backdrop. `ambient` keeps the star dots of the dynamic starfield, and
 * `nebula` previews the deep-space scene (a layered accretion disc around a dark
 * horizon) with pure gradients — no image, no canvas, so a preview never costs a
 * frame. All three mount the same mini card, in the bottom-right corner: it reads
 * as "backdrop behind cards" without covering the centre of the plate, which is
 * where the deep-space scene puts its horizon.
 */
function ConsoleBackgroundPreview(props: { value: ConsoleBackground }) {
  return (
    <span
      aria-hidden='true'
      className='relative flex h-full w-full items-center justify-center overflow-hidden rounded-sm'
      style={{ backgroundColor: 'var(--background)' }}
    >
      {props.value === 'ambient' ? (
        <span
          className='absolute inset-0'
          style={{
            backgroundImage:
              'radial-gradient(circle, color-mix(in oklab, var(--foreground) 32%, transparent) 0.5px, transparent 0.6px)',
            backgroundSize: '5px 5px',
          }}
        />
      ) : null}
      {props.value === 'solid' ? (
        <span
          className='absolute inset-0'
          style={{
            backgroundImage: [
              'radial-gradient(ellipse 58% 42% at 8% 0%, color-mix(in oklab, var(--ambient-a) 20%, transparent), transparent 72%)',
              'radial-gradient(ellipse 46% 34% at 96% 8%, color-mix(in oklab, var(--ambient-b) 26%, transparent), transparent 76%)',
            ].join(', '),
          }}
        />
      ) : null}
      {props.value === 'nebula' ? <DeepSpacePreview /> : null}
      <span
        data-slot='console-background-card'
        className='border-hairline absolute right-1.5 bottom-1 h-3 w-6 rounded-sm border'
        style={{
          backgroundColor:
            'color-mix(in oklab, var(--surface-1) 92%, transparent)',
        }}
      />
    </span>
  )
}

/**
 * Ink of one thumbnail appearance.
 *
 * The night set is the palette the canvas painter draws with; the paper set
 * lowers every opacity (cream shows a tint far more readily than the night
 * canvas) and swaps the star ink for the muted ink the light ambient sky uses
 * (`--pl-star` on paper is the muted foreground, not the rose accent).
 */
const DEEP_SPACE_PREVIEW_INK = {
  light: { star: 'var(--muted-foreground)', hot: 58, cool: 38, warm: 14 },
  dark: { star: 'var(--star-tint)', hot: 72, cool: 46, warm: 14 },
} as const

/**
 * One `background-size` entry per layer: the three star grids tile (one dot per
 * cell, three different periods, so the field does not read as a lattice) and the
 * five atmosphere layers fill the plate.
 */
const DEEP_SPACE_PREVIEW_BACKGROUND_SIZE =
  '11px 11px, 13px 13px, 17px 17px, auto, auto, auto, auto, auto'
/** One `background-position` entry per layer: only the star grids are offset. */
const DEEP_SPACE_PREVIEW_BACKGROUND_POSITION =
  '0 0, 5px 3px, 9px 7px, 0 0, 0 0, 0 0, 0 0, 0 0'

/** Layer list of one appearance, top layer first (the order CSS wants). */
function deepSpacePreviewLayers(ink: {
  star: string
  hot: number
  cool: number
  warm: number
}): string[] {
  // The photon ring, the limb and the shell glow are fractions of the hot ink so
  // the shadow keeps reading as one light source when the appearance changes.
  const photon = ink.hot
  const photonTail = Math.round(ink.hot * 0.4)
  const limb = Math.round(ink.hot * 0.36)
  const glow = Math.round(ink.hot * 0.26)
  const glowCool = Math.round(ink.cool * 0.26)

  return [
    // Sparse stars, three offset grids at decreasing brightness.
    `radial-gradient(circle, color-mix(in oklab, ${ink.star} 45%, transparent) 0.35px, transparent 0.62px)`,
    `radial-gradient(circle, color-mix(in oklab, ${ink.star} 26%, transparent) 0.28px, transparent 0.52px)`,
    `radial-gradient(circle, color-mix(in oklab, ${ink.star} 13%, transparent) 0.42px, transparent 0.8px)`,
    // Photon ring: a thin bright circle just outside the horizon (`1.035r` in the
    // painter, here ≈ 4.9px of a ≈ 4.7px horizon).
    `radial-gradient(circle at 50% 50%, transparent 0 4.5px, color-mix(in oklab, var(--primary) ${photon}%, transparent) 4.9px, color-mix(in oklab, var(--primary) ${photonTail}%, transparent) 5.6px, transparent 6px)`,
    // Horizon limb: the rim of starlight just inside the shadow edge.
    `radial-gradient(circle at 50% 50%, transparent 0 3.8px, color-mix(in oklab, var(--primary) ${limb}%, transparent) 4.6px, transparent 5px)`,
    // Event horizon: the `--background` token at the painter's 16% `void`.
    'radial-gradient(circle at 50% 50%, color-mix(in oklab, var(--background) 16%, black) 0 4.5px, transparent 5.1px)',
    // Shell glow around the shadow, hot at the ring fading into the cool ink.
    `radial-gradient(circle at 50% 50%, transparent 0 4.8px, color-mix(in oklab, var(--primary) ${glow}%, transparent) 5.9px, color-mix(in oklab, var(--chart-2) ${glowCool}%, transparent) 8.6px, transparent 12.5px)`,
    // Disc wash: squashed ellipse, hot `--primary` rim inside the cool bands.
    `radial-gradient(ellipse 70% 26% at 50% 50%, transparent 0 22%, color-mix(in oklab, var(--primary) ${ink.hot}%, transparent) 35%, color-mix(in oklab, var(--chart-2) ${ink.cool}%, transparent) 52%, color-mix(in oklab, var(--chart-3) ${ink.warm}%, transparent) 67%, transparent 83%)`,
  ]
}

const DEEP_SPACE_PREVIEW_LIGHT_LAYERS = deepSpacePreviewLayers(
  DEEP_SPACE_PREVIEW_INK.light
)
const DEEP_SPACE_PREVIEW_DARK_LAYERS = deepSpacePreviewLayers(
  DEEP_SPACE_PREVIEW_INK.dark
)

/** Layer list per appearance, as CSS `background-image` wants it. */
const DEEP_SPACE_PREVIEW_LAYER_SETS = {
  light: DEEP_SPACE_PREVIEW_LIGHT_LAYERS.join(', '),
  dark: DEEP_SPACE_PREVIEW_DARK_LAYERS.join(', '),
} as const

/**
 * Miniature deep-space scene for the third background option.
 *
 * Mirrors the canvas painter's recipe with gradients only, so the preview cannot
 * drift from the real scene: the event horizon is the `--background` token
 * darkened to the same ~16 % the painter uses for `void` (a warm charcoal hole on
 * cream paper, near-black on the night flavors), the disc is the flavor ink (hot
 * `--primary` inside, `--chart-2` and `--chart-3` in the cool outer bands), and
 * the photon ring sits just outside the shadow. The stack is eight
 * `radial-gradient` layers and each appearance gets its own alpha set, because
 * the paper canvas needs less opacity than the night canvas. No image, no canvas
 * and no frame cost either way.
 */
function DeepSpacePreview() {
  const { resolvedTheme } = useTheme()
  const appearance = resolvedTheme === 'dark' ? 'dark' : 'light'

  return (
    <span
      data-slot='deep-space-preview'
      data-appearance={appearance}
      className='absolute inset-0'
      style={{
        backgroundImage: DEEP_SPACE_PREVIEW_LAYER_SETS[appearance],
        backgroundSize: DEEP_SPACE_PREVIEW_BACKGROUND_SIZE,
        backgroundPosition: DEEP_SPACE_PREVIEW_BACKGROUND_POSITION,
      }}
    />
  )
}

/**
 * Shell sidebar control.
 *
 * The app shell always renders the edge-to-edge, full-height `sidebar` variant
 * with `collapsible='icon'` (design §D); the width 180px ↔ 56px is the only axis
 * the user can still choose. The previous Inset/Floating and Offcanvas/None
 * options were removed because the shell locks both — offering them only let
 * users pick a state that never took effect.
 */
function SidebarConfig() {
  const { t } = useTranslation()
  const sidebar = useSidebarOptional()
  // Below `md` the shell uses a slide-over drawer instead of the rail, so the
  // width switch has nothing to act on — render it away instead of leaving an
  // inert control behind a CSS `hidden`.
  const hasRail = useMediaQuery('(min-width: 768px)')
  if (!sidebar || !hasRail) return null

  return (
    <div>
      <SectionTitle
        title={t('Sidebar')}
        showReset={!sidebar.open}
        onReset={() => sidebar.setOpen(true)}
      />
      <Radio
        value={sidebar.open ? 'expanded' : 'icon'}
        onValueChange={(next) => sidebar.setOpen(next === 'expanded')}
        className='grid w-full grid-cols-2 gap-2'
        aria-label={t('Select sidebar width')}
        aria-describedby='sidebar-description'
      >
        <ThemeOptionCard
          value='expanded'
          label={t('Expanded')}
          previewClassName='h-9 items-stretch'
          preview={<SidebarPreview expanded />}
        />
        <ThemeOptionCard
          value='icon'
          label={t('Icon rail')}
          previewClassName='h-9 items-stretch'
          preview={<SidebarPreview expanded={false} />}
        />
      </Radio>
      <p id='sidebar-description' className='sr-only'>
        {t('Choose between the expanded sidebar or the compact icon rail')}
      </p>
    </div>
  )
}

/** Mini shell mock: a rail on the left and a content column on the right. */
function SidebarPreview(props: { expanded: boolean }) {
  return (
    <span aria-hidden='true' className='flex h-full w-full gap-1 p-1'>
      <span
        className={cn(
          'bg-foreground/25 rounded-sm',
          props.expanded ? 'w-4' : 'w-2'
        )}
      />
      <span className='flex flex-1 flex-col gap-1'>
        <span className='bg-foreground/15 block h-1.5 w-full rounded-full' />
        <span className='bg-foreground/15 block h-1.5 w-3/4 rounded-full' />
      </span>
    </span>
  )
}

function ContentLayoutConfig() {
  const { t } = useTranslation()
  const { defaults, customization, setContentLayout } = useThemeCustomization()
  // The centered-content rule only applies to the wide shell; on phones every
  // page is already full-bleed.
  const hasWideShell = useMediaQuery('(min-width: 768px)')

  if (!hasWideShell) return null

  return (
    <div>
      <SectionTitle
        title={t('Content width')}
        showReset={customization.contentLayout !== defaults.contentLayout}
        onReset={() => setContentLayout(defaults.contentLayout)}
      />
      <Radio
        value={customization.contentLayout}
        onValueChange={(v) => setContentLayout(v as ContentLayout)}
        className='grid w-full grid-cols-2 gap-2'
        aria-label={t('Select content width')}
      >
        {[
          { value: 'full' as const, label: t('Full width') },
          { value: 'centered' as const, label: t('Centered') },
        ].map((option) => (
          <ThemeOptionCard
            key={option.value}
            value={option.value}
            label={option.label}
            previewClassName='h-9 items-stretch'
            preview={
              <ContentLayoutPreview centered={option.value === 'centered'} />
            }
          />
        ))}
      </Radio>
    </div>
  )
}

/**
 * Mini "page" mock used as the visual preview for content-width options.
 * `full` fills horizontally, `centered` clamps the body to a narrow column.
 */
function ContentLayoutPreview(props: { centered: boolean }) {
  return (
    <span aria-hidden='true' className='flex w-full flex-col gap-1 p-1.5'>
      <span className='bg-foreground/35 block h-1 w-full rounded-sm' />
      <span
        className={cn(
          'flex flex-1 flex-col gap-1',
          props.centered ? 'mx-auto w-1/2' : 'w-full'
        )}
      >
        <span className='bg-foreground/50 block h-[2px] w-full rounded-full' />
        <span className='bg-foreground/50 block h-[2px] w-3/4 rounded-full' />
      </span>
    </span>
  )
}
