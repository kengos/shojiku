package shojiku

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// generate runs the name entrance and insists the call itself succeeded — a
// refused NAME is a failed result, never an error, so a test that gets an
// error here has found a different bug from the one it was written for.
func generate(t *testing.T, client *Client, name string) *Result {
	t.Helper()
	result, err := client.Generate(context.Background(), name, map[string]any{})
	if err != nil {
		t.Fatalf("Generate(%q) returned an error rather than a failed result: %v", name, err)
	}
	return result
}

func assertRejected(t *testing.T, result *Result, kind string) {
	t.Helper()
	if result.Success() {
		t.Fatal("the name was accepted")
	}
	if got := result.Failure().Kind(); got != kind {
		t.Errorf("kind = %q, want %q (message: %s)", got, kind, result.Failure().Message())
	}
}

func TestABlankNameIsARefusedRequestRatherThanMisuse(t *testing.T) {
	// It can arrive straight from a form field, so it is a fact about the
	// request rather than a bug in the program.
	client := newTestClient(t)

	for _, name := range []string{"", "   ", "\t"} {
		assertRejected(t, generate(t, client, name), "template_name")
	}
}

func TestEveryHostileNameShapeIsRefused(t *testing.T) {
	// The union across platforms, not the host's: a name valid on one machine
	// is valid on all of them, which is the only way the same application
	// deploys to Linux and Windows both.
	client := newTestClient(t)
	for _, hostile := range []struct {
		name string
		why  string
	}{
		{"/etc/passwd", "an absolute path"},
		{"C:receipt", "drive-relative"},
		{`\\host\share`, "a UNC path"},
		{"../receipt", "traversal with a separator"},
		{"sub/receipt", "a forward-slash separator"},
		{`sub\receipt`, "a backslash separator"},
		{"receipt\x00.yml", "a NUL"},
		{"rec\x1feipt", "a control character"},
		{"CON", "a reserved device"},
		{"NUL", "a reserved device"},
		{"con.yml", "a reserved device with an extension"},
		{"CON.", "a reserved device with a trailing dot"},
		{"CON ", "a reserved device with a trailing space"},
	} {
		t.Run(hostile.why+"/"+hostile.name, func(t *testing.T) {
			assertRejected(t, generate(t, client, hostile.name), "template_name")
		})
	}
}

func TestBareTraversalIsRefusedByContainmentRatherThanByShape(t *testing.T) {
	// `..` carries no separator, so no name-shape rule fires on it. What
	// refuses it is canonicalization: the answer is outside the root.
	assertRejected(t, generate(t, newTestClient(t), ".."), "template_escapes_root")
}

func TestASymlinkPointingOutsideTheRootIsNotFollowed(t *testing.T) {
	outside := t.TempDir()
	if err := os.WriteFile(filepath.Join(outside, templateFile), []byte("version: 0.1.0\n"), 0o644); err != nil {
		t.Fatalf("writing the outside template: %v", err)
	}
	root := t.TempDir()
	if err := os.Symlink(outside, filepath.Join(root, "escape")); err != nil {
		t.Fatalf("linking: %v", err)
	}

	_, rejection := (&templateRoot{path: root}).resolve("escape")

	if rejection == nil || rejection.kind != "template_escapes_root" {
		t.Fatalf("rejection = %+v, want template_escapes_root", rejection)
	}
}

func TestASiblingSharingTheRootsPrefixDoesNotPassContainment(t *testing.T) {
	// The reason containment is a STRUCTURAL parent test rather than a string
	// prefix compare: `<root>-evil` starts with the root's own path.
	parent := t.TempDir()
	root := filepath.Join(parent, "root")
	evil := filepath.Join(parent, "root-evil")
	for _, dir := range []string{root, evil} {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			t.Fatalf("creating %s: %v", dir, err)
		}
	}

	resolved, rejection := (&templateRoot{path: root}).contained(evil)

	if rejection == nil || rejection.kind != "template_escapes_root" {
		t.Fatalf("contained(%q) = %q, %+v; want it refused", evil, resolved, rejection)
	}
}

