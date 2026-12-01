# new-api-planetarium

## Overview

This repository is a personal-use fork of [new-api](https://github.com/QuantumNous/new-api).
It is maintained by an individual, primarily for personal use; it is not an official upstream
version, is not offered as a product for public use, and has no affiliation with or endorsement
from the upstream project.

## Upstream baseline

The upstream baseline is commit `04dfcbb`. Changes are confined to the web interface, branding,
the theme system, and release tooling; the gateway, API, and data model follow upstream.

## Build and test

The Go binary embeds the frontend bundle with `//go:embed`, so the frontend must be built first.

```bash
cd web
bun install --frozen-lockfile
bun run build
bun run test
cd ..

go build -o new-api .
make test
```

The image build takes its version from `VERSION`, so the version string must be written first.

```bash
./resolve-version.sh --write-version
docker build -t new-api:local .
```

## Runtime configuration

The image contains the software only and does not embed site content. Site name, logo, browser
title, footer, home page, About text, and `ServerAddress` are stored in the database and
maintained in the admin console after setup. Database, Redis, session secret, and port are
supplied through environment variables. To upgrade, replace the image and keep the same data
volume and environment variables.

```bash
docker run -d --name new-api -p 3000:3000 -v new-api-data:/data new-api:local
```

## License and credits

This project is licensed under the [GNU Affero General Public License v3.0](LICENSE). The
corresponding source for this version is the tag tree
[planetarium/v0.1.0-rc.1](https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.1).
[`NOTICE`](NOTICE) reproduces the upstream notice verbatim, including the additional terms under
AGPLv3 Section 7 and the attribution; it must not be edited or removed. Upstream documentation is
mirrored in [`upstream/`](upstream/README.md) byte for byte from the baseline above. The project
acknowledges [QuantumNous](https://github.com/QuantumNous) and the new-api contributors.
