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
 * Mechanical gate for the license surfaces (PRD ac-9 / ac-10).
 *
 * Run it from the repository root (or from `web/`, the paths are resolved from
 * the script location):
 *
 *   node web/scripts/check-license-surfaces.mjs
 *
 * Exit code 0 = every invariant holds, 1 = at least one check failed.
 *
 * The gate compares the fork's license surfaces against `upstream/main` instead
 * of trusting hand-written text, because the risky regressions are silent:
 *
 *   1. `LICENSE` drifting from upstream (AGPL §4 "keep intact all notices"),
 *   2. the upstream `NOTICE` block being rewritten instead of reproduced
 *      verbatim — the upstream §7(b) attribution and the third-party notices
 *      must survive every sync (design R3),
 *   3. the §7(b) English sentence disappearing from (or being translated in)
 *      the user interface,
 *   4. the README pair / LICENSING / TRADEMARK / security env doc going
 *      missing, or upstream README snapshots drifting,
 *   5. the published source URL and the release version disagreeing, which
 *      would point remote users at a tag that does not exist (§13).
 *
 * The version file name is discovered by pattern rather than hard-coded so this
 * script never carries a retired brand term; tag/version/release equality is
 * enforced strictly (a bump that forgets one surface fails the gate). The
 * version file may end in a `-<prerelease>` suffix (e.g. `0.1.0-rc.4`); the
 * machine anchors below add the `v` / `planetarium/v` prefix.
 *
 * Two run modes, detected from repository evidence (never from `.git` or a
 * remote — a clone of the public repository has `.git` but never `deploy/`):
 *
 *   - `development-clone`: `deploy/upstream/base.conf` exists. This file is
 *     tracked only in the development clone and carries the synced upstream SHA,
 *     so every check below runs, including the byte comparisons against
 *     `upstream/main`.
 *   - `published-snapshot`: the file is absent. The public source snapshot prunes
 *     `deploy/`, `docs/` and `README.upstream.md` and has no `upstream` remote, so
 *     the development-only checks print a `skip` line with the reason and the
 *     checks that still hold in the public tree keep gating it (exit 0 when they
 *     pass). Skipping is never silent and never reported as a failure.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..')

const UPSTREAM_REFS = [
  'upstream/main',
  'refs/remotes/upstream/main',
  'origin/upstream-mirror',
  'refs/remotes/origin/upstream-mirror',
]

// Release anchors. Bump these together with the version file (the script asserts
// they agree, so a forgotten surface fails here). `RELEASE_VERSION` is the
// human-readable version from `PLANETARIUM_VERSION`; the machine forms add a
// `v` (running version / tag) or `planetarium/v` (source tag) prefix.
const SOURCE_URL =
  'https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.4'
const SOURCE_TAG = 'planetarium/v0.1.0-rc.4'
const RELEASE_VERSION = '0.1.0-rc.4'
const FORK_FIRST_MODIFICATION_DATE = '2026-11-27'

const ROOT_FILES = {
  license: 'LICENSE',
  notice: 'NOTICE',
  thirdParty: 'THIRD-PARTY-LICENSES.md',
  readme: 'README.md',
  readmeZh: 'README.zh_CN.md',
  readmeUpstream: 'README.upstream.md',
  trademark: 'TRADEMARK.md',
  licensing: 'docs/fork/LICENSING.md',
  envDoc: 'docs/ops/env.md',
  licensingManual: 'docs/fork/upstream/README.md',
}

// Upstream README snapshots archived out of the repository root (design §7).
const UPSTREAM_SNAPSHOTS = [
  'README.upstream.md',
  'docs/fork/upstream/README.en.md',
  'docs/fork/upstream/README.fr.md',
  'docs/fork/upstream/README.ja.md',
  'docs/fork/upstream/README.zh_CN.md',
  'docs/fork/upstream/README.zh_TW.md',
]

// The exact sentence the upstream NOTICE §7(b) requires to stay visible in a
// prominent about / legal / footer / attribution location. It is a legal notice:
// it must appear verbatim in the UI source and must not be translated.
const UPSTREAM_ATTRIBUTION_SENTENCE =
  'Frontend design and development by New API contributors.'
