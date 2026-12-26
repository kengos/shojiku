package shojiku

import "strings"

// Which file of a template holds its definitions, and whether every template
// must have one.
//
// A calculation over the configured value: nothing here touches the file
// system (templateRoot reads the file). A name nobody set is definitions.yml,
// which a template may leave out. A name somebody set is required,
// definitions.yml included: a misspelled name that read as "no definitions"
// would silently switch off the checks they exist for.
//
// An unusable name is a [UsageError], unlike an unusable template name. A
// template name arrives with a request; this one is the application's own
// setting, and is best reported where the client is built.

// blanks is what counts as blank: ASCII whitespace and the ideographic space.
// A list of its own because each language's trim removes a different set, and
// a name has to be usable, or not, in all seven SDKs alike.
const blanks = " \t\n\v\f\r\u3000"

// definitionsSetting is that answer. Its zero value is "no name was set".
type definitionsSetting struct {
	named    string
	required bool
}

// newDefinitionsSetting reads the setting as it was given, nil when nobody
// gave one.
func newDefinitionsSetting(configured *string) (definitionsSetting, error) {
	if configured == nil {
		return definitionsSetting{}, nil
	}
	name := *configured
	if strings.Trim(name, blanks) == "" {
		return definitionsSetting{}, usagef("a definitions file name must not be empty")
	}
	why := nameRefusal(name)
	// `.` and `..` name directories, and Windows drops trailing dots and
	// spaces, so a name made of nothing else names no file.
	if why == "" && strings.Trim(name, "."+blanks) == "" {
		why = "nothing is left of it once trailing dots and spaces are removed"
	}
	if why != "" {
		return definitionsSetting{}, usagef("`%s` is not a definitions file name: %s", bounded(name), why)
	}
	return definitionsSetting{named: name, required: true}, nil
}

// name is the file to look for in a template's directory.
func (d definitionsSetting) name() string {
	if !d.required {
		return definitionsFile
	}
	return d.named
}
