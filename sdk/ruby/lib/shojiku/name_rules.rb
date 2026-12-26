# frozen_string_literal: true

module Shojiku
  # Which names are one plain file-system segment on EVERY platform.
  #
  # A calculation and nothing else: a name goes in, and the explanation of why
  # it is refused — or nil — comes out. What a refusal MEANS belongs to the
  # caller, and so does the check for a blank name.
  #
  # **The rules are the union across platforms, not the host's.**
  # Windows is a first-class target (it is what the .NET SDK's market runs
  # on), so a backslash is a separator, `C:name` is drive-relative,
  # `\\host\share` is a UNC path and `CON`/`NUL` are reserved devices —
  # every one of them refused on EVERY platform. A name that is valid on one
  # machine is valid on all of them, which is the only way the same
  # application deploys to both.
  module NameRules
    # Reserved DOS device names. Windows resolves these no matter what
    # directory you are in and no matter what extension you append.
    DEVICES = (%w[CON PRN AUX NUL] +
               (1..9).flat_map { |n| ["COM#{n}", "LPT#{n}"] }).freeze

    # A name is ONE segment. Refusing both separators outright subsumes
    # traversal, absolute paths and nested lookups in a single rule — the
    # simplest thing six other SDKs can mirror without drifting.
    SEPARATORS = %r{[/\\]}
    DRIVE_RELATIVE = /\A[A-Za-z]:/
    CONTROL = /[\x00-\x1f\x7f]/

    # Each rule, and what a caller is told when it fires. The keys are the
    # predicate names below, so adding a rule is one entry plus one method.
    RULES = {
      "separator" => "a name is one segment, so `/` and `\\` are never part of it " \
                     "(which is also what makes `..` traversal impossible)",
      "control" => "it contains a control character",
      "drive_relative" => "it is drive-relative, which Windows resolves against " \
                          "that drive's current directory",
      "device" => "it is a reserved device name on Windows"
    }.freeze

    class << self
      # Why `name` is refused, or nil when no rule refuses it.
      def refusal(name)
        rule = RULES.keys.find { |candidate| send(:"#{candidate}?", name) }
        rule && RULES.fetch(rule)
      end

      private

      def separator?(name)
        SEPARATORS.match?(name)
      end

      def control?(name)
        CONTROL.match?(name)
      end

      def drive_relative?(name)
        DRIVE_RELATIVE.match?(name)
      end

      # Trailing dots and spaces are STRIPPED by Windows before it resolves a
      # name, so `CON.` and `"CON "` are the CON device just as `CON` is.
      # Without that strip they slip past this rule and are refused later, by
      # the file system — still refused, but with a message about a missing
      # file rather than about a reserved name.
      def device?(name)
        stem = name.split(".").first.to_s.sub(/[.\s]+\z/, "")
        DEVICES.include?(stem.upcase)
      end
    end
  end
end