const UPSTREAM_REPOSITORY_URL = 'https://github.com/QuantumNous/new-api'

const FOOTER_FILE = 'web/src/components/layout/components/footer.tsx'
const PUBLIC_LAYOUT_FILE =
  'web/src/components/layout/components/public-layout.tsx'
const ABOUT_FILE = 'web/src/features/about/components/fork-notice.tsx'

// ── Run mode ────────────────────────────────────────────────────────────────
// `deploy/upstream/base.conf` is the development-clone marker: it is tracked only
// in the private tree (the published snapshot prunes `deploy/`) and this script
// already reads it for the upstream baseline. `.git` / remote presence is not used
// as the criterion — a clone of the public repository has `.git` but no `deploy/`.
const DEV_BASELINE_FILE = 'deploy/upstream/base.conf'
const DEV_CLONE = (() => {
  const marker = path.join(REPO_ROOT, DEV_BASELINE_FILE)
  return fs.existsSync(marker) && fs.statSync(marker).isFile()
})()

// License surfaces that exist only in the development clone: the published
// snapshot prunes `docs/` and `README.upstream.md` entirely.
const DEV_ONLY_FILES = new Set([
  ROOT_FILES.readmeUpstream,
  ROOT_FILES.licensing,
  ROOT_FILES.envDoc,
  ROOT_FILES.licensingManual,
])

const SKIP_NO_UPSTREAM_REF =
  'development clone only (needs the `upstream` remote)'
const SKIP_NO_DOCS =
  'development clone only (docs/ and README.upstream.md are pruned from the published snapshot)'

const failures = []
const skips = []
let passedChecks = 0

function fail(message) {
  failures.push(message)
}

function pass() {
  passedChecks += 1
  process.stdout.write('.')
}

/** Record a development-only check that cannot hold in the published snapshot. */
function skip(title, reason) {
  skips.push(`${title}: ${reason}`)
}

function checkDevOnly(title, reason, fn) {
  if (DEV_CLONE) {
    check(title, fn)
    return
  }
  skip(title, reason)
}

function check(title, fn) {
  const before = failures.length
  try {
    fn()
  } catch (error) {
    fail(`${title}: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (failures.length === before) {
    pass()
  }
  void title
}

function readText(relativePath) {
  const absolute = path.isAbsolute(relativePath)
    ? relativePath
    : path.join(REPO_ROOT, relativePath)
  if (!fs.existsSync(absolute)) {
    throw new Error(`missing file: ${relativePath}`)
  }
  return fs.readFileSync(absolute, 'utf8')
}

function readBuffer(relativePath) {
  const absolute = path.isAbsolute(relativePath)
    ? relativePath
    : path.join(REPO_ROOT, relativePath)
  if (!fs.existsSync(absolute)) {
    throw new Error(`missing file: ${relativePath}`)
  }
  return fs.readFileSync(absolute)
}

function expectFile(relativePath) {
  const absolute = path.join(REPO_ROOT, relativePath)
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
    throw new Error(`missing file: ${relativePath}`)
  }
  if (fs.statSync(absolute).size === 0) {
    throw new Error(`empty file: ${relativePath}`)
  }
}

function expectContains(haystack, needle, label) {
  if (!haystack.includes(needle)) {
    throw new Error(`missing ${label ?? JSON.stringify(needle)}`)
  }
}

function expectEquals(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(
      `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    )
  }
}

function resolveUpstreamRef() {
  for (const ref of UPSTREAM_REFS) {
    try {
      execFileSync('git', ['rev-parse', '--verify', '--quiet', ref], {
        cwd: REPO_ROOT,
        stdio: 'pipe',
      })
      return ref
    } catch {
      // Try the next candidate ref name.
    }
  }
  throw new Error(
    `no upstream ref (${UPSTREAM_REFS.join(', ')}); run inside the development clone with a synced upstream remote`
  )
}

