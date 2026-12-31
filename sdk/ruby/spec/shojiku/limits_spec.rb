# frozen_string_literal: true

# The `limits` setting, driven from the client: how large a document the
# engine takes. The engine checks the keys and the values, so what is asserted
# here is what reaches it, and what an application sees when it says no.
RSpec.describe "limits", :aggregate_failures do
  # One item to a page: an item is 25 pt high and the flow is 30.
  def pages(count)
    item = "      - { type: text, text: x, box: { h: 25 } }\n"
    "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n    " \
      "box: { x: 0, y: 0, w: 400, h: 30 }\n    items:\n#{item * count}"
  end

  def render(count = 2, params: {}, **)
    client(**).generate_source(template: pages(count), params: params)
  end

  def refusal(**)
    render(**)
    nil
  rescue Shojiku::UsageError => e
    e.message
  end

  def invalid_limit(message)
    error = JSON.generate(kind: "invalid_limit", message: message, step: "request")
    "the engine refused the call (status 3): #{error}"
  end

  describe "a document and its limit" do
    it "refuses a document over a lowered limit, and names the limit" do
      result = render(limits: { max_pages: 1 })

      expect(result).to be_failure
      expect(result.failure.kind).to eq("document")
      overflow = result.diagnostics.find { |d| d.code == "page_overflow" }
      expect(overflow.args).to include("max" => 1, "setting" => "maxPages")
    end

    it "takes a document over the default once the limit is raised" do
      expect(render(501).diagnostics.map(&:code)).to include("page_overflow")
      expect(render(501, limits: { max_pages: 501 }).artifact!.page_count).to eq(501)
    end

    it "names the limit at the end of the message for a source that is not read" do
      result = render(limits: { max_template_bytes: 100 })

      expect(result.failure.kind).to eq("parse")
      expect(result.failure.message).to eq(
        "template is over a limit: the input is #{pages(2).bytesize} bytes, " \
        "over the 100-byte input cap (`maxTemplateBytes`)"
      )
    end

    it "limits a template of the template root too" do
      result = client(limits: { max_template_bytes: 100 }).generate("receipt")

      expect(result.failure.message).to end_with("(`maxTemplateBytes`)")
    end

    it "limits the request that carries the sources" do
      message = refusal(limits: { max_request_bytes: 100 })

      expect(message).to start_with("the engine refused the call (status 4): ")
      expect(message).to end_with("100-byte cap (`maxRequestBytes`)\",\"step\":\"call\"}")
    end

    it "takes a request over the default once the limit is raised" do
      params = "{}#{" " * (4 * 1024 * 1024)}"

      expect(refusal(params: params)).to include("(`maxRequestBytes`)")
      expect(render(params: params, limits: { max_request_bytes: 8_388_608 })).to be_success
    end
  end

  describe "limits that set nothing" do
    it "renders the same bytes as a client without the setting" do
      plain = render.artifact!.bytes

      expect(render(limits: {}).artifact!.bytes).to eq(plain)
      expect(render(limits: nil).artifact!.bytes).to eq(plain)
      expect(render(limits: { max_pages: 2 }).artifact!.bytes).to eq(plain)
    end
  end

  describe "a mistake in the limits" do
    {
      { max_pagez: 1 } => "unknown limit `maxPagez`",
      { max_2d_x: 1 } => "unknown limit `max2dX`",
      { max_pages: 0 } => "the limit `maxPages` is 0; it must be from 1 to 4294967294",
      { max_pages: -1 } => "the limit `maxPages` must be a whole number",
      { max_pages: 1.5 } => "the limit `maxPages` must be a whole number",
      { max_pages: 1000.0 } => "the limit `maxPages` must be a whole number",
      { max_pages: "10" } => "the limit `maxPages` must be a whole number",
      { max_pages: true } => "the limit `maxPages` must be a whole number",
      { max_pages: nil } => "the limit `maxPages` must be a whole number",
      { max_pages: 1, maxPages: 2 } => "the limit `maxPages` is given twice",
      { max_pages: 1, "max_pages" => 2 } => "the limit `maxPages` is given twice",
      { max_pages: 0, max: 1 } =>
        "the limit `maxPages` is 0; it must be from 1 to 4294967294; unknown limit `max`"
    }.each do |limits, message|
      it "raises the engine's own words for #{limits}" do
        expect(refusal(limits: limits)).to eq(invalid_limit(message))
      end
    end

    it "is found by the first render, and stops nothing else" do
      wrong = client(limits: { max_pages: 0 })

      expect(wrong.engine_info).to include("limits")
      expect(wrong.sign(rendered, signer)).to be_success
      expect { wrong.generate("receipt") }.to raise_error(Shojiku::UsageError, /maxPages/)
    end

    it "is found when the client is built, if they are not a Hash of what JSON can hold" do
      expect { client(limits: [[:max_pages, 1]]) }
        .to raise_error(Shojiku::UsageError, "`limits` must be a Hash; got Array")
      expect { client(limits: { max_pages: Float::NAN }) }
        .to raise_error(Shojiku::UsageError, /\A`limits` could not be serialized as UTF-8 JSON: /)
      expect { client(limits: { "max\xFF" => 1 }) }
        .to raise_error(Shojiku::UsageError, /\A`limits` could not be serialized as UTF-8 JSON: /)
    end
  end

  describe "whose limits a client has" do
    it "takes the engine's own spelling of a key as well" do
      expect(render(limits: { "maxPages" => 1 })).to be_failure
    end

    it "keeps the limits it was built with" do
      limits = { max_pages: 1 }
      built = client(limits: limits)
      limits[:max_pages] = 2

      expect(built.generate_source(template: pages(2))).to be_failure
    end

    it "takes the configured limits, unless it has its own" do
      Shojiku.configure { |config| config.limits = { max_pages: 1 } }

      expect(render).to be_failure
      expect(render(limits: { max_pages: 2 })).to be_success
      # The whole set is replaced, so neither of these has `max_pages`.
      expect(render(limits: { max_list_entries: 5 })).to be_success
      expect(render(limits: {})).to be_success
    end

    it "hands them to the client derived for another locale" do
      derived = client(limits: { max_pages: 1 }).with_lang("ja-JP")

      expect(derived.generate_source(template: pages(2))).to be_failure
    end

    it "shares them with no other client, also while both render" do
      clients = (1..4).map { |most| client(limits: { max_pages: most }) }
      threads = clients.map do |each|
        Thread.new { Array.new(5) { each.generate_source(template: pages(3)).success? } }
      end

      expect(threads.map { |thread| thread.value.uniq }).to eq([[false], [false], [true], [true]])
    end
  end

  describe "asking the engine whether it takes limits" do
    it "happens once for a client that renders several times" do
      asked = questions
      several = client(limits: { max_pages: 2 })

      3.times { expect(several.generate_source(template: pages(2))).to be_success }
      expect(asked).to eq([:shojiku_engine_info])
    end

    it "happens again after a refusal" do
      asked = questions
      older_library do |path|
        refused = client(library: path, limits: { max_pages: 2 })

        2.times do
          expect { refused.generate_source(template: pages(2)) }
            .to raise_error(Shojiku::AbiMismatch)
        end
      end
      expect(asked).to eq(%i[shojiku_engine_info shojiku_engine_info])
    end

    # Filled with one entry each time a client made after this asks what its
    # engine can do.
    def questions
      asked = []
      allow(Shojiku::Library).to receive(:new).and_wrap_original do |open, **settings|
        open.call(**settings).tap { |library| record_questions(library, asked) }
      end
      asked
    end

    def record_questions(library, asked)
      allow(library).to receive(:function).and_wrap_original do |bind, name, *types|
        function = bind.call(name, *types)
        next function unless name == :shojiku_engine_info

        ->(out) { function.call(out).tap { asked << name } }
      end
    end
  end

  # The real library with the capability and the function under other names of
  # the same length: neither is found in it, as in an older one.
  def older_library
    in_temp_dir do |dir|
      path = File.join(dir, File.basename(engine_library))
      bytes = File.binread(engine_library)
      { "capi.limits" => "capi.limitz",
        "shojiku_render_with\0" => "shojiku_render_wixh\0" }.each do |name, other|
        bytes.gsub!(name.b, other.b) || raise("the library has no #{name.inspect}")
      end
      File.binwrite(path, bytes)
      yield path
    end
  end

  describe "an engine library from before the limits" do
    it "renders as before for a client that sets none" do
      older_library do |path|
        expect(render(library: path).artifact!.bytes).to eq(render.artifact!.bytes)
        expect(render(library: path, limits: {})).to be_success
      end
    end

    it "is refused with what to do about it for a client that sets one" do
      older_library do |path|
        expect { render(library: path, limits: { max_pages: 2 }) }.to raise_error(
          Shojiku::AbiMismatch,
          "#{path} does not advertise `capi.limits`, so it cannot take `limits`. " \
          "Use an engine library of the same version as this package, or a newer one."
        )
      end
    end
  end
end