func TestARootThatDoesNotExistIsNotFound(t *testing.T) {
	root := &templateRoot{path: filepath.Join(t.TempDir(), "absent")}

	_, rejection := root.resolve("receipt")

	if rejection == nil || rejection.kind != "template_not_found" {
		t.Fatalf("rejection = %+v, want template_not_found", rejection)
	}
}

func TestANameThatDoesNotExistIsNotFound(t *testing.T) {
	assertRejected(t, generate(t, newTestClient(t), "no-such-template"), "template_not_found")
}

func TestADirectoryWithNoTemplateFileIsRefusedAsUnreadable(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "empty"), 0o700); err != nil {
		t.Fatalf("creating the fixture: %v", err)
	}

	_, rejection := (&templateRoot{path: root}).resolve("empty")

	if rejection == nil || rejection.kind != "template_unreadable" {
		t.Fatalf("rejection = %+v, want template_unreadable", rejection)
	}
	if rejection.cause == "" {
		t.Error("the rejection carries no cause for the trace")
	}
}

func TestADirectoryWhereTheTemplateBelongsIsRefusedToo(t *testing.T) {
	// The structural form of "unreadable", which is the shape a gate running
	// as root can actually produce — a chmod proves nothing there.
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "odd", templateFile), 0o700); err != nil {
		t.Fatalf("creating the fixture: %v", err)
	}

	_, rejection := (&templateRoot{path: root}).resolve("odd")

	if rejection == nil || rejection.kind != "template_unreadable" {
		t.Fatalf("rejection = %+v, want template_unreadable", rejection)
	}
}

func TestAnOptionalDefinitionsFileIsUsedWhenPresentAndAbsentOtherwise(t *testing.T) {
	root := &templateRoot{path: fixtureTemplates(t)}

	withSchema, rejection := root.resolve("receipt")
	if rejection != nil {
		t.Fatalf("resolving receipt: %+v", rejection)
	}
	if !strings.HasSuffix(withSchema.definitions, definitionsFile) {
		t.Errorf("definitions = %q, want the fixture's own", withSchema.definitions)
	}

	without, rejection := root.resolve("warns")
	if rejection != nil {
		t.Fatalf("resolving warns: %+v", rejection)
	}
	if without.definitions != "" {
		t.Errorf("definitions = %q, want none", without.definitions)
	}
	if without.assetsDir == "" {
		t.Error("the assets directory is not set")
	}
}

func TestAHostileNameIsEchoedBoundedInItsRefusal(t *testing.T) {
	long := strings.Repeat("a", 200) + "/escape"

	result := generate(t, newTestClient(t), long)

	message := result.Failure().Message()
	if strings.Contains(message, strings.Repeat("a", textLimit+1)) {
		t.Errorf("the refusal echoed an unbounded name: %s", message)
	}
}

func TestGeneratingWithNoTemplateRootIsMisuse(t *testing.T) {
	// Not a failed result: nothing was asked about a document. The message
	// names every way to configure one.
	client, err := NewClient(WithEnv(false), WithBinary(engineBinary(t)))
	if err != nil {
		t.Fatalf("building the client: %v", err)
	}

	_, err = client.Generate(context.Background(), "receipt", nil)

	assertUsage(t, err, "WithTemplates")
	if client.TemplateRoot() != "" {
		t.Errorf("TemplateRoot() = %q, want empty", client.TemplateRoot())
	}
}

// The SHAPE of the root itself. Everything above constrains the NAME; what a
// root may look like was never pinned, and the .NET SDK drifted there — its
// canonical form kept a trailing separator while the parents it compared
// against did not, so `templates/` could never contain anything. Go is immune
// because filepath.EvalSymlinks Cleans the path; these pin that rather than
// leaving it to the implementation it happens to use.
func TestTheRootMayCarryATrailingSeparator(t *testing.T) {
	for _, suffix := range []string{"", "/", "//"} {
		t.Run("suffix="+suffix, func(t *testing.T) {
			root := &templateRoot{path: fixtureTemplates(t) + suffix}

			sources, rejection := root.resolve("receipt")
			if rejection != nil {
				t.Fatalf("resolving receipt under %q: %+v", root.path, rejection)
			}
			// This SDK drives the CLI, so `template` is the PATH the subprocess
			// is handed, not the file's contents.
			if want := filepath.Join("receipt", templateFile); !strings.HasSuffix(sources.template, want) {
				t.Errorf("template = %q, want it to end with %q", sources.template, want)
			}
		})
	}
}

