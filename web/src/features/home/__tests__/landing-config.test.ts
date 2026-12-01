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
import { describe, expect, it } from 'vitest'

import en from '@/i18n/locales/en.json'
import fr from '@/i18n/locales/fr.json'
import ja from '@/i18n/locales/ja.json'
import ru from '@/i18n/locales/ru.json'
import vi from '@/i18n/locales/vi.json'
import zhTW from '@/i18n/locales/zh-TW.json'
import zh from '@/i18n/locales/zh.json'

import {
  DEFAULT_LANDING_VARIANT,
  getLandingConfig,
  getPrimaryActionTarget,
  LANDING_CONFIGS,
} from '../lib/landing.config'

const LOCALES: Record<string, Record<string, string>> = {
  en: en.translation as Record<string, string>,
  zh: zh.translation as Record<string, string>,
  'zh-TW': zhTW.translation as Record<string, string>,
  fr: fr.translation as Record<string, string>,
  ja: ja.translation as Record<string, string>,
  ru: ru.translation as Record<string, string>,
  vi: vi.translation as Record<string, string>,
}

describe('landing config contract', () => {
  it('ships exactly one rendition, the default variant', () => {
    expect(DEFAULT_LANDING_VARIANT).toBe('default')
    expect(Object.keys(LANDING_CONFIGS)).toEqual(['default'])
    expect(getLandingConfig().variant).toBe('default')
    expect(getLandingConfig('default')).toBe(LANDING_CONFIGS.default)
  })

  it('keeps the approved kicker, slogan and description', () => {
    const copy = getLandingConfig().copy
    const english = LOCALES.en

    expect(english[copy.kickerKey]).toBe('PLANETARIUM')
    expect(english[copy.titleKey]).toBe(
      'Scattered stars become streams; gathered, they become the pivot.'
    )
    expect(english[copy.descriptionKey]).toBe(
      'Models scatter like stars; we gather them into one steady stream.'
    )
  })

  it('no longer carries the removed capability list', () => {
    const copy = getLandingConfig().copy

    expect(Object.keys(copy).sort()).toEqual([
      'descriptionKey',
      'kickerKey',
      'kickerLanguage',
      'titleKey',
    ])
  })

  it('defines every copy key in all seven languages and repeats the footer motto', () => {
    const config = getLandingConfig()
    const keys = [
      config.copy.kickerKey,
      config.copy.titleKey,
      config.copy.descriptionKey,
      config.primaryAction.labelKey,
    ]

    for (const [locale, translation] of Object.entries(LOCALES)) {
      for (const key of keys) {
        expect(translation[key], `${locale} is missing ${key}`).toBeTruthy()
      }
      expect(translation[config.copy.titleKey]).toBe(
        translation['footer.planetarium.motto']
      )
    }
  })

  it('routes the primary action to the console when signed in and to sign-in otherwise', () => {
    // 星枢 0.0.8: an anonymous visitor lands on sign-in, so the page no longer
    // drops them straight into the registration form. The sign-in page keeps the
    // "create an account" entry (hidden when registration is disabled).
    expect(getPrimaryActionTarget(true)).toBe('/dashboard')
    expect(getPrimaryActionTarget(false)).toBe('/sign-in')
  })

  it('carries a single call to action and no pricing destination', () => {
    // 星枢 0.0.3: the hero has exactly one button. The pricing button is gone,
    // and `/pricing` is no longer part of the target union (the model square
    // lives inside the console), so a stale config cannot compile. The key set
    // is the contract: adding any second action fails here.
    const config = getLandingConfig()

    expect(Object.keys(config).sort()).toEqual([
      'copy',
      'primaryAction',
      'variant',
    ])
    expect(config.primaryAction).toEqual({
      labelKey: 'home.landing.cta.console',
      authenticatedTarget: '/dashboard',
      anonymousTarget: '/sign-in',
    })
  })
})
