package shojiku

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

// Naming the definitions file of a template root, driven from the client: the
// file a template's definitions are read from, and what happens when it is not
// there. A name nobody set and a name somebody set differ in more than the
// name — the second makes the file REQUIRED — so both halves are here.

// The template binds customer.rank. narrowDefinitions does not declare it, so
// a render that USED these definitions is refused with exactly the diagnostics
// below, while a render that used none, or wideDefinitions, has nothing to say.
const (
	narrowDefinitions = `{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",` +
		`"properties":{"name":{"type":"string","title":"名前"}}}}}`
	wideDefinitions = `{"version":"0.2.0","type":"object","properties":{"customer":{"type":"object",` +
		`"properties":{"name":{"type":"string"},"rank":{"type":"string"}}}}}`
	noSuchFile = "no such file or directory"
)

// definitionsTree is a temporary directory holding a template root, `root`,
// with one template, `receipt`.
type definitionsTree struct {
	t    *testing.T
	dir  string
	root string
}

func newDefinitionsTree(t *testing.T) definitionsTree {
	t.Helper()
	dir := t.TempDir()
	tree := definitionsTree{t: t, dir: dir, root: filepath.Join(dir, "root")}
	tree.write("root/receipt/templates.yml", sourceTemplate(textItem("customer.rank")))
	return tree
}

func (d definitionsTree) path(relative string) string { return filepath.Join(d.dir, relative) }

func (d definitionsTree) mkdir(relative string) {
	d.t.Helper()
	if err := os.MkdirAll(d.path(relative), 0o700); err != nil {
		d.t.Fatalf("mkdir: %v", err)
	}
}

func (d definitionsTree) write(relative, content string) string {
	d.t.Helper()
	d.mkdir(filepath.Dir(relative))
	if err := os.WriteFile(d.path(relative), []byte(content), 0o600); err != nil {
		d.t.Fatalf("write: %v", err)
	}
	return d.path(relative)
}

func (d definitionsTree) link(target, relative string) {
	d.t.Helper()
	d.mkdir(filepath.Dir(relative))
	if err := os.Symlink(target, d.path(relative)); err != nil {
		d.t.Fatalf("symlink: %v", err)
	}
}

func (d definitionsTree) rename(from, to string) {
	d.t.Helper()
	if err := os.Rename(d.path(from), d.path(to)); err != nil {
		d.t.Fatalf("rename: %v", err)
	}
}

// client is a client over the tree's root; a later option beats the root.
func (d definitionsTree) client(opts ...Option) *Client {
	d.t.Helper()
	return newTestClient(d.t, append([]Option{WithTemplates(d.root)}, opts...)...)
}

func generateRank(t *testing.T, client *Client) *Result {
	t.Helper()
	result, err := client.Generate(context.Background(), "receipt", map[string]any{
		"customer": map[string]any{"name": "Yamada Shoji K.K.", "rank": "gold"},
	})
	if err != nil {
		t.Fatalf("Generate returned an error rather than a result: %v", err)
	}
	return result
}

func assertNarrowUsed(t *testing.T, result *Result) {
	t.Helper()
	if result.Success() || result.Failure().Kind() != "document" {
		t.Fatalf("failure = %v, want the document refused", result.Failure())
	}
	got := []string{}
	for _, d := range result.Diagnostics() {
		got = append(got, d.Code()+"|"+d.Path()+"|"+d.Severity())
	}
	want := []string{
		"params_unknown_key||warning",
		"unknown_data_key|sections.body.items[0]|error",
	}
	if !slices.Equal(got, want) {
		t.Errorf("diagnostics = %q, want %q", got, want)
	}
}

func assertNothingUndeclared(t *testing.T, result *Result) {
	t.Helper()
	if !result.Success() {
		t.Fatalf("failure = %v, want success", result.Failure())
	}
	if len(result.Diagnostics()) != 0 {
		t.Errorf("diagnostics = %v, want none", result.Diagnostics())
	}
}