func TestTheRootMayBeRelative(t *testing.T) {
	// Expressed relative to the current directory rather than by changing it:
	// the process cwd is global state and moving it is a trap for every other
	// test in the package.
	cwd, err := os.Getwd()
	if err != nil {
		t.Fatalf("reading the working directory: %v", err)
	}
	relative, err := filepath.Rel(cwd, fixtureTemplates(t))
	if err != nil {
		t.Fatalf("expressing the fixture root relatively: %v", err)
	}
	if filepath.IsAbs(relative) {
		t.Fatalf("relative = %q, want a relative path", relative)
	}

	for _, suffix := range []string{"", "/"} {
		t.Run("suffix="+suffix, func(t *testing.T) {
			root := &templateRoot{path: relative + suffix}

			sources, rejection := root.resolve("receipt")
			if rejection != nil {
				t.Fatalf("resolving receipt under %q: %+v", root.path, rejection)
			}
			// This SDK drives the CLI, so `template` is the PATH the subprocess
			// is handed, not the file's contents.
			if want := filepath.Join("receipt", templateFile); !strings.HasSuffix(sources.template, want) {
				t.Errorf("template = %q, want it to end with %q", sources.template, want)
			}
		})
	}
}

func TestATrailingSeparatorDoesNotFollowASymlinkOutOfTheRoot(t *testing.T) {
	// Normalizing the root must not loosen containment.
	outside := t.TempDir()
	if err := os.WriteFile(filepath.Join(outside, templateFile), []byte("version: 0.1.0\n"), 0o644); err != nil {
		t.Fatalf("writing the outside template: %v", err)
	}
	root := t.TempDir()
	if err := os.Symlink(outside, filepath.Join(root, "escape")); err != nil {
		t.Fatalf("linking out of the root: %v", err)
	}

	_, rejection := (&templateRoot{path: root + "/"}).resolve("escape")

	if rejection == nil {
		t.Fatal("the symlink was followed out of the root")
	}
	if rejection.kind != "template_escapes_root" {
		t.Errorf("kind = %q, want template_escapes_root", rejection.kind)
	}
}

func TestATrailingSeparatorDoesNotAdmitAPrefixSibling(t *testing.T) {
	// A string prefix compare would accept `<root>-evil`; containment is
	// structural. Normalizing the root is what makes that mistake reachable.
	base := t.TempDir()
	evil := filepath.Join(base, "root-evil", "receipt")
	if err := os.MkdirAll(evil, 0o755); err != nil {
		t.Fatalf("creating the sibling: %v", err)
	}
	if err := os.WriteFile(filepath.Join(evil, templateFile), []byte("version: 0.1.0\n"), 0o644); err != nil {
		t.Fatalf("writing the sibling template: %v", err)
	}
	root := filepath.Join(base, "root")
	if err := os.MkdirAll(root, 0o755); err != nil {
		t.Fatalf("creating the root: %v", err)
	}
	if err := os.Symlink(evil, filepath.Join(root, "receipt")); err != nil {
		t.Fatalf("linking to the sibling: %v", err)
	}

	_, rejection := (&templateRoot{path: root + "/"}).resolve("receipt")

	if rejection == nil {
		t.Fatal("the prefix sibling passed containment")
	}
	if rejection.kind != "template_escapes_root" {
		t.Errorf("kind = %q, want template_escapes_root", rejection.kind)
	}
}

// Where a link LANDS decides, however many links and `..` segments it takes to
// get there. The same cases run in the .NET and JS suites.

// linkBase is a fresh directory with no link in its own path, so each case
// adds its own.
func linkBase(t *testing.T) string {
	t.Helper()
	base, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatalf("resolving the temporary directory: %v", err)
	}
	return base
}

