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
 * Theme customization constants and types.
 *
 * Lives in `lib/` (not `context/`) so it can be imported alongside the
 * provider without breaking React Fast Refresh boundaries.
 *
 * Planetarium models the theme as `family × flavor × mode`:
 * - a **family** is a colour system (Planetarium / Catppuccin / Tokyo Night /
 *   Terracotta);
 * - a **flavor** is one concrete palette inside a family and owns its own
 *   light/dark appearance (the authority for tokens);
 * - a **mode** is the user preference (`system | light | dark`) that picks the
 *   family's light or dark flavor.
 */

/**
 * @deprecated Legacy upstream presets, kept for data migration only.
 *
 * The v1 `newapi:theme:v1:preset` value is migrated once to the Planetarium
 * family (see `theme-storage.ts`); these palettes are no longer exposed by any
 * selector, but their CSS blocks stay in `theme-presets.css` as a fallback.
 */
export const THEME_PRESETS = [
  {
    value: 'default',
    name: 'Default',
    swatches: ['oklch(0.72 0.18 250)', 'oklch(0.7 0.12 280)'],
  },
  {
    // Inspired by Anthropic's official brand language: warm cream canvas
    // (#faf9f5) paired with clay/coral (#d97757) as the single accent.
    // Swatches preview the canvas → accent gradient that defines the system.
    value: 'anthropic',
    name: 'Anthropic',
    swatches: ['oklch(0.984 0.005 95)', 'oklch(0.685 0.142 38)'],
  },
  {
    value: 'simple-large',
    name: 'Simple Large-font',
    swatches: ['oklch(0.15 0 0)', 'oklch(0.99 0 0)'],
  },
  {
    value: 'underground',
    name: 'Underground',
    swatches: ['oklch(0.5315 0.0694 156.19)', 'oklch(0.5748 0.0862 336.52)'],
  },
  {
    value: 'rose-garden',
    name: 'Rose Garden',
    swatches: ['oklch(0.5827 0.2418 12.23)', 'oklch(0.8131 0.1129 5.67)'],
  },
  {
    value: 'lake-view',
    name: 'Lake View',
    swatches: ['oklch(0.765 0.177 163.22)', 'oklch(0.551 0.0899 200.52)'],
  },
  {
    value: 'sunset-glow',
    name: 'Sunset Glow',
    swatches: ['oklch(0.5591 0.1882 25.33)', 'oklch(0.7938 0.1248 42.42)'],
  },
  {
    value: 'forest-whisper',
    name: 'Forest Whisper',
    swatches: ['oklch(0.5276 0.1072 182.22)', 'oklch(0.5236 0.0505 250.18)'],
  },
  {
    value: 'ocean-breeze',
    name: 'Ocean Breeze',
    swatches: ['oklch(0.5461 0.2152 262.88)', 'oklch(0.5854 0.2041 277.12)'],
  },
  {
    value: 'lavender-dream',
    name: 'Lavender Dream',
    swatches: ['oklch(0.5709 0.1808 306.89)', 'oklch(0.811 0.0589 201.14)'],
  },
] as const

export type ThemePreset = (typeof THEME_PRESETS)[number]['value']
export type ThemeRadius = 'default' | 'none' | 'sm' | 'md' | 'lg' | 'xl'
export type ThemeScale = 'default' | 'sm' | 'lg' | 'xl'
export type ContentLayout = 'full' | 'centered'

/**
 * Opacity of the card face (design §C, card-surface rule).
 *
 * - `translucent` — the default: the flavor's solid surface at ~84 % alpha, so
 *   the starfield shows faintly behind cards while body text keeps its AA
 *   contrast.
 * - `opaque` — the full solid surface, for visitors who never want the backdrop
 *   to touch a card. This is a *preference*, never a hover state: the face keeps
 *   exactly one value in both variants.
 *
 * The value is applied to `<body data-theme-card-surface>` and consumed by the
 * `--card-face` token in `theme.css`. Tables deliberately do *not* follow it:
 * they paint `--table-row`, which stays the opaque flavor surface in both
 * variants so the starfield can never run through a row of data.
 */
export type CardSurface = 'opaque' | 'translucent'

