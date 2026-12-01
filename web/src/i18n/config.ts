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
import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import { convertDetectedLanguage } from './languages'
// Only the first-paint language bundle stays in the entry chunk: English is both
// the default language and `fallbackLng`, so it must be ready before the first
// render. Every other locale is a separate async chunk (see `LOCALE_LOADERS`) —
// keeping all seven bundles in the entry graph alone cost ~1.8 MiB gzipped.
import en from './locales/en.json'

export type TranslationBundle = typeof en

/** Languages the UI can render, matching `supportedLngs` below. */
export const SUPPORTED_LANGUAGES = [
  'en',
  'zhCN',
  'fr',
  'ru',
  'ja',
  'vi',
  'zhTW',
] as const

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]

type LazyLanguage = Exclude<SupportedLanguage, 'en'>

/**
 * Async bundles for every non-default language. Each entry becomes its own
 * chunk, so a visitor only downloads the languages they actually read.
 */
const LOCALE_LOADERS: Record<
  LazyLanguage,
  () => Promise<{ default: TranslationBundle }>
> = {
  zhCN: () => import('./locales/zh.json'),
  zhTW: () => import('./locales/zh-TW.json'),
  fr: () => import('./locales/fr.json'),
  ru: () => import('./locales/ru.json'),
  ja: () => import('./locales/ja.json'),
  vi: () => import('./locales/vi.json'),
}

/**
 * Bundled resources. `en` is the synchronous default; the other languages are
 * injected later via `addResourceBundle`, so they must not be listed here.
 */
export const resources = { en } as const

const loadedLanguages = new Set<string>(['en'])
const pendingLanguages = new Map<string, Promise<boolean>>()
let warnedLanguages = new Set<string>()

function isLazyLanguage(language: string): language is LazyLanguage {
  return Object.hasOwn(LOCALE_LOADERS, language)
}

/**
 * Load (once) the translation bundle for `language` and register it with the
 * shared i18next instance.
 *
 * Resolves `true` when the language is ready for rendering and `false` when the
 * bundle is unknown or failed to download. A failure is deliberately
 * non-fatal: i18next keeps falling back to English, so a missing chunk can
 * never leave the UI without copy.
 */
export function ensureInterfaceLanguage(
  language: string | null | undefined
): Promise<boolean> {
  if (!language) return Promise.resolve(true)
  if (loadedLanguages.has(language)) return Promise.resolve(true)
  if (!isLazyLanguage(language)) return Promise.resolve(false)

  const pending = pendingLanguages.get(language)
  if (pending) return pending

  const promise = LOCALE_LOADERS[language]()
    .then((module) => {
      i18n.addResourceBundle(
        language,
        'translation',
        module.default.translation,
        true,
        true
      )
      loadedLanguages.add(language)
      return true
    })
    .catch(() => {
      if (!import.meta.env.DEV) return false
      if (warnedLanguages.has(language)) return false
      warnedLanguages = new Set([...warnedLanguages, language])
      console.warn(
        `[i18n] failed to load the "${language}" bundle; falling back to en`
      )
      return false
    })
    .finally(() => {
      pendingLanguages.delete(language)
    })

  pendingLanguages.set(language, promise)
  return promise
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    supportedLngs: [...SUPPORTED_LANGUAGES],
    load: 'currentOnly',
    // Bundled `en` + lazily injected bundles: never ask a (missing) backend to
    // re-fetch languages that are already in the store.
    partialBundledLanguages: true,
    nsSeparator: false, // Allow literal colons in keys (e.g., URLs, labels)
    debug: import.meta.env.DEV,
    interpolation: {
      escapeValue: false, // not needed for react as it escapes by default
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      // Browsers report `zh-CN`/`zh-TW`/`zh`; map them onto our `zhCN`/`zhTW`
      // codes (non-Chinese codes pass through for normal supportedLngs matching).
      convertDetectedLanguage,
    },
  })

/**
 * Language switches must not render half-translated screens: every caller
 * (`components/language-switcher.tsx`, the profile card, auth redirect) awaits
 * `changeLanguage`, so the requested bundle is fetched before the switch.
 */
const changeLanguage = i18n.changeLanguage.bind(i18n)
i18n.changeLanguage = ((language, callback) => {
  const target = Array.isArray(language) ? language[0] : language
  return ensureInterfaceLanguage(target).then(() =>
    changeLanguage(language, callback)
  )
}) as typeof i18n.changeLanguage

// First paint: the detector already picked a language synchronously, so warm
// its chunk immediately. Until it lands the UI renders the English default
// (i18next's `fallbackLng`), then re-renders once the bundle is injected.
//
// `i18n.language` is read instead of `resolvedLanguage`: with only `en` bundled
// i18next resolves the detected language to `en` until its bundle exists.
const initialLanguage = convertDetectedLanguage(
  i18n.language ?? i18n.resolvedLanguage ?? 'en'
)
if (initialLanguage !== 'en') {
  void ensureInterfaceLanguage(initialLanguage).then((ready) => {
    // `addResourceBundle` alone does not notify react-i18next, so re-emit the
    // language change to re-render every `useTranslation` consumer.
    if (ready) void changeLanguage(initialLanguage)
  })
}

export default i18n