func assertUnreadable(t *testing.T, result *Result, name, reason string) {
	t.Helper()
	failure := result.Failure()
	if failure == nil {
		t.Fatal("the result succeeded")
	}
	if failure.Step() != StepGenerate || failure.Kind() != "definitions_unreadable" {
		t.Errorf("failure = %v, want generate/definitions_unreadable", failure)
	}
	if want := "the definitions file `" + name + "` could not be read"; failure.Message() != want {
		t.Errorf("message = %q, want %q", failure.Message(), want)
	}
	if len(result.Diagnostics()) != 0 {
		t.Errorf("diagnostics = %v, want none", result.Diagnostics())
	}
	cause := failure.Cause()
	if cause == nil {
		t.Fatal("there is no cause")
	}
	if cause.Step() != StepGenerate || cause.Kind() != "io" || cause.Cause() != nil {
		t.Errorf("cause = %v, want one generate/io", cause)
	}
	if cause.Message() != reason {
		t.Errorf("cause message = %q, want %q", cause.Message(), reason)
	}
}

func assertEscape(t *testing.T, result *Result) {
	t.Helper()
	failure := result.Failure()
	if failure == nil {
		t.Fatal("the result succeeded")
	}
	if failure.Step() != StepGenerate || failure.Kind() != "definitions_escapes_root" ||
		failure.Message() != "the definitions file resolves outside the template root" ||
		failure.Cause() != nil || len(result.Diagnostics()) != 0 {
		t.Errorf("failure = %v (cause %v), want a definitions escape", failure, failure.Cause())
	}
}

func TestWhileNoNameIsSetDefinitionsAreAsBefore(t *testing.T) {
	t.Run("definitions.yml is used", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/definitions.yml", narrowDefinitions)
		assertNarrowUsed(t, generateRank(t, tree.client()))
	})
	t.Run("there may be none", func(t *testing.T) {
		assertNothingUndeclared(t, generateRank(t, newDefinitionsTree(t).client()))
	})
	t.Run("no other name is looked for", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/definitions.json", narrowDefinitions)
		assertNothingUndeclared(t, generateRank(t, tree.client()))
	})
	t.Run("a directory is no definitions", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.mkdir("root/receipt/definitions.yml")
		assertNothingUndeclared(t, generateRank(t, tree.client()))
	})
	for _, nowhere := range []linkCase{
		{"a dangling link", "nowhere.yml"},
		// There is nothing outside the root to have resolved to.
		{"a dangling link out of the root", "../../outside/nowhere.yml"},
		{"a link that never ends", "definitions.yml"},
		{"a link through a file", "templates.yml/definitions.yml"},
		{"a link to a directory in the root", "../_shared"},
		{"a link to the root itself", ".."},
	} {
		t.Run(nowhere.name+" is no definitions", func(t *testing.T) {
			tree := newDefinitionsTree(t)
			tree.mkdir("root/_shared")
			tree.link(nowhere.target, "root/receipt/definitions.yml")
			assertNothingUndeclared(t, generateRank(t, tree.client()))
		})
	}
}

func TestADefinitionsYmlNobodyNamedMustBeInsideTheRoot(t *testing.T) {
	for _, inside := range []linkCase{
		{"a relative link", "../_shared/definitions.yml"},
		{"an absolute link", "{dir}/root/_shared/definitions.yml"},
	} {
		t.Run(inside.name+" inside is followed", func(t *testing.T) {
			tree := newDefinitionsTree(t)
			tree.write("root/_shared/definitions.yml", narrowDefinitions)
			tree.link(strings.ReplaceAll(inside.target, "{dir}", tree.dir), "root/receipt/definitions.yml")
			tree.link("root", "alias")
			assertNarrowUsed(t, generateRank(t, tree.client()))
			assertNarrowUsed(t, generateRank(t, tree.client(WithTemplates(tree.path("alias")))))
		})
	}
	for _, outside := range linksOutOfTheRoot("definitions.yml") {
		t.Run(outside.name+" out of it is refused", func(t *testing.T) {
			tree := newDefinitionsTree(t)
			tree.write("outside/definitions.yml", narrowDefinitions)
			tree.write("root-evil/definitions.yml", narrowDefinitions)
			tree.link("../outside", "root/hop")
			tree.link(strings.ReplaceAll(outside.target, "{dir}", tree.dir), "root/receipt/definitions.yml")
			assertEscape(t, generateRank(t, tree.client()))
		})
	}
}

