## 0.1.0-rc.7 — 2026-12-05

This repository is a modified version of [new-api](https://github.com/QuantumNous/new-api).
It is based on upstream commit `080997bf237508908ceac2f95b4721daa5c06b4e` (2026-12-03); the changes
described here were made on 2026-12-05 and are released as source tag
[`planetarium/v0.1.0-rc.7`](https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.7).
This notice is given under AGPL-3.0 §5(a); the upstream `NOTICE` and its Section 7
additional terms are reproduced verbatim in [`NOTICE`](NOTICE).

The upstream baseline is unchanged from the previous release. Every change in this release is in the
`web/` frontend and the theme system; there is no backend behaviour change.

### Dual-subject legend for the quota-distribution chart

When both the amount and the token subject are pressed, the subject legend now renders in the same
legend slot above the canvas that the per-model legend uses for a single subject. A new
non-interactive `ChartLegendKey` was added: `ChartLegend` requires `selected`/`onToggle` and renders
buttons because it filters series, and a subject key has nothing to toggle.

### Unified date granularity

The workbench range switch is now `1 day / 7 days / 30 days / 1 year` (the old `Today` label became
`1 day`), and the model filter's quick ranges are `1 / 7 / 30 / 365 days` (14 and 29 days removed).
Both request paths clamp the span to the site's `log_max_range_days` from `/api/status`, so a lowered
cap can no longer produce a request the backend refuses with HTTP 400.

### Divider labels

A new `DividerLabel` (text centred between two hairlines, no fill) replaces the `bg-background` chips
in `FieldSeparator`, the OAuth divider and the model filter's section dividers. The old pattern only
looks right when the label's fill matches the surface behind it, and on a `bg-popover` dialog it left a
rectangle darker than its container.

### Sankey label spacing

`label.offset` is now set explicitly to 12px. VChart hardcodes the Sankey label offset to 0, and
`position: 'outside'` falls back to `left` for the last stage, which glued the text to the node bar.

### Theme families remapped from their official palettes

The Catppuccin and Tokyo Night flavours now declare their surface stack per flavour from their own
official palettes (crust/base/surface0-2 and bg/bg_highlight/terminal_black) instead of sharing one
`color-mix` derivation. Tokyo Night's signature accent moved from magenta to its official blue, with
`--chart-2` taking the magenta, mirroring Catppuccin's mauve-to-blue. The four families now occupy
non-overlapping `--primary` hue windows. The terracotta light flavour had its L* ladder flattened and
its `--surface-2/3` inverted; its `--info` role was a gold-brown and is now a blue-teal. All twelve
flavours declare their own `--logo-accent` (ten of them used to fall back to terracotta's gold).

The palette gate (`check-theme-flavors.mjs`) gained eight contracts: semantic-role contrast,
`--info`-to-`--warning` separation, family hue windows, first-frame canvas parity, accent-foreground
contrast, hairline legibility, monotonic surface ladders, and plate/header text contrast.

### Profile page

The right rail holds two conditional cards (the check-in calendar and the sidebar module settings).
When both are absent — a root account, or a site with check-in disabled — the grid no longer reserves
the ~360px column.

### Workbench KPIs

On the "Today's requests" tile the value is today's count while the badge is the account's lifetime
`request_count`; the redundant "since midnight" note was removed from that tile so the two scopes no
longer read as a contradiction. The service-status dot now uses the same breathing beacon as the
auto-refresh dot, and only while the service is operational (the unavailable and checking states keep a
static dot).

## 0.1.0-rc.6 — 2026-12-04

This repository is a modified version of [new-api](https://github.com/QuantumNous/new-api).
It is based on upstream commit `080997bf237508908ceac2f95b4721daa5c06b4e` (2026-12-03); the changes
described here were made on 2026-12-04 and are released as source tag
[`planetarium/v0.1.0-rc.6`](https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.6).
This notice is given under AGPL-3.0 §5(a); the upstream `NOTICE` and its Section 7
additional terms are reproduced verbatim in [`NOTICE`](NOTICE).

### Upstream baseline moved forward

The fork's upstream baseline moved from `04dfcbb71` to `080997bf2` (2026-12-03), picking up eight
upstream fixes: a Claude stream that has already emitted output is no longer retried on another
channel (the upstream error is passed to the client), Gemini emits `finish_reason` only in the
dedicated terminal chunk, the `/pg` playground route path is normalized, OpenAI records the first
response time on the first non-empty stream output, subscription settlement caps usage instead of
rejecting the overrun, unfinished tasks are found through the status index (task billing and status
consistency), a cancelled Redis rate-limit check aborts with 499, and VolcEngine upstream model
discovery is enabled.

### Quantity unit system

- A single pure-function module formats large request and token counts: Chinese 万 / 亿 / 万亿,
  English K / M / B / T, and the full number with standard thousands grouping below the first
  tier and when units are off. Money still goes through the existing currency formatter.
- The theme drawer gained a "number units" section with two independent scopes — workbench and
  dashboard (models / channels / users) — each with off / follow-language / Chinese / English.
  The workbench defaults to follow-language, the dashboard defaults to off, and the two never
  affect each other. The preference survives a reload.
- Every quantity in the workbench KPI, performance rail, trend, recent-requests and distribution
  panels, and in the dashboard cards, axes, tooltips and totals, now goes through that module. The
  old "compact after 7 characters" jump is gone, so a value no longer changes reading at a length
  threshold.

### Consumption distribution: tokens and the dual metric

- The consumption distribution chart gained a "token consumption" metric in both bar and area
  forms; areas render as semi-transparent overlays, bars stay stacked, and the empty / loading
  branches match the populated one.
- The metric pills (amount / tokens, multi-select, at least one kept) and the shape pills
  (bar / area) are fixed-width and centered, so the card header does not shift when switching.
- With both metrics selected the chart shows amount (left axis) and tokens (right axis) as
  overlaid areas or as side-by-side rounded bars, with only the two total series, no model
  breakdown and no model legend, and a dimension tooltip that lists both amount and tokens.
- The metric preference is persisted, restored after a reload, and falls back to amount on an
  invalid value.

### Model marketplace endpoint whitelist

- The API tab and status page of a model only render and sample endpoints from the backend's
  standard endpoint whitelist, with fixed technical display names. URL keys and unknown keys from
  dirty data no longer produce a tab or a sample, and a model with a single standard endpoint
  shows no tab bar.

### Chart time buckets and totals

- Padding no longer replaces real time buckets: the real buckets are always kept, padding is added
  before the earliest real bucket only when the dataset is narrower than the window, and the chart
  can no longer describe a sub-window while the cards describe the whole selection.
- The token total uses the same full-selection source as the amount and request totals and sums
  every row instead of only the painted buckets.

### Reproducing these changes

The full diff from the upstream baseline is reproducible from a fresh clone:

```bash
git clone https://github.com/planetarium1001/new-api-planetarium.git
cd new-api-planetarium
git fetch --tags

# summary, then the full diff
git diff --stat 080997bf237508908ceac2f95b4721daa5c06b4e..planetarium/v0.1.0-rc.6
git diff 080997bf237508908ceac2f95b4721daa5c06b4e..planetarium/v0.1.0-rc.6
```

The source tree at tag `planetarium/v0.1.0-rc.6` is the Corresponding Source for this
release. Redistributing the software or offering it as a network service requires
keeping `LICENSE`, `NOTICE`, `THIRD-PARTY-LICENSES.md`, and this file, and providing
the source as described in AGPL-3.0 §4/§5/§13.

## 0.1.0-rc.5 — 2026-12-03

This repository is a modified version of [new-api](https://github.com/QuantumNous/new-api).
It is based on upstream commit `04dfcbb7128982d78b63a2ecb15f6d20c7305f44`; the changes
described here were made on 2026-12-03 and are released as source tag
[`planetarium/v0.1.0-rc.5`](https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.5).
This notice is given under AGPL-3.0 §5(a); the upstream `NOTICE` and its Section 7
additional terms are reproduced verbatim in [`NOTICE`](NOTICE).

### Code block copy over plain HTTP

- Copying a code block no longer has to fail on a deployment reached over plain HTTP
  on a LAN address (an intranet or preview host): the copy action tries the async
  Clipboard API first and, when it is unavailable or rejects the write, falls back to
  `document.execCommand('copy')` with a temporary textarea that is removed afterwards.
- Previously the copy button called `navigator.clipboard.writeText` directly. Browsers
  only expose `navigator.clipboard` in a secure context (HTTPS or localhost), so over
  plain HTTP every copy failed with "Failed to copy to clipboard" even though the
  legacy copy command still worked.
- This covers the API sample in the model marketplace, playground messages, the
  balance query dialog, and code blocks in rendered responses.

### Reproducing these changes

The full diff from the upstream baseline is reproducible from a fresh clone:

```bash
git clone https://github.com/planetarium1001/new-api-planetarium.git
cd new-api-planetarium
git fetch --tags

# summary, then the full diff
git diff --stat 04dfcbb7128982d78b63a2ecb15f6d20c7305f44..planetarium/v0.1.0-rc.5
git diff 04dfcbb7128982d78b63a2ecb15f6d20c7305f44..planetarium/v0.1.0-rc.5
```

The source tree at tag `planetarium/v0.1.0-rc.5` is the Corresponding Source for this
release. Redistributing the software or offering it as a network service requires
keeping `LICENSE`, `NOTICE`, `THIRD-PARTY-LICENSES.md`, and this file, and providing
the source as described in AGPL-3.0 §4/§5/§13.

## 0.1.0-rc.4 — 2026-12-02

This repository is a modified version of [new-api](https://github.com/QuantumNous/new-api).
It is based on upstream commit `04dfcbb7128982d78b63a2ecb15f6d20c7305f44`; the changes
described here were made on 2026-12-02 and are released as source tag
[`planetarium/v0.1.0-rc.4`](https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.4).
This notice is given under AGPL-3.0 §5(a); the upstream `NOTICE` and its Section 7
additional terms are reproduced verbatim in [`NOTICE`](NOTICE).

### Code block copy confirmation

- Copying a code block now shows the same top toast as the other copy affordances,
  such as the request example in the onboarding panel: a success toast once the
  text reaches the clipboard, and an error toast when the clipboard is unavailable
  or the write fails. Previously only the icon changed to a checkmark and a
  tooltip appeared, which was easy to miss on a long sample.
- This covers the API sample in the model marketplace, playground messages, the
  balance query dialog, and code blocks in rendered responses.

### Onboarding request example layout

- The request example in the onboarding panel no longer shows a horizontal
  scrollbar. It used to be one ~80-character line inside a 22rem column, so it
  always overflowed; the block now wraps, and the example itself is split over
  several indented lines whose longest line is 49 characters.
- The line height and padding now match the other blocks in the panel, and the
  copied text is still a runnable `curl` command.

### Reproducing these changes

The full diff from the upstream baseline is reproducible from a fresh clone:

```bash
git clone https://github.com/planetarium1001/new-api-planetarium.git
cd new-api-planetarium
git fetch --tags

# summary, then the full diff
git diff --stat 04dfcbb7128982d78b63a2ecb15f6d20c7305f44..planetarium/v0.1.0-rc.4
git diff 04dfcbb7128982d78b63a2ecb15f6d20c7305f44..planetarium/v0.1.0-rc.4
```

The source tree at tag `planetarium/v0.1.0-rc.4` is the Corresponding Source for this
release. Redistributing the software or offering it as a network service requires
keeping `LICENSE`, `NOTICE`, `THIRD-PARTY-LICENSES.md`, and this file, and providing
the source as described in AGPL-3.0 §4/§5/§13.

## 0.1.0-rc.3 — 2026-12-02

This repository is a modified version of [new-api](https://github.com/QuantumNous/new-api).
It is based on upstream commit `04dfcbb7128982d78b63a2ecb15f6d20c7305f44`; the changes
described here were made on 2026-12-02 and are released as source tag
[`planetarium/v0.1.0-rc.3`](https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.3).
This notice is given under AGPL-3.0 §5(a); the upstream `NOTICE` and its Section 7
additional terms are reproduced verbatim in [`NOTICE`](NOTICE).

### Top navigation loading bar

- The 2px navigation loading bar at the top of the page now appears on every route
  change and stays visible for at least 500 ms; after reaching 100% it holds its full
  width for 200 ms. Previously, on fast intranet navigations the transition often
  settled before the bar had rendered, so it was rarely seen.
- The bar uses the theme accent colour (`--primary`). It previously used the muted
  foreground colour, which was nearly invisible on dark themes.
- The bar still respects `prefers-reduced-motion`, and keeps the upstream
  `react-top-loading-bar` design: fixed to the top, full width, and 2px high.

### Reproducing these changes

The full diff from the upstream baseline is reproducible from a fresh clone:

```bash
git clone https://github.com/planetarium1001/new-api-planetarium.git
cd new-api-planetarium
git fetch --tags

# summary, then the full diff
git diff --stat 04dfcbb7128982d78b63a2ecb15f6d20c7305f44..planetarium/v0.1.0-rc.3
git diff 04dfcbb7128982d78b63a2ecb15f6d20c7305f44..planetarium/v0.1.0-rc.3
```

The source tree at tag `planetarium/v0.1.0-rc.3` is the Corresponding Source for this
release. Redistributing the software or offering it as a network service requires
keeping `LICENSE`, `NOTICE`, `THIRD-PARTY-LICENSES.md`, and this file, and providing
the source as described in AGPL-3.0 §4/§5/§13.

## 0.1.0-rc.2 — 2026-12-02

This repository is a modified version of [new-api](https://github.com/QuantumNous/new-api).
It is based on upstream commit `04dfcbb7128982d78b63a2ecb15f6d20c7305f44`; the changes
described here were made on 2026-12-02 and are released as source tag
[`planetarium/v0.1.0-rc.2`](https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.2).
This notice is given under AGPL-3.0 §5(a); the upstream `NOTICE` and its Section 7
additional terms are reproduced verbatim in [`NOTICE`](NOTICE).

### Release tooling fixes

- `resolve-version.sh --write-version` without an argument works again: the default
  write target is now derived from the source root after the root has been resolved,
  instead of referencing it before resolution, which made the resolve step of the
  image build workflow fail.
- The "repository-root `VERSION` must stay 0 bytes" invariant is now enforced by
  `--check` only. Value-printing modes no longer require an empty `VERSION`, so the
  build sequence that writes `VERSION` and then reads the version back no longer
  contradicts itself.
- The source-snapshot assertions now run `--write-version` without an argument, check
  the written value, and read the version back afterwards, so this path is covered
  before a snapshot is pushed.

### Workflow display names

- The GitHub Actions workflows are named `CI` and `Build` consistently. The image
  workflow still runs only on manual `workflow_dispatch`, uses no container registry,
  and delivers images as downloadable artifacts.

### Reproducing these changes

The full diff from the upstream baseline is reproducible from a fresh clone:

```bash
git clone https://github.com/planetarium1001/new-api-planetarium.git
cd new-api-planetarium
git fetch --tags

# summary, then the full diff
git diff --stat 04dfcbb7128982d78b63a2ecb15f6d20c7305f44..planetarium/v0.1.0-rc.2
git diff 04dfcbb7128982d78b63a2ecb15f6d20c7305f44..planetarium/v0.1.0-rc.2
```

The source tree at tag `planetarium/v0.1.0-rc.2` is the Corresponding Source for this
release. Redistributing the software or offering it as a network service requires
keeping `LICENSE`, `NOTICE`, `THIRD-PARTY-LICENSES.md`, and this file, and providing
the source as described in AGPL-3.0 §4/§5/§13.

## 0.1.0-rc.1 — 2026-12-01

This repository is a modified version of [new-api](https://github.com/QuantumNous/new-api).
It is based on upstream commit `04dfcbb7128982d78b63a2ecb15f6d20c7305f44`; the changes
described here were made on 2026-12-01 and are released as source tag
[`planetarium/v0.1.0-rc.1`](https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.1).
This notice is given under AGPL-3.0 §5(a); the upstream `NOTICE` and its Section 7
additional terms are reproduced verbatim in [`NOTICE`](NOTICE).

### UI, branding, and theming

- One theme system for the console and the public pages: several color families in
  light and dark variants, a theme picker, console background options (solid,
  starfield, deep space), and an optional card motion setting.
- Public header reduced to the brand and the theme switch; sign-in and sign-up are
  standalone pages; account actions live in the console sidebar account menu.
- The sign-in page uses a full-page deep-space scene with a glass form panel; the
  console can use a lighter version of the same scene.
- Dashboard charts and tables follow the active theme palette, share one legend with
  series selection, and use unified segmented controls and pinned table columns.
- Brand name 星枢 / Planetarium, a copy layer for seven languages, and the upstream
  attribution line with a visible link to the upstream project in the footer and the
  About page.
- Version display: the short version sits on the second line of the sidebar brand
  block, under the logo and site title, and links to the About page, which shows the
  short version, the full runtime version string, and the source-code link. The line
  is omitted when the version is empty or unknown (pages never show an "unknown
  version" placeholder), the top bar carries no separate version badge, and the
  footer keeps only the machine-readable `data-source-version`.

### Site identity neutralization

- Nothing site-specific is baked into the source or the image: site name, logo,
  browser title, footer, home page, About text, and `ServerAddress` are configured in
  the admin console or through environment variables.
- The sign-in page derives the displayed service host from the request host at
  runtime, and page metadata no longer points at any deployment domain.
- Test fixtures and content checks use neutral example domains instead of a real
  deployment site.

### Release tooling and artifact builds

- The version number comes from a single tracked file and is combined with the
  upstream baseline commit into one runtime version string, used consistently by the
  binary, the frontend, the image labels, and the source tag.
- Public source snapshots are exported from a committed tag with `git archive` and
  checked by byte-level assertions (license identity, injected files, file hashes,
  banned content) before anything is pushed; the public history carries one neutral
  override commit on the upstream baseline and no development history.
- A privacy audit with blocking P0 rules and a release preflight gate run before
  publishing.
- Container images are built on demand by a manually triggered GitHub Actions
  workflow: `linux/amd64` and `linux/arm64` are built on native runners, saved with
  `docker save`, and published as downloadable artifacts with a selectable retention
  period. No container registry is involved.

### Documentation

- Minimal English (default) and Chinese READMEs: what the distribution is, the
  upstream baseline, build and test, runtime configuration, license and credits.
- `upstream/` contains a byte-identical copy of the upstream documentation,
  screenshots, and task plugins (69 files) for offline reference.
- This changelog and the licensing notes in `NOTICE` and `THIRD-PARTY-LICENSES.md`
  document the fork's modifications; the fork remains under AGPL-3.0-only.

### Compatibility

- The gateway, HTTP API, and data model follow upstream. The database schema and API
  are unchanged from the baseline commit, so an existing deployment can switch images
  without migrating data.
- Backend differences from upstream are limited to a service-account PEM parsing
  hardening and the route/key registration for the marketplace console page; billing,
  relay, and settings behavior are unchanged.

### Reproducing these changes

The upstream baseline commit is the parent of the release commit, so the full diff is
reproducible from a fresh clone:

```bash
git clone https://github.com/planetarium1001/new-api-planetarium.git
cd new-api-planetarium
git fetch --tags

# summary, then the full diff
git diff --stat 04dfcbb7128982d78b63a2ecb15f6d20c7305f44..planetarium/v0.1.0-rc.1
git diff 04dfcbb7128982d78b63a2ecb15f6d20c7305f44..planetarium/v0.1.0-rc.1
```

The source tree at tag `planetarium/v0.1.0-rc.1` is the Corresponding Source for this
release. Redistributing the software or offering it as a network service requires
keeping `LICENSE`, `NOTICE`, `THIRD-PARTY-LICENSES.md`, and this file, and providing
the source as described in AGPL-3.0 §4/§5/§13.