/**
 * Decorative motion preference (design §2, PRD ac-8).
 *
 * - `off` — the default: nothing registers with the shared tilt field, so a
 *   card never moves toward the pointer and an idle page runs no extra rAF.
 * - `on` — cards tilt a few degrees toward the neighbouring pointer.
 *
 * The switch only gates *decorative card motion* (the card tilt and the pointer
 * follow it drives). Background effects — the ambient starfield and the
 * deep-space scene — keep their own settings and are never turned off by this
 * value. The `prefers-reduced-motion` and touch-device gates always win over
 * `on`: see `isCardTiltEnabled` in `components/card-tilt`.
 *
 * The value is applied to `<body data-card-motion>` and read by `useCardTilt`.
 */
export type ThemeMotion = 'off' | 'on'

/**
 * Backdrop of the authenticated console (PRD ac-6, ac-9).
 *
 * - `solid` — the default: a static canvas layer painted from the flavor's
 *   `--background` plus a ≤3 % theme wash. No `<canvas>`, no rAF, no pointer
 *   listeners, so an idle console costs nothing.
 * - `ambient` — the previous dynamic starfield (`AmbientBackground`), kept as an
 *   opt-in for visitors who want the full planetarium backdrop at work.
 * - `nebula` — the deep-space scene (PRD ac-9/ac-10): a black hole with an
 *   accretion disc and a weakened particle field, mounted by
 *   `AuthenticatedLayout` as the third backdrop. The home and sign-in pages keep
 *   their own full-intensity scene regardless of this preference.
 *
 * The value is applied to `<body data-console-background>` and only changes the
 * `AuthenticatedLayout` mount point; the home and sign-in pages keep their own
 * starfield regardless of this preference.
 *
 * 约束（星枢 0.0.3 / U03，0.0.6 / ac-9 扩档）：`solid` 下控制台不得挂载
 * `AmbientBackground` 或 `DeepSpaceScene`，也不得新增 canvas / rAF / 指针监听；
 * `ambient` 与 `nebula` 都复用既有引擎（`nebula` = 同一片星空 + 削弱版深空场景），
 * 不得再开第二套循环。
 */
export type ConsoleBackground = 'solid' | 'ambient' | 'nebula'

/**
 * Number-unit preference of one console scope (PRD ac-1, ac-4).
 *
 * - `off` — the plain number with the standard thousands grouping
 *   (`2,497,294.63`). The default for the data dashboard.
 * - `auto` — follow the interface language: Chinese reads 万/亿/万亿, every other
 *   language reads K/M/B/T. The default for the workbench.
 * - `zh` / `en` — force one unit system regardless of the interface language.
 *
 * The preference is stored per scope (`numberUnitsWorkbench` /
 * `numberUnitsDashboard`) so the two pages can never change each other. The
 * value itself is resolved by `resolveQuantityUnitSystem` in `quantity-units.ts`;
 * this type only describes what the user picked.
 */
export type NumberUnitsPreference = 'off' | 'auto' | 'zh' | 'en'

/** Colour family. Each family ships one light and one dark default flavor. */
export type ThemeFamily =
  | 'planetarium'
  | 'catppuccin'
  | 'tokyonight'
  | 'terracotta'

/**
 * The twelve concrete palettes. The value is also the CSS attribute value used
 * by `[data-theme-flavor]` blocks in `theme-presets.css`, so it must stay
 * stable.
 */
export type ThemeFlavor =
  | 'planetarium-day'
  | 'planetarium-night'
  | 'latte'
  | 'frappe'
  | 'macchiato'
  | 'mocha'
  | 'day'
  | 'storm'
  | 'night'
  | 'moon'
  | 'terracotta-day'
  | 'terracotta-night'

/** Appearance a single flavor is built for. */
export type ThemeFlavorMode = 'light' | 'dark'

/** User-facing appearance preference. `system` follows the OS. */
export type ThemeMode = 'system' | ThemeFlavorMode

export type ThemeFamilyDefinition = {
  value: ThemeFamily
  /** i18n key for the family name. */
  labelKey: string
  /** i18n key for the one-line family description. */
  descriptionKey: string
  /**
   * Three-colour family preview: `[light canvas, family signature accent,
   * dark canvas]`.
   *
   * The signature is the accent both dark flavors share, so the picker reads as
   * one family identity rather than one flavor's palette.
   */
  swatches: readonly [string, string, string]
  lightFlavor: ThemeFlavor
  darkFlavor: ThemeFlavor
}

