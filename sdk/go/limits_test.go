package shojiku

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"
)

// The limits of a client, driven from the client: what a limit does to a
// document, which mistakes are refused and by whom, and the command line the
// engine gets.

const (
	withLimits    = `{"version":"9.9.9","capabilities":["cli.report","cli.limits"]}`
	withoutLimits = `{"version":"0.3.0","capabilities":["cli.report"]}`
)

// pageTemplate is a template of count pages: each item is as tall as a page.
func pageTemplate(count int) Source {
	return Source{Template: "version: 0.1.0\npage: { margin: 0 }\nsections:\n  body:\n    type: flow\n" +
		"    box: { x: 0, y: 0, w: 400, h: 30 }\n    items:\n" +
		strings.Repeat("      - { type: text, text: x, box: { h: 25 } }\n", count)}
}

func pagesOf(t *testing.T, client *Client, count int) *Result {
	t.Helper()
	result, err := client.GenerateSource(context.Background(), pageTemplate(count), nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	return result
}

// pageCountError says how result differs from a document of count pages.
func pageCountError(result *Result, count int) error {
	if !result.Success() {
		return fmt.Errorf("the document was refused: %v", result.Failure())
	}
	if got, ok := result.Artifact().PageCount(); !ok || got != count {
		return fmt.Errorf("PageCount() = %d, %v, want %d", got, ok, count)
	}
	return nil
}

// tooManyPagesError says how result differs from a document refused for its
// pages at the limit most.
func tooManyPagesError(result *Result, most int) error {
	if !result.Failed() || result.Artifact() != nil {
		return errors.New("the document was not refused")
	}
	found := result.Errors()
	if len(found) != 1 || found[0].Code() != "page_overflow" {
		return fmt.Errorf("errors = %v, want one page_overflow", found)
	}
	want := map[string]any{"max": float64(most), "setting": "maxPages"}
	if !reflect.DeepEqual(found[0].Args(), want) {
		return fmt.Errorf("args = %v, want %v", found[0].Args(), want)
	}
	return nil
}

func check(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Error(err)
	}
}

// assertUsageText compares the whole message.
func assertUsageText(t *testing.T, err error, message string) {
	t.Helper()
	if !errors.Is(err, ErrUsage) {
		t.Fatalf("err = %v, want ErrUsage", err)
	}
	if err.Error() != message {
		t.Errorf("message = %q\n         want %q", err, message)
	}
}

func TestALoweredLimitRefusesADocumentTheDefaultAccepts(t *testing.T) {
	check(t, pageCountError(pagesOf(t, newTestClient(t), 3), 3))
	exact := newTestClient(t, WithLimits(map[string]int64{"maxPages": 3}))
	check(t, pageCountError(pagesOf(t, exact, 3), 3))

	lowered := newTestClient(t, WithLimits(map[string]int64{"maxPages": 2}))
	check(t, tooManyPagesError(pagesOf(t, lowered, 3), 2))
}

func TestARaisedLimitAcceptsADocumentTheDefaultRefuses(t *testing.T) {
	check(t, tooManyPagesError(pagesOf(t, newTestClient(t), 501), 500))

	raised := newTestClient(t, WithLimits(map[string]int64{"maxPages": 501}))
	check(t, pageCountError(pagesOf(t, raised, 501), 501))
}

func TestALimitHoldsForATemplateOfTheRootToo(t *testing.T) {
	client := newTestClient(t, WithLimits(map[string]int64{"maxTemplateBytes": 100}))

	result, err := client.Generate(context.Background(), "receipt", nil)

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !result.Failed() || result.Failure().Step() != StepGenerate {
		t.Fatalf("failure = %v, want one of the generate step", result.Failure())
	}
	// Not a diagnostic: the message itself ends with the key.
	if !strings.HasSuffix(result.Failure().Message(), " (`maxTemplateBytes`)") {
		t.Errorf("message = %q, want the key at its end", result.Failure().Message())
	}
}

func TestClientsWithDifferentLimitsRunAtTheSameTime(t *testing.T) {
	// Four pages, so the limits on either side of it decide.
	source := pageTemplate(4)
	var wg sync.WaitGroup
	for most := 1; most <= 6; most++ {
		client := newTestClient(t, WithLimits(map[string]int64{"maxPages": int64(most)}))
		for range 2 {
			wg.Go(func() {
				result, err := client.GenerateSource(context.Background(), source, nil)
				switch {
				case err != nil:
					t.Errorf("maxPages %d: unexpected error: %v", most, err)
				case most < 4:
					check(t, tooManyPagesError(result, most))
				default:
					check(t, pageCountError(result, 4))
				}
			})
		}
	}
	wg.Wait()
}