function upstreamFile(ref, relativePath) {
  try {
    return execFileSync('git', ['show', `${ref}:${relativePath}`], {
      cwd: REPO_ROOT,
      maxBuffer: 64 * 1024 * 1024,
    })
  } catch {
    throw new Error(`upstream ref ${ref} has no ${relativePath}`)
  }
}

/**
 * Upstream baseline SHA used by the version identifier.
 *
 * Development clone: `deploy/upstream/base.conf` (`UPSTREAM_SHA=…`, maintained by
 * the sync script). Published snapshot: `deploy/` is pruned and the exporter
 * injects the same value as the single-line `PLANETARIUM_UPSTREAM_BASE` file that
 * the snapshot's own `resolve-version.sh` reads, so the check keeps its teeth
 * without the development-only file.
 */
function resolveUpstreamBaseline() {
  if (DEV_CLONE) {
    const baseConf = readText(DEV_BASELINE_FILE)
    const match = /^UPSTREAM_SHA=([0-9a-f]{40})$/m.exec(baseConf)
    if (!match) {
      throw new Error('deploy/upstream/base.conf has no UPSTREAM_SHA')
    }
    return match[1]
  }
  const base = readText('PLANETARIUM_UPSTREAM_BASE').trim()
  if (!/^[0-9a-f]{40}$/.test(base)) {
    throw new Error(
      `PLANETARIUM_UPSTREAM_BASE must be a 40-hex upstream SHA, got ${JSON.stringify(base)}`
    )
  }
  return base
}

/** The version source file (`PLANETARIUM_VERSION`). */
function resolveVersionFile() {
  const candidates = fs
    .readdirSync(REPO_ROOT)
    .filter(
      (name) =>
        name !== 'VERSION' &&
        /^[A-Z][A-Z0-9_]*VERSION$/.test(name) &&
        fs.statSync(path.join(REPO_ROOT, name)).isFile()
    )
  if (candidates.length === 0) {
    throw new Error('no version file in the repository root')
  }
  if (candidates.length > 1) {
    throw new Error(`ambiguous version files: ${candidates.join(', ')}`)
  }
  return candidates[0]
}

function countFilesMatching(directory, predicate) {
  return fs.readdirSync(directory).filter((name) => {
    const absolute = path.join(directory, name)
    return fs.statSync(absolute).isFile() && predicate(name)
  })
}

let upstreamRef = null

process.stdout.write(
  DEV_CLONE
    ? 'check-license-surfaces: mode=development-clone（开发仓：全部检查生效）\n'
    : 'check-license-surfaces: mode=published-snapshot（公开源码快照：跳过仅开发仓可用的检查）\n'
)
process.stdout.write('check-license-surfaces: ')

// ── 1. Required license surfaces exist ───────────────────────────────────────
check('required files', () => {
  const devOnly = []
  for (const relativePath of Object.values(ROOT_FILES)) {
    if (!DEV_CLONE && DEV_ONLY_FILES.has(relativePath)) {
      devOnly.push(relativePath)
      continue
    }
    expectFile(relativePath)
  }
  if (devOnly.length > 0) {
    skip(`dev-only license surfaces (${devOnly.join(', ')})`, SKIP_NO_DOCS)
  }
})

// ── 2. Repository root keeps exactly the two Planetarium READMEs + the
//       upstream snapshot ────────────────────────────────────────────────────
check('root README set', () => {
  const readmes = countFilesMatching(REPO_ROOT, (name) =>
    /^README.*\.md$/.test(name)
  ).sort()
  expectEquals(
    readmes.join(','),
    DEV_CLONE
      ? 'README.md,README.upstream.md,README.zh_CN.md'
      : 'README.md,README.zh_CN.md',
    'root README files'
  )
})

// ── 3. LICENSE is byte-identical to upstream ────────────────────────────────
checkDevOnly('LICENSE byte-identical to upstream', SKIP_NO_UPSTREAM_REF, () => {
  upstreamRef ??= resolveUpstreamRef()
  const local = readBuffer(ROOT_FILES.license)
  const upstream = upstreamFile(upstreamRef, ROOT_FILES.license)
  if (Buffer.compare(local, upstream) !== 0) {
    throw new Error(
      'LICENSE differs from upstream/main; never edit the license text'
    )
  }
})

