# frozen_string_literal: true

module Shojiku
  # Which file of a template holds its definitions, and whether every template
  # must have one.
  #
  # A calculation over the configured value: nothing here touches the file
  # system ({TemplateRoot} reads the file). A name nobody set is
  # `definitions.yml`, which a template may leave out. A name somebody set is
  # required, `definitions.yml` included: a misspelled name that read as "no
  # definitions" would silently switch off the checks they exist for.
  #
  # An unusable name raises {UsageError}, unlike an unusable template name. A
  # template name arrives with a request; this one is the application's own
  # setting, and is best reported where the client is built.
  class DefinitionsFile
    DEFAULT_NAME = "definitions.yml"

    # What counts as blank: ASCII whitespace and the ideographic space. A list
    # of its own because each language's `strip` removes a different set, and
    # a name has to be usable, or not, in all seven SDKs alike.
    BLANKS = [" ", "\t", "\n", "\v", "\f", "\r", "\u3000"].freeze

    attr_reader :name

    # `configured` is the setting as it was given, nil when nobody gave one.
    def initialize(configured)
      check!(configured) unless configured.nil?
      @name = (configured || DEFAULT_NAME).dup.freeze
      @required = !configured.nil?
    end

    def required?
      @required
    end

    private

    def check!(name)
      unless name.is_a?(String)
        raise UsageError, "a definitions file name must be a String; got #{name.class}"
      end
      raise UsageError, "a definitions file name must not be empty" if only?(name, BLANKS)

      refusal = NameRules.refusal(name) || nothing_left(name)
      return unless refusal

      raise UsageError, "`#{Echo.bounded(name)}` is not a definitions file name: #{refusal}"
    end

    # `.` and `..` name directories, and Windows drops trailing dots and
    # spaces, so a name made of nothing else names no file.
    def nothing_left(name)
      return unless only?(name, [".", *BLANKS])

      "nothing is left of it once trailing dots and spaces are removed"
    end

    def only?(name, characters)
      name.each_char.all? { |character| characters.include?(character) }
    end
  end
end
