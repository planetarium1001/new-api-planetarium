#!/usr/bin/env bash
# 星枢（new-api fork）版本串解析 —— 唯一实现：私有开发树与公开快照树共用同一份脚本。
# 许可证：AGPL-3.0，见仓库根 LICENSE / NOTICE；上游：https://github.com/QuantumNous/new-api
#
# 两个真相源：
#   PLANETARIUM_VERSION        星枢版本（受跟踪单行文件，如 0.1.0-rc.1）
#   上游基线 SHA              私有树 = deploy/upstream/base.conf 的 UPSTREAM_SHA；
#                             公开树 = 注入在根目录的 PLANETARIUM_UPSTREAM_BASE 单行文件
#
# 产出：
#   版本串 VER    = v<PLANETARIUM_VERSION>+up.<基线前 7 位>   → v0.1.0-rc.1+up.04dfcbb
#   OCI tag TAG   = VER 的 '+' 换成 '-'                       → v0.1.0-rc.1-up.04dfcbb
#   公开 tag      = planetarium/v<PLANETARIUM_VERSION>         → planetarium/v0.1.0-rc.1
#   （OCI tag 字符集 [A-Za-z0-9_][A-Za-z0-9._-]{0,127}，'+' 非法；不换字符 docker build
#   会直接报 invalid reference format。公开 tag 与快照导出的 --ref 严格同值。）
#
# PLANETARIUM_VERSION 形状：x.y.z 或 x.y.z-<prerelease>（字母/数字/点/连字符，如
# 0.1.0-rc.1）；不带 v 前缀、不带 +up.<base> 构建元数据。仍拒绝 '+'、四段主体
# （x.y.z.w）与空段。
#
# 源码根识别（关键：公开快照树把本脚本注入到根目录，私有树放在 deploy/ci/）：
#   1) 脚本所在目录有 main.go  → 根 = 脚本目录（公开树形态）
#   2) 否则                    → 根 = 脚本目录向上两级（私有树 deploy/ci/ 形态）
#   3) --root <dir> 可显式覆盖
#
# 上游基线解析顺序（禁止把 unknown 写进版本串；全部拿不到即退出 3）：
#   1) --upstream-base <sha>
#   2) <root>/deploy/upstream/base.conf 的 UPSTREAM_SHA（私有树）
#   3) <root>/PLANETARIUM_UPSTREAM_BASE 单行 sha（公开快照树注入）
#   4) git -C <root> rev-parse --short=7 HEAD^（公开仓覆盖 commit 的 parent = 上游 tip）
#
# 用法（纯 bash 3.2，不联网）：
#   ./resolve-version.sh                       # 打印版本串 VER（默认）
#   ./resolve-version.sh --tag                 # 打印 OCI tag
#   ./resolve-version.sh --base7               # 打印上游基线短 SHA（7 位）
#   ./resolve-version.sh --base-sha            # 打印解析到的基线 SHA（原值）
#   ./resolve-version.sh --release-tag         # 打印公开 tag planetarium/v<x.y.z[-prerelease]>
#   ./resolve-version.sh --env                 # VERSION=/TAG=/BASE7=/RELEASE_TAG= 四行（写 $GITHUB_OUTPUT）
#   ./resolve-version.sh --check               # 契约自检（tag 字符集、VERSION 0 字节、基线来源）
#   ./resolve-version.sh --write-version       # 写仓库根 VERSION（CI 构建前一次；不要提交）
#   ./resolve-version.sh --write-version <path>
#   ./resolve-version.sh --override v0.1.0-rc.1+up.04dfcbb   # workflow_dispatch 手工指定版本串
#   ./resolve-version.sh --upstream-base 04dfcbb71...   # 显式指定上游基线
#   ./resolve-version.sh --root <dir>          # 源码根（默认按上面的规则识别）
#
# 退出码：0 正常；2 用法/参数错误；3 版本或基线不合法；4 契约自检失败。
set -uo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
if [ -f "$SCRIPT_DIR/main.go" ]; then
  DEFAULT_ROOT="$SCRIPT_DIR"