// ── 4. NOTICE = fork preamble + verbatim upstream block ─────────────────────
check('NOTICE fork preamble', () => {
  const notice = readText(ROOT_FILES.notice)
  expectContains(
    notice,
    '===== Planetarium 星枢 fork notice =====',
    'fork notice banner'
  )
  expectContains(
    notice,
    'Copyright (c) 2026 Planetarium 星枢',
    'fork copyright line'
  )
  expectContains(notice, UPSTREAM_REPOSITORY_URL, 'upstream repository link')
  expectContains(
    notice,
    `The fork started on ${FORK_FIRST_MODIFICATION_DATE}`,
    'first modification date'
  )
  expectContains(
    notice,
    'docs/fork/CHANGELOG.md',
    'per-release change log reference'
  )
  expectContains(notice, 'docs/fork/LICENSING.md', 'licensing guide reference')
  expectContains(notice, SOURCE_URL, 'deployment source URL')
  expectContains(
    notice,
    'This fork stays under the GNU Affero General Public License v3.0',
    'fork license statement'
  )
})

checkDevOnly(
  'NOTICE embeds the upstream NOTICE verbatim',
  SKIP_NO_UPSTREAM_REF,
  () => {
    upstreamRef ??= resolveUpstreamRef()
    const notice = readText(ROOT_FILES.notice)
    const upstreamNotice = upstreamFile(
      upstreamRef,
      ROOT_FILES.notice
    ).toString('utf8')
    expectFile(ROOT_FILES.notice)
    const headerIndex = notice.indexOf('===== Upstream NOTICE (verbatim) =====')
    const upstreamIndex = notice.indexOf(upstreamNotice)
    if (upstreamIndex < 0) {
      throw new Error('upstream NOTICE block is not reproduced verbatim')
    }
    if (headerIndex < 0 || upstreamIndex < headerIndex) {
      throw new Error('upstream NOTICE block must follow the fork preamble')
    }
    const upstreamTitleIndex = notice.indexOf('new-api Notices')
    if (upstreamTitleIndex < 0 || upstreamTitleIndex > upstreamIndex) {
      throw new Error('upstream NOTICE title was replaced instead of preserved')
    }
    if (upstreamNotice.length < 1000) {
      throw new Error('upstream NOTICE looks truncated')
    }
  }
)

checkDevOnly(
  'THIRD-PARTY-LICENSES.md is byte-identical to upstream',
  SKIP_NO_UPSTREAM_REF,
  () => {
    upstreamRef ??= resolveUpstreamRef()
    const local = readBuffer(ROOT_FILES.thirdParty)
    const upstream = upstreamFile(upstreamRef, ROOT_FILES.thirdParty)
    if (Buffer.compare(local, upstream) !== 0) {
      throw new Error('THIRD-PARTY-LICENSES.md differs from upstream/main')
    }
  }
)

check('NOTICE keeps the section 7 and third-party blocks', () => {
  const notice = readText(ROOT_FILES.notice)
  expectContains(
    notice,
    '==== Additional Terms under AGPLv3 Section 7 ====',
    'section 7 header'
  )
  expectContains(
    notice,
    UPSTREAM_ATTRIBUTION_SENTENCE,
    'section 7(b) attribution sentence'
  )
  expectContains(
    notice,
    '==== Third-Party Notices ====',
    'third-party notice header'
  )
  expectContains(
    notice,
    '==== Apache-2.0 Notices ====',
    'Apache-2.0 notice header'
  )
  expectContains(
    notice,
    'THIRD-PARTY-LICENSES.md',
    'third-party license inventory reference'
  )
  expectFile(ROOT_FILES.thirdParty)
})

