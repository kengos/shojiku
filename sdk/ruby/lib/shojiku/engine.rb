# frozen_string_literal: true

require "fiddle"
require "json"

module Shojiku
  # Everything copied out of one result handle, before that handle is freed.
  #
  # A snapshot rather than a wrapper, and that is the ownership rule of this
  # binding in one word: no Ruby object ever holds a pointer into engine
  # memory. The accessors LEND — their pointers die with the handle — so the
  # bytes are copied while the handle is alive and the handle is freed on the
  # way out, on every path.
  Snapshot = Data.define(:status, :success, :pdf, :json, :diagnostics, :error)

  # The one place a call crosses into the engine. What it calls is declared in
  # {Surface}.
  class Engine
    include Surface

    def initialize(library)
      @library = library
      @calls = SIGNATURES.to_h { |name, args| [name, library.function(name, args, INT)] }
      declare_accessors(library)
    end

    def engine_info
      invoke { |out| call(:shojiku_engine_info, out) }
    end

    # `options` is what {Limits} wrote, nil when nothing is set.
    def render(request, options = nil)
      return render_with(options, request) if options

      invoke { |out| call(:shojiku_render, request, request.bytesize, out) }
    end

    def sign(pdf:, key:, certificate:, passphrase: nil)
      invoke do |out|
        call(:shojiku_sign, pdf, pdf.bytesize, key, key.bytesize,
             certificate, certificate.bytesize,
             passphrase, passphrase ? passphrase.bytesize : 0, out)
      end
    end

    # The two halves of signing with a key held elsewhere. Both take the same
    # document, certificate and algorithm — the pair is stateless, so the
    # second call re-derives what the first prepared.
    def sign_prepare(pdf:, certificate:, algorithm:)
      invoke do |out|
        call(:shojiku_sign_prepare, pdf, pdf.bytesize, certificate, certificate.bytesize,
             algorithm, algorithm.bytesize, out)
      end
    end

    def sign_complete(pdf:, certificate:, algorithm:, signature:)
      invoke do |out|
        call(:shojiku_sign_complete, pdf, pdf.bytesize, certificate, certificate.bytesize,
             algorithm, algorithm.bytesize, signature, signature.bytesize, out)
      end
    end

    def verify(pdf:, anchors:)
      invoke { |out| call(:shojiku_verify, pdf, pdf.bytesize, anchors, anchors.bytesize, out) }
    end

    private

    # Looked up here and not when the client is built, for the reason in
    # {Surface::RENDER_WITH}.
    def render_with(options, request)
      check_limits_supported
      function = @library.function(:shojiku_render_with, RENDER_WITH, INT)
      invoke do |out|
        function.call(options, options.bytesize, request, request.bytesize, out)
      end
    end

    # The capability is what tells an older library: the ABI revision is the
    # same with the function and without it. A yes is remembered, because an open
    # library cannot change it; threads that ask at the same time all get it.
    def check_limits_supported
      @limits_supported ||= JSON.parse(engine_info.json)["capabilities"].include?("capi.limits")
      return if @limits_supported

      raise AbiMismatch,
            "#{@library.path} does not advertise `capi.limits`, so it cannot take `limits`. " \
            "Use an engine library of the same version as this package, or a newer one."
    end

    # The one place a lifecycle call crosses.
    def call(name, *)
      @calls.fetch(name).call(*)
    end

    def declare_accessors(library)
      @buffers = BUFFERS.to_h { |name| [name, library.function(name, BUFFER, INT)] }
      @success = library.function(:shojiku_result_success, [VOIDP, VOIDP], INT)
      @free = library.function(:shojiku_result_free, [VOIDP], VOID)
    end

    # Runs one operation and copies its result out.
    #
    # The `ensure` is the ownership contract: exactly one handle crosses and
    # exactly one free pairs with it, whatever happens in between.
    def invoke
      out = zeroed(Fiddle::SIZEOF_VOIDP)
      status = yield(out)
      handle = out.ptr
      begin
        snapshot(status, handle)
      ensure
        @free.call(handle)
      end
    end

    def snapshot(status, handle)
      Snapshot.new(
        status: status,
        success: succeeded?(handle),
        pdf: buffer(handle, :shojiku_result_pdf),
        json: text(handle, :shojiku_result_json),
        diagnostics: text(handle, :shojiku_result_diagnostics_json),
        error: text(handle, :shojiku_result_error_json)
      )
    end

    def succeeded?(handle)
      slot = zeroed(Fiddle::SIZEOF_INT)
      @success.call(handle, slot)
      slot[0, Fiddle::SIZEOF_INT].unpack1(INT32) == 1
    end

    # Copies what an accessor lent. `to_str` copies, which is the whole point:
    # the pointer it copies from stops being valid the moment the handle is
    # freed, a few lines later.
    def buffer(handle, name)
      pointer = zeroed(Fiddle::SIZEOF_VOIDP)
      length = zeroed(Fiddle::SIZEOF_SIZE_T)
      @buffers.fetch(name).call(handle, pointer, length)
      size = length[0, Fiddle::SIZEOF_SIZE_T].unpack1(SIZE)
      size.zero? ? (+"").b : pointer.ptr.to_str(size)
    end

    # The same, for a buffer the surface guarantees is UTF-8. The encoding is
    # forced rather than inherited: a platform default would differ on
    # Windows, which is a first-class target here.
    def text(handle, name)
      buffer(handle, name).force_encoding(Encoding::UTF_8)
    end

    # Out-parameters start at zero, so a slot the library never wrote reads
    # as "absent" rather than as whatever was in that memory.
    def zeroed(size)
      slot = Fiddle::Pointer.malloc(size, Fiddle::RUBY_FREE)
      slot[0, size] = "\x00" * size
      slot
    end
  end
end