else
  DEFAULT_ROOT="$(cd -- "$SCRIPT_DIR/../.." 2>/dev/null && pwd -P)" || DEFAULT_ROOT=""
fi

ROOT_ARG=""
OUTPUT_MODE="version"
WRITE_VERSION=0
WRITE_PATH=""
OVERRIDE=""
UPSTREAM_BASE_ARG=""
CHECK_ONLY=0

usage() { awk 'NR==1{next} /^#/{sub(/^# ?/,""); print; next} {exit}' "${BASH_SOURCE[0]}"; }

die() {
  local code="$1"
  shift
  printf '[resolve-version] 错误：%s\n' "$*" >&2
  exit "$code"
}
log() { printf '[resolve-version] %s\n' "$*" >&2; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --version) OUTPUT_MODE="version"; shift ;;
    --tag) OUTPUT_MODE="tag"; shift ;;
    --base7) OUTPUT_MODE="base7"; shift ;;
    --base-sha) OUTPUT_MODE="base-sha"; shift ;;
    --release-tag) OUTPUT_MODE="release-tag"; shift ;;
    --env) OUTPUT_MODE="env"; shift ;;
    --check) CHECK_ONLY=1; shift ;;
    --write-version)
      WRITE_VERSION=1
      case "${2:-}" in
        '' | --*) WRITE_PATH="" ;;  # 用默认根：ROOT 解析完再定 WRITE_PATH（见文件末段）
        *) WRITE_PATH="$2"; shift ;;
      esac
      shift
      ;;
    --write-version=*) WRITE_VERSION=1; WRITE_PATH="${1#*=}"; shift ;;
    --override) OVERRIDE="${2:?--override 需要一个值}"; shift 2 ;;
    --override=*) OVERRIDE="${1#*=}"; shift ;;
    --upstream-base) UPSTREAM_BASE_ARG="${2:?--upstream-base 需要一个值}"; shift 2 ;;
    --upstream-base=*) UPSTREAM_BASE_ARG="${1#*=}"; shift ;;
    --root) ROOT_ARG="${2:?--root 需要一个值}"; shift 2 ;;
    --root=*) ROOT_ARG="${1#*=}"; shift ;;
    -h | --help) usage; exit 0 ;;
    *) die 2 "未知参数：$1（--help 查看用法）" ;;
  esac
done

ROOT="${ROOT_ARG:-$DEFAULT_ROOT}"
[ -n "$ROOT" ] || die 2 "无法识别源码根（既不是公开树根形态，也不像 deploy/ci/ 布局）；用 --root 指定"
ROOT="$(cd -- "$ROOT" && pwd -P)" || die 2 "源码根不可访问：$ROOT"
[ -f "$ROOT/main.go" ] || die 2 "不是源码根（缺少 main.go）：$ROOT"

# 版本文件：PLANETARIUM_VERSION 优先；旧版本文件名（见下方 LEGACY_VERSION_FILE）仅兜底一版
# （0.1.0 不删除该兼容层，避免旧 checkout 直接报错）。
LEGACY_VERSION_FILE="STARHUB_VERSION"
read_planetarium_version() {
  local file raw
  for file in PLANETARIUM_VERSION "$LEGACY_VERSION_FILE"; do
    if [ -s "$ROOT/$file" ]; then
      raw="$(tr -d '[:space:]' <"$ROOT/$file")"
      printf '%s' "$raw"
      return 0
    fi
  done
  return 1
}

