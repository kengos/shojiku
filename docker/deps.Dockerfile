# The deps image: the registry dependencies of the engine workspace, compiled
# once per gate configuration (debug, clippy, llvm-cov, release, wasm), kept in
# a cargo build-dir at /build. Its tag is the key scripts/deps-key.sh prints.
#
#   make docker:deps    builds it locally
#   .github/workflows/deps-image.yml publishes it to ghcr.io/<owner>/shojiku-deps
#
# RUST_IMAGE is the toolchain image, passed by its caller from TOOLCHAIN_DIGEST
# in the Makefile; there is no default, so the digest is written in one place.
# The commands that compile are in scripts/deps-warm.sh. Only /build is copied
# into the final image: no source, no cargo registry, no workspace unit.
ARG RUST_IMAGE

FROM ${RUST_IMAGE} AS build
ENV CARGO_HOME=/cargo-cache CARGO_BUILD_BUILD_DIR=/build
# Everything the workspace's build scripts and include_str! read: examples/,
# docs/engine/, packs/ and skills/ are compile-time inputs of some crate.
COPY engine/ /repo/engine/
COPY examples/ /repo/examples/
COPY docs/engine/ /repo/docs/engine/
COPY packs/ /repo/packs/
COPY skills/ /repo/skills/
WORKDIR /repo/engine
COPY scripts/deps-warm.sh /usr/local/bin/deps-warm.sh
RUN deps-warm.sh

FROM ${RUST_IMAGE}
ARG DEPS_KEY=unknown
LABEL org.opencontainers.image.title="shojiku-deps" \
      org.opencontainers.image.description="Compiled registry dependencies of the Shojiku engine workspace (cargo build-dir /build)" \
      org.opencontainers.image.source="https://github.com/kengos/shojiku" \
      io.shojiku.deps-key="${DEPS_KEY}"
COPY --from=build /build /build
