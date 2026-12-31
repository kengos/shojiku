# frozen_string_literal: true

require "fiddle"

module Shojiku
  # The C functions this gem calls, declared as the header declares them.
  #
  # Every function has explicit argument and return types.
  # Fiddle's default return type is a C `int`, which truncates every pointer
  # this library hands back — a segfault that looks like a memory bug and is
  # really a missing declaration.
  module Surface
    VOIDP = Fiddle::TYPE_VOIDP
    SIZE_T = Fiddle::TYPE_SIZE_T
    INT = Fiddle::TYPE_INT
    VOID = Fiddle::TYPE_VOID

    # Unpack directives that match the C types EXACTLY, rather than Ruby's
    # native-width shorthands. `l!` is a native `long`, which is 8 bytes where
    # `int32_t` is 4 — and `unpack1` on a buffer shorter than its directive
    # returns nil rather than raising, so every flag would silently read as
    # false. `l` is int32 and these two are picked from the real `size_t`
    # width, which differs from `unsigned long` on Windows.
    INT32 = "l"
    SIZE = Fiddle::SIZEOF_SIZE_T == 8 ? "Q" : "L"

    # Every data argument crosses as a (pointer, length) PAIR — nothing is
    # NUL-terminated, because PDF bytes contain NUL — and every call ends with
    # the out-slot the result handle is written to. Spelling the signatures as
    # a table rather than one call each keeps them impossible to disagree
    # with the header: an operation's arity is the count of its arguments.
    PAIR = [VOIDP, SIZE_T].freeze
    OUT = [VOIDP].freeze

    # Only the lifecycle the SDK contract defines is bound: engine info,
    # render, sign, verify. `validate` and `preview` are the authoring
    # surface's, not an artifact lifecycle's — the Designer reaches them
    # through the WASM bindings, and binding them here would be surface with
    # no contract behind it.
    SIGNATURES = {
      shojiku_engine_info: OUT,
      shojiku_render: PAIR + OUT,
      shojiku_sign: (PAIR * 4) + OUT,
      shojiku_sign_prepare: (PAIR * 3) + OUT,
      shojiku_sign_complete: (PAIR * 4) + OUT,
      shojiku_verify: (PAIR * 2) + OUT
    }.freeze

    # The render that takes options before the request. Not in the table above:
    # those are looked up when a client is built, and a library from before
    # this function still renders for a client that sets no limits.
    RENDER_WITH = (PAIR + PAIR + OUT).freeze

    # The accessors that lend a buffer: a result, a pointer slot, a length slot.
    BUFFERS = %i[
      shojiku_result_pdf shojiku_result_json shojiku_result_diagnostics_json
      shojiku_result_error_json
    ].freeze
    BUFFER = ([VOIDP] * 3).freeze
  end
end