# 版本主体校验（纯 bash 3.2）：x.y.z 或 x.y.z-<prerelease>。
# prerelease 只允许字母/数字/点/连字符；拒绝 '+'、四段主体（x.y.z.w）与任何空段
# （开头/结尾的分隔符、`..`、`--`、`.-`、`-.`）。
version_shape_ok() { # $1 = 版本主体（不带 v 前缀，不带 +up.<base>）
  local value="$1" core pre has_pre=0
  [ -n "$value" ] || return 1
  case "$value" in
    *+*) return 1 ;;
    *-*)
      has_pre=1
      core="${value%%-*}"
      pre="${value#*-}"
      ;;
    *)
      core="$value"
      pre=""
      ;;
  esac
  case "$core" in
    *[!0-9.]* | *.*.*.* | .* | *. | '') return 1 ;;
  esac
  if [ "$has_pre" = "1" ]; then
    case "$pre" in
      '' | .* | *. | -* | *- | *[!0-9A-Za-z.-]*) return 1 ;;
    esac
    case "$pre" in
      *..* | *--* | *.-* | *-.*) return 1 ;;
    esac
  fi
  return 0
}

sv="$(read_planetarium_version)" || die 3 "缺少 PLANETARIUM_VERSION（仓库根单行版本文件）"
[ -n "$sv" ] || die 3 "PLANETARIUM_VERSION 为空"
version_shape_ok "$sv" || die 3 "PLANETARIUM_VERSION 不是 x.y.z 或 x.y.z-<prerelease> 形式：$sv"

# ── 上游基线：四级来源，禁止 unknown ─────────────────────────────────────────
read_base_conf() { # file → 单行 UPSTREAM_SHA 值（无则空）
  sed -n 's/^UPSTREAM_SHA=\([^[:space:]]*\).*/\1/p' "$1" 2>/dev/null | head -1 | tr -d '[:space:]'
}

BASE_SOURCE=""
base_sha=""
if [ -n "$UPSTREAM_BASE_ARG" ]; then
  base_sha="$UPSTREAM_BASE_ARG"
  BASE_SOURCE="--upstream-base"
elif [ -f "$ROOT/deploy/upstream/base.conf" ]; then
  base_sha="$(read_base_conf "$ROOT/deploy/upstream/base.conf")"
  [ -n "$base_sha" ] && BASE_SOURCE="deploy/upstream/base.conf"
fi
if [ -z "$base_sha" ] && [ -f "$ROOT/PLANETARIUM_UPSTREAM_BASE" ]; then
  base_sha="$(head -1 "$ROOT/PLANETARIUM_UPSTREAM_BASE" | tr -d '[:space:]')"
  [ -n "$base_sha" ] && BASE_SOURCE="PLANETARIUM_UPSTREAM_BASE"
fi
if [ -z "$base_sha" ] && command -v git >/dev/null 2>&1 && git -C "$ROOT" rev-parse --git-dir >/dev/null 2>&1; then
  base_sha="$(git -C "$ROOT" rev-parse --short=7 HEAD^ 2>/dev/null || true)"
  if [ -n "$base_sha" ]; then
    BASE_SOURCE="git HEAD^（兜底）"
    log "提示：没有 base.conf / PLANETARIUM_UPSTREAM_BASE，回退 HEAD^=${base_sha}"
  fi
fi
if [ -z "$base_sha" ]; then
  die 3 "拿不到上游基线（--upstream-base / deploy/upstream/base.conf / PLANETARIUM_UPSTREAM_BASE / HEAD^ 都不可用）；拒绝把 unknown 写进版本串"
fi
case "$base_sha" in
  *[!0-9a-f]*) die 3 "上游基线不是十六进制：${base_sha}（来源：${BASE_SOURCE}）" ;;
esac
[ "${#base_sha}" -ge 7 ] || die 3 "上游基线短于 7 位：${base_sha}（来源：${BASE_SOURCE}）"
base7="$(printf '%s' "$base_sha" | cut -c1-7)"

if [ -n "$OVERRIDE" ]; then
  ver="$OVERRIDE"
else
  ver="v${sv}+up.${base7}"
fi

# 版本串形状：v<x.y.z[-prerelease]>+up.<7+ 位十六进制>
case "$ver" in
  v[0-9]*+up.*) : ;;
  *) die 3 "版本串形状应为 v<x.y.z[-prerelease]>+up.<base7>：$ver" ;;