func TestConfiguredLimitsHoldForAClientThatNamesNone(t *testing.T) {
	t.Cleanup(ResetConfiguration)
	Configure(WithLimits(map[string]int64{"maxPages": 2}))

	check(t, tooManyPagesError(pagesOf(t, newTestClient(t), 3), 2))
}

func TestAClientsOwnLimitsReplaceTheConfiguredOnesAsAWhole(t *testing.T) {
	t.Cleanup(ResetConfiguration)
	Configure(WithLimits(map[string]int64{"maxPages": 2}))

	for name, own := range map[string]map[string]int64{
		"another key":  {"maxListEntries": 10},
		"an empty set": {},
		"a nil set":    nil,
	} {
		t.Run(name, func(t *testing.T) {
			check(t, pageCountError(pagesOf(t, newTestClient(t, WithLimits(own)), 3), 3))
		})
	}
}

func TestLimitsChangedAfterTheyWereGivenChangeNothing(t *testing.T) {
	limits := map[string]int64{"maxPages": 2}
	option := WithLimits(limits)
	limits["maxPages"] = 100

	check(t, tooManyPagesError(pagesOf(t, newTestClient(t, option), 3), 2))
}

func TestAMistakeTheEngineFindsIsAUsageError(t *testing.T) {
	for name, tc := range map[string]struct {
		limits  map[string]int64
		message string
	}{
		"an unknown key":            {map[string]int64{"maxPagez": 10}, "unknown limit `maxPagez`"},
		"a key in another spelling": {map[string]int64{"max-pages": 10}, "unknown limit `max-pages`"},
		"a key of another host":     {map[string]int64{"maxRequestBytes": 10}, "unknown limit `maxRequestBytes`"},
		"an empty key":              {map[string]int64{"": 10}, "unknown limit ``"},
		"a key of 1,000 bytes": {
			map[string]int64{strings.Repeat("k", 1000): 10},
			"unknown limit `" + strings.Repeat("k", 80) + "…`",
		},
		"zero": {
			map[string]int64{"maxPages": 0},
			"the limit `maxPages` is 0; it must be from 1 to 4294967294",
		},
		"one past the largest value": {
			map[string]int64{"maxPages": 4_294_967_295},
			"the limit `maxPages` is 4294967295; it must be from 1 to 4294967294",
		},
		"a depth over its default": {
			map[string]int64{"maxInputDepth": 121},
			"the limit `maxInputDepth` is 121; it must be from 1 to 120",
		},
		"a negative number": {
			map[string]int64{"maxPages": -1},
			"the limit `maxPages` must be a whole number",
		},
		"every mistake, in the order of the keys": {
			map[string]int64{"maxPagez": 1, "maxPages": 0, "a": 1, "maxListEntries": 0},
			"unknown limit `a`; the limit `maxListEntries` is 0; it must be from 1 to 4294967295; " +
				"the limit `maxPages` is 0; it must be from 1 to 4294967294; unknown limit `maxPagez`",
		},
	} {
		t.Run(name, func(t *testing.T) {
			client := newTestClient(t, WithLimits(tc.limits))

			_, err := client.Generate(context.Background(), "receipt", nil)

			assertUsageText(t, err, "the engine refused the call: "+tc.message)
		})
	}
}

func TestALimitsKeyIsNeverReadAsAnotherArgument(t *testing.T) {
	for _, key := range []string{"--output", "-h", "--", "maxPages --output", "maxPages\n--output"} {
		t.Run(key, func(t *testing.T) {
			client := newTestClient(t, WithLimits(map[string]int64{key: 10}))

			_, err := client.Generate(context.Background(), "receipt", nil)

			assertUsageText(t, err, "the engine refused the call: unknown limit `"+
				strings.ReplaceAll(key, "\n", "")+"`")
		})
	}
}

