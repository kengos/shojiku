package shojiku

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"
)

// The two files a template directory may hold.
const (
	templateFile    = "templates.yml"
	definitionsFile = "definitions.yml"
)

// templateRejection is a refused template name, or a template that could not
// be read.
//
// Internal: [Client.Generate] turns it into a failed result, because a
// hostile template name is a fact about the request rather than a bug in the
// calling program. It carries the machine-readable kind the failure trace
// reports, and the underlying detail as the trace's cause when there is one.
type templateRejection struct {
	kind    string
	message string
	cause   string
}

// templateRoot resolves a template NAME to the sources behind it.
//
// A name is an identifier, never a path. A bundle format will take this
// lookup over later, so nothing outside this type may assume a directory is
// how names resolve — callers ask for "receipt_ja" and get sources back.
//
// What a name may look like is [nameRefusal], the same on every platform.
// Which file holds the definitions, and whether it may be missing, is
// [definitionsSetting].
//
// This transport resolves to PATHS, not bytes. The CLI reads files, so
// reading the template here only to hand the child a copy of it would add a
// rewrite between the operator's file and the render for no gain. What does
// NOT change is that the name never becomes a path outside this type, and
// that containment is proved after canonicalization rather than by the shape
// of the string alone: of the template's directory, and of each file read from
// it. The path answered is the one that was proved, so what was checked is
// what is read.
type templateRoot struct {
	path        string
	definitions definitionsSetting
}

// resolve resolves name, or says why it will not.
func (r *templateRoot) resolve(name string) (sources, *templateRejection) {
	if rejection := rejectName(name); rejection != nil {
		return sources{}, rejection
	}
	root, err := realPath(r.path)
	if err != nil {
		return sources{}, templateNotFound()
	}
	return (&templateRoot{path: root, definitions: r.definitions}).lookUp(name)
}

// lookUp resolves an accepted name in a root whose path is already the real
// one. The root is followed once per template, and everything else starts from
// the answer: were it a link that changes meanwhile, two answers would make a
// template look outside its own root.
func (r *templateRoot) lookUp(name string) (sources, *templateRejection) {
	resolved, rejection := r.contained(filepath.Join(r.path, name))
	if rejection != nil {
		return sources{}, rejection
	}
	template, rejection := r.templatePath(filepath.Join(resolved, templateFile))
	if rejection != nil {
		return sources{}, rejection
	}
	definitions, rejection := r.definitionsPath(filepath.Join(resolved, r.definitions.name()))
	if rejection != nil {
		return sources{}, rejection
	}
	return sources{template: template, definitions: definitions, assetsDir: resolved}, nil
}

func templateNotFound() *templateRejection {
	return &templateRejection{kind: "template_not_found", message: "no template by that name"}
}

// rejectName applies every name-shape rule, or returns nil.
//
// A free function taking only the name, so each rule is provable without a
// root on disk. Note what is NOT here: a name that is not a string cannot
// reach this package at all, because [Client.Generate] takes a string — the
// other SDKs check at run time what Go's type system checks at compile time.
// A BLANK name is the other case and stays a refused request: it can arrive
// straight from a form field.
func rejectName(name string) *templateRejection {
	if strings.TrimSpace(name) == "" {
		return &templateRejection{
			kind:    "template_name",
			message: "a template name must not be empty",
		}
	}
	if why := nameRefusal(name); why != "" {
		return &templateRejection{
			kind:    "template_name",
			message: "`" + bounded(name) + "` is not a template name: " + why,
		}
	}
	return nil
}

// templateEscapes is the refusal of a template, its directory or its file,
// that leads out of the root.
var templateEscapes = templateRejection{
	kind:    "template_escapes_root",
	message: "the template resolves outside the template root",
}

// contained is the real path of a template's directory.
func (r *templateRoot) contained(dir string) (string, *templateRejection) {
	resolved, escape, err := r.follow(dir, templateEscapes)
	if err != nil {
		return "", templateNotFound()
	}
	return resolved, escape
}

// follow is the check a name-shape rule cannot make: after following whatever
// the filesystem has at path, is the answer still inside the root? A symlink
// is what this exists for — it passes every rule above and still points out.
// outside is the refusal of one that does, answered as escape. A path that
// cannot be followed at all is the error, which each caller has its own answer
// for. r's own path has to be the real one, as it is in [templateRoot.lookUp].
//
// filepath.EvalSymlinks ERRORS on a path that does not exist, which is the Go
// form of a trap every mirror has met at this check (php's realpath returns
// false, python's non-strict resolve succeeds happily). Here the branch is
// the ordinary error one, and a missing name is reported as not found rather
// than canonicalized and read.
func (r *templateRoot) follow(
	path string, outside templateRejection,
) (resolved string, escape *templateRejection, err error) {
	resolved, err = realPath(path)
	if err != nil {
		return "", nil, err
	}
	// STRUCTURAL, not a bare prefix compare: a sibling directory named
	// `<root>-evil` starts with the root's own path.
	if resolved != r.path && !strings.HasPrefix(resolved, r.path+string(filepath.Separator)) {
		return "", &outside, nil
	}
	return resolved, nil, nil
}

