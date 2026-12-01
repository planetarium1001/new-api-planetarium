FROM oven/bun:1.4.4@sha256:1d22548f177f4ff38e0c15baa3c2c46c6c2060ba2d1bc573bb4720b407548f1d AS builder

WORKDIR /build/web
COPY web/package.json web/bun.lock ./
RUN bun install --frozen-lockfile
COPY ./web ./
COPY ./VERSION /build/VERSION
RUN DISABLE_ESLINT_PLUGIN='true' VITE_REACT_APP_VERSION=$(cat /build/VERSION) bun run build

FROM golang:1.26.10-alpine@sha256:9ce231b28998b32e116927c61aa5c406183061d4f3f2d61b292c88e7f6bdf7ca AS builder2
ENV GO111MODULE=on CGO_ENABLED=0 GOWORK=off

ARG TARGETOS
ARG TARGETARCH
ENV GOOS=${TARGETOS:-linux} GOARCH=${TARGETARCH:-amd64}
ENV GOEXPERIMENT=greenteagc

WORKDIR /build

ADD go.mod go.sum ./
# relaykit, tokenkit and pluginkit are local submodules referenced via replace;
# their go.mod files must be present for go mod download to resolve the main
# module graph.
ADD relaykit/go.mod ./relaykit/go.mod
ADD tokenkit/go.mod ./tokenkit/go.mod
ADD pluginkit/go.mod ./pluginkit/go.mod
RUN go mod download

COPY . .
COPY --from=builder /build/web/dist ./web/dist
RUN go build -pgo="$(go list -m -f '{{.Dir}}' github.com/MoeForge/moejs)/default.pgo" -ldflags "-s -w -X 'github.com/QuantumNous/new-api/common.Version=$(cat VERSION)'" -o new-api

FROM debian:bookworm-slim@sha256:f06537653ac770703bc45b4b113475bd402f451e85223f0f2837acbf89ab020a

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates tzdata libasan8 wget \
    && rm -rf /var/lib/apt/lists/* \
    && update-ca-certificates

COPY --from=builder2 /build/new-api /
COPY LICENSE NOTICE THIRD-PARTY-LICENSES.md /licenses/

# OCI 元数据（AGPL-3.0 §6：分发对象码时在旁给出对应源码位置）。
# 都是 build-arg：默认值只放源码仓位置与许可，版本号 / 源码 tag / 构建日期一律
# 不写死（由 CI 的 deploy/ci/resolve-version.sh 从 PLANETARIUM_VERSION + base.conf
# 算出，workflow 在 build-args 里传入，保证镜像 tag ↔ 版本串 ↔ 源码 tag 三者同源）。
ARG OCI_SOURCE="https://github.com/planetarium1001/new-api-planetarium"
ARG OCI_SOURCE_TAG=""
ARG OCI_VERSION=""
ARG OCI_REVISION=""
ARG OCI_BUILD_DATE=""
ARG OCI_LICENSES="AGPL-3.0-only"
LABEL org.opencontainers.image.title="Planetarium 星枢" \
      org.opencontainers.image.description="Planetarium 星枢：new-api 的 UI 二开 fork（AGPL-3.0）" \
      org.opencontainers.image.source="${OCI_SOURCE}" \
      org.opencontainers.image.version="${OCI_VERSION}" \
      org.opencontainers.image.revision="${OCI_REVISION}" \
      org.opencontainers.image.licenses="${OCI_LICENSES}"

# AGPL §6：对象码旁同一位置给出源码位置（/licenses/SOURCE 七类字段）并与上面的
# OCI label 同源：source/version/revision 取同一组 build-arg，tag / 构建日期也由
# CI 传入；未传时输出空值，不伪造 tag 或日期。
RUN printf 'Project: Planetarium 星枢\nSource: %s\nTag: %s\nVersion: %s\nRevision: %s\nBuild date: %s\nLicense: AGPL-3.0\n' \
      "$OCI_SOURCE" "$OCI_SOURCE_TAG" "$OCI_VERSION" "$OCI_REVISION" "$OCI_BUILD_DATE" > /licenses/SOURCE

EXPOSE 3000
WORKDIR /data
ENTRYPOINT ["/new-api"]
