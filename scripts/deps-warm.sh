#!/bin/sh
# Compiles the registry dependencies of the engine workspace for every gate
# configuration, into the cargo build-dir /build, and then deletes the
# workspace's own build units. Run by docker/deps.Dockerfile inside the image
# build, in /repo/engine, with CARGO_HOME=/cargo-cache and
# CARGO_BUILD_BUILD_DIR=/build.
#
# What stays in /build is the compiled registry crates, which the gates reuse
# when they run with the same /build mounted. Each command below uses the flags
# of one gate's recipe in mk/engine.mk, because cargo reuses a unit only when
# the profile, features, target and flags are the same. A command that drifts
# from its recipe costs a cache miss for that gate, never a wrong result: a
# registry crate is immutable per version, and cargo rebuilds whatever it finds
# stale. The drift is found by running the gate with `-v` on a fresh /build and
# counting `Fresh` against `Compiling` for the registry crates.
#
# Gates this image does NOT warm (they build with other flags, so they compile
# the registry crates they need themselves):
#   engine:test P=<crate>, engine:mutants   `-p` narrows the feature set
#   reference:check, reference:generate     `--features schema`
#   engine:capi-dist, engine:cli-dist       `--target <triple>`
#   engine:package                          its own CARGO_HOME
#   engine:fuzz                             a separate workspace
# A gate that runs coverage on this image must set
# CARGO_BUILD_BUILD_DIR=/build/llvm-cov-target for the instrumented build,
# which is where the llvm-cov units below are kept.
set -eu

# engine:test, then the capi cdylib link that engine:test runs after it.
cargo test --workspace --locked --no-run
cargo build -p shojiku-capi --locked

# engine:clippy (without its `-D warnings`, which does not change the build).
cargo clippy --workspace --all-targets --all-features --locked

# engine:coverage. `cargo llvm-cov` builds in target/llvm-cov-target with
# RUSTFLAGS for instrumentation; `show-env` prints those so a plain
# `cargo test --no-run` compiles the same units (`llvm-cov --no-run` only
# reports). Its own build-dir keeps the instrumented units apart from the
# debug ones.
# The instrumented build runs in a subshell, so that the release and wasm
# builds below run without the RUSTFLAGS and CARGO_* variables that show-env
# exports.
(
    # On its own line: inside `eval "$(...)"` a failing show-env would be
    # ignored, and the build would run without the instrumentation flags.
    env_sh=$(cargo llvm-cov show-env --sh)
    eval "$env_sh"
    export CARGO_TARGET_DIR=/repo/engine/target/llvm-cov-target
    export CARGO_BUILD_BUILD_DIR=/build/llvm-cov-target
    cargo test --workspace --locked --no-run
)

# examples:check and engine:render (release cli).
cargo build --release -p shojiku-cli --locked
# engine:cli-bin.
cargo build -p shojiku-cli --bin shojiku --release --locked
# engine:capi-lib.
cargo build -p shojiku-capi --release --locked
# engine:napi.
cargo build -p shojiku-napi --release --locked --features shim

# engine:wasm.
cargo build -p shojiku-wasm --profile wasm-release --target wasm32-unknown-unknown --locked

# The workspace's own units are rebuilt by every gate and change with every
# commit; only the registry crates are worth keeping.
find /build -type d -path '*/build/shojiku-*' -prune -exec rm -rf {} +