// realPathInside follows every link in path and answers whether the result is
// still inside the root, without deciding what a refusal is called. A root or
// a path that cannot be followed at all is the error.
func (r *templateRoot) realPathInside(path string) (resolved string, inside bool, err error) {
	root, err := realPath(r.path)
	if err != nil {
		return "", false, err
	}
	resolved, err = realPath(path)
	if err != nil {
		return "", false, err
	}
	// STRUCTURAL, not a bare prefix compare: a sibling directory named
	// `<root>-evil` starts with the root's own path.
	inside = resolved == root || strings.HasPrefix(resolved, root+string(filepath.Separator))
	return resolved, inside, nil
}

// realPath is path made absolute, with every link followed.
//
// filepath.EvalSymlinks answers a relative path with a relative one, unless
// an absolute link is on the way, and those two forms do not compare: `.` is
// the parent of nothing. filepath.Abs alone would be wrong too, because it
// removes `..` as text and os.Getwd may answer with a link the shell went
// through. So only the START of the path goes through it — `/`, a Windows
// volume, or the working directory — and the rest is left for EvalSymlinks,
// which applies `..` once the links before it are followed.
func realPath(path string) (string, error) {
	split := len(filepath.VolumeName(path))
	for split < len(path) && os.IsPathSeparator(path[split]) {
		split++
	}
	start, err := filepath.Abs(path[:split])
	if err != nil {
		return "", err
	}
	return filepath.EvalSymlinks(start + string(filepath.Separator) + path[split:])
}

// templatePath is the template file the engine is given.
func (r *templateRoot) templatePath(path string) (string, *templateRejection) {
	resolved, escape, err := r.follow(path, templateEscapes)
	if escape != nil {
		return "", escape
	}
	if err != nil || !isRegular(resolved) {
		return "", &templateRejection{
			kind:    "template_unreadable",
			message: "the template could not be read",
			cause:   bounded(path) + " is not a readable file",
		}
	}
	return resolved, nil
}

// definitionsPath is the definitions file the engine is given, or "" for none.
func (r *templateRoot) definitionsPath(path string) (string, *templateRejection) {
	resolved, escape, err := r.follow(path, templateRejection{
		kind:    "definitions_escapes_root",
		message: "the definitions file resolves outside the template root",
	})
	switch {
	case escape != nil:
		return "", escape
	case r.definitions.required && err != nil:
		return "", r.unreadableDefinitions(ioReason(err))
	case r.definitions.required:
		return r.requiredDefinitions(resolved)
	case err != nil || !isRegular(resolved):
		return "", nil
	}
	return resolved, nil
}

// requiredDefinitions checks a definitions file the application named,
// resolved being where it leads.
func (r *templateRoot) requiredDefinitions(resolved string) (string, *templateRejection) {
	// Asked before opening: opening a FIFO blocks until something writes to it.
	if !isRegular(resolved) {
		return "", r.unreadableDefinitions("the file is not a regular file")
	}
	if why := utf8Problem(resolved); why != "" {
		return "", r.unreadableDefinitions(why)
	}
	return resolved, nil
}

func (r *templateRoot) unreadableDefinitions(reason string) *templateRejection {
	return &templateRejection{
		kind:    "definitions_unreadable",
		message: "the definitions file `" + bounded(r.definitions.name()) + "` could not be read",
		cause:   reason,
	}
}

// utf8Problem is why the file at path cannot be read as strict UTF-8, or "".
// The CLI is handed the path, so what is read here is only the proof.
func utf8Problem(path string) string {
	content, err := os.ReadFile(path)
	if err != nil {
		return ioReason(err)
	}
	if !utf8.Valid(content) {
		return "the file is not valid UTF-8"
	}
	return ""
}

// ioReason is what the file system said, without the path it said it about.
func ioReason(err error) string {
	var pathErr *fs.PathError
	if errors.As(err, &pathErr) {
		return pathErr.Err.Error()
	}
	return err.Error()
}

// isRegular reports whether path is a file this package can hand to the
// engine.
//
// A STRUCTURAL check — is it a regular file — rather than a permission probe.
// The gate container runs as root, where a mode-based "unreadable" fixture
// proves nothing, so the shape that can actually be tested is the one that is
// checked.
func isRegular(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.Mode().IsRegular()
}