// ── 5. Section 7(b) sentence stays visible, untranslated, in the UI ──────────
check('upstream §7(b) sentence in UI source', () => {
  const about = readText(ABOUT_FILE)
  expectContains(about, UPSTREAM_ATTRIBUTION_SENTENCE, '§7(b) sentence')
  // The sentence must not be routed through i18n: a translated copy is what the
  // NOTICE forbids, and only the literal renders it verbatim.
  const sentenceLine = about
    .split('\n')
    .find((line) => line.includes(UPSTREAM_ATTRIBUTION_SENTENCE))
  if (!sentenceLine || /\bt\(/.test(sentenceLine)) {
    throw new Error('§7(b) sentence must be rendered literally, not via t()')
  }
  expectContains(
    about,
    'lang=',
    'English language marker for the legal sentence'
  )
  expectContains(
    about,
    UPSTREAM_REPOSITORY_URL,
    'upstream repository link on the about page'
  )
})

check('upstream link + One API attribution in About', () => {
  const about = readText(ABOUT_FILE)
  expectContains(
    about,
    'https://github.com/QuantumNous',
    'upstream organization link'
  )
  expectContains(
    about,
    'https://github.com/songquanpeng/one-api',
    'One API (MIT) link'
  )
  expectContains(about, "t('One API')", 'One API attribution label')
})

// ── 6. Source URL + version anchors agree with the release ───────────────────
check('source URL on every license surface', () => {
  const surfaces = [
    ROOT_FILES.notice,
    ROOT_FILES.readme,
    ROOT_FILES.readmeZh,
    ROOT_FILES.licensing,
    FOOTER_FILE,
    ABOUT_FILE,
  ]
  for (const surface of surfaces) {
    // The published snapshot has no `docs/` tree; the on-screen surfaces (footer,
    // about, NOTICE, both READMEs) still must carry the deployment source URL.
    if (!DEV_CLONE && DEV_ONLY_FILES.has(surface)) {
      continue
    }
    expectContains(readText(surface), SOURCE_URL, `${surface} source URL`)
  }
  // The source/link pair must sit in the layout shell, so every public page gets
  // the entry (PRD ac-10), not only the home page.
  const footer = readText(FOOTER_FILE)
  expectContains(
    footer,
    "t('footer.planetarium.license')",
    'footer license entry'
  )
  expectContains(footer, 'data-source-version', 'footer version anchor')
  const layout = readText(PUBLIC_LAYOUT_FILE)
  expectContains(layout, "from './footer'", 'public layout footer import')
  expectContains(layout, 'PublicFooter', 'public layout footer mount')
  const about = readText(ABOUT_FILE)
  expectContains(
    about,
    "t('about.legal.correspondingSource')",
    'about source entry'
  )
})

check('source tag and version file agree', () => {
  const versionFile = resolveVersionFile()
  const version = readText(versionFile).trim()
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/.test(version)) {
    throw new Error(
      `${versionFile} must contain x.y.z or x.y.z-<prerelease>, got ${JSON.stringify(version)}`
    )
  }
  expectEquals(versionFile, 'PLANETARIUM_VERSION', 'version file name')
  expectEquals(RELEASE_VERSION, version, 'release version')
  expectEquals(SOURCE_TAG, `planetarium/v${version}`, 'source tag')
  expectEquals(
    SOURCE_URL,
    `https://github.com/planetarium1001/new-api-planetarium/tree/${SOURCE_TAG}`,
    'source URL'
  )
})

check('version identifier matches release + upstream baseline', () => {
  const versionFile = resolveVersionFile()
  const version = readText(versionFile).trim()
  expectEquals(versionFile, 'PLANETARIUM_VERSION', 'version file name')
  const upstreamSha = resolveUpstreamBaseline()
  const versionIdentifier = `v${version}+up.${upstreamSha.slice(0, 7)}`
  if (!DEV_CLONE) {
    // The published snapshot ships the same resolver at the repository root; its
    // machine form must agree with PLANETARIUM_VERSION + PLANETARIUM_UPSTREAM_BASE.
    const resolver = path.join(REPO_ROOT, 'resolve-version.sh')
    if (fs.existsSync(resolver)) {
      const resolved = execFileSync('bash', [resolver, '--version'], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
      }).trim()
      expectEquals(resolved, versionIdentifier, 'resolve-version.sh --version')
    }
  }
  const notice = readText(ROOT_FILES.notice)
  expectContains(
    notice,
    `Version identifier: ${versionIdentifier}`,
    'NOTICE version identifier'
  )
  const footer = readText(FOOTER_FILE)
  const releaseMatch = /PLANETARIUM_RELEASE_VERSION\s*=\s*'([^']+)'/.exec(
    footer
  )
  if (!releaseMatch) {
    throw new Error('footer.tsx has no PLANETARIUM_RELEASE_VERSION constant')
  }
  expectEquals(
    releaseMatch[1],
    `v${version}`,
    'footer release version constant'
  )
  const about = readText(ABOUT_FILE)
  const aboutMatch = /PLANETARIUM_RELEASE_VERSION\s*=\s*'([^']+)'/.exec(about)
  if (!aboutMatch) {
    throw new Error(
      'fork-notice.tsx has no PLANETARIUM_RELEASE_VERSION constant'
    )
  }
  expectEquals(aboutMatch[1], `v${version}`, 'about release version constant')
})