type linkCase struct{ name, target string }

// linksOutOfTheRoot are the ways a link in a template's directory leads to
// file, or to the directory holding it, outside the root. `{dir}` is the
// directory above the root, which also holds `outside` and `root-evil`;
// `root/hop` is a link to `outside`.
func linksOutOfTheRoot(file string) []linkCase {
	return []linkCase{
		{"an absolute link", "{dir}/outside/" + file},
		{"a relative link", "../../outside/" + file},
		{"a link through another link", "../hop/" + file},
		{"a link into a sibling sharing the root's prefix", "../../root-evil/" + file},
		{"a link to a directory", "../../outside"},
	}
}

func TestANamedDefinitionsFile(t *testing.T) {
	named := WithDefinitionsFile("definitions.json")

	t.Run("is used", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/definitions.json", narrowDefinitions)
		assertNarrowUsed(t, generateRank(t, tree.client(named)))
	})
	t.Run("renders a template that keeps to it", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/definitions.json", wideDefinitions)
		assertNothingUndeclared(t, generateRank(t, tree.client(named)))
	})
	t.Run("wins over a definitions.yml beside it", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/definitions.json", narrowDefinitions)
		tree.write("root/receipt/definitions.yml", wideDefinitions)
		assertNarrowUsed(t, generateRank(t, tree.client(named)))
	})
	t.Run("does not fall back to definitions.yml", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/definitions.yml", wideDefinitions)
		assertUnreadable(t, generateRank(t, tree.client(named)), "definitions.json", noSuchFile)
	})
	t.Run("is required when it is definitions.yml", func(t *testing.T) {
		client := newDefinitionsTree(t).client(WithDefinitionsFile("definitions.yml"))
		assertUnreadable(t, generateRank(t, client), "definitions.yml", noSuchFile)
	})
	t.Run("is read after the template", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		if err := os.Remove(tree.path("root/receipt/templates.yml")); err != nil {
			t.Fatalf("remove: %v", err)
		}
		failure := generateRank(t, tree.client(named)).Failure()
		if failure == nil || failure.Step() != StepGenerate || failure.Kind() != "template_unreadable" ||
			failure.Message() != "the template could not be read" || failure.Cause().Kind() != "io" {
			t.Errorf("failure = %v, want template_unreadable", failure)
		}
	})
}

