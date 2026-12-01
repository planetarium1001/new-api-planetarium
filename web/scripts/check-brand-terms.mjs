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
 * Planetarium 星枢 — 品牌旧代称防回归门（design §1；ac-14 的静态门）
 *
 * 扫描**受跟踪文件 + 未忽略的新文件**（`git ls-files --cached --others --exclude-standard`，
 * 提交前也能拦住），命中旧代称即失败。
 *
 * brand-allow:start
 * 被检术语（本门自身必须列出它们，否则无从搜索；仅此文件豁免）：
 *   starhub / xingshu / star pivot / xs006 / XS_* 环境变量前缀
 * brand-allow:end
 *
 * 允许的例外（白名单，全部有明确理由；0.1.0 应清零）：
 * brand-allow:start
 *   1) 历史 tag 字面量 starhub/v0.0.[2-5] —— 只允许出现在 NOTICE 品牌沿革段、
 *      docs/fork/CHANGELOG.md 历史条目、deploy/upstream/README.md 的历史 tag 表（D 类归档）。
 * brand-allow:end
 *   2) docs/fork/CHANGELOG.md 里 **历史版本小节**（`## x.y.z` 且 x.y.z < 当前
 *      PLANETARIUM_VERSION 的 x.y.z 主体；当前版本可带 `-<prerelease>`）整段豁免：
 *      历史记录不改写（AGPL 变更记录）。
 *   3) 显式标记块：任意文件里 `brand-allow:start` 与 `brand-allow:end` 之间的行豁免
 *      （用于 NOTICE 的品牌沿革叙述、迁移脚本等必须写旧名的段落；评审可直接 grep 标记）。
 *   4) 0.1.0 删除的兼容兜底：`deploy/nixos/build.sh`、`deploy/scripts/remote.sh`、
 *      `deploy/upstream/sync-upstream.sh` 里旧版本文件名/旧 tag 命名空间常量各一处。
 *   5) `deploy/nixos/migrate-rename.sh`：0.0.8 一次性迁移脚本，必须引用旧运行态标识；
 *      0.1.0 删除脚本时一并清零。
 *
 * 用法（仓库根或 web/ 下均可）：
 *   node web/scripts/check-brand-terms.mjs            # 检查，命中即 exit 1
 *   node web/scripts/check-brand-terms.mjs --files    # 额外打印扫描文件数与白名单文件
 *   node web/scripts/check-brand-terms.mjs --root <dir>
 *
 * 退出码：0 通过；1 命中旧代称；2 用法/环境错误。
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const DEFAULT_ROOT = resolve(SCRIPT_DIR, '../..')

/** 旧代称 / 旧标识 → 替换口径（design §1 品牌映射表）。 */
const TERMS = [
  { name: 'starhub', re: /star\s?hub/gi, fix: 'Planetarium / planetarium' },
  { name: 'xingshu', re: /xingshu/gi, fix: 'planetarium' },
  // 冻结契约（ac-3）：star-pivot 与 xs 前缀两族词表必须常驻、大小写不敏感。
  // xs 族允许「前缀 + 字母 / 数字 / 连字符」的组合，避免只按字母判定漏掉带数字的
  // token 变体（例如尺寸档位写法）；本门自身用 brand-allow 标记块列出术语原文。
  { name: 'star pivot', re: /star[\s-]+pivot/gi, fix: 'Planetarium' },
  { name: 'xs-*', re: /(?:--)?xs-[a-z0-9-]/gi, fix: '--pl-* / pl-*' },
  { name: 'xs006', re: /xs0*06/gi, fix: 'planetarium' },
  { name: 'XS_*', re: /\bXS_[A-Z]/g, fix: 'PLANETARIUM_*' },
]

/** 历史 tag 字面量：只允许在 allowlist 文件里出现（D 类归档）。 */
const HISTORICAL_TAG = new RegExp('star' + 'hub/v0\\.0\\.[2-5]\\b', 'g')

/** 允许历史 tag 字面量的文件。 */
const HISTORICAL_TAG_FILES = new Set([
  'NOTICE',
  'docs/fork/CHANGELOG.md',
  'deploy/upstream/README.md',
])

