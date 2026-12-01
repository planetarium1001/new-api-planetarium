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
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Mechanical gate for PRD ac-8. Run it from `web/`:
//   node scripts/check-i18n-parity.mjs
// Exit code 0 = all invariants hold, 1 = at least one check failed.
//
// The generated locale files are (upstream en − removed-keys) ∪ _planetarium
// overlay, so this script checks the three layers against each other:
//   1. the 7 generated locales are complete and identical,
//   2. the `_planetarium` overlay is the source of truth for Planetarium copy
//      (values and placeholders already applied, 7 locales aligned),
//   3. the removal/override manifests still describe the overlay.
// When a git upstream ref is available it additionally proves that every
// fork-owned key is recorded in the overlay, so the next upstream sync cannot
// silently drop Planetarium copy.

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const WEB_ROOT = path.resolve(SCRIPT_DIR, '..')
const REPO_ROOT = path.resolve(WEB_ROOT, '..')
const LOCALES_DIR = path.join(WEB_ROOT, 'src/i18n/locales')
const SRC_DIR = path.join(WEB_ROOT, 'src')
const OVERLAY_DIR = path.join(LOCALES_DIR, '_planetarium')
const REMOVED_KEYS_FILE = path.join(OVERLAY_DIR, 'removed-keys.json')
const OVERRIDES_FILE = path.join(OVERLAY_DIR, 'overrides.json')
const STATIC_KEYS_FILE = path.join(SRC_DIR, 'i18n/static-keys.ts')

const LOCALES = ['en', 'zh', 'zh-TW', 'fr', 'ja', 'ru', 'vi']
const REFERENCE_LOCALE = 'en'
const UPSTREAM_REFS = [
  'upstream/main',
  'refs/remotes/upstream/main',
  'origin/upstream-mirror',
  'refs/remotes/origin/upstream-mirror',
]

// Site direction was removed in Planetarium 0.0.3 (PRD ac-5); the keys must not
// exist anywhere, not even as dead entries. Console background was added in the
// same release (PRD ac-8) and must be translated in every locale.
const FORBIDDEN_KEYS = [
  'Choose between left-to-right or right-to-left site direction',
  'Direction',
  'Left to Right',
  'Right to Left',
  'Select site direction',
]
const REQUIRED_KEYS = [
  'Console background',
  'Solid color',
  'Dynamic starfield',
  'Select console background',
  'Applies inside the console only. The home and sign-in pages keep their starfield.',
]
// Upstream `web/src` references these literal keys but its locale bundle does
// not contain them (upstream defect, not Planetarium copy). They are excluded from
// the code-coverage gate so the fork keeps a green ac-8 until upstream fixes its
// own keys; both are reported in the unit handoff.
const KNOWN_UPSTREAM_CODE_GAPS = new Set(['Expand all', 'Select preset'])

const failures = []
const warnings = []

function fail(message) {
  failures.push(message)
}

function warn(message) {
  warnings.push(message)
}

function relative(file) {
  return path.relative(WEB_ROOT, file)
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function placeholders(value) {
  return [...String(value).matchAll(/\{\{([^}]+)\}\}/g)]
    .map((match) => match[1])
    .sort()
}

function formatKeyList(keys, limit = 8) {
  const shown = [...keys].slice(0, limit).map((key) => JSON.stringify(key))
  const rest = keys.length - shown.length
  return `${shown.join(', ')}${rest > 0 ? ` (+${rest} more)` : ''}`
}

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf8'))
}