esac
ver_core="${ver#v}"
ver_core="${ver_core%%+up.*}"
version_shape_ok "$ver_core" || die 3 "版本串主体不是 x.y.z 或 x.y.z-<prerelease>：$ver"
[ "$ver_core" = "$sv" ] || log "提示：传入版本串主体 ${ver_core} 与 PLANETARIUM_VERSION=${sv} 不同（workflow_dispatch 允许）"

# OCI tag：'+' → '-'，然后按 OCI 字符集校验。
tag="$(printf '%s' "$ver" | tr '+' '-')"
case "$tag" in
  [A-Za-z0-9_]*) : ;;
  *) die 3 "OCI tag 首字符非法：$tag" ;;
esac
case "$tag" in
  *[!A-Za-z0-9._-]*) die 3 "OCI tag 含非法字符（只允许 A-Za-z0-9._-）：$tag" ;;
esac
[ "${#tag}" -le 128 ] || die 3 "OCI tag 超过 128 字符：$tag"

# 公开 tag：与快照导出的 --ref 严格同值（publish-snapshot.sh 断言 tag ↔ 版本文件）。
release_tag="planetarium/v${ver_core}"
case "$release_tag" in
  planetarium/v[0-9]*) : ;;
  *) die 3 "公开 tag 形状应为 planetarium/v<x.y.z[-prerelease]>：$release_tag" ;;
esac

# 契约自检：根 VERSION 必须保持 0 字节（上游语义；构建时才临时写入）。
check_contract() {
  local rc=0 version_file="$ROOT/VERSION"
  # 「根 VERSION 0 字节」是仓库卫生不变量，只在 --check 里强制：构建流程本来就是
  # 先 --write-version 再读 --version，取值模式里强行要求 0 字节会自相矛盾
  # （2026-12-01 CI 第二次 dispatch 即因此失败）。
  if [ "$CHECK_ONLY" = "1" ]; then
    if [ -s "$version_file" ]; then
      log "失败：根 VERSION 应为 0 字节，实际 $(wc -c <"$version_file" | tr -d ' ') 字节"
      rc=4
    else
      log "VERSION 为 0 字节（与上游一致）✓"
    fi
  fi
  if ! printf '%s' "$tag" | grep -Eq '^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$'; then
    log "失败：tag 不满足 OCI 字符集：$tag"
    rc=4
  fi
  case "$tag" in
    *+*) log "失败：tag 仍含 '+'（必须换成 '-'）：$tag"; rc=4 ;;
  esac
  if [ "$CHECK_ONLY" = "1" ]; then
    log "源码根：$ROOT"
    log "版本串：$ver"
    log "OCI tag：$tag"
    log "公开 tag：$release_tag"
    log "上游基线：${base7}（完整 ${base_sha}；来源：${BASE_SOURCE}）"
    if [ "$rc" -eq 0 ]; then log "release-contract 自检通过 ✓"; fi
    return "$rc"
  fi
  return "$rc"
}

check_contract || exit $?

if [ "$WRITE_VERSION" = "1" ]; then
  [ -n "$WRITE_PATH" ] || WRITE_PATH="$ROOT/VERSION"
  printf '%s\n' "$ver" >"$WRITE_PATH" || die 2 "无法写入 $WRITE_PATH"
  log "已写 VERSION：$WRITE_PATH ← ${ver}（构建时一次性；不要提交）"
fi

case "$OUTPUT_MODE" in
  version) printf '%s\n' "$ver" ;;
  tag) printf '%s\n' "$tag" ;;
  base7) printf '%s\n' "$base7" ;;
  base-sha) printf '%s\n' "$base_sha" ;;
  release-tag) printf '%s\n' "$release_tag" ;;
  env)
    printf 'VERSION=%s\n' "$ver"
    printf 'TAG=%s\n' "$tag"
    printf 'BASE7=%s\n' "$base7"
    printf 'RELEASE_TAG=%s\n' "$release_tag"
    ;;
esac