func makeDir(t *testing.T, path string) {
	t.Helper()
	if err := os.MkdirAll(path, 0o755); err != nil {
		t.Fatalf("creating %s: %v", path, err)
	}
}

// plant makes path a renderable template directory.
func plant(t *testing.T, path string) {
	t.Helper()
	makeDir(t, path)
	source, err := os.ReadFile(filepath.Join(fixtureTemplates(t), "receipt", templateFile))
	if err != nil {
		t.Fatalf("reading the fixture template: %v", err)
	}
	if err := os.WriteFile(filepath.Join(path, templateFile), source, 0o644); err != nil {
		t.Fatalf("writing the template: %v", err)
	}
}

func link(t *testing.T, target, at string) {
	t.Helper()
	if err := os.Symlink(target, at); err != nil {
		t.Fatalf("linking %s to %s: %v", at, target, err)
	}
}

// assertOutcome generates `receipt` against root and compares what it ends
// in: "used", or the kind of the refusal.
func assertOutcome(t *testing.T, client *Client, want string) {
	t.Helper()
	got := "used"
	if result := generate(t, client, "receipt"); !result.Success() {
		got = result.Failure().Kind()
	}
	if got != want {
		t.Errorf("outcome = %q, want %q", got, want)
	}
}

func TestALinkThatLeavesTheRootThroughAnotherLinkIsRefused(t *testing.T) {
	base := linkBase(t)
	root := filepath.Join(base, "root")
	makeDir(t, root)
	plant(t, filepath.Join(base, "outside", "sub"))
	link(t, filepath.Join(base, "outside"), filepath.Join(root, "hop"))
	link(t, "hop/sub", filepath.Join(root, "receipt"))

	assertOutcome(t, newTestClient(t, WithTemplates(root)), "template_escapes_root")
}

func TestAnAbsoluteLinkIntoARootWhoseParentIsALinkIsUsed(t *testing.T) {
	base := linkBase(t)
	root := filepath.Join(base, "real", "root")
	plant(t, filepath.Join(root, "shared"))
	link(t, filepath.Join(base, "real"), filepath.Join(base, "current"))
	link(t, filepath.Join(root, "shared"), filepath.Join(root, "receipt"))

	client := newTestClient(t, WithTemplates(filepath.Join(base, "current", "root")))
	assertOutcome(t, client, "used")
}

func TestTheRootMayBeTheWorkingDirectory(t *testing.T) {
	base := linkBase(t)
	plant(t, filepath.Join(base, "receipt"))

	for _, root := range []string{".", "./"} {
		t.Run(root, func(t *testing.T) {
			// The client first: its fixture paths are resolved from this
			// package's directory. t.Chdir moves back, and refuses a parallel
			// test.
			client := newTestClient(t, WithTemplates(root))
			t.Chdir(base)

			assertOutcome(t, client, "used")
		})
	}
}

func TestAnAbsoluteLinkIntoARelativeRootIsUsed(t *testing.T) {
	base := linkBase(t)
	plant(t, filepath.Join(base, "root", "shared"))
	link(t, filepath.Join(base, "root", "shared"), filepath.Join(base, "root", "receipt"))
	client := newTestClient(t, WithTemplates("root"))
	t.Chdir(base)

	assertOutcome(t, client, "used")
}

func TestARelativeRootIsTakenFromWhereTheWorkingDirectoryReallyIs(t *testing.T) {
	// `cd current && ./app` with a root of `../shared`: os.Getwd answers with
	// the link the shell went through, and `..` from there as TEXT is a
	// different directory from the one every other program opens.
	base := linkBase(t)
	release := filepath.Join(base, "releases", "5")
	makeDir(t, release)
	plant(t, filepath.Join(base, "releases", "shared", "receipt"))
	link(t, release, filepath.Join(base, "current"))
	client := newTestClient(t, WithTemplates("../shared"))
	t.Chdir(filepath.Join(base, "current"))

	assertOutcome(t, client, "used")
}