func TestAKeyACommandLineCannotCarryIsRefusedByNewClient(t *testing.T) {
	for name, tc := range map[string]struct {
		limits  map[string]int64
		message string
	}{
		"an equals sign": {map[string]int64{"maxPages=1": 10}, "unknown limit `maxPages=1`"},
		"a null byte":    {map[string]int64{"maxPages\x00": 10}, "unknown limit `maxPages`"},
		"not UTF-8":      {map[string]int64{"max\xff": 10}, "unknown limit `max\xff`"},
		"1,001 bytes": {
			map[string]int64{strings.Repeat("k", 1001): 10},
			"unknown limit `" + strings.Repeat("k", 80) + "`",
		},
		"501 characters in 1,002 bytes": {
			map[string]int64{strings.Repeat("é", 501): 10},
			"unknown limit `" + strings.Repeat("é", 80) + "`",
		},
		"every one of them": {
			map[string]int64{"b=": 1, "maxPages": 10, "a=": 1},
			"unknown limit `a=`; unknown limit `b=`",
		},
		"a long one": {
			map[string]int64{strings.Repeat("k", 100) + "=": 1},
			"unknown limit `" + strings.Repeat("k", 80) + "`",
		},
	} {
		t.Run(name, func(t *testing.T) {
			// An engine that is not there would be ErrBinaryNotFound.
			_, err := NewClient(WithBinary("/no/such/engine"), WithEnv(false), WithLimits(tc.limits))

			assertUsageText(t, err, tc.message)
		})
	}
}

// commandLine is what the engine is started with for one render of receipt,
// with the call's own directory written as {workspace}.
func commandLine(t *testing.T, capabilities string, opts ...Option) []string {
	t.Helper()
	log := filepath.Join(t.TempDir(), "argv")
	stub := stubBinaryWith(t, fmt.Sprintf(`printf '%%s\n' "$@" > %q
printf '{"ok":true,"diagnostics":{"items":[]}}' > "$report"`, log), capabilities)
	result, err := stubClient(t, stub, opts...).Generate(context.Background(), "receipt", nil)
	if err != nil || !result.Success() {
		t.Fatalf("the stub did not answer: %v / %v", err, result)
	}
	raw, err := os.ReadFile(log)
	if err != nil {
		t.Fatalf("reading the recorded arguments: %v", err)
	}
	argv := strings.Split(strings.TrimSuffix(string(raw), "\n"), "\n")
	workspace := filepath.Dir(argv[4])
	for i := range argv {
		argv[i] = strings.ReplaceAll(argv[i], workspace, "{workspace}")
	}
	return argv
}

// receiptCommand is the whole command line for receipt with these flags for
// its limits.
func receiptCommand(t *testing.T, limits ...string) []string {
	t.Helper()
	receipt := fixtureTemplates(t) + "/receipt"
	argv := append([]string{
		"render",
		"--templates", receipt + "/templates.yml",
		"--params", "{workspace}/params.json",
		"--definitions", receipt + "/definitions.yml",
		"--assets-dir", receipt,
	}, limits...)
	return append(argv, "--output", "-", "--report", "{workspace}/report-1.json")
}

func TestAnUnsetLimitAddsNothingToTheCommandLine(t *testing.T) {
	want := receiptCommand(t)
	for name, opts := range map[string][]Option{
		"unset": nil,
		"empty": {WithLimits(map[string]int64{})},
	} {
		if got := commandLine(t, withoutLimits, opts...); !reflect.DeepEqual(got, want) {
			t.Errorf("%s: argv = %q\nwant %q", name, got, want)
		}
	}
}

func TestEachLimitIsOneArgumentInTheOrderOfTheKeys(t *testing.T) {
	want := receiptCommand(t,
		"--limit=maxCellImages=5", "--limit=maxListEntries=5000", "--limit=maxPages=1000")
	// More than once, because the order of a Go map changes.
	for range 5 {
		got := commandLine(t, withLimits, WithLimits(map[string]int64{
			"maxPages": 1000, "maxCellImages": 5, "maxListEntries": 5000,
		}))
		if !reflect.DeepEqual(got, want) {
			t.Fatalf("argv = %q\nwant %q", got, want)
		}
	}
}

func TestAnEngineWithoutLimitsIsRefusedBeforeItRuns(t *testing.T) {
	marker := filepath.Join(t.TempDir(), "ran")
	stub := stubBinaryWith(t, fmt.Sprintf("touch %q", marker), withoutLimits)

	_, err := stubClient(t, stub, WithLimits(map[string]int64{"maxPages": 1000})).
		Generate(context.Background(), "receipt", nil)

	if !errors.Is(err, ErrIncompatibleEngine) {
		t.Fatalf("err = %v, want ErrIncompatibleEngine", err)
	}
	want := "`" + stub[:min(len(stub), 80)] + "` does not advertise `cli.limits`, so it cannot run " +
		"with the limits this client sets. Install an engine from this release or newer."
	if err.Error() != want {
		t.Errorf("message = %q\n         want %q", err, want)
	}
	if _, err := os.Stat(marker); err == nil {
		t.Error("the engine ran")
	}
}
