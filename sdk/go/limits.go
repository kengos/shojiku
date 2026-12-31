package shojiku

import (
	"maps"
	"slices"
	"strings"
	"unicode/utf8"
)

// The limits an application sets, made ready for a command line.
//
// Which keys there are and which values each takes is the engine's to say, so
// this package holds no list of them and a new limit needs no new release of
// it. What is checked here is only what a command line could not carry as it
// was given.

// keyLimit is the longest key handed to the engine, in bytes. A system limits
// the length of an argument, and a process given a longer one does not start,
// which would read as an engine that is not there. No key comes near this.
const keyLimit = 1000

// limit is one key and its value.
type limit struct {
	key   string
	value int64
}

// newLimits puts the limits in the order of their keys, because a Go map has
// none and the same setting has to be the same command line every time. A key
// that `KEY=VALUE` cannot name is a [UsageError] with every such key in it, in
// the engine's words, except that a long key is cut without a mark.
func newLimits(given map[string]int64) ([]limit, error) {
	limits := make([]limit, 0, len(given))
	var mistakes []string
	for _, key := range slices.Sorted(maps.Keys(given)) {
		if !carried(key) {
			mistakes = append(mistakes, "unknown limit `"+bounded(key)+"`")
			continue
		}
		limits = append(limits, limit{key: key, value: given[key]})
	}
	if len(mistakes) > 0 {
		return nil, usagef("%s", boundedTo(strings.Join(mistakes, "; "), messageLimit))
	}
	return limits, nil
}

// carried reports whether a command line can name this key: the key ends at
// the first `=`, an argument ends at a null byte and has a longest length, and
// the engine reads UTF-8.
func carried(key string) bool {
	return len(key) <= keyLimit && !strings.ContainsAny(key, "=\x00") && utf8.ValidString(key)
}