async function readJsonIfExists(file) {
  try {
    return await readJson(file)
  } catch (err) {
    if (err && err.code === 'ENOENT') return null
    throw err
  }
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

async function loadLocales() {
  const translations = {}
  const keySets = {}
  for (const locale of LOCALES) {
    const file = path.join(LOCALES_DIR, `${locale}.json`)
    const json = await readJsonIfExists(file)
    if (!json) {
      fail(`missing locale file: ${relative(file)}`)
      continue
    }
    if (!isPlainObject(json?.translation)) {
      fail(`${relative(file)}: expected an object at "translation"`)
      continue
    }
    translations[locale] = json.translation
    keySets[locale] = new Set(Object.keys(json.translation))

    const invalid = Object.entries(json.translation).filter(
      ([, value]) => typeof value !== 'string' || value.trim() === ''
    )
    if (invalid.length > 0) {
      fail(
        `${relative(file)}: ${invalid.length} empty/non-string values: ${formatKeyList(
          invalid.map(([key]) => key)
        )}`
      )
    }
  }
  return { translations, keySets }
}

async function loadManifest(file, field) {
  const json = await readJsonIfExists(file)
  if (!json) {
    fail(`missing overlay manifest: ${relative(file)}`)
    return []
  }
  if (!Array.isArray(json?.[field])) {
    fail(`${relative(file)}: expected an array at "${field}"`)
    return []
  }
  if (json[field].some((key) => typeof key !== 'string')) {
    fail(`${relative(file)}: "${field}" must only contain strings`)
    return []
  }
  return json[field]
}

async function loadOverlay() {
  const translations = {}
  for (const locale of LOCALES) {
    const file = path.join(OVERLAY_DIR, `${locale}.json`)
    const json = await readJsonIfExists(file)
    if (!json) {
      fail(`missing overlay file: ${relative(file)}`)
      continue
    }
    if (!isPlainObject(json?.translation)) {
      fail(`${relative(file)}: expected an object at "translation"`)
      continue
    }
    translations[locale] = json.translation
  }

  const removedKeys = await loadManifest(REMOVED_KEYS_FILE, 'keys')
  const overrideKeys = await loadManifest(OVERRIDES_FILE, 'keys')
  return { translations, removedKeys, overrideKeys }
}

function checkKeySetParity(localeSets) {
  const reference = localeSets[REFERENCE_LOCALE]
  if (!reference) {
    fail(
      `cannot compare key sets: ${relative(path.join(LOCALES_DIR, 'en.json'))} is unavailable`
    )
    return false
  }

  let ok = true
  for (const locale of LOCALES) {
    const keys = localeSets[locale]
    if (!keys || locale === REFERENCE_LOCALE) continue
    const missing = [...reference].filter((key) => !keys.has(key))
    const extra = [...keys].filter((key) => !reference.has(key))
    if (missing.length > 0) {
      fail(
        `${locale}: missing ${missing.length} keys from en: ${formatKeyList(missing)}`
      )
      ok = false
    }
    if (extra.length > 0) {
      fail(
        `${locale}: ${extra.length} extra keys not in en: ${formatKeyList(extra)}`
      )
      ok = false
    }
  }
  return ok
}

function checkRequiredAndForbidden(translations) {
  const reference = translations[REFERENCE_LOCALE] ?? {}
  let ok = true

  for (const locale of LOCALES) {
    const translation = translations[locale]
    if (!translation) continue

    for (const key of REQUIRED_KEYS) {
      if (!Object.hasOwn(translation, key)) {
        fail(`${locale}: required key missing: ${JSON.stringify(key)}`)
        ok = false
        continue
      }
      const value = translation[key]
      if (typeof value !== 'string' || value.trim() === '') {
        fail(`${locale}: required key is empty: ${JSON.stringify(key)}`)
        ok = false
        continue
      }
      const expected = placeholders(reference[key] ?? key)
      const actual = placeholders(value)
      if (!sameJson(expected, actual)) {
        fail(
          `${locale}: placeholder mismatch for ${JSON.stringify(key)}: expected {${expected.join(
            ', '
          )}} but found {${actual.join(', ')}}`
        )
        ok = false
      }
    }

    for (const key of FORBIDDEN_KEYS) {
      if (Object.hasOwn(translation, key)) {
        fail(`${locale}: removed key is still present: ${JSON.stringify(key)}`)
        ok = false
      }
    }
  }
  return ok
}

function checkManifests(overlay, translations) {
  let ok = true
  const {
    removedKeys,
    overrideKeys,
    translations: overlayTranslations,
  } = overlay
  const overlayEn = overlayTranslations[REFERENCE_LOCALE] ?? {}
  const overlayKeys = Object.keys(overlayEn)
  const overlayKeySet = new Set(overlayKeys)
  const removed = new Set(removedKeys)

  // `removedKeys` is what keeps a deleted upstream feature from coming back on
  // the next sync, so the ac-8 key list must be covered by it.
  for (const key of FORBIDDEN_KEYS) {
    if (!removed.has(key)) {
      fail(`removed-keys.json does not list ${JSON.stringify(key)}`)
      ok = false
    }
  }
  for (const key of REQUIRED_KEYS) {
    if (removed.has(key)) {
      fail(
        `removed-keys.json must not delete required key ${JSON.stringify(key)}`
      )
      ok = false
    }
  }
  for (const key of overlayKeySet) {
    if (removed.has(key)) {
      fail(
        `removed-keys.json and the overlay both contain ${JSON.stringify(key)}: ` +
          'the overlay would re-add a deleted key'
      )
      ok = false
    }
  }
  for (const key of removed) {
    if (overlayKeySet.has(key)) continue
    for (const locale of LOCALES) {
      const translation = translations[locale]
      if (translation && Object.hasOwn(translation, key)) {
        fail(`${locale}: removed key is still present: ${JSON.stringify(key)}`)
        ok = false
      }
    }
    for (const locale of LOCALES) {
      const overlayTranslation = overlayTranslations[locale]
      if (overlayTranslation && Object.hasOwn(overlayTranslation, key)) {
        fail(
          `_planetarium/${locale}.json: removed key must not be overlaid: ${JSON.stringify(key)}`
        )
        ok = false
      }
    }
  }

  for (const key of overrideKeys) {
    if (!overlayKeySet.has(key)) {
      fail(
        `overrides.json lists ${JSON.stringify(key)} but the overlay does not contain it`
      )
      ok = false
    }
  }
  for (const key of overlayKeys) {
    if (Object.hasOwn(removed, key)) {
      fail(`overrides.json must not list a removed key: ${JSON.stringify(key)}`)
      ok = false
    }
  }
  return ok
}

function checkOverlayApplied(overlay, translations) {
  const overlayEn = overlay.translations[REFERENCE_LOCALE]
  if (!overlayEn) return false

  const overlayKeys = Object.keys(overlayEn)
  const overlayKeySet = new Set(overlayKeys)
  let ok = true

  // Every locale overlay holds the same keys: a translator adding a key must
  // touch all seven files, and sync falls back to en only as a safety net.
  for (const locale of LOCALES) {
    const overlayTranslation = overlay.translations[locale]
    if (!overlayTranslation) continue
    const keys = new Set(Object.keys(overlayTranslation))
    const missing = [...overlayKeySet].filter((key) => !keys.has(key))
    const extra = [...keys].filter((key) => !overlayKeySet.has(key))
    if (missing.length > 0) {
      fail(
        `_planetarium/${locale}.json: missing ${missing.length} keys from _planetarium/en.json: ${formatKeyList(
          missing
        )}`
      )
      ok = false
    }
    if (extra.length > 0) {
      fail(
        `_planetarium/${locale}.json: ${extra.length} keys not in _planetarium/en.json: ${formatKeyList(
          extra
        )}`
      )
      ok = false
    }
  }

  // Placeholders must survive translation: they are the only part of a value
  // the runtime substitutes.
  for (const key of overlayKeys) {
    const expected = placeholders(overlayEn[key])
    for (const locale of LOCALES) {
      if (locale === REFERENCE_LOCALE) continue
      const value = overlay.translations[locale]?.[key]
      if (typeof value !== 'string') continue
      const actual = placeholders(value)
      if (!sameJson(expected, actual)) {
        fail(
          `_planetarium/${locale}.json: placeholder mismatch for ${JSON.stringify(key)}: ` +
            `expected {${expected.join(', ')}} but found {${actual.join(', ')}}`
        )
        ok = false
      }
    }
  }

  // The generated locale files must already carry the overlay values; a stale
  // file means the author forgot to run `node scripts/sync-i18n.mjs`.
  for (const locale of LOCALES) {
    const translation = translations[locale]
    const overlayTranslation = overlay.translations[locale]
    if (!translation || !overlayTranslation) continue
    for (const key of overlayKeys) {
      const expected = overlayTranslation[key] ?? overlayEn[key]
      if (!Object.hasOwn(translation, key)) {
        fail(
          `${locale}: overlay key missing from the generated locale file: ` +
            `${JSON.stringify(key)} (run node scripts/sync-i18n.mjs)`
        )
        ok = false
        continue
      }
      if (translation[key] !== expected) {
        fail(
          `${locale}: generated value is stale for ${JSON.stringify(key)}: ` +
            `${JSON.stringify(translation[key])} !== overlay ${JSON.stringify(expected)} ` +
            '(run node scripts/sync-i18n.mjs)'
        )
        ok = false
      }
    }
  }
  return ok
}

async function walkSourceFiles(dir, files = []) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (
        [
          'node_modules',
          '.git',
          'locales',
          '__tests__',
          '.tanstack',
          'dist',
        ].includes(entry.name)
      ) {
        continue
      }
      await walkSourceFiles(file, files)
      continue
    }
    if (entry.isFile() && /\.(?:tsx?|jsx?)$/.test(entry.name)) files.push(file)
  }
  return files
}