// ── 7. Upstream README snapshots are verbatim ───────────────────────────────
checkDevOnly('upstream README snapshots verbatim', SKIP_NO_UPSTREAM_REF, () => {
  upstreamRef ??= resolveUpstreamRef()
  for (const snapshot of UPSTREAM_SNAPSHOTS) {
    const local = readBuffer(snapshot)
    const source =
      snapshot === 'README.upstream.md'
        ? 'README.md'
        : snapshot.replace('docs/fork/upstream/', '')
    const upstream = upstreamFile(upstreamRef, source)
    if (Buffer.compare(local, upstream) !== 0) {
      throw new Error(`${snapshot} differs from upstream/main:${source}`)
    }
  }
})

// ── 8. LICENSING / TRADEMARK / env doc carry the required content ───────────
checkDevOnly('LICENSING guide content', SKIP_NO_DOCS, () => {
  const licensing = readText(ROOT_FILES.licensing)
  expectContains(
    licensing,
    'Corresponding Source',
    'Corresponding Source section'
  )
  expectContains(licensing, '§13', 'remote interaction trigger')
  expectContains(licensing, '§6', 'object-code delivery trigger')
  expectContains(licensing, '三年', 'three-year written offer option')
  expectContains(licensing, 'web/src', 'frontend source scope')
  expectContains(licensing, 'relaykit/', 'in-repo module scope')
  expectContains(
    licensing,
    'check-license-surfaces.mjs',
    'release gate reference'
  )
})

check('TRADEMARK notice content', () => {
  const trademark = readText(ROOT_FILES.trademark)
  expectContains(trademark, 'AGPL', 'license reference')
  expectContains(trademark, 'Planetarium', 'project name')
  expectContains(trademark, 'logo', 'logo carve-out')
  expectContains(trademark, '§7(e)', 'AGPL section 7(e) reference')
  expectContains(trademark, 'New API', 'upstream attribution carve-out')
})

checkDevOnly('security env doc content', SKIP_NO_DOCS, () => {
  const envDoc = readText(ROOT_FILES.envDoc)
  for (const key of [
    'SESSION_SECRET',
    'SESSION_COOKIE_SECURE',
    'SESSION_COOKIE_TRUSTED_URL',
    'SQL_DSN',
    'REDIS_CONN_STRING',
    'TRUSTED_PROXIES',
    'SMTP',
    '.env.example',
  ]) {
    expectContains(envDoc, key, `env doc ${key}`)
  }
})

// ── Report ──────────────────────────────────────────────────────────────────
process.stdout.write('\n')
for (const entry of skips) {
  process.stdout.write(`skip  ${entry}\n`)
}
if (failures.length > 0) {
  for (const message of failures) {
    process.stdout.write(`FAIL  ${message}\n`)
  }
  process.stdout.write(
    `\ncheck-license-surfaces: ${failures.length} failure(s)\n`
  )
  process.exitCode = 1
} else if (DEV_CLONE) {
  process.stdout.write('check-license-surfaces: all license surfaces OK\n')
} else {
  process.stdout.write(
    `check-license-surfaces: ${passedChecks} ok, 0 failure, ${skips.length} skipped (development clone only)\n`
  )
}
