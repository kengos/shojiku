# frozen_string_literal: true

# Naming the definitions file of a template root, driven from the client: the
# file a template's definitions are read from, and what happens when it is not
# there. A name nobody set and a name somebody set differ in more than the
# name — the second makes the file REQUIRED — so both halves are here.
RSpec.describe "the definitions file", :aggregate_failures do
  # The template binds `customer.rank`. NARROW does not declare it, so a render
  # that USED these definitions is refused with exactly the diagnostics below,
  # while a render that used none, or WIDE, has nothing to say.
  let(:template) { source_template(text_item("customer.rank")) }
  let(:narrow) do
    '{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",' \
      '"properties":{"name":{"type":"string","title":"名前"}}}}}'
  end
  let(:wide) do
    '{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",' \
      '"properties":{"name":{"type":"string"},"rank":{"type":"string"}}}}}'
  end

  let(:dir) { Dir.mktmpdir("shojiku-ruby") }
  let(:root) { File.join(dir, "root") }

  before { write("root/receipt/templates.yml", template) }
  after { FileUtils.remove_entry(dir) }

  def write(path, content)
    file = File.join(dir, path)
    FileUtils.mkdir_p(File.dirname(file))
    File.binwrite(file, content)
    file
  end

  def link(target, path)
    file = File.join(dir, path)
    FileUtils.mkdir_p(File.dirname(file))
    File.symlink(target, file)
  end

  def generate(client)
    client.generate("receipt", customer: { name: "Yamada Shoji K.K.", rank: "gold" })
  end

  def generate_with(definitions_file)
    generate(client(templates: root, definitions_file: definitions_file))
  end

  def expect_narrow_used(result)
    expect(result).to be_failure
    expect(result.failure.kind).to eq("document")
    expect(result.diagnostics.map { |d| [d.code, d.path, d.severity] }).to eq(
      [["params_unknown_key", nil, "warning"],
       ["unknown_data_key", "sections.body.items[0]", "error"]]
    )
  end

  def expect_nothing_undeclared(result)
    expect(result).to be_success
    expect(result.diagnostics).to be_empty
  end

  def expect_unreadable(result, name, reason)
    expect(result).to be_failure
    expect(result.diagnostics).to be_empty
    expect(result.failure).to have_attributes(
      step: :generate, kind: "definitions_unreadable",
      message: "the definitions file `#{name}` could not be read"
    )
    expect(result.failure.cause).to have_attributes(
      step: :generate, kind: "io", message: reason, cause: nil
    )
  end

  def expect_escape(result)
    expect(result).to be_failure
    expect(result.diagnostics).to be_empty
    expect(result.failure).to have_attributes(
      step: :generate, kind: "definitions_escapes_root", cause: nil,
      message: "the definitions file resolves outside the template root"
    )
  end

  describe "when no name is set" do
    it "uses definitions.yml" do
      write("root/receipt/definitions.yml", narrow)

      expect_narrow_used(generate(client(templates: root)))
    end

    it "renders without definitions when there is no definitions.yml" do
      expect_nothing_undeclared(generate(client(templates: root)))
    end

    it "does not go looking for a file by another name" do
      write("root/receipt/definitions.json", narrow)

      expect_nothing_undeclared(generate(client(templates: root)))
    end

    it "treats nil as not set" do
      write("root/receipt/definitions.yml", narrow)

      expect_narrow_used(generate_with(nil))
    end
  end

  # What cannot be followed to a file is no definitions, and only what is
  # followed to a place outside the root is refused.
  describe "a definitions.yml nobody named that is not a plain file" do
    it "refuses a link out of the root" do
      link(write("outside/definitions.yml", narrow), "root/receipt/definitions.yml")

      expect_escape(generate(client(templates: root)))
    end

    it "refuses a link to a directory outside the root" do
      write("outside/x", "")
      link("../../outside", "root/receipt/definitions.yml")

      expect_escape(generate(client(templates: root)))
    end

    it "refuses a link into a sibling sharing the root's prefix" do
      link(write("root-evil/definitions.yml", narrow), "root/receipt/definitions.yml")

      expect_escape(generate(client(templates: root)))
    end

    it "follows a link to a file elsewhere in the root" do
      write("root/_shared/definitions.yml", narrow)
      link("../_shared/definitions.yml", "root/receipt/definitions.yml")

      expect_narrow_used(generate(client(templates: root)))
    end

    { "a dangling link" => "nowhere.yml",
      "a dangling link out of the root" => "../../outside/nowhere.yml",
      "a link that never ends" => "definitions.yml",
      "a link through a file" => "templates.yml/definitions.yml",
      "a link to a directory in the root" => "../receipt" }.each do |description, target|
      it "renders without definitions for #{description}" do
        link(target, "root/receipt/definitions.yml")

        expect_nothing_undeclared(generate(client(templates: root)))
      end
    end

    it "renders without definitions for a directory" do
      FileUtils.mkdir_p(File.join(root, "receipt/definitions.yml"))

      expect_nothing_undeclared(generate(client(templates: root)))
    end

    it "renders without definitions for a FIFO, without opening it" do
      File.mkfifo(File.join(root, "receipt/definitions.yml"))

      expect_nothing_undeclared(Timeout.timeout(10) { generate(client(templates: root)) })
    end
  end

  describe "when a name is set" do
    it "uses the file by that name" do
      write("root/receipt/definitions.json", narrow)

      expect_narrow_used(generate_with("definitions.json"))
    end

    it "renders a template that keeps to what the file declares" do
      write("root/receipt/definitions.json", wide)

      expect_nothing_undeclared(generate_with("definitions.json"))
    end

    it "ignores a definitions.yml beside it" do
      write("root/receipt/definitions.json", narrow)
      write("root/receipt/definitions.yml", wide)

      expect_narrow_used(generate_with("definitions.json"))
    end

    it "does not fall back to definitions.yml when the named file is missing" do
      write("root/receipt/definitions.yml", wide)

      expect_unreadable(generate_with("definitions.json"), "definitions.json",
                        /\ANo such file or directory/)
    end

    # Naming the default is how an application says "required".
    it "requires definitions.yml once it is named" do
      expect_unreadable(generate_with("definitions.yml"), "definitions.yml",
                        /\ANo such file or directory/)
    end

    it "reports the template first when neither file can be read" do
      FileUtils.rm(File.join(root, "receipt/templates.yml"))
      failure = generate_with("definitions.json").failure

      expect(failure).to have_attributes(
        step: :generate, kind: "template_unreadable", message: "the template could not be read"
      )
      expect(failure.cause.kind).to eq("io")
    end
  end

  # The gate runs as root, which ignores permission bits, so "unreadable" is
  # made out of a directory rather than out of a mode.
  describe "a named file that cannot be read" do
    it "refuses a directory" do
      FileUtils.mkdir_p(File.join(root, "receipt/definitions.json"))

      expect_unreadable(generate_with("definitions.json"), "definitions.json",
                        "the file is not a regular file")
    end

    # Opening a FIFO nobody writes to blocks, so it has to be refused unopened.
    it "refuses a FIFO without opening it" do
      File.mkfifo(File.join(root, "receipt/definitions.json"))

      result = Timeout.timeout(10) { generate_with("definitions.json") }

      expect_unreadable(result, "definitions.json", "the file is not a regular file")
    end

    it "bounds the name it echoes back" do
      expect_unreadable(generate_with("x" * 100), "x" * 80, /\ANo such file or directory/)
    end

    it "refuses a dangling link" do
      link("nowhere.json", "root/receipt/definitions.json")

      expect_unreadable(generate_with("definitions.json"), "definitions.json",
                        /\ANo such file or directory/)
    end

    # There is nothing outside the root to have resolved to.
    it "calls a dangling link out of the root unreadable" do
      link("../../outside/nowhere.json", "root/receipt/definitions.json")

      expect_unreadable(generate_with("definitions.json"), "definitions.json",
                        /\ANo such file or directory/)
    end

    it "refuses a link that never ends" do
      link("definitions.json", "root/receipt/definitions.json")

      expect_unreadable(generate_with("definitions.json"), "definitions.json",
                        /\AToo many levels of symbolic links/)
    end

    it "refuses a file in Shift_JIS" do
      write("root/receipt/definitions.json", narrow.encode("Shift_JIS"))

      expect_unreadable(generate_with("definitions.json"), "definitions.json",
                        "the file is not valid UTF-8")
    end

    it "refuses a file in UTF-16 with a byte order mark" do
      write("root/receipt/definitions.json", "\uFEFF#{narrow}".encode("UTF-16LE"))

      expect_unreadable(generate_with("definitions.json"), "definitions.json",
                        "the file is not valid UTF-8")
    end
  end

  describe "a named file that is a link" do
    it "follows a relative link to a file elsewhere in the root" do
      write("root/_shared/definitions.json", narrow)
      link("../_shared/definitions.json", "root/receipt/definitions.json")

      expect_narrow_used(generate_with("definitions.json"))
    end

    it "follows an absolute link to a file elsewhere in the root" do
      link(write("root/_shared/definitions.json", narrow), "root/receipt/definitions.json")

      expect_narrow_used(generate_with("definitions.json"))
    end

    it "refuses a link out of the root" do
      link(write("outside/definitions.json", narrow), "root/receipt/definitions.json")

      expect_escape(generate_with("definitions.json"))
    end

    it "refuses a definitions.yml that is a link out of the root once it is named" do
      link(write("outside/definitions.yml", narrow), "root/receipt/definitions.yml")

      expect_escape(generate_with("definitions.yml"))
    end

    it "refuses a link into a sibling sharing the root's prefix" do
      link(write("root-evil/definitions.json", narrow), "root/receipt/definitions.json")

      expect_escape(generate_with("definitions.json"))
    end
  end

  # `Dir.chdir` with a block, so the working directory is back before the next
  # example runs.
  describe "the shape of the root" do
    before do
      link(write("root/_shared/definitions.json", narrow), "root/receipt/definitions.json")
    end

    it "accepts `.` as the root" do
      result = Dir.chdir(root) do
        generate(client(templates: ".", definitions_file: "definitions.json"))
      end

      expect_narrow_used(result)
    end

    it "accepts a relative root" do
      result = Dir.chdir(dir) do
        generate(client(templates: "root/", definitions_file: "definitions.json"))
      end

      expect_narrow_used(result)
    end
  end

  describe "where the name comes from" do
    before do
      write("root/receipt/narrow.json", narrow)
      write("root/receipt/wide.json", wide)
    end

    it "takes the configured name when the client is given none" do
      Shojiku.configure { |config| config.definitions_file = "narrow.json" }

      expect_narrow_used(generate(client(templates: root)))
    end

    it "prefers the client's own name to the configured one" do
      Shojiku.configure { |config| config.definitions_file = "narrow.json" }

      expect_nothing_undeclared(generate_with("wide.json"))
    end

    it "keeps the name it was given when the caller's string changes later" do
      name = +"narrow.json"
      built = client(templates: root, definitions_file: name)
      name.replace("wide.json")

      expect_narrow_used(generate(built))
    end

    it "uses the name on a strict client" do
      expect_narrow_used(
        generate(client(templates: root, definitions_file: "narrow.json", strict: true))
      )
    end

    it "uses the name with the root from SHOJIKU_TEMPLATE_ROOT" do
      with_env("SHOJIKU_TEMPLATE_ROOT" => root) do
        built = client(templates: nil, definitions_file: "narrow.json", env: true)

        expect_narrow_used(generate(built))
      end
    end

    def with_env(values)
      previous = values.keys.to_h { |key| [key, ENV.fetch(key, nil)] }
      values.each { |key, value| ENV[key] = value }
      yield
    ensure
      previous.each { |key, value| ENV[key] = value }
    end

    it "keeps the name on a client derived with with_lang" do
      derived = client(templates: root, definitions_file: "narrow.json").with_lang("ja-JP")

      expect_narrow_used(generate(derived))
    end
  end

  # The name is an application's setting rather than a request, so a bad one is
  # misuse, raised where the client is built: before the engine is opened, and
  # whether or not a template root is configured.
  describe "names it refuses" do
    separator = "a name is one segment, so `/` and `\\` are never part of it " \
                "(which is also what makes `..` traversal impossible)"
    control = "it contains a control character"
    drive = "it is drive-relative, which Windows resolves against that drive's current directory"
    device = "it is a reserved device name on Windows"
    nothing_left = "nothing is left of it once trailing dots and spaces are removed"

    def refused(name)
      Shojiku::Client.new(definitions_file: name, library: "/nonexistent", env: false)
    end

    {
      "a POSIX absolute path" => ["/etc/passwd", "/etc/passwd", separator],
      "a Windows absolute path" => ["C:\\Windows\\system32", "C:\\Windows\\system32", separator],
      "a drive-relative name" => ["C:receipt", "C:receipt", drive],
      "a UNC path" => ["\\\\host\\share", "\\\\host\\share", separator],
      "parent traversal" => ["../definitions.yml", "../definitions.yml", separator],
      "traversal in the middle" => ["receipt/../../etc", "receipt/../../etc", separator],
      "a nested POSIX path" => ["business/receipt", "business/receipt", separator],
      "a nested Windows path" => ["business\\receipt", "business\\receipt", separator],
      "an embedded NUL" => ["rec\u0000eipt", "receipt", control],
      "a newline" => ["receipt\nextra", "receiptextra", control],
      "a DEL character" => ["rec\u007feipt", "receipt", control],
      # Nothing is left of this one either; the control character is said first.
      "dots and a newline" => ["..\n", "..", control],
      "the CON device" => ["CON", "CON", device],
      "a lowercase device" => ["nul", "nul", device],
      "a device with an extension" => ["PRN.yml", "PRN.yml", device],
      "a numbered serial device" => ["COM1", "COM1", device],
      "a numbered printer device" => ["LPT9", "LPT9", device],
      "a device with a trailing dot" => ["CON.", "CON.", device],
      "a device with a trailing space" => ["CON ", "CON ", device],
      "the current directory" => [".", ".", nothing_left],
      "the parent directory" => ["..", "..", nothing_left],
      "nothing but dots" => ["...", "...", nothing_left],
      "nothing but dots and spaces" => [". . ", ". . ", nothing_left],
      "nothing but a dot and an ideographic space" => [".\u3000", ".\u3000", nothing_left],
      "a long name, bounded" => ["#{"x" * 200}/", "x" * 80, separator]
    }.each do |description, (name, echoed, reason)|
      it "refuses #{description}" do
        expect { refused(name) }.to raise_error(
          Shojiku::UsageError, "`#{echoed}` is not a definitions file name: #{reason}"
        )
      end
    end

    # One list of blanks for every SDK, rather than each language's own.
    {
      "an empty name" => "",
      "a name of spaces" => "   ",
      "a name of ASCII whitespace" => " \t\n\v\f\r",
      "a name of ideographic spaces" => "\u3000\u3000"
    }.each do |description, name|
      it "refuses #{description} as empty" do
        expect { refused(name) }
          .to raise_error(Shojiku::UsageError, "a definitions file name must not be empty")
      end
    end

    { Symbol => :"definitions.json", Integer => 7, FalseClass => false }.each do |type, value|
      it "refuses a value of class #{type}" do
        expect { refused(value) }.to raise_error(
          Shojiku::UsageError, "a definitions file name must be a String; got #{type}"
        )
      end
    end

    it "refuses a configured name when a client is built, not when it is set" do
      Shojiku.configure { |config| config.definitions_file = ".." }

      expect { refused(nil) }.to raise_error(
        Shojiku::UsageError,
        "`..` is not a definitions file name: " \
        "nothing is left of it once trailing dots and spaces are removed"
      )
    end
  end

  # What the rules above must not catch: dots and spaces are refused only when
  # nothing else is there.
  describe "names it accepts" do
    [
      ".definitions", "..definitions.json", "my definitions.json", "定義.json", "\u00a0"
    ].each do |name|
      it "reads `#{name}`" do
        write("root/receipt/#{name}", narrow)

        expect_narrow_used(generate_with(name))
      end
    end
  end
end