func TestARelativeRootWithNoWorkingDirectoryIsNotFound(t *testing.T) {
	gone := filepath.Join(linkBase(t), "gone")
	makeDir(t, gone)
	client := newTestClient(t, WithTemplates("root"))
	t.Chdir(gone)
	if err := os.Remove(gone); err != nil {
		t.Fatalf("removing the working directory: %v", err)
	}

	_, rejection := client.settings.root.resolve("receipt")

	if rejection == nil || rejection.kind != "template_not_found" {
		t.Fatalf("rejection = %+v, want template_not_found", rejection)
	}
}

func TestADirectoryInTheRootWhoseNameStartsWithTwoDotsIsUsed(t *testing.T) {
	base := linkBase(t)
	plant(t, filepath.Join(base, "..shared"))
	link(t, "..shared", filepath.Join(base, "receipt"))

	assertOutcome(t, newTestClient(t, WithTemplates(base)), "used")
}

func TestParentSegmentsApplyWhereTheLinkBeforeThemLanded(t *testing.T) {
	t.Run("inside the root", func(t *testing.T) {
		base := linkBase(t)
		makeDir(t, filepath.Join(base, "nested", "deep"))
		plant(t, filepath.Join(base, "nested", "x"))
		link(t, "nested/deep", filepath.Join(base, "hop"))
		link(t, "hop/../x", filepath.Join(base, "receipt"))

		assertOutcome(t, newTestClient(t, WithTemplates(base)), "used")
	})

	t.Run("outside the root", func(t *testing.T) {
		base := linkBase(t)
		root := filepath.Join(base, "root")
		makeDir(t, filepath.Join(base, "outside", "deep"))
		plant(t, filepath.Join(base, "outside", "x"))
		// The decoy: what collapsing `hop/..` as text would find.
		plant(t, filepath.Join(root, "x"))
		link(t, filepath.Join(base, "outside", "deep"), filepath.Join(root, "hop"))
		link(t, "hop/../x", filepath.Join(root, "receipt"))

		assertOutcome(t, newTestClient(t, WithTemplates(root)), "template_escapes_root")
	})
}

func TestLinksThatGoInACircleAreNotFound(t *testing.T) {
	base := linkBase(t)
	link(t, "loop", filepath.Join(base, "receipt"))
	link(t, "receipt", filepath.Join(base, "loop"))

	assertOutcome(t, newTestClient(t, WithTemplates(base)), "template_not_found")
}

func TestATemplateFileMustBeInsideTheRoot(t *testing.T) {
	for _, inside := range []linkCase{
		{"a relative link", "../_shared/templates.yml"},
		{"an absolute link", "{dir}/root/_shared/templates.yml"},
	} {
		t.Run(inside.name+" inside is followed", func(t *testing.T) {
			tree := newDefinitionsTree(t)
			tree.rename("root/receipt", "root/_shared")
			tree.link(strings.ReplaceAll(inside.target, "{dir}", tree.dir), "root/receipt/templates.yml")
			tree.link("root", "alias")
			assertNothingUndeclared(t, generateRank(t, tree.client()))
			assertNothingUndeclared(t, generateRank(t, tree.client(WithTemplates(tree.path("alias")))))
		})
	}
	for _, outside := range linksOutOfTheRoot("templates.yml") {
		t.Run(outside.name+" out of it is refused before the engine runs", func(t *testing.T) {
			tree := newDefinitionsTree(t)
			tree.rename("root/receipt", "outside")
			tree.write("root-evil/templates.yml", sourceTemplate(textItem("customer.rank")))
			tree.link("../outside", "root/hop")
			tree.link(strings.ReplaceAll(outside.target, "{dir}", tree.dir), "root/receipt/templates.yml")
			// The template is reported first, so this one says nothing.
			tree.link("../../outside", "root/receipt/definitions.yml")
			called := tree.path("called")
			engine := stubBinary(t, "touch '"+called+"'")

			result := generateRank(t, tree.client(WithBinary(engine)))

			assertRefused(t, result, "template_escapes_root", "the template resolves outside the template root")
			if _, err := os.Lstat(called); !os.IsNotExist(err) {
				t.Errorf("the engine was called (%v)", err)
			}
		})
	}
	for _, nowhere := range []linkCase{
		{"a dangling link", "nowhere.yml"},
		// There is nothing outside the root to have resolved to.
		{"a dangling link out of the root", "../../outside/nowhere.yml"},
		{"a link that never ends", "templates.yml"},
	} {
		t.Run(nowhere.name+" is unreadable", func(t *testing.T) {
			tree := newDefinitionsTree(t)
			tree.rename("root/receipt", "root/_shared")
			tree.link(nowhere.target, "root/receipt/templates.yml")

			result := generateRank(t, tree.client())

			assertRefused(t, result, "template_unreadable", "the template could not be read")
			if cause := result.Failure().Cause(); cause == nil || cause.Kind() != "io" {
				t.Errorf("cause = %v, want an io one", cause)
			}
		})
	}
}