export type ThemeFlavorDefinition = {
  value: ThemeFlavor
  family: ThemeFamily
  mode: ThemeFlavorMode
  /** i18n key for the flavor name. */
  labelKey: string
  /**
   * Three-colour card preview: `[canvas, accent, alternate accent]`.
   *
   * `swatches[0]` doubles as the flavor canvas colour written to
   * `<meta name="theme-color">`.
   */
  swatches: readonly [string, string, string]
}

/**
 * Families shown by the theme picker, in display order.
 *
 * Abstract families (Catppuccin, Tokyo Night) are credited to their upstream
 * projects; the palette values live in `theme-presets.css`. `Terracotta` is our own
 * warm paper/ink family, inspired by the reference console console palette.
 */
export const THEME_FAMILIES: readonly ThemeFamilyDefinition[] = [
  {
    value: 'planetarium',
    labelKey: 'theme.family.planetarium',
    descriptionKey: 'theme.family.planetarium.description',
    swatches: ['#f6f3ec', '#c23a7c', '#0b0f1a'],
    lightFlavor: 'planetarium-day',
    darkFlavor: 'planetarium-night',
  },
  {
    value: 'catppuccin',
    labelKey: 'theme.family.catppuccin',
    descriptionKey: 'theme.family.catppuccin.description',
    // Latte's mantle canvas, the shared mauve accent, Mocha's crust canvas.
    swatches: ['#e6e9ef', '#cba6f7', '#11111b'],
    lightFlavor: 'latte',
    darkFlavor: 'mocha',
  },
  {
    value: 'tokyonight',
    labelKey: 'theme.family.tokyonight',
    descriptionKey: 'theme.family.tokyonight.description',
    // Day's bg canvas, the shared blue accent (Storm/Night), Night's bg canvas.
    swatches: ['#e1e2e7', '#7aa2f7', '#1a1b26'],
    lightFlavor: 'day',
    darkFlavor: 'night',
  },
  {
    value: 'terracotta',
    labelKey: 'theme.family.terracotta',
    descriptionKey: 'theme.family.terracotta.description',
    // Terracotta-day's canvas (the rc.7 layering pass deepened it from #efeeec
    // so the card face can float 1.183:1 above it), the shared clay accent,
    // Terracotta-night's canvas.
    swatches: ['#eae6df', '#9c4f26', '#1b1a18'],
    lightFlavor: 'terracotta-day',
    darkFlavor: 'terracotta-night',
  },
]

/** The twelve flavors shown by the theme picker, grouped by family order. */
export const THEME_FLAVORS: readonly ThemeFlavorDefinition[] = [
  {
    value: 'planetarium-day',
    family: 'planetarium',
    mode: 'light',
    labelKey: 'theme.flavor.planetarium-day',
    swatches: ['#f6f3ec', '#c23a7c', '#3b6fd4'],
  },
  {
    value: 'planetarium-night',
    family: 'planetarium',
    mode: 'dark',
    labelKey: 'theme.flavor.planetarium-night',
    swatches: ['#0b0f1a', '#f4a7c7', '#8fc7ff'],
  },
  {
    value: 'latte',
    family: 'catppuccin',
    mode: 'light',
    labelKey: 'theme.flavor.latte',
    swatches: ['#e6e9ef', '#8839ef', '#1e66f5'],
  },
  {
    value: 'frappe',
    family: 'catppuccin',
    mode: 'dark',
    labelKey: 'theme.flavor.frappe',
    swatches: ['#232634', '#ca9ee6', '#8caaee'],
  },
  {
    value: 'macchiato',
    family: 'catppuccin',
    mode: 'dark',
    labelKey: 'theme.flavor.macchiato',
    swatches: ['#181926', '#c6a0f6', '#8aadf4'],
  },
  {
    value: 'mocha',
    family: 'catppuccin',
    mode: 'dark',
    labelKey: 'theme.flavor.mocha',
    swatches: ['#11111b', '#cba6f7', '#89b4fa'],
  },
  {
    value: 'day',
    family: 'tokyonight',
    mode: 'light',
    labelKey: 'theme.flavor.day',
    swatches: ['#e1e2e7', '#2e7de9', '#9854f1'],
  },
  {
    value: 'storm',
    family: 'tokyonight',
    mode: 'dark',
    labelKey: 'theme.flavor.storm',
    swatches: ['#24283b', '#7aa2f7', '#bb9af7'],
  },
  {
    value: 'night',
    family: 'tokyonight',
    mode: 'dark',
    labelKey: 'theme.flavor.night',
    swatches: ['#1a1b26', '#7aa2f7', '#bb9af7'],
  },
  {
    value: 'moon',
    family: 'tokyonight',
    mode: 'dark',
    labelKey: 'theme.flavor.moon',
    swatches: ['#222436', '#82aaff', '#c099ff'],
  },
  {
    // Canvas swatch doubles as `<meta name="theme-color">`, so it must equal
    // the flavor's `--background` in `theme-presets.css`.
    value: 'terracotta-day',
    family: 'terracotta',
    mode: 'light',
    labelKey: 'theme.flavor.terracotta-day',
    swatches: ['#eae6df', '#9c4f26', '#6d4b8f'],
  },
  {
    value: 'terracotta-night',
    family: 'terracotta',
    mode: 'dark',
    labelKey: 'theme.flavor.terracotta-night',
    swatches: ['#1b1a18', '#e0896a', '#a78bfa'],
  },
]