func TestANamedDefinitionsFileThatCannotBeRead(t *testing.T) {
	// The gate runs as root, which ignores permission bits, so "unreadable" is
	// made out of a directory rather than out of a mode.
	const notRegular = "the file is not a regular file"
	const notUTF8 = "the file is not valid UTF-8"
	named := WithDefinitionsFile("definitions.json")
	unreadable := func(t *testing.T, tree definitionsTree, reason string) {
		t.Helper()
		assertUnreadable(t, generateRank(t, tree.client(named)), "definitions.json", reason)
	}

	t.Run("a directory", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.mkdir("root/receipt/definitions.json")
		unreadable(t, tree, notRegular)
	})
	// Opening a FIFO nobody writes to blocks, so it has to be refused unopened.
	t.Run("a FIFO", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		if out, err := exec.Command("mkfifo", tree.path("root/receipt/definitions.json")).CombinedOutput(); err != nil {
			t.Fatalf("mkfifo: %v: %s", err, out)
		}
		client := tree.client(named)
		done := make(chan *Result, 1)
		go func() {
			result, _ := client.Generate(context.Background(), "receipt", nil)
			done <- result
		}()
		select {
		case result := <-done:
			assertUnreadable(t, result, "definitions.json", notRegular)
		case <-time.After(20 * time.Second):
			t.Fatal("the FIFO was opened")
		}
	})
	t.Run("a long name is bounded in the message", func(t *testing.T) {
		client := newDefinitionsTree(t).client(WithDefinitionsFile(strings.Repeat("x", 100)))
		assertUnreadable(t, generateRank(t, client), strings.Repeat("x", 80), noSuchFile)
	})
	for _, dangling := range []struct{ name, target, reason string }{
		{"a dangling link", "nowhere.json", noSuchFile},
		// There is nothing outside the root to have resolved to.
		{"a dangling link out of the root", "../../outside/nowhere.json", noSuchFile},
		{"a link that never ends", "definitions.json", "EvalSymlinks: too many links"},
	} {
		t.Run(dangling.name, func(t *testing.T) {
			tree := newDefinitionsTree(t)
			tree.link(dangling.target, "root/receipt/definitions.json")
			unreadable(t, tree, dangling.reason)
		})
	}
	for _, encoded := range []struct{ name, content string }{
		// `名前` in Shift_JIS.
		{"Shift_JIS", "{\"title\":\"\x96\xbc\x91\x4f\"}"},
		{"UTF-16 with a byte order mark", "\xff\xfe{\x00}\x00"},
	} {
		t.Run(encoded.name, func(t *testing.T) {
			tree := newDefinitionsTree(t)
			tree.write("root/receipt/definitions.json", encoded.content)
			unreadable(t, tree, notUTF8)
		})
	}
	t.Run("but UTF-8 with a byte order mark is read", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/definitions.json", "\ufeff"+narrowDefinitions)
		assertNarrowUsed(t, generateRank(t, tree.client(named)))
	})
}

// Root ignores permission bits, so the failed read is proved on the function:
// a file that is gone by the time it is opened.
func TestAReadThatFailsIsAReason(t *testing.T) {
	got := utf8Problem(filepath.Join(t.TempDir(), "gone"))

	if got != noSuchFile {
		t.Errorf("reason = %q, want %q", got, noSuchFile)
	}
}

func TestANamedDefinitionsFileThatIsALink(t *testing.T) {
	named := WithDefinitionsFile("definitions.json")

	t.Run("relative, inside the root", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/_shared/definitions.json", narrowDefinitions)
		tree.link("../_shared/definitions.json", "root/receipt/definitions.json")
		assertNarrowUsed(t, generateRank(t, tree.client(named)))
	})
	t.Run("absolute, inside the root", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.link(tree.write("root/_shared/definitions.json", narrowDefinitions), "root/receipt/definitions.json")
		assertNarrowUsed(t, generateRank(t, tree.client(named)))
	})
	t.Run("out of the root", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.link(tree.write("outside/definitions.json", narrowDefinitions), "root/receipt/definitions.json")
		assertEscape(t, generateRank(t, tree.client(named)))
	})
	t.Run("definitions.yml out of the root, once named", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.link(tree.write("outside/definitions.yml", narrowDefinitions), "root/receipt/definitions.yml")
		assertEscape(t, generateRank(t, tree.client(WithDefinitionsFile("definitions.yml"))))
	})
	t.Run("into a sibling sharing the root's prefix", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.link(tree.write("root-evil/definitions.json", narrowDefinitions), "root/receipt/definitions.json")
		assertEscape(t, generateRank(t, tree.client(named)))
	})
	t.Run("to a directory out of the root", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.mkdir("outside")
		tree.link(tree.path("outside"), "root/receipt/definitions.json")
		assertEscape(t, generateRank(t, tree.client(named)))
	})
	t.Run("to the root itself", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.link("..", "root/receipt/definitions.json")
		assertUnreadable(t, generateRank(t, tree.client(named)), "definitions.json", "the file is not a regular file")
	})
	t.Run("with a `..` after a link", func(t *testing.T) {
		// Collapsing `hop/..` as text would answer with the file inside.
		tree := newDefinitionsTree(t)
		tree.mkdir("outside/sub")
		tree.write("outside/x.json", narrowDefinitions)
		tree.write("root/receipt/x.json", wideDefinitions)
		tree.link(tree.path("outside/sub"), "root/receipt/hop")
		tree.link("hop/../x.json", "root/receipt/definitions.json")
		assertEscape(t, generateRank(t, tree.client(named)))
	})
}