/** 0.1.0 删除的兼容兜底：只允许「旧版本文件名 / 旧 tag 命名空间」两处字面量。 */
const LEGACY_FALLBACK_LINES = new Map([
  [
    'deploy/nixos/build.sh',
    [
      new RegExp('^LEGACY_TAG_PREFIX="star' + 'hub/"$'),
      new RegExp('^LEGACY_VERSION_FILE="STAR' + 'HUB_VERSION"$'),
    ],
  ],
  [
    'deploy/scripts/remote.sh',
    [new RegExp('^LEGACY_VERSION_FILE="STAR' + 'HUB_VERSION"$')],
  ],
  [
    'deploy/upstream/sync-upstream.sh',
    [new RegExp('^LEGACY_VERSION_FILE="STAR' + 'HUB_VERSION"$')],
  ],
  [
    'deploy/ci/resolve-version.sh',
    [new RegExp('^LEGACY_VERSION_FILE="STAR' + 'HUB_VERSION"$')],
  ],
  // 公开快照把该脚本注入到快照根（deploy/ 不进快照），同一行兜底在根路径上同样豁免。
  [
    'resolve-version.sh',
    [new RegExp('^LEGACY_VERSION_FILE="STAR' + 'HUB_VERSION"$')],
  ],
])

/** 整文件豁免（迁移脚本必须写旧运行态标识；0.1.0 删脚本时移除）。 */
const FULLY_ALLOWED_FILES = new Set(['deploy/nixos/migrate-rename.sh'])

/** 不扫描的目录（已被 gitignore / 不含发布内容）。 */
const SKIP_PREFIXES = [
  '.git/',
  '.dsh/',
  '.workflow/tasks/',
  '.workflow/local/',
  'build/',
  'dist/',
  'logs/',
  'deploy/upstream/reports/',
  'web/dist/',
  'web/node_modules/',
  'node_modules/',
]

const MARKER_START = 'brand-allow:start'
const MARKER_END = 'brand-allow:end'

function fail(msg) {
  console.error(`[brand-terms] 错误：${msg}`)
  process.exit(2)
}

function parseArgs(argv) {
  const opts = { root: DEFAULT_ROOT, showFiles: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      console.log(
        readFileSync(fileURLToPath(import.meta.url), 'utf8')
          .split('\n')
          .slice(1, 32)
          .join('\n')
          .replaceAll(/^ \* ?/gm, '')
      )
      process.exit(0)
    } else if (arg === '--root') {
      opts.root = resolve(argv[++i] ?? '')
    } else if (arg === '--files') {
      opts.showFiles = true
    } else {
      fail(`未知参数：${arg}（--help 查看用法）`)
    }
  }
  return opts
}

function readCurrentVersion(root) {
  for (const name of ['PLANETARIUM_VERSION', 'STAR' + 'HUB_VERSION']) {
    const file = join(root, name)
    if (existsSync(file)) {
      const value = readFileSync(file, 'utf8').trim()
      // A release may carry a `-<prerelease>` suffix (e.g. 0.1.0-rc.2); the
      // historical-section comparison below only needs the x.y.z core.
      if (/^\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/.test(value)) {
        return value
      }
    }
  }
  return null
}

function versionParts(version) {
  // Drop a `-<prerelease>` suffix so 0.1.0-rc.2 ranks as 0.1.0 when deciding
  // whether a CHANGELOG section is history (< the current release).
  return version
    .split('-')[0]
    .split('.')
    .map((part) => Number(part))
}

function isHistoricalVersion(headingVersion, currentVersion) {
  if (!currentVersion) return false
  const [a, b, c] = versionParts(headingVersion)
  const [x, y, z] = versionParts(currentVersion)
  if (a !== x) return a < x
  if (b !== y) return b < y
  return c < z
}

