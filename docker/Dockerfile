# Build context is the repository root: docker build -f docker/Dockerfile .

# Builder pinned to an exact Rust release for reproducible builds; bump the
# version deliberately instead of tracking a floating tag.
FROM rust:1.100.1-slim-bookworm AS builder
WORKDIR /app
COPY engine ./engine
# `shojiku-mcp` embeds the bundled examples with `include_str!` so its read
# surface works with no root path, which makes examples/ a COMPILE-time
# input here, not just a runtime one — the builder cannot see the copy made
# into the runtime stage below. Removing this line fails the build with
# `couldn't read .../examples/...` from inside a macro expansion.
COPY examples ./examples
# Same rule, second tree: `shojiku-mcp` embeds the authoring reference pages
# (`docs/engine/*.md`) so `list_reference` / `get_reference` work with no
# root path either. `docs/` is otherwise a docs-only directory, which is
# exactly why this line is easy to drop — no Rust gate can see its absence.
COPY docs/engine ./docs/engine
WORKDIR /app/engine
# Build the two binaries, copy them to /out, and delete target/ and cargo's
# downloaded crates ($CARGO_HOME/registry, $CARGO_HOME/git) in one RUN
# instruction. A file that a later RUN instruction deletes still exists in the
# layer of the earlier RUN instruction, so deleting target/ in a separate RUN
# instruction would keep target/ in the build cache. `${CARGO_HOME:?}` makes
# the RUN instruction fail when CARGO_HOME is unset, instead of running
# `rm -rf /registry /git`.
# --locked: the committed Cargo.lock is authoritative; fail the build
# rather than silently resolving new dependency versions.
RUN cargo build --release --locked --package shojiku-cli --package shojiku-mcp \
 && mkdir -p /out \
 && cp target/release/shojiku target/release/shojiku-mcp /out/ \
 && rm -rf target "${CARGO_HOME:?}/registry" "${CARGO_HOME:?}/git"
# The one shared library the binaries need that the runtime base below does not
# carry: the unwinder, `libgcc_s.so.1`. Staged under its own multiarch path
# (found, not spelled, so amd64 and arm64 both work) and copied across whole.
# It comes from this same bookworm builder. Its glibc (2.36) is older than the
# base's (2.41), and glibc runs what was linked against an older one.
RUN mkdir -p /runtime-libs \
 && cp --parents "$(find /lib /usr/lib -name libgcc_s.so.1 -print -quit)" /runtime-libs

# Distroless runtime: glibc plus the libgcc_s staged above — all the binaries
# link against. The `base-nossl` variant, not `cc`: `cc` also ships libssl3,
# which nothing here links (TLS is rustls, and only at authoring time), yet
# every OpenSSL advisory against it failed the image scan with no upgrade to
# take. No shell, no package manager, no perl — debian-slim carried 43 CVEs,
# including criticals, in packages this CLI never executes. Runs as
# nonroot (uid 65532). Digest-pinned; refresh the digest deliberately.
# Debugging note: there is no shell in this image — use
# `docker run --entrypoint shojiku` variants, or build the builder stage
# (`--target builder`) and inspect /out, where the two binaries are copied.
FROM gcr.io/distroless/base-nossl-debian13:nonroot@sha256:a6d287ece9070d33e24682f426e24c95f3ee30ca5a5ffc0826d6be87aba0441b
COPY --from=builder /runtime-libs/ /
COPY --from=builder /out/shojiku /usr/local/bin/shojiku
# The stdio MCP server rides the same image:
#   docker run -i --rm --entrypoint shojiku-mcp <image>
COPY --from=builder /out/shojiku-mcp /usr/local/bin/shojiku-mcp
COPY packs /opt/shojiku/packs
COPY examples /opt/shojiku/examples
ENV SHOJIKU_FONT_DIR=/opt/shojiku/packs/fonts
ENV SHOJIKU_LOCALE_DIR=/opt/shojiku/packs/locale
ENTRYPOINT ["shojiku"]
# Default: render the bundled example to stdout, so
#   docker run --rm shojiku > output.pdf
# produces a complete sample document.
CMD ["render", \
     "--definitions", "/opt/shojiku/examples/business/receipt-ja/definitions.yml", \
     "--templates", "/opt/shojiku/examples/business/receipt-ja/templates.yml", \
     "--params", "/opt/shojiku/examples/business/receipt-ja/params.json", \
     "--output", "-"]
