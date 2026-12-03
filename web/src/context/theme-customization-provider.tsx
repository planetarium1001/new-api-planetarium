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
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import { useTheme } from '@/context/theme-provider'
import { applyThemeColorMeta } from '@/lib/theme-color'
import {
  CARD_SURFACE_VALUES,
  type CardSurface,
  CONSOLE_BACKGROUND_VALUES,
  type ConsoleBackground,
  CONTENT_LAYOUT_VALUES,
  type ContentLayout,
  DEFAULT_THEME_CUSTOMIZATION,
  DEFAULT_THEME_FAMILY,
  getThemeFlavor,
  NUMBER_UNITS_VALUES,
  type NumberUnitsPreference,
  resolveFlavor,
  resolveThemeFont,
  THEME_FONT_VALUES,
  THEME_MOTION_VALUES,
  THEME_RADIUS_VALUES,
  THEME_SCALE_VALUES,
  type ThemeCustomization,
  type ThemeFamily,
  type ThemeFlavor,
  type ThemeFlavorMode,
  type ThemeFont,
  type ThemeMotion,
  type ThemeRadius,
  type ThemeScale,
} from '@/lib/theme-customization'
import {
  normalizeThemePreference,
  persistThemePreference,
  readLegacyThemePreference,
  readThemeCookiePreference,
  readThemeMirror,
  readThemePreference,
  resolveThemePreference,
  type ThemePreference,
  type ThemePreferenceResolution,
  THEME_STORAGE_KEYS,
  writeThemePreference,
} from '@/lib/theme-storage'

function applyAttribute(
  element: Element | null,
  name: string,
  value: string | null
) {
  if (!element) return
  if (value === null) {
    element.removeAttribute(name)
  } else {
    element.setAttribute(name, value)
  }
}

/**
 * The flavor tokens are read from `[data-theme-flavor]`, which the first-paint
 * script can only put on `<html>` (the `<body>` does not exist yet). Mirroring
 * the attributes on both elements keeps first paint and runtime consistent and
 * lets tests/consumers read the value from `<body>`, like the other theme axes.
 */
function applyFlavorAttributes(family: ThemeFamily, flavor: ThemeFlavor) {
  if (typeof document === 'undefined') return
  for (const element of [document.documentElement, document.body]) {
    applyAttribute(element, 'data-theme-family', family)
    applyAttribute(element, 'data-theme-flavor', flavor)
  }
}

function readStoredResolution(
  systemMode: ThemeFlavorMode
): ThemePreferenceResolution {
  const legacy = readLegacyThemePreference()
  return resolveThemePreference({
    cookie: readThemeCookiePreference(),
    mirror: readThemeMirror(),
    legacyPreset: legacy.preset,
    legacyMode: legacy.mode,
    systemMode,
  })
}

type ThemeCustomizationContextType = {
  defaults: ThemeCustomization
  customization: ThemeCustomization
  setFamily: (family: ThemeFamily) => void
  setFlavor: (flavor: ThemeFlavor) => void
  setFont: (font: ThemeFont) => void
  setRadius: (radius: ThemeRadius) => void
  setScale: (scale: ThemeScale) => void
  setContentLayout: (contentLayout: ContentLayout) => void
  setCardSurface: (cardSurface: CardSurface) => void
  setMotion: (motion: ThemeMotion) => void
  setConsoleBackground: (consoleBackground: ConsoleBackground) => void
  setNumberUnitsWorkbench: (preference: NumberUnitsPreference) => void
  setNumberUnitsDashboard: (preference: NumberUnitsPreference) => void
  resetCustomization: () => void
}

// Fallback used when a consumer renders outside the provider (e.g. an error
// route mounted before providers are ready, or stale HMR boundaries). Keeping
// it permissive prevents the whole tree from crashing — the UI just behaves
// like the defaults until the real provider re-mounts.
const FALLBACK_CONTEXT: ThemeCustomizationContextType = {
  defaults: DEFAULT_THEME_CUSTOMIZATION,
  customization: DEFAULT_THEME_CUSTOMIZATION,
  setFamily: () => {},
  setFlavor: () => {},
  setFont: () => {},
  setRadius: () => {},
  setScale: () => {},
  setContentLayout: () => {},
  setCardSurface: () => {},
  setMotion: () => {},
  setConsoleBackground: () => {},
  setNumberUnitsWorkbench: () => {},
  setNumberUnitsDashboard: () => {},
  resetCustomization: () => {},
}

const ThemeCustomizationContext =
  createContext<ThemeCustomizationContextType>(FALLBACK_CONTEXT)

