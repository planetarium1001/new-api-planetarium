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
