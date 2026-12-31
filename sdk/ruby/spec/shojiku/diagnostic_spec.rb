# frozen_string_literal: true

RSpec.describe Shojiku::Diagnostic do
  it "renders a diagnostic with its path for a log line" do
    diagnostic = client.generate("warns", {}).warnings.first

    expect(diagnostic.to_s).to start_with("sections.body.items[0]: ")
    expect(diagnostic.category).not_to be_nil
    expect(diagnostic.origin).to include(".rs:")
  end

  it "ends with the setting of the limit it is about" do
    item = { "path" => "a.b", "message" => "m", "args" => { "max" => 500 } }
    named = item.merge("args" => { "max" => 500, "setting" => "maxPages" })

    expect(described_class.new(item).to_s).to eq("a.b: m")
    expect(described_class.new(named).to_s).to eq("a.b: m (`maxPages`)")
  end

  it "does not print a setting that is not a string" do
    [nil, 5].each do |setting|
      item = { "message" => "m", "args" => { "setting" => setting } }

      expect(described_class.new(item).to_s).to eq("m")
    end
  end

  it "yields nothing for an absent diagnostics payload" do
    expect(described_class.parse(nil)).to eq([])
    expect(described_class.parse("")).to eq([])
  end
end
