package shojiku

import (
	"regexp"
	"strings"
)

// Which names are one plain file-system segment on EVERY platform.
//
// A calculation and nothing else: a name goes in, and the explanation of why
// it is refused comes out. What a refusal MEANS belongs to the caller, and so
// does the check for a blank name.
//
// The rules are the union across platforms, not the host's. Windows is a
// first-class target (it is what the .NET SDK's market runs on), so a
// backslash is a separator, `C:name` is drive-relative, `\\host\share` is a
// UNC path and CON/NUL are reserved devices — every one of them refused on
// EVERY platform. A name that is valid on one machine is valid on all of
// them, which is the only way the same application deploys to both.

// dosDevices are the reserved DOS device names. Windows resolves these no
// matter what directory you are in and no matter what extension you append.
var dosDevices = map[string]bool{
	"CON": true, "PRN": true, "AUX": true, "NUL": true,
	"COM1": true, "COM2": true, "COM3": true, "COM4": true, "COM5": true,
	"COM6": true, "COM7": true, "COM8": true, "COM9": true,
	"LPT1": true, "LPT2": true, "LPT3": true, "LPT4": true, "LPT5": true,
	"LPT6": true, "LPT7": true, "LPT8": true, "LPT9": true,
}

var (
	separatorRule     = regexp.MustCompile(`[/\\]`)
	controlRule       = regexp.MustCompile(`[\x00-\x1f\x7f]`)
	driveRelativeRule = regexp.MustCompile(`^[A-Za-z]:`)
)

// nameRefusal is why name is refused, or "" when no rule refuses it.
func nameRefusal(name string) string {
	for _, rule := range []struct {
		broken bool
		why    string
	}{
		{separatorRule.MatchString(name), "a name is one segment, so `/` and `\\` are never " +
			"part of it (which is also what makes `..` traversal impossible)"},
		{controlRule.MatchString(name), "it contains a control character"},
		{driveRelativeRule.MatchString(name), "it is drive-relative, which Windows resolves " +
			"against that drive's current directory"},
		{isDOSDevice(name), "it is a reserved device name on Windows"},
	} {
		if rule.broken {
			return rule.why
		}
	}
	return ""
}

// isDOSDevice reports whether name resolves to a reserved Windows device.
//
// Trailing dots and spaces are STRIPPED by Windows before it resolves a name,
// so `CON.` and `"CON "` are the CON device just as `CON` is. Without that
// strip they slip past this rule and are refused later, by the file system —
// still refused, but with a message about a missing file rather than about a
// reserved name.
func isDOSDevice(name string) bool {
	stem, _, _ := strings.Cut(name, ".")
	stem = strings.TrimRight(stem, ". \t\n\r\x00\v")
	return dosDevices[strings.ToUpper(stem)]
}