func TestTheEngineIsHandedTheResolvedDefinitionsPath(t *testing.T) {
	// What was checked is what the engine is handed: not the link again.
	tree := newDefinitionsTree(t)
	shared := tree.write("root/_shared/definitions.json", narrowDefinitions)
	tree.link("../_shared/definitions.json", "root/receipt/definitions.json")
	named := "definitions.json"
	setting, err := newDefinitionsSetting(&named)
	if err != nil {
		t.Fatalf("the name was refused: %v", err)
	}

	resolved, rejection := (&templateRoot{path: tree.root, definitions: setting}).resolve("receipt")

	want, err := filepath.EvalSymlinks(shared)
	if rejection != nil || err != nil || resolved.definitions != want {
		t.Errorf("definitions = %q (%+v, %v), want %q", resolved.definitions, rejection, err, want)
	}
}

func TestTheEngineIsHandedTheResolvedPathsWithNoNameSet(t *testing.T) {
	tree := newDefinitionsTree(t)
	tree.rename("root/receipt", "root/_shared")
	tree.write("root/_shared/definitions.yml", narrowDefinitions)
	tree.link("../_shared/templates.yml", "root/receipt/templates.yml")
	tree.link("../_shared/definitions.yml", "root/receipt/definitions.yml")

	resolved, rejection := (&templateRoot{path: tree.root}).resolve("receipt")

	shared, err := filepath.EvalSymlinks(tree.path("root/_shared"))
	if rejection != nil || err != nil {
		t.Fatalf("rejection = %+v, err = %v", rejection, err)
	}
	if want := filepath.Join(shared, "templates.yml"); resolved.template != want {
		t.Errorf("template = %q, want %q", resolved.template, want)
	}
	if want := filepath.Join(shared, "definitions.yml"); resolved.definitions != want {
		t.Errorf("definitions = %q, want %q", resolved.definitions, want)
	}
}

func TestTheShapeOfTheRootWithANamedDefinitionsFile(t *testing.T) {
	for _, shape := range []struct{ name, from, templates string }{
		{"`.`", "root", "."},
		{"a relative root", "", "root/"},
	} {
		t.Run(shape.name, func(t *testing.T) {
			tree := newDefinitionsTree(t)
			tree.link(tree.write("root/_shared/definitions.json", narrowDefinitions),
				"root/receipt/definitions.json")
			client := tree.client(WithTemplates(shape.templates), WithDefinitionsFile("definitions.json"))
			t.Chdir(tree.path(shape.from))

			assertNarrowUsed(t, generateRank(t, client))
		})
	}
}

