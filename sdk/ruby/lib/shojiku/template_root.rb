# frozen_string_literal: true

module Shojiku
  # Resolving a template NAME to the sources behind it.
  #
  # A name is an identifier, never a path. A bundle format will take this
  # lookup over later, so nothing outside this class may assume a directory is
  # how names resolve — callers ask for `"receipt_ja"` and get sources back.
  #
  # What a name may look like is {NameRules}, the same on every platform.
  class TemplateRoot
    TEMPLATE_FILE = "templates.yml"
    DEFINITIONS_FILE = "definitions.yml"

    attr_reader :path

    def initialize(path)
      @path = path
    end

    # Resolves `name`, or raises {Rejected} naming why it will not.
    #
    # Rejection is an exception INSIDE this class and a failed Result outside
    # it (see {Client#generate}) — a hostile template name is a fact about the
    # request, not a bug in the calling program.
    def resolve(name)
      identifier!(name)
      reject!(name)
      dir = File.join(@path, name)
      real = contained!(dir)
      Sources.new(
        template: read!(File.join(real, TEMPLATE_FILE)),
        definitions: optional(File.join(real, DEFINITIONS_FILE)),
        assets_dir: real
      )
    end

    # A refused name or an unreadable template, with the machine-readable
    # `kind` the failure trace carries.
    class Rejected < StandardError
      attr_reader :kind, :cause_message

      def initialize(kind, message, cause_message: nil)
        @kind = kind
        @cause_message = cause_message
        super(message)
      end
    end

    private

    # A name is an IDENTIFIER, so anything that is not a string is a bug in
    # the calling program rather than a hostile request — and it has to be
    # caught here, because a Symbol otherwise passes every rule below (a
    # Regexp matches one happily) and dies inside `File.join` as a `TypeError`
    # from a stdlib method the caller never called.
    #
    # A BLANK string is the other case and stays a refused request: it can
    # arrive straight from a form field.
    def identifier!(name)
      return if name.is_a?(String)

      raise UsageError,
            "a template name must be a String; got #{name.class}. Sources you " \
            "already hold go to `generate_source`."
    end

    def reject!(name)
      raise Rejected.new("template_name", "a template name must not be empty") if blank?(name)

      refusal = NameRules.refusal(name)
      return unless refusal

      raise Rejected.new("template_name",
                         "`#{Echo.bounded(name)}` is not a template name: #{refusal}")
    end

    def blank?(name)
      name.strip.empty?
    end

    def contained!(dir)
      real = real_path_inside(dir)
      return real if real

      raise Rejected.new("template_escapes_root",
                         "the template resolves outside the template root")
    rescue Errno::ENOENT, Errno::ENOTDIR => e
      raise Rejected.new("template_not_found", "no template by that name", cause_message: e.message)
    end

    # The check a name-shape rule cannot make: after following whatever the
    # filesystem has there, is the answer still inside the root? A symlink is
    # what this exists for — it passes every name rule and still points out.
    #
    # The real path when it is inside, nil when it is not. A path that cannot
    # be followed at all raises its `Errno`, which each caller names.
    def real_path_inside(path)
      root = File.realpath(@path)
      real = File.realpath(path)
      real if real == root || real.start_with?("#{root}#{File::SEPARATOR}")
    end

    def read!(path)
      File.read(path, encoding: Encoding::UTF_8)
    rescue SystemCallError => e
      raise Rejected.new("template_unreadable", "the template could not be read",
                         cause_message: e.message)
    end

    def optional(path)
      File.file?(path) ? read!(path) : nil
    end
  end
end