func TestAMissingRootDoesNotFallBackToTheWorkingDirectory(t *testing.T) {
	base := linkBase(t)
	plant(t, filepath.Join(base, "receipt"))
	client := newTestClient(t, WithTemplates(filepath.Join(base, "absent")))
	t.Chdir(base)

	assertOutcome(t, client, "template_not_found")
}

// A deployment that points its root at a new release may do so between any two
// steps of a lookup, so one lookup has to stay with the release it began in.
func TestALookupStaysInTheRootItBeganIn(t *testing.T) {
	base := linkBase(t)
	for _, release := range []string{"1", "2"} {
		plant(t, filepath.Join(base, release, "receipt"))
		definitions := filepath.Join(base, release, "receipt", "definitions.yml")
		if err := os.WriteFile(definitions, []byte("{}"), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	current := filepath.Join(base, "current")
	link(t, "1", current)
	stop, stopped := make(chan struct{}), make(chan error, 1)
	go func() {
		for turn := 0; ; turn++ {
			select {
			case <-stop:
				stopped <- nil
				return
			default:
			}
			next := filepath.Join(base, "next")
			err := os.Symlink([]string{"2", "1"}[turn%2], next)
			if err == nil {
				err = os.Rename(next, current)
			}
			if err != nil {
				stopped <- err
				return
			}
		}
	}()

	root := &templateRoot{path: current}
	for range 3000 {
		if _, rejection := root.resolve("receipt"); rejection != nil {
			t.Errorf("rejection = %+v, want none", rejection)
			break
		}
	}

	close(stop)
	if err := <-stopped; err != nil {
		t.Fatalf("switching the root: %v", err)
	}
}

// The root is a path, so what a `..` in it means is up to the links before it.
func TestParentSegmentsInTheRootApplyWhereTheLinkBeforeThemLanded(t *testing.T) {
	base := linkBase(t)
	makeDir(t, filepath.Join(base, "releases", "5"))
	plant(t, filepath.Join(base, "releases", "shared", "receipt"))
	link(t, "releases/5", filepath.Join(base, "current"))

	assertOutcome(t, newTestClient(t, WithTemplates(base+"/current/../shared")), "used")
}

func TestANameTheFileSystemRefusesIsNotFound(t *testing.T) {
	for _, refused := range []struct{ why, name string }{
		{"longer than a file name may be", strings.Repeat("x", 300)},
		{"longer than a path may be", strings.Repeat("x", 5000)},
		{"a link that never ends", "loop"},
	} {
		t.Run(refused.why, func(t *testing.T) {
			base := linkBase(t)
			link(t, "loop", filepath.Join(base, "loop"))

			result := generate(t, newTestClient(t, WithTemplates(base)), refused.name)

			assertRefused(t, result, "template_not_found", "no template by that name")
			if cause := result.Failure().Cause(); cause != nil {
				t.Errorf("cause = %v, want none", cause)
			}
		})
	}
}

// assertRefused compares the whole refusal but for its cause.
func assertRefused(t *testing.T, result *Result, kind, message string) {
	t.Helper()
	failure := result.Failure()
	if failure == nil {
		t.Fatal("the result succeeded")
	}
	if failure.Step() != StepGenerate || failure.Kind() != kind || failure.Message() != message {
		t.Errorf("failure = %v, want generate/%s: %s", failure, kind, message)
	}
	if len(result.Diagnostics()) != 0 {
		t.Errorf("diagnostics = %v, want none", result.Diagnostics())
	}
}