export const DEFAULT_THEME_FAMILY: ThemeFamily = 'planetarium'
export const DEFAULT_THEME_FLAVOR: ThemeFlavor = 'planetarium-night'

export const THEME_FAMILY_VALUES: ReadonlySet<ThemeFamily> = new Set(
  THEME_FAMILIES.map((family) => family.value)
)

export const THEME_FLAVOR_VALUES: ReadonlySet<ThemeFlavor> = new Set(
  THEME_FLAVORS.map((flavor) => flavor.value)
)

export const THEME_MODE_VALUES: ReadonlySet<ThemeMode> = new Set([
  'system',
  'light',
  'dark',
])

export const THEME_PRESET_VALUES = new Set(
  THEME_PRESETS.map((p) => p.value)
) as ReadonlySet<ThemePreset>

export const THEME_FONT_VALUES: ReadonlySet<ThemeFont> = new Set([
  'default',
  'sans',
  'serif',
])

export const THEME_RADIUS_VALUES: ReadonlySet<ThemeRadius> = new Set([
  'default',
  'none',
  'sm',
  'md',
  'lg',
  'xl',
])

export const THEME_SCALE_VALUES: ReadonlySet<ThemeScale> = new Set([
  'default',
  'sm',
  'lg',
  'xl',
])

export const CONTENT_LAYOUT_VALUES: ReadonlySet<ContentLayout> = new Set([
  'full',
  'centered',
])

export const CARD_SURFACE_VALUES: ReadonlySet<CardSurface> = new Set([
  'opaque',
  'translucent',
])

export const THEME_MOTION_VALUES: ReadonlySet<ThemeMotion> = new Set([
  'off',
  'on',
])

export const CONSOLE_BACKGROUND_VALUES: ReadonlySet<ConsoleBackground> =
  new Set(['solid', 'ambient', 'nebula'])

export const NUMBER_UNITS_VALUES: ReadonlySet<NumberUnitsPreference> = new Set([
  'off',
  'auto',
  'zh',
  'en',
])

/**
 * Font axis for the theme.
 *
 * - `default` — use the browser's sans-serif unless the active preset
 *   specifies its own font (Anthropic uses serif).
 * - `sans` — explicitly use Public Sans.
 * - `serif` — use the display serif stack (Songti-first, see `--font-serif`
 *   in `theme.css`). Monospace contexts keep their own family via Tailwind
 *   preflight and `.font-mono`.
 */
export type ThemeFont = 'default' | 'sans' | 'serif'

/**
 * The resolved (non-`default`) font value applied to the DOM. The provider
 * always sets `data-theme-font` to one of these concrete values so CSS only
 * needs simple attribute selectors (no `:not()` gymnastics, no per-preset
 * font branches).
 */
export type ResolvedThemeFont = 'system' | Exclude<ThemeFont, 'default'>

export type ThemeCustomization = {
  /**
   * @deprecated Legacy upstream preset. Always `'default'` since the family
   * migration; kept so existing consumers (chart re-render keys) keep working
   * and old stored values can still be recognised while migrating.
   */
  preset: ThemePreset
  family: ThemeFamily
  flavor: ThemeFlavor
  font: ThemeFont
  radius: ThemeRadius
  scale: ThemeScale
  contentLayout: ContentLayout
  cardSurface: CardSurface
  /** Decorative card motion; `off` by default (see `ThemeMotion`). */
  motion: ThemeMotion
  /** Console backdrop; `solid` by default (see `ConsoleBackground`). */
  consoleBackground: ConsoleBackground
  /** Workbench number units; `auto` follows the interface language. */
  numberUnitsWorkbench: NumberUnitsPreference
  /** Data-dashboard number units; `off` keeps the plain number. */
  numberUnitsDashboard: NumberUnitsPreference
}

