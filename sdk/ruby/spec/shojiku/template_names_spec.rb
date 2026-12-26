# frozen_string_literal: true

# Template names no file can be found by, driven from the client: a name arrives
# with a request, so each of these is a failed result and none of them raises.
RSpec.describe "template names", :aggregate_failures do
  let(:dir) { Dir.mktmpdir("shojiku-ruby") }
  let(:root) { File.join(dir, "root") }

  before { template_at(root, "receipt") }
  after { FileUtils.remove_entry(dir) }

  # Joined as bytes, so that any name can be put under any root.
  def template_at(root, name, items = text_item("customer.name"))
    directory = "#{root.b}/#{name.b}"
    FileUtils.mkdir_p(directory)
    File.write("#{directory}/templates.yml", source_template(items))
  end

  def generate(name, root: self.root, **)
    client(templates: root, **).generate(name, customer: { name: "Yamada Shoji K.K." })
  end

  def expect_not_found(result, reason)
    expect(result).to be_failure
    expect(result.diagnostics).to be_empty
    expect(result.failure).to have_attributes(
      step: :generate, kind: "template_not_found", message: "no template by that name"
    )
    expect(result.failure.cause).to have_attributes(
      step: :generate, kind: "io", message: reason, cause: nil
    )
  end

  it "refuses a name longer than a file name can be" do
    expect_not_found(generate("x" * 300), /\AFile name too long/)
  end

  it "bounds the reason, which quotes the name" do
    expect(generate("x" * 5000).failure.cause.message.length).to eq(256)
  end

  it "keeps a short reason whole" do
    expect_not_found(generate("nowhere"), %r{\ANo such file or directory.*/root/nowhere\z})
  end

  it "refuses a link that never ends" do
    File.symlink("loop", File.join(root, "loop"))

    expect_not_found(generate("loop"), /\AToo many levels of symbolic links/)
  end

  describe "the encoding of the name" do
    let(:incompatible) { /\Aincompatible character encodings/ }
    let(:japanese) { "領収書" }

    {
      "a name of broken UTF-8" => "receipt\xFF",
      "a broken name that ends in a space" => "\xFF ",
      "a broken name with a separator in it" => "\xFF/receipt",
      "a name of broken Shift_JIS" => "receipt\x81".dup.force_encoding("Shift_JIS"),
      "a name in UTF-16" => "receipt".encode("UTF-16LE"),
      "an empty name in UTF-16" => "".encode("UTF-16LE")
    }.each do |description, name|
      it "refuses #{description}" do
        expect_not_found(generate(name),
                         "the name is not valid text in an ASCII-compatible encoding")
      end
    end

    it "finds a name in Shift_JIS that is all ASCII" do
      expect(generate("receipt".encode("Shift_JIS"))).to be_success
    end

    %w[BINARY Windows-1252].each do |encoding|
      it "finds a name said to be #{encoding} by its bytes" do
        template_at(root, japanese)

        expect(generate(japanese.dup.force_encoding(encoding))).to be_success
      end
    end

    it "finds a name in Shift_JIS whose directory is named in Shift_JIS too" do
      template_at(root, japanese.encode("Shift_JIS"))

      expect(generate(japanese.encode("Shift_JIS"))).to be_success
    end

    it "refuses a directory whose name cannot be written in UTF-8" do
      template_at(root, "receipt\xFF")

      expect_not_found(generate("receipt\xFF".b),
                       "the path of the template cannot be written in UTF-8")
    end

    it "finds the images of a template with a binary name" do
      template_at(root, japanese, <<~YAML)
        - id: logo
          type: image
          box: { x: 0, y: 0, w: 30, h: 30 }
          src: assets/logo.svg
      YAML
      FileUtils.cp_r(File.join(EngineFixtures::SOURCE_ASSETS, "assets"), File.join(root, japanese))

      expect(generate(japanese.b)).to be_success
    end

    {
      "binary" => "領収書".b, "Shift_JIS" => "領収書".encode("Shift_JIS")
    }.each do |encoding, name|
      it "refuses a #{encoding} name that cannot follow a root in UTF-8" do
        root = File.join(dir, "帳票")
        template_at(root, japanese)

        expect_not_found(generate(name, root: root), incompatible)
      end
    end

    # The template is found; it is the definitions file no path can be made to.
    it "calls a definitions file that cannot follow the name unreadable" do
      template_at(root, japanese)
      failure = generate(japanese.b, definitions_file: "定義.json").failure

      expect(failure).to have_attributes(
        step: :generate, kind: "definitions_unreadable",
        message: "the definitions file `定義.json` could not be read"
      )
      expect(failure.cause).to have_attributes(
        step: :generate, kind: "io", message: incompatible, cause: nil
      )
    end
  end
end