export function ThemeCustomizationProvider(props: {
  children: React.ReactNode
}) {
  const { resolvedTheme, theme: mode, setTheme } = useTheme()
  // The appearance the flavor must match: for `system` that is the OS value
  // `ThemeProvider` already tracks, so flavor and `html.dark` never disagree.
  const effectiveMode: ThemeFlavorMode =
    mode === 'system' ? resolvedTheme : mode

  const [initialResolution] = useState(() =>
    readStoredResolution(effectiveMode)
  )
  const [family, _setFamily] = useState<ThemeFamily>(
    initialResolution.preference.family
  )
  const [flavor, _setFlavor] = useState<ThemeFlavor>(
    initialResolution.preference.flavor
  )
  const [font, _setFont] = useState<ThemeFont>(() =>
    readThemePreference<ThemeFont>(
      THEME_STORAGE_KEYS.font,
      THEME_FONT_VALUES,
      DEFAULT_THEME_CUSTOMIZATION.font
    )
  )
  const [radius, _setRadius] = useState<ThemeRadius>(() =>
    readThemePreference<ThemeRadius>(
      THEME_STORAGE_KEYS.radius,
      THEME_RADIUS_VALUES,
      DEFAULT_THEME_CUSTOMIZATION.radius
    )
  )
  const [scale, _setScale] = useState<ThemeScale>(() =>
    readThemePreference<ThemeScale>(
      THEME_STORAGE_KEYS.scale,
      THEME_SCALE_VALUES,
      DEFAULT_THEME_CUSTOMIZATION.scale
    )
  )
  const [contentLayout, _setContentLayout] = useState<ContentLayout>(() =>
    readThemePreference<ContentLayout>(
      THEME_STORAGE_KEYS.contentLayout,
      CONTENT_LAYOUT_VALUES,
      DEFAULT_THEME_CUSTOMIZATION.contentLayout
    )
  )
  const [cardSurface, _setCardSurface] = useState<CardSurface>(() =>
    readThemePreference<CardSurface>(
      THEME_STORAGE_KEYS.cardSurface,
      CARD_SURFACE_VALUES,
      DEFAULT_THEME_CUSTOMIZATION.cardSurface
    )
  )
  // 关闭是默认值且不落盘：没有存储键即 `off`，与 cardSurface 同构。
  const [motion, _setMotion] = useState<ThemeMotion>(() =>
    readThemePreference<ThemeMotion>(
      THEME_STORAGE_KEYS.motion,
      THEME_MOTION_VALUES,
      DEFAULT_THEME_CUSTOMIZATION.motion
    )
  )
  // 纯色是默认值且不落盘：没有存储键即 `solid`，与 cardSurface 同构。
  const [consoleBackground, _setConsoleBackground] =
    useState<ConsoleBackground>(() =>
      readThemePreference<ConsoleBackground>(
        THEME_STORAGE_KEYS.consoleBackground,
        CONSOLE_BACKGROUND_VALUES,
        DEFAULT_THEME_CUSTOMIZATION.consoleBackground
      )
    )
  // 工作台默认跟随语言、数据看板默认关闭，两者各自落盘（PRD ac-4）。
  const [numberUnitsWorkbench, _setNumberUnitsWorkbench] =
    useState<NumberUnitsPreference>(() =>
      readThemePreference<NumberUnitsPreference>(
        THEME_STORAGE_KEYS.numberUnitsWorkbench,
        NUMBER_UNITS_VALUES,
        DEFAULT_THEME_CUSTOMIZATION.numberUnitsWorkbench
      )
    )
  const [numberUnitsDashboard, _setNumberUnitsDashboard] =
    useState<NumberUnitsPreference>(() =>
      readThemePreference<NumberUnitsPreference>(
        THEME_STORAGE_KEYS.numberUnitsDashboard,
        NUMBER_UNITS_VALUES,
        DEFAULT_THEME_CUSTOMIZATION.numberUnitsDashboard
      )
    )

  // Keep the flavor aligned with family + appearance. A manually picked flavor
  // that already belongs to the family and matches the appearance (e.g.
  // Catppuccin Frappe in dark mode) is preserved; everything else falls back to
  // the family's default flavor for the current appearance.
  useEffect(() => {
    const definition = getThemeFlavor(flavor)
    if (definition?.family === family && definition.mode === effectiveMode) {
      return
    }
    _setFlavor(resolveFlavor(family, effectiveMode))
  }, [family, effectiveMode, flavor])

  // Mirror state to the <html>/<body> attributes so theme-presets.css can
  // override CSS variables at the right cascade layer. The legacy
  // `data-theme-preset` attribute is removed so old preset blocks cannot win.
  useEffect(() => {
    if (typeof document === 'undefined') return
    document.body.removeAttribute('data-theme-preset')
    applyFlavorAttributes(family, flavor)
  }, [family, flavor])

  // Resolve Auto into the preset font or the browser's sans-serif while
  // keeping an explicit Sans choice distinct from that browser fallback.
  useEffect(() => {
    if (typeof document === 'undefined') return
    applyAttribute(
      document.body,
      'data-theme-font',
      resolveThemeFont(font, DEFAULT_THEME_CUSTOMIZATION.preset)
    )
  }, [font])

  useEffect(() => {
    if (typeof document === 'undefined') return
    applyAttribute(
      document.body,
      'data-theme-radius',
      radius === DEFAULT_THEME_CUSTOMIZATION.radius ? null : radius
    )
  }, [radius])

  useEffect(() => {
    if (typeof document === 'undefined') return
    applyAttribute(
      document.body,
      'data-theme-scale',
      scale === DEFAULT_THEME_CUSTOMIZATION.scale ? null : scale
    )
  }, [scale])

  useEffect(() => {
    if (typeof document === 'undefined') return
    applyAttribute(document.body, 'data-theme-content-layout', contentLayout)
  }, [contentLayout])

  // Card face opacity. The attribute is always written (including the default
  // `translucent`) so tests and the CSS both read one authoritative value;
  // only the `opaque` value resolves `--card-face` back to the solid surface.
  useEffect(() => {
    if (typeof document === 'undefined') return
    applyAttribute(document.body, 'data-theme-card-surface', cardSurface)
  }, [cardSurface])

  // Decorative card motion. Always written (including the default `off`) so
  // `useCardTilt`, the CSS fallback and the tests read one authoritative value
  // instead of inferring the preference from a missing attribute.
  useEffect(() => {
    if (typeof document === 'undefined') return
    applyAttribute(document.body, 'data-card-motion', motion)
  }, [motion])

  // Console backdrop preference. Always written (including the default `solid`)
  // so tests and CSS read one authoritative value; the layout branch does the
  // actual mount decision, this attribute is only the observable mirror.
  useEffect(() => {
    if (typeof document === 'undefined') return
    applyAttribute(document.body, 'data-console-background', consoleBackground)
  }, [consoleBackground])

  const preference = useMemo<ThemePreference>(
    () => normalizeThemePreference({ family, flavor, mode }, effectiveMode),
    [family, flavor, mode, effectiveMode]
  )

  // Cookie first + localStorage mirror, so a reload (and the first-paint
  // script) restores the exact family/flavor/mode triple. Also keeps the
  // browser chrome colour in sync with the active palette.
  useEffect(() => {
    persistThemePreference(preference)
    applyThemeColorMeta(preference.flavor)
  }, [preference])

  const setFamily = useCallback(
    (value: ThemeFamily) => {
      _setFamily(value)
      _setFlavor(resolveFlavor(value, effectiveMode))
    },
    [effectiveMode]
  )

  const setFlavor = useCallback(
    (value: ThemeFlavor) => {
      const definition = getThemeFlavor(value)
      if (!definition) return
      _setFamily(definition.family)
      _setFlavor(value)
      // A manually picked flavor owns its appearance, so the mode follows it:
      // dark-only flavors lock dark mode instead of leaving `html.dark` stale.
      setTheme(definition.mode)
    },
    [setTheme]
  )

  const setFont = useCallback((value: ThemeFont) => {
    _setFont(value)
    writeThemePreference(
      THEME_STORAGE_KEYS.font,
      value === DEFAULT_THEME_CUSTOMIZATION.font ? null : value
    )
  }, [])

  const setRadius = useCallback((value: ThemeRadius) => {
    _setRadius(value)
    writeThemePreference(
      THEME_STORAGE_KEYS.radius,
      value === DEFAULT_THEME_CUSTOMIZATION.radius ? null : value
    )
  }, [])

  const setScale = useCallback((value: ThemeScale) => {
    _setScale(value)
    writeThemePreference(
      THEME_STORAGE_KEYS.scale,
      value === DEFAULT_THEME_CUSTOMIZATION.scale ? null : value
    )
  }, [])

  const setContentLayout = useCallback((value: ContentLayout) => {
    _setContentLayout(value)
    writeThemePreference(
      THEME_STORAGE_KEYS.contentLayout,
      value === DEFAULT_THEME_CUSTOMIZATION.contentLayout ? null : value
    )
  }, [])

  const setCardSurface = useCallback((value: CardSurface) => {
    _setCardSurface(value)
    writeThemePreference(
      THEME_STORAGE_KEYS.cardSurface,
      value === DEFAULT_THEME_CUSTOMIZATION.cardSurface ? null : value
    )
  }, [])

  const setMotion = useCallback((value: ThemeMotion) => {
    _setMotion(value)
    writeThemePreference(
      THEME_STORAGE_KEYS.motion,
      value === DEFAULT_THEME_CUSTOMIZATION.motion ? null : value
    )
  }, [])

  const setConsoleBackground = useCallback((value: ConsoleBackground) => {
    _setConsoleBackground(value)
    writeThemePreference(
      THEME_STORAGE_KEYS.consoleBackground,
      value === DEFAULT_THEME_CUSTOMIZATION.consoleBackground ? null : value
    )
  }, [])

  const setNumberUnitsWorkbench = useCallback(
    (value: NumberUnitsPreference) => {
      _setNumberUnitsWorkbench(value)
      writeThemePreference(
        THEME_STORAGE_KEYS.numberUnitsWorkbench,
        value === DEFAULT_THEME_CUSTOMIZATION.numberUnitsWorkbench
          ? null
          : value
      )
    },
    []
  )

  const setNumberUnitsDashboard = useCallback(
    (value: NumberUnitsPreference) => {
      _setNumberUnitsDashboard(value)
      writeThemePreference(
        THEME_STORAGE_KEYS.numberUnitsDashboard,
        value === DEFAULT_THEME_CUSTOMIZATION.numberUnitsDashboard
          ? null
          : value
      )
    },
    []
  )

  const resetCustomization = useCallback(() => {
    _setFamily(DEFAULT_THEME_CUSTOMIZATION.family)
    _setFlavor(resolveFlavor(DEFAULT_THEME_FAMILY, effectiveMode))
    setFont(DEFAULT_THEME_CUSTOMIZATION.font)
    setRadius(DEFAULT_THEME_CUSTOMIZATION.radius)
    setScale(DEFAULT_THEME_CUSTOMIZATION.scale)
    setContentLayout(DEFAULT_THEME_CUSTOMIZATION.contentLayout)
    setCardSurface(DEFAULT_THEME_CUSTOMIZATION.cardSurface)
    setMotion(DEFAULT_THEME_CUSTOMIZATION.motion)
    setConsoleBackground(DEFAULT_THEME_CUSTOMIZATION.consoleBackground)
    setNumberUnitsWorkbench(DEFAULT_THEME_CUSTOMIZATION.numberUnitsWorkbench)
    setNumberUnitsDashboard(DEFAULT_THEME_CUSTOMIZATION.numberUnitsDashboard)
  }, [
    effectiveMode,
    setFont,
    setRadius,
    setScale,
    setContentLayout,
    setCardSurface,
    setMotion,
    setConsoleBackground,
    setNumberUnitsWorkbench,
    setNumberUnitsDashboard,
  ])

  const value = useMemo<ThemeCustomizationContextType>(
    () => ({
      defaults: DEFAULT_THEME_CUSTOMIZATION,
      customization: {
        preset: DEFAULT_THEME_CUSTOMIZATION.preset,
        family,
        flavor,
        font,
        radius,
        scale,
        contentLayout,
        cardSurface,
        motion,
        consoleBackground,
        numberUnitsWorkbench,
        numberUnitsDashboard,
      },
      setFamily,
      setFlavor,
      setFont,
      setRadius,
      setScale,
      setContentLayout,
      setCardSurface,
      setMotion,
      setConsoleBackground,
      setNumberUnitsWorkbench,
      setNumberUnitsDashboard,
      resetCustomization,
    }),
    [
      family,
      flavor,
      font,
      radius,
      scale,
      contentLayout,
      cardSurface,
      motion,
      consoleBackground,
      numberUnitsWorkbench,
      numberUnitsDashboard,
      setFamily,
      setFlavor,
      setFont,
      setRadius,
      setScale,
      setContentLayout,
      setCardSurface,
      setMotion,
      setConsoleBackground,
      setNumberUnitsWorkbench,
      setNumberUnitsDashboard,
      resetCustomization,
    ]
  )

  return (
    <ThemeCustomizationContext.Provider value={value}>
      {props.children}
    </ThemeCustomizationContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useThemeCustomization() {
  return useContext(ThemeCustomizationContext)
}