async function collectLiteralKeys() {
  const literalKeys = new Map()
  const files = await walkSourceFiles(SRC_DIR)
  const patterns = [
    /\bt\(\s*['"`]([^'"`\n]+?)['"`]\s*[,)]/g,
    /\bt\(\s*['"`]([^'"`]+?)['"`]\s*\)/g,
  ]

  for (const file of files) {
    const content = await fs.readFile(file, 'utf8')
    for (const pattern of patterns) {
      pattern.lastIndex = 0
      let match
      while ((match = pattern.exec(content)) !== null) {
        const key = match[1]
        if (!key || key.startsWith('{{') || key.includes('${')) continue
        if (!literalKeys.has(key)) literalKeys.set(key, new Set())
        literalKeys.get(key).add(path.relative(SRC_DIR, file))
      }
    }
  }
  return { files: files.length, literalKeys }
}

async function collectStaticKeys() {
  const source = await fs.readFile(STATIC_KEYS_FILE, 'utf8')
  const keys = []
  for (const line of source.split('\n')) {
    const match = line.match(/^\s*'((?:[^'\\]|\\.)*)',\s*$/)
    if (match) {
      keys.push(
        match[1]
          .replaceAll("\\'", "'")
          .replaceAll('\\\\', '\\')
          .replaceAll('\\"', '"')
      )
    }
  }
  if (keys.length === 0) {
    fail(
      `${relative(STATIC_KEYS_FILE)}: could not parse STATIC_I18N_KEYS; ` +
        'update collectStaticKeys() in check-i18n-parity.mjs'
    )
  }
  return keys
}

async function checkCodeCoverage(localeTranslations) {
  const reference = localeTranslations[REFERENCE_LOCALE]
  if (!reference) {
    return { ok: false, summary: 'en locale unavailable' }
  }
  const referenceKeys = new Set(Object.keys(reference))

  const { files, literalKeys } = await collectLiteralKeys()
  const staticKeys = await collectStaticKeys()
  let ok = true

  const missingLiteral = [...literalKeys.keys()].filter(
    (key) => !referenceKeys.has(key) && !KNOWN_UPSTREAM_CODE_GAPS.has(key)
  )
  if (missingLiteral.length > 0) {
    fail(
      `t() literals without an en key (${missingLiteral.length}): ${formatKeyList(missingLiteral)} ` +
        '— add them to _planetarium/<locale>.json'
    )
    ok = false
  }

  const missingStatic = staticKeys.filter((key) => !referenceKeys.has(key))
  if (missingStatic.length > 0) {
    fail(
      `STATIC_I18N_KEYS without an en key (${missingStatic.length}): ${formatKeyList(missingStatic)}`
    )
    ok = false
  }

  const staleGaps = [...KNOWN_UPSTREAM_CODE_GAPS].filter(
    (key) => !literalKeys.has(key)
  )
  if (staleGaps.length > 0) {
    warn(
      `KNOWN_UPSTREAM_CODE_GAPS entries are no longer referenced in src (drop them): ${formatKeyList(staleGaps)}`
    )
  }

  const gapCount = [...literalKeys.keys()].filter((key) =>
    KNOWN_UPSTREAM_CODE_GAPS.has(key)
  ).length
  return {
    ok,
    summary: `${files} source files, ${literalKeys.size} literal keys, ${staticKeys.length} static keys, ${gapCount} known upstream gap(s)`,
  }
}

function loadUpstreamEnKeys() {
  for (const ref of UPSTREAM_REFS) {
    try {
      const raw = execFileSync(
        'git',
        ['show', `${ref}:web/src/i18n/locales/en.json`],
        {
          cwd: REPO_ROOT,
          encoding: 'utf8',
          maxBuffer: 128 * 1024 * 1024,
          stdio: ['ignore', 'pipe', 'ignore'],
        }
      )
      const translation = JSON.parse(raw)?.translation
      if (!isPlainObject(translation)) continue
      return { ref, keys: new Set(Object.keys(translation)) }
    } catch {
      // Not a git checkout, ref missing, or unreadable JSON: try the next ref.
    }
  }
  return null
}

function checkUpstream(upstreamInfo, enKeys, overlay) {
  const upstreamKeys = upstreamInfo.keys
  const overlayEn = overlay.translations[REFERENCE_LOCALE] ?? {}
  const overlayKeys = new Set(Object.keys(overlayEn))
  const removed = new Set(overlay.removedKeys)
  const overrides = new Set(overlay.overrideKeys)
  let ok = true

  const forkOwned = new Set([...enKeys].filter((key) => !upstreamKeys.has(key)))
  const notInOverlay = [...forkOwned].filter((key) => !overlayKeys.has(key))
  if (notInOverlay.length > 0) {
    fail(
      `${notInOverlay.length} fork-owned key(s) are not recorded in _planetarium/en.json, ` +
        `so the next upstream sync would drop them: ${formatKeyList(notInOverlay)}`
    )
    ok = false
  }

  const overlayUpstream = [...overlayKeys].filter((key) =>
    upstreamKeys.has(key)
  )
  const undeclared = overlayUpstream.filter((key) => !overrides.has(key))
  if (undeclared.length > 0) {
    fail(
      `${undeclared.length} upstream key(s) are overridden by the overlay without an ` +
        `overrides.json entry: ${formatKeyList(undeclared)}`
    )
    ok = false
  }

  const staleOverrides = [...overrides].filter(
    (key) => !overlayKeys.has(key) || !upstreamKeys.has(key)
  )
  if (staleOverrides.length > 0) {
    fail(
      `overrides.json keys must exist both upstream and in the overlay: ${formatKeyList(
        staleOverrides
      )}`
    )
    ok = false
  }

  const staleRemovals = [...removed].filter((key) => !upstreamKeys.has(key))
  if (staleRemovals.length > 0) {
    warn(
      `removed-keys.json entries no longer exist upstream (drop them): ${formatKeyList(
        staleRemovals
      )}`
    )
  }

  // The generated set should be exactly (upstream − removed) ∪ overlay. A
  // mismatch is expected between an upstream fetch and the next sync, so this is
  // a warning rather than a hard failure.
  const expected = new Set([
    ...[...upstreamKeys].filter((key) => !removed.has(key)),
    ...overlayKeys,
  ])
  const missing = [...expected].filter((key) => !enKeys.has(key))
  const extra = [...enKeys].filter((key) => !expected.has(key))
  if (missing.length > 0 || extra.length > 0) {
    warn(
      `generated locales differ from upstream + overlay (run node scripts/sync-i18n.mjs after the next upstream merge): missing ${missing.length}, extra ${extra.length}` +
        (missing.length > 0 ? ` [${formatKeyList(missing)}]` : '') +
        (extra.length > 0 ? ` [${formatKeyList(extra)}]` : '')
    )
  }

  const removedSet = new Set(overlay.removedKeys)
  for (const key of overlayKeys) {
    if (removedSet.has(key)) {
      warn(`overlay contains a removed key: ${JSON.stringify(key)}`)
    }
  }

  return {
    ok,
    summary: `${forkOwned.size} fork-owned keys + ${overlayUpstream.length} declared override(s) matched against ${upstreamInfo.ref}`,
  }
}

async function main() {
  const { translations, keySets } = await loadLocales()
  const overlay = await loadOverlay()
  const enKeys = keySets[REFERENCE_LOCALE] ?? new Set()

  console.log('[i18n-parity] Planetarium 7-locale parity gate (PRD ac-8)')
  console.log(
    `[i18n-parity] locales: ${LOCALES.join(', ')} · reference: ${REFERENCE_LOCALE}.json`
  )

  let checks = 0
  const section = (ok, summary) => {
    checks += 1
    console.log(`[i18n-parity] ${ok ? '✓' : '✗'} ${summary}`)
  }

  const keySetOk = checkKeySetParity(keySets) && failures.length === 0
  const keyCount = enKeys.size
  const missingCount = [...LOCALES].reduce((count, locale) => {
    const keys = keySets[locale]
    if (!keys) return count + keyCount
    return count + [...enKeys].filter((key) => !keys.has(key)).length
  }, 0)
  const extraCount = [...LOCALES].reduce((count, locale) => {
    if (locale === REFERENCE_LOCALE || !keySets[locale]) return count
    return count + [...keySets[locale]].filter((key) => !enKeys.has(key)).length
  }, 0)
  section(
    keySetOk,
    `key sets identical across ${LOCALES.length} locales: ${keyCount} keys, missing=${missingCount}, extra=${extraCount}`
  )

  const requiredOk = checkRequiredAndForbidden(translations)
  section(
    requiredOk,
    `console-background keys present in all locales (${REQUIRED_KEYS.length}) · ` +
      `removed site-direction keys absent (${FORBIDDEN_KEYS.length})`
  )

  const overlayKeys = Object.keys(overlay.translations[REFERENCE_LOCALE] ?? {})
  const overlayOk = checkManifests(overlay, translations)
  section(
    overlayOk,
    `manifests consistent: ${overlay.removedKeys.length} removed key(s), ` +
      `${overlay.overrideKeys.length} declared override(s)`
  )

  const appliedOk = checkOverlayApplied(overlay, translations)
  section(
    appliedOk,
    `overlay applied: ${overlayKeys.length} keys × ${LOCALES.length} locales, ` +
      'generated values and placeholders match'
  )

  const coverage = await checkCodeCoverage(translations)
  section(coverage.ok, `code coverage: ${coverage.summary}`)

  const upstream = loadUpstreamEnKeys()
  if (upstream) {
    const upstreamCheck = checkUpstream(upstream, enKeys, overlay)
    section(upstreamCheck.ok, `upstream drift: ${upstreamCheck.summary}`)
  } else {
    warn(
      'upstream ref not available (no git checkout / upstream/main / upstream-mirror): ' +
        'skipped fork-ownership drift checks'
    )
  }

  for (const message of warnings) console.log(`[i18n-parity] ! ${message}`)

  const failureCount = failures.length
  if (failureCount > 0) {
    console.error(`[i18n-parity] FAILED: ${failureCount} check(s) failed`)
    for (const message of failures) console.error(`  - ${message}`)
    console.error(
      '[i18n-parity] hint: `node scripts/sync-i18n.mjs` regenerates locales from the overlay; ' +
        'edit `src/i18n/locales/_planetarium/*.json`, never the generated locale files.'
    )
    process.exitCode = 1
    return
  }

  console.log(
    `[i18n-parity] OK: ${checks} section(s) passed, ${keyCount} keys × ${LOCALES.length} locales` +
      (warnings.length > 0 ? `, ${warnings.length} warning(s)` : '')
  )
}

main().catch((err) => {
  console.error('[i18n-parity] unexpected error:', err)
  process.exitCode = 1
})
