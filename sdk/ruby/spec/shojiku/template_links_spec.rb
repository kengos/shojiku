# frozen_string_literal: true

# A templates.yml that is a link, and a root that is one, driven from the
# client: the file is used when it is inside the root after every link is
# followed, and refused before the engine is asked for anything when it is not.
RSpec.describe "templates behind links", :aggregate_failures do
  let(:template) { source_template(text_item("customer.name")) }
  let(:dir) { Dir.mktmpdir("shojiku-ruby") }
  let(:root) { File.join(dir, "root") }
  let(:events) { [] }

  before { FileUtils.mkdir_p(File.join(root, "receipt")) }
  after { FileUtils.remove_entry(dir) }

  def write(path, content = template)
    file = File.join(dir, path)
    FileUtils.mkdir_p(File.dirname(file))
    File.write(file, content)
    file
  end

  def link(target, path)
    File.symlink(target, File.join(dir, path))
  end

  def definitions(key)
    '{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",' \
      "\"properties\":{\"#{key}\":{\"type\":\"string\"}}}}}"
  end

  # Points `link` at `target` as soon as it has been followed once.
  def switch_when_followed(link, target)
    allow(File).to receive(:realpath).and_call_original
    allow(File).to receive(:realpath).with(link).and_wrap_original do |original, path|
      original.call(path).tap do
        File.unlink(link)
        File.symlink(target, link)
      end
    end
  end

  def generate(root = self.root)
    logger = Object.new
    log = events
    logger.define_singleton_method(:debug) { |line| log << line }
    client(templates: root, logger: logger)
      .generate("receipt", customer: { name: "Yamada Shoji K.K." })
  end

  def expect_refused(result, kind, message)
    expect(result).to be_failure
    expect(result.diagnostics).to be_empty
    expect(result.failure).to have_attributes(step: :generate, kind: kind, message: message)
    expect(events.grep(/shojiku generate/)).to be_empty
  end

  def expect_escape(result)
    expect_refused(result, "template_escapes_root",
                   "the template resolves outside the template root")
    expect(result.failure.cause).to be_nil
  end

  def expect_unreadable(result)
    expect_refused(result, "template_unreadable", "the template could not be read")
    expect(result.failure.cause).to have_attributes(step: :generate, kind: "io", cause: nil)
  end

  describe "a templates.yml that leads out of the root" do
    it "refuses an absolute link" do
      link(write("outside/templates.yml"), "root/receipt/templates.yml")

      expect_escape(generate)
    end

    it "refuses a relative link" do
      write("outside/templates.yml")
      link("../../outside/templates.yml", "root/receipt/templates.yml")

      expect_escape(generate)
    end

    it "refuses a link that leaves through another link" do
      write("outside/templates.yml")
      link("../outside", "root/hop")
      link("../hop/templates.yml", "root/receipt/templates.yml")

      expect_escape(generate)
    end

    it "refuses a link into a sibling sharing the root's prefix" do
      link(write("root-evil/templates.yml"), "root/receipt/templates.yml")

      expect_escape(generate)
    end

    it "is reported before a definitions.yml that leads out too" do
      link(write("outside/templates.yml"), "root/receipt/templates.yml")
      link(write("outside/definitions.yml", "{}"), "root/receipt/definitions.yml")

      expect_escape(generate)
    end
  end

  { "a dangling link" => "nowhere.yml",
    "a dangling link out of the root" => "../../outside/nowhere.yml",
    "a link that never ends" => "templates.yml",
    "a link to a directory in the root" => "../receipt" }.each do |description, target|
    it "calls #{description} unreadable" do
      link(target, "root/receipt/templates.yml")

      expect_unreadable(generate)
    end
  end

  it "follows a templates.yml to a file elsewhere in the root" do
    write("root/_shared/templates.yml")
    link("../_shared/templates.yml", "root/receipt/templates.yml")

    expect(generate).to be_success
    expect(events.grep(/shojiku generate/).length).to eq(1)
  end

  # The path that was checked is the one that is opened, so a link that leads
  # elsewhere by then makes no difference.
  %w[templates.yml definitions.yml].each do |name|
    it "opens the #{name} it followed, not the link" do
      write("root/_shared/templates.yml")
      write("root/_shared/definitions.yml", definitions("name"))
      write("outside/#{name}", "not what was checked")
      link("../_shared/templates.yml", "root/receipt/templates.yml")
      link("../_shared/definitions.yml", "root/receipt/definitions.yml")
      switch_when_followed(File.join(root, "receipt", name), "../../outside/#{name}")

      expect(generate).to be_success
    end
  end

  describe "a root that is a link" do
    # One release beside another, and the root is the link to the current one.
    # Only the old one declares the key the template binds, so a render that
    # used any other definitions with it does not succeed.
    before do
      { "old" => "name", "new" => "rank" }.each do |release, key|
        write("#{release}/_shared/templates.yml")
        write("#{release}/_shared/definitions.yml", definitions(key))
        FileUtils.mkdir_p(File.join(dir, release, "receipt"))
        link("../_shared/templates.yml", "#{release}/receipt/templates.yml")
        link("../_shared/definitions.yml", "#{release}/receipt/definitions.yml")
      end
      link("old", "current")
    end

    it "follows links inside it" do
      expect(generate(File.join(dir, "current"))).to be_success
    end

    it "keeps to one release when the link is switched on the way" do
      current = File.join(dir, "current")
      switch_when_followed(current, "new")

      expect(generate(current)).to be_success
    end
  end
end
