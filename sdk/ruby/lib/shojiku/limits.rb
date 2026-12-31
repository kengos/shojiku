# frozen_string_literal: true

require "json"

module Shojiku
  # The `limits` setting, as the options document a render hands the engine.
  #
  # A calculation over the configured value. The keys and the ranges are the
  # engine's: it knows which limits it has, and its message for a wrong one is
  # what the application sees, at the first render. The only thing done to a
  # key here is its spelling, `max_pages` to `maxPages`.
  #
  # The document is written once, when the client is built, so a Hash changed
  # afterwards changes no client.
  class Limits
    # The options document, or nil when nothing is set.
    attr_reader :options

    def initialize(configured)
      return if configured.nil?
      raise UsageError, "`limits` must be a Hash; got #{configured.class}" unless
        configured.is_a?(Hash)

      @options = serialize(configured) unless configured.empty?
    end

    private

    # Written pair by pair rather than through a second Hash: `max_pages` and
    # `maxPages` are one limit given twice, which the engine refuses and a Hash
    # would hide.
    def serialize(limits)
      pairs = limits.map { |key, value| "#{JSON.generate(camelize(key))}:#{JSON.generate(value)}" }
      %({"limits":{#{pairs.join(",")}}}).freeze
    rescue JSON::JSONError, ArgumentError, EncodingError => e
      raise UsageError, "`limits` could not be serialized as UTF-8 JSON: #{e.message}"
    end

    def camelize(key)
      key.to_s.gsub(/_([a-z0-9])/) { Regexp.last_match(1).upcase }
    end
  end
end