export const DEFAULT_THEME_CUSTOMIZATION: ThemeCustomization = {
  preset: 'default',
  family: DEFAULT_THEME_FAMILY,
  flavor: DEFAULT_THEME_FLAVOR,
  font: 'default',
  radius: 'default',
  scale: 'default',
  contentLayout: 'full',
  cardSurface: 'translucent',
  motion: 'off',
  consoleBackground: 'solid',
  numberUnitsWorkbench: 'auto',
  numberUnitsDashboard: 'off',
}

/**
 * Preset → default font mapping. Used by the provider to resolve the user's
 * `font: 'default'` preference against the active preset.
 *
 * Presets without a font override use the browser's sans-serif. Public
 * Sans is reserved for an explicit user choice.
 */
export const PRESET_DEFAULT_FONT: Partial<
  Record<ThemePreset, ResolvedThemeFont>
> = {
  anthropic: 'serif',
}

/**
 * Resolve a user font preference + active preset into the concrete font that
 * should drive the DOM. Pure function so it's safe to call inside both the
 * effect that applies the attribute and the UI preview that hints at what
 * `default` will render as.
 */
export function resolveThemeFont(
  font: ThemeFont,
  preset: ThemePreset
): ResolvedThemeFont {
  if (font === 'default') {
    return PRESET_DEFAULT_FONT[preset] ?? 'system'
  }
  return font
}

export function isThemeFamily(value: unknown): value is ThemeFamily {
  return (
    typeof value === 'string' && THEME_FAMILY_VALUES.has(value as ThemeFamily)
  )
}

export function isThemeFlavor(value: unknown): value is ThemeFlavor {
  return (
    typeof value === 'string' && THEME_FLAVOR_VALUES.has(value as ThemeFlavor)
  )
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && THEME_MODE_VALUES.has(value as ThemeMode)
}

export function isCardSurface(value: unknown): value is CardSurface {
  return (
    typeof value === 'string' && CARD_SURFACE_VALUES.has(value as CardSurface)
  )
}

export function isThemeMotion(value: unknown): value is ThemeMotion {
  return (
    typeof value === 'string' && THEME_MOTION_VALUES.has(value as ThemeMotion)
  )
}

export function isConsoleBackground(
  value: unknown
): value is ConsoleBackground {
  return (
    typeof value === 'string' &&
    CONSOLE_BACKGROUND_VALUES.has(value as ConsoleBackground)
  )
}

export function isNumberUnitsPreference(
  value: unknown
): value is NumberUnitsPreference {
  return (
    typeof value === 'string' &&
    NUMBER_UNITS_VALUES.has(value as NumberUnitsPreference)
  )
}

export function getThemeFamily(
  family: ThemeFamily
): ThemeFamilyDefinition | undefined {
  return THEME_FAMILIES.find((definition) => definition.value === family)
}

export function getThemeFlavor(
  flavor: ThemeFlavor
): ThemeFlavorDefinition | undefined {
  return THEME_FLAVORS.find((definition) => definition.value === flavor)
}

/** Flavors of a family, in display order. */
export function getThemeFamilyFlavors(
  family: ThemeFamily
): readonly ThemeFlavorDefinition[] {
  return THEME_FLAVORS.filter((flavor) => flavor.family === family)
}

/** Appearance reported by the operating system, or `light` outside a browser. */
export function resolveSystemFlavorMode(): ThemeFlavorMode {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return 'light'
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

/**
 * Resolve the flavor a family should use for a mode.
 *
 * - `light` / `dark` → the family's light / dark default flavor.
 * - `system` → follows `prefers-color-scheme`.
 *
 * A manually picked flavor of the same appearance (e.g. Catppuccin Frappe) is
 * preserved by the provider — mode only decides which *default* to fall back
 * to, never which explicit flavor the user chose.
 */
export function resolveFlavor(
  family: ThemeFamily,
  mode: ThemeMode
): ThemeFlavor {
  const definition = getThemeFamily(family) ?? THEME_FAMILIES[0]
  if (mode === 'light') return definition.lightFlavor
  if (mode === 'dark') return definition.darkFlavor
  return resolveSystemFlavorMode() === 'dark'
    ? definition.darkFlavor
    : definition.lightFlavor
}