func TestTemplateLinksStillResolveAsTheFilesystemDoes(t *testing.T) {
	escapes := func(t *testing.T, tree definitionsTree) {
		t.Helper()
		assertRejected(t, generateRank(t, tree.client()), "template_escapes_root")
	}
	used := func(t *testing.T, client *Client) {
		t.Helper()
		assertNarrowUsed(t, generateRank(t, client))
	}

	t.Run("through a link out of the root", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("outside/sub/templates.yml", "version: 0.1.0")
		tree.link(tree.path("outside"), "root/hop")
		tree.rename("root/receipt", "root/kept")
		tree.link("hop/sub", "root/receipt")
		escapes(t, tree)
	})
	t.Run("with a `..` after a link", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("outside/x/templates.yml", "version: 0.1.0")
		tree.mkdir("outside/sub")
		tree.link(tree.path("outside/sub"), "root/hop")
		tree.rename("root/receipt", "root/x")
		tree.link("hop/../x", "root/receipt")
		escapes(t, tree)
	})
	t.Run("a root under a linked directory, an absolute link inside", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/definitions.yml", narrowDefinitions)
		tree.rename("root/receipt", "root/kept")
		tree.link(tree.path("root/kept"), "root/receipt")
		tree.link(tree.dir, "alias")
		used(t, tree.client(WithTemplates(tree.path("alias/root"))))
	})
	t.Run("an absolute link inside a relative root", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/definitions.yml", narrowDefinitions)
		tree.rename("root/receipt", "root/kept")
		tree.link(tree.path("root/kept"), "root/receipt")
		client := tree.client(WithTemplates("root"))
		t.Chdir(tree.dir)
		used(t, client)
	})
	t.Run("a link target whose name starts with two dots", func(t *testing.T) {
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/definitions.yml", narrowDefinitions)
		tree.rename("root/receipt", "root/..shared")
		tree.link("..shared", "root/receipt")
		used(t, tree.client())
	})
}

func TestWhereTheDefinitionsFileNameComesFrom(t *testing.T) {
	twoFiles := func(t *testing.T) definitionsTree {
		t.Helper()
		t.Cleanup(ResetConfiguration)
		tree := newDefinitionsTree(t)
		tree.write("root/receipt/narrow.json", narrowDefinitions)
		tree.write("root/receipt/wide.json", wideDefinitions)
		return tree
	}

	t.Run("Configure, when the client is given none", func(t *testing.T) {
		tree := twoFiles(t)
		Configure(WithDefinitionsFile("narrow.json"))
		assertNarrowUsed(t, generateRank(t, tree.client()))
	})
	t.Run("the client's own, over Configure's", func(t *testing.T) {
		tree := twoFiles(t)
		Configure(WithDefinitionsFile("narrow.json"))
		assertNothingUndeclared(t, generateRank(t, tree.client(WithDefinitionsFile("wide.json"))))
	})
	t.Run("on a strict client", func(t *testing.T) {
		tree := twoFiles(t)
		client := tree.client(WithDefinitionsFile("narrow.json"), WithStrict(true))
		assertNarrowUsed(t, generateRank(t, client))
	})
	t.Run("with the root from the environment", func(t *testing.T) {
		tree := twoFiles(t)
		t.Setenv("SHOJIKU_TEMPLATE_ROOT", tree.root)
		t.Setenv("SHOJIKU_BIN", engineBinary(t))
		client, err := NewClient(WithDefinitionsFile("narrow.json"),
			WithFontDirs(fontDirs(t)...), WithLocaleDirs(localeDirs(t)...))
		if err != nil {
			t.Fatalf("building: %v", err)
		}
		assertNarrowUsed(t, generateRank(t, client))
	})
}

// assertNameRefused builds a client over a binary that is not there: the name
// is checked first.
func assertNameRefused(t *testing.T, message string, opts ...Option) {
	t.Helper()
	client, err := NewClient(append([]Option{WithBinary("/nonexistent"), WithEnv(false)}, opts...)...)

	if client != nil || !errors.Is(err, ErrUsage) {
		t.Fatalf("client = %v, err = %v; want a usage error", client, err)
	}
	if err.Error() != message {
		t.Errorf("message = %q, want %q", err.Error(), message)
	}
}