function walkFiles(root, relDir = '') {
  const found = []
  const entries = readdirSync(join(root, relDir), { withFileTypes: true })
  for (const entry of entries) {
    const relPath = relDir ? `${relDir}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      const prefix = `${relPath}/`
      if (SKIP_PREFIXES.some((skip) => prefix.startsWith(skip))) continue
      found.push(...walkFiles(root, relPath))
    } else if (entry.isFile()) {
      found.push(relPath)
    }
  }
  return found
}

function trackedFiles(root) {
  try {
    return execFileSync(
      'git',
      [
        '-C',
        root,
        'ls-files',
        '-z',
        '--cached',
        '--others',
        '--exclude-standard',
      ],
      { encoding: 'utf8' }
    )
      .split('\0')
      .filter(Boolean)
  } catch {
    // 远端 rsync 工作树没有 .git；退回文件系统扫描（跳过 SKIP_PREFIXES），
    // 让品牌门也能在目标机 Nix devShell 里跑。
    return walkFiles(root).sort()
  }
}

function isBinary(file) {
  try {
    const buf = readFileSync(file)
    const probe = buf.subarray(0, Math.min(buf.length, 8000))
    return probe.includes(0)
  } catch {
    return true
  }
}

function stripAllowedPatterns(relPath, line) {
  let out = line
  if (HISTORICAL_TAG_FILES.has(relPath)) {
    out = out.replace(HISTORICAL_TAG, '')
  }
  const fallbacks = LEGACY_FALLBACK_LINES.get(relPath)
  if (fallbacks) {
    const trimmed = out.trim()
    if (fallbacks.some((pattern) => pattern.test(trimmed))) {
      out = out.replaceAll(/star\s?hub/gi, '').replaceAll(/STAR\s?HUB/gi, '')
    }
  }
  return out
}

/** 逐行扫描：返回 [{line, term, fix, text}]，跳过标记块与历史小节。 */
function scanFile(relPath, root, currentVersion) {
  const fullPath = join(root, relPath)
  let stat
  try {
    stat = statSync(fullPath)
  } catch {
    return []
  }
  if (!stat.isFile() || isBinary(fullPath)) return []

  let content
  try {
    content = readFileSync(fullPath, 'utf8')
  } catch {
    return []
  }

  const violations = []
  let inAllowBlock = false
  let currentHeading = null
  let inHistoricalSection = false

  const lines = content.split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index]

    if (raw.includes(MARKER_START)) {
      inAllowBlock = true
      continue
    }
    if (raw.includes(MARKER_END)) {
      inAllowBlock = false
      continue
    }
    if (inAllowBlock) continue

    // CHANGELOG 历史小节整段豁免
    if (relPath === 'docs/fork/CHANGELOG.md') {
      const heading = raw.match(/^##\s+(\d+\.\d+\.\d+)/)
      if (heading) {
        currentHeading = heading[1]
        inHistoricalSection = isHistoricalVersion(
          currentHeading,
          currentVersion
        )
      }
      if (inHistoricalSection) continue
    }

    const line = stripAllowedPatterns(relPath, raw)
    for (const term of TERMS) {
      const re = new RegExp(
        term.re.source,
        term.re.flags.includes('g') ? term.re.flags : `${term.re.flags}g`
      )
      let match
      while ((match = re.exec(line)) !== null) {
        violations.push({
          line: index + 1,
          term: match[0],
          fix: term.fix,
          text: raw.trim().slice(0, 120),
        })
        if (!re.global) break
      }
    }
  }
  return violations
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  const root = opts.root
  if (
    !existsSync(join(root, 'AGENTS.md')) &&
    !existsSync(join(root, 'main.go'))
  ) {
    fail(`不是仓库根：${root}`)
  }
  const currentVersion = readCurrentVersion(root)
  const files = trackedFiles(root).filter(
    (file) => !SKIP_PREFIXES.some((prefix) => file.startsWith(prefix))
  )

  const violations = []
  const allowedFiles = []
  for (const file of files) {
    if (FULLY_ALLOWED_FILES.has(file)) {
      allowedFiles.push(file)
      continue
    }
    const found = scanFile(file, root, currentVersion)
    for (const item of found) violations.push({ file, ...item })
  }

  if (opts.showFiles) {
    console.log(
      `[brand-terms] 扫描 ${files.length} 个受跟踪文件；整文件白名单：${allowedFiles.length} 个`
    )
    for (const file of allowedFiles) {
      console.log(`  白名单 ${file}（0.1.0 删除旧标识后移除）`)
    }
  }

  if (violations.length > 0) {
    console.error(
      `[brand-terms] 失败：命中 ${violations.length} 处旧代称（design §1 要求零残留）`
    )
    for (const item of violations) {
      console.error(
        `  ${item.file}:${item.line}  「${item.term}」 → ${item.fix}  | ${item.text}`
      )
    }
    console.error(
      '[brand-terms] 若确属历史归档（D 类）或 0.1.0 前必须保留的兼容层，请加 brand-allow:start/end 标记并写明理由。'
    )
    process.exit(1)
  }

  const versionSuffix = currentVersion
    ? `（当前版本 ${currentVersion}；历史 tag/历史 CHANGELOG 小节已按 allowlist 豁免）`
    : ''
  console.log(
    `[brand-terms] OK：${files.length} 个受跟踪文件零旧代称${versionSuffix}`
  )
  process.exit(0)
}

main()
