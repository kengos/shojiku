# frozen_string_literal: true

module Shojiku
  # Resolving a template NAME to the sources behind it.
  #
  # A name is an identifier, never a path. A bundle format will take this
  # lookup over later, so nothing outside this class may assume a directory is
  # how names resolve — callers ask for `"receipt_ja"` and get sources back.
  #
  # What a name may look like is {NameRules}, the same on every platform.
  # Which file holds the definitions, and whether it may be missing, is
  # {DefinitionsFile}.
  class TemplateRoot
    TEMPLATE_FILE = "templates.yml"

    # How much of a system error a refused name's cause keeps. The error quotes
    # the path, and with it a name of any length.
    REASON_LIMIT = 256

    # What is said of a file that is not inside the root: the `kind` and the
    # message, by which file it is.
    TEMPLATE_ESCAPES = ["template_escapes_root",
                        "the template resolves outside the template root"].freeze
    DEFINITIONS_ESCAPES = ["definitions_escapes_root",
                           "the definitions file resolves outside the template root"].freeze
    private_constant :REASON_LIMIT, :TEMPLATE_ESCAPES, :DEFINITIONS_ESCAPES

    attr_reader :path

    def initialize(path, definitions_file: DefinitionsFile.new(nil))
      @path = path
      @definitions_file = definitions_file
    end

    # Resolves `name`, or raises {Rejected} naming why it will not.
    #
    # Rejection is an exception INSIDE this class and a failed Result outside
    # it (see {Client#generate}) — a hostile template name is a fact about the
    # request, not a bug in the calling program.
    #
    # The root is followed once, and everything after is about the directory it
    # led to: a root that is a link can be switched to another directory while a
    # template is being read, and a second look would call the first one outside.
    def resolve(name)
      identifier!(name)
      readable!(name)
      reject!(name)
      root, dir = located!(name)
      Sources.new(
        template: read! { inside!(root, File.join(dir, TEMPLATE_FILE), TEMPLATE_ESCAPES) },
        definitions: definitions(root, dir),
        assets_dir: utf8_path(dir)
      )
    end

    # A refused name or an unreadable file, with the machine-readable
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

    # Text in a broken encoding, or in one such as UTF-16 where ASCII is not
    # ASCII, raises from the rules below and from `File.join`. Such a name is
    # answered like one that is not there, and is not looked for.
    def readable!(name)
      return if name.encoding.ascii_compatible? && name.valid_encoding?

      not_found!("the name is not valid text in an ASCII-compatible encoding")
    end

    def reject!(name)
      raise Rejected.new("template_name", "a template name must not be empty") if name.strip.empty?

      refusal = NameRules.refusal(name)
      return unless refusal

      raise Rejected.new("template_name",
                         "`#{Echo.bounded(name)}` is not a template name: #{refusal}")
    end

    # The real root, and the real directory of the template in it.
    #
    # An encoding can be fine by itself and still not go into one path with the
    # root's, which `File.join` says with `Encoding::CompatibilityError`.
    def located!(name)
      root = File.realpath(@path)
      [root, inside!(root, File.join(root, name), TEMPLATE_ESCAPES)]
    rescue SystemCallError, Encoding::CompatibilityError => e
      not_found!(e.message[0, REASON_LIMIT])
    end

    def not_found!(reason)
      raise Rejected.new("template_not_found", "no template by that name", cause_message: reason)
    end

    # The check a name-shape rule cannot make: after following whatever the
    # filesystem has there, is the answer still inside the root? A symlink is
    # what this exists for — it passes every name rule and still points out.
    #
    # The real path when it is inside, and the caller's refusal when it is not.
    # Every file is opened through the path this answers, so what was checked is
    # what is read. A path that cannot be followed at all raises its `Errno`,
    # which each caller names.
    def inside!(root, path, refusal)
      real = File.realpath(path)
      return real if real == root || real.start_with?("#{root}#{File::SEPARATOR}")

      raise Rejected.new(*refusal)
    end

    # A path takes the encoding of the name it was made from, and the request to
    # the engine is JSON, which can only say it in UTF-8. The directory was found
    # by its bytes, so those are what is passed on wherever they are UTF-8.
    def utf8_path(path)
      utf8 = path.dup.force_encoding(Encoding::UTF_8)
      utf8.valid_encoding? ? utf8 : path.encode(Encoding::UTF_8)
    rescue EncodingError
      not_found!("the path of the template cannot be written in UTF-8")
    end

    def definitions(root, dir)
      @definitions_file.required? ? required!(root, dir) : optional!(root, dir)
    end

    # A definitions file the application named.
    def required!(root, dir)
      real = definitions_path!(root, dir)
      regular!(real)
      utf8!(File.binread(real))
    rescue SystemCallError, Encoding::CompatibilityError => e
      unreadable_definitions!(e.message)
    end

    # The definitions.yml of a root nobody named a file for. What is not there,
    # or leads to nothing, is a template without definitions.
    def optional!(root, dir)
      real = definitions_path!(root, dir)
      File.file?(real) ? read! { real } : nil
    rescue SystemCallError
      nil
    end

    def definitions_path!(root, dir)
      inside!(root, File.join(dir, @definitions_file.name), DEFINITIONS_ESCAPES)
    end

    # Asked before opening: opening a FIFO blocks until something writes to it.
    def regular!(path)
      unreadable_definitions!("the file is not a regular file") unless File.file?(path)
    end

    # The bytes as they are, never transcoded or guessed at: a file in another
    # encoding is refused rather than read as damaged text.
    def utf8!(bytes)
      text = bytes.force_encoding(Encoding::UTF_8)
      text.valid_encoding? ? text : unreadable_definitions!("the file is not valid UTF-8")
    end

    def unreadable_definitions!(reason)
      raise Rejected.new("definitions_unreadable",
                         "the definitions file `#{Echo.bounded(@definitions_file.name)}` " \
                         "could not be read",
                         cause_message: reason)
    end

    # The block answers the path to open. A path that cannot be followed raises
    # in there, and is as unreadable as a file that will not open.
    def read!
      File.read(yield, encoding: Encoding::UTF_8)
    rescue SystemCallError => e
      raise Rejected.new("template_unreadable", "the template could not be read",
                         cause_message: e.message)
    end
  end
end