func TestADefinitionsFileNameNoTemplateCouldUseIsMisuse(t *testing.T) {
	const (
		separator = "a name is one segment, so `/` and `\\` are never part of it " +
			"(which is also what makes `..` traversal impossible)"
		control     = "it contains a control character"
		drive       = "it is drive-relative, which Windows resolves against that drive's current directory"
		device      = "it is a reserved device name on Windows"
		nothingLeft = "nothing is left of it once trailing dots and spaces are removed"
	)
	long := strings.Repeat("x", 200) + "/"
	for _, refused := range []struct{ why, name, echoed, reason string }{
		{"a POSIX absolute path", "/etc/passwd", "/etc/passwd", separator},
		{"a Windows absolute path", `C:\Windows\system32`, `C:\Windows\system32`, separator},
		{"a drive-relative name", "C:receipt", "C:receipt", drive},
		{"a UNC path", `\\host\share`, `\\host\share`, separator},
		{"parent traversal", "../definitions.yml", "../definitions.yml", separator},
		{"traversal in the middle", "receipt/../../etc", "receipt/../../etc", separator},
		{"a nested POSIX path", "business/receipt", "business/receipt", separator},
		{"a nested Windows path", `business\receipt`, `business\receipt`, separator},
		{"an embedded NUL", "rec\x00eipt", "receipt", control},
		{"a newline", "receipt\nextra", "receiptextra", control},
		{"a DEL character", "rec\x7feipt", "receipt", control},
		// Nothing is left of this one either; the control character is said first.
		{"dots and a newline", "..\n", "..", control},
		{"the CON device", "CON", "CON", device},
		{"a lowercase device", "nul", "nul", device},
		{"a device with an extension", "PRN.yml", "PRN.yml", device},
		{"a numbered serial device", "COM1", "COM1", device},
		{"a numbered printer device", "LPT9", "LPT9", device},
		{"a device with a trailing dot", "CON.", "CON.", device},
		{"a device with a trailing space", "CON ", "CON ", device},
		{"the current directory", ".", ".", nothingLeft},
		{"the parent directory", "..", "..", nothingLeft},
		{"nothing but dots", "...", "...", nothingLeft},
		{"nothing but dots and spaces", ". . ", ". . ", nothingLeft},
		{"a dot and an ideographic space", ".\u3000", ".\u3000", nothingLeft},
		{"a long name, bounded", long, strings.Repeat("x", 80), separator},
	} {
		t.Run(refused.why, func(t *testing.T) {
			assertNameRefused(t, "`"+refused.echoed+"` is not a definitions file name: "+refused.reason,
				WithDefinitionsFile(refused.name))
		})
	}
	// One list of blanks for every SDK. An empty name is a name, not "unset".
	for _, blank := range []string{"", "   ", " \t\n\v\f\r", "\u3000\u3000"} {
		t.Run("blank "+blank, func(t *testing.T) {
			assertNameRefused(t, "a definitions file name must not be empty", WithDefinitionsFile(blank))
		})
	}
	t.Run("configured, when a client is built", func(t *testing.T) {
		t.Cleanup(ResetConfiguration)
		Configure(WithDefinitionsFile(".."))
		assertNameRefused(t, "`..` is not a definitions file name: "+nothingLeft)
	})
}

func TestDotsAndSpacesAmongOtherCharactersAreAccepted(t *testing.T) {
	for _, name := range []string{".definitions", "..definitions.json", "my definitions.json", "定義.json"} {
		t.Run(name, func(t *testing.T) {
			tree := newDefinitionsTree(t)
			tree.write("root/receipt/"+name, narrowDefinitions)
			assertNarrowUsed(t, generateRank(t, tree.client(WithDefinitionsFile(name))))
		})
	}
}

// In no list of blanks, so it is a name like any other.
func TestANoBreakSpaceIsANameRatherThanABlank(t *testing.T) {
	client := newDefinitionsTree(t).client(WithDefinitionsFile("\u00a0"))
	assertUnreadable(t, generateRank(t, client), "\u00a0", noSuchFile)
}
