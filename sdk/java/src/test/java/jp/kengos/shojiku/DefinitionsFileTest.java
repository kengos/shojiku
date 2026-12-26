package jp.kengos.shojiku;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.StandardProtocolFamily;
import java.net.UnixDomainSocketAddress;
import java.nio.channels.ServerSocketChannel;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * Naming the definitions file of a template root, driven from the client: the file a template's
 * definitions are read from, and what happens when it is not there. A name nobody set and a name
 * somebody set differ in more than the name — the second makes the file REQUIRED — so both halves
 * are here.
 */
class DefinitionsFileTest extends Fixtures {

  // The template binds `customer.rank`. NARROW does not declare it, so a render that USED these
  // definitions is refused with exactly the diagnostics below, while a render that used none, or
  // WIDE, has nothing to say.
  private static final String TEMPLATE =
      """
      version: 0.1.0
      name: inline
      page: { size: A4, margin: 25 }
      defaults:
        locale: en-US
        style: { fontFamily: noto-sans, fontSize: 10.5 }
      sections:
        body:
          type: flow
          items:
            - id: line
              type: text
              box: { x: 0, y: 0, w: 400, h: 16 }
              text: "Billed to {customer.rank}"
      """;

  private static final String NARROW =
      "{\"version\":\"0.2.0\",\"type\":\"object\",\"properties\":{\"customer\":{\"type\":\"object\","
          + "\"properties\":{\"name\":{\"type\":\"string\",\"title\":\"名前\"}}}}}";

  private static final String WIDE =
      "{\"version\":\"0.2.0\",\"type\":\"object\",\"properties\":{\"customer\":{\"type\":\"object\","
          + "\"properties\":{\"name\":{\"type\":\"string\"},\"rank\":{\"type\":\"string\"}}}}}";

  private static final String SEPARATOR =
      "a name is one segment, so `/` and `\\` are never part of it "
          + "(which is also what makes `..` traversal impossible)";

  private static final String CONTROL = "it contains a control character";

  private static final String DRIVE =
      "it is drive-relative, which Windows resolves against that drive's current directory";

  private static final String DEVICE = "it is a reserved device name on Windows";

  private static final String NOTHING_LEFT =
      "nothing is left of it once trailing dots and spaces are removed";

  /** Stands for an absolute link target, which only the running test knows. */
  private static final String ABSOLUTE = "absolute";

  private Path dir;

  @BeforeEach
  void plant() throws IOException {
    dir = Files.createTempDirectory("shojiku-definitions");
    write("root/receipt/templates.yml", TEMPLATE);
  }

  @AfterEach
  void remove() throws IOException {
    try (Stream<Path> walk = Files.walk(dir)) {
      walk.sorted(Comparator.reverseOrder()).map(Path::toFile).forEach(java.io.File::delete);
    }
  }

  // ---- No name set ------------------------------------------------------------

  @Test
  void withNoNameDefinitionsYmlIsUsed() throws IOException {
    write("root/receipt/definitions.yml", NARROW);

    assertNarrowUsed(generate(client().templates(root()).build()));
  }

  @Test
  void withNoNameATemplateMayHaveNoDefinitions() {
    assertNothingUndeclared(generate(client().templates(root()).build()));
  }

  @Test
  void withNoNameNoOtherFileIsLookedFor() throws IOException {
    write("root/receipt/definitions.json", NARROW);

    assertNothingUndeclared(generate(client().templates(root()).build()));
  }

  @Test
  void withNoNameALinkInsideTheRootIsFollowed() throws IOException {
    link("current", Paths.get("root"));
    ShojikuClient direct = client().templates(root()).build();
    ShojikuClient linked = client().templates(dir.resolve("current").toString()).build();
    Path shared = write("root/_shared/definitions.yml", NARROW);

    for (Path target : List.of(Paths.get("../_shared/definitions.yml"), shared)) {
      link("root/receipt/definitions.yml", target);
      assertNarrowUsed(generate(direct));
      assertNarrowUsed(generate(linked));
      Files.delete(dir.resolve("root/receipt/definitions.yml"));
    }
  }

  @Test
  void withNoNameAnAbsoluteLinkOutOfTheRootIsRefused() throws IOException {
    link("root/receipt/definitions.yml", write("outside/definitions.yml", NARROW));

    assertEscape(generate(client().templates(root()).build()));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "../../outside/definitions.yml",
        "../../root-evil/definitions.yml",
        "../hop/definitions.yml",
        "../../outside"
      })
  void withNoNameALinkOutOfTheRootIsRefused(String target) throws IOException {
    write("outside/definitions.yml", NARROW);
    write("root-evil/definitions.yml", NARROW);
    link("root/hop", Paths.get("../outside"));
    link("root/receipt/definitions.yml", Paths.get(target));

    assertEscape(generate(client().templates(root()).build()));
  }

  @ParameterizedTest
  // Nowhere, to itself, through a file, and to a directory in the root.
  @ValueSource(
      strings = {
        "nowhere.yml",
        "../../outside/nowhere.yml",
        "definitions.yml",
        "templates.yml/definitions.yml",
        "../receipt"
      })
  void withNoNameALinkThatLeadsToNoFileIsNoDefinitions(String target) throws IOException {
    link("root/receipt/definitions.yml", Paths.get(target));

    assertNothingUndeclared(generate(client().templates(root()).build()));
  }

  @Test
  void withNoNameADirectoryIsNoDefinitions() throws IOException {
    Files.createDirectory(dir.resolve("root/receipt/definitions.yml"));

    assertNothingUndeclared(generate(client().templates(root()).build()));
  }

  @Test
  void aNullNameIsNotSet() throws IOException {
    write("root/receipt/definitions.yml", NARROW);

    assertNarrowUsed(generateWith(null));
  }

  // ---- A name set -------------------------------------------------------------

  @Test
  void theNamedFileIsUsed() throws IOException {
    write("root/receipt/definitions.json", NARROW);

    assertNarrowUsed(generateWith("definitions.json"));
  }

  @Test
  void aTemplateKeepingToWhatTheNamedFileDeclaresRenders() throws IOException {
    write("root/receipt/definitions.json", WIDE);

    assertNothingUndeclared(generateWith("definitions.json"));
  }

  @Test
  void aDefinitionsYmlBesideTheNamedFileIsIgnored() throws IOException {
    write("root/receipt/definitions.json", NARROW);
    write("root/receipt/definitions.yml", WIDE);

    assertNarrowUsed(generateWith("definitions.json"));
  }

  @Test
  void aMissingNamedFileDoesNotFallBackToDefinitionsYml() throws IOException {
    write("root/receipt/definitions.yml", WIDE);

    assertUnreadable(generateWith("definitions.json"), "definitions.json", NO_SUCH_FILE);
  }

  @Test
  void definitionsYmlIsRequiredOnceItIsNamed() {
    // Naming the default is how an application says "required".
    assertUnreadable(generateWith("definitions.yml"), "definitions.yml", NO_SUCH_FILE);
  }

  @Test
  void theTemplateIsReportedFirstWhenNeitherFileCanBeRead() throws IOException {
    Files.delete(dir.resolve("root/receipt/templates.yml"));

    Failure failure = generateWith("definitions.json").failure();

    assertEquals(Step.GENERATE, failure.step());
    assertEquals("template_unreadable", failure.kind());
    assertEquals("the template could not be read", failure.message());
    assertEquals("io", failure.cause().kind());
  }

  // ---- A named file that cannot be read ---------------------------------------
  // The gate runs as root, which ignores permission bits, so "unreadable" is made out of other
  // things than a mode.

  private static final String NO_SUCH_FILE = "java.nio.file.NoSuchFileException: ";

  private static final String NOT_REGULAR = "the file is not a regular file";

  private static final String NOT_UTF8 = "the file is not valid UTF-8";

  @Test
  void aDirectoryIsUnreadable() throws IOException {
    Files.createDirectories(dir.resolve("root/receipt/definitions.json"));

    assertUnreadable(generateWith("definitions.json"), "definitions.json", NOT_REGULAR);
  }

  @Test
  void aLinkToADirectoryInTheRootIsUnreadable() throws IOException {
    link("root/receipt/definitions.json", Files.createDirectories(dir.resolve("root/_shared")));

    assertUnreadable(generateWith("definitions.json"), "definitions.json", NOT_REGULAR);
  }

  @Test
  void aLinkToTheRootItselfIsUnreadable() throws IOException {
    link("root/receipt/definitions.json", Paths.get(".."));

    assertUnreadable(generateWith("definitions.json"), "definitions.json", NOT_REGULAR);
  }

  @Test
  void aNameJavaCannotMakeAPathOfIsUnreadable() {
    // An unpaired surrogate has no bytes in any file name.
    assertUnreadable(
        generateWith("a\uD800.json"), "a\uD800.json", "java.nio.file.InvalidPathException: ");
  }

  @Test
  void aFifoIsRefusedWithoutBeingOpened() throws Exception {
    // Opening a FIFO nobody writes to blocks, so it has to be refused unopened.
    String fifo = dir.resolve("root/receipt/definitions.json").toString();
    assertEquals(0, new ProcessBuilder("mkfifo", fifo).start().waitFor());
    ShojikuClient client = client().templates(root()).definitionsFile("definitions.json").build();

    Result<DocumentArtifact> result =
        assertTimeoutPreemptively(Duration.ofSeconds(10), () -> generate(client));

    assertUnreadable(result, "definitions.json", NOT_REGULAR);
  }

  @Test
  void aSocketIsUnreadable() throws IOException {
    try (ServerSocketChannel socket = ServerSocketChannel.open(StandardProtocolFamily.UNIX)) {
      socket.bind(UnixDomainSocketAddress.of(dir.resolve("root/receipt/d.sock")));

      assertUnreadable(generateWith("d.sock"), "d.sock", NOT_REGULAR);
    }
  }

  @Test
  void theNameEchoedBackIsBounded() {
    assertUnreadable(generateWith("x".repeat(100)), "x".repeat(80), NO_SUCH_FILE);
  }

  @ParameterizedTest
  // The second has nothing outside the root to have resolved to.
  @ValueSource(strings = {"nowhere.json", "../../outside/nowhere.json"})
  void aDanglingLinkIsUnreadable(String target) throws IOException {
    link("root/receipt/definitions.json", Paths.get(target));

    assertUnreadable(generateWith("definitions.json"), "definitions.json", NO_SUCH_FILE);
  }

  @Test
  void aLinkThatNeverEndsIsUnreadable() throws IOException {
    link("root/receipt/definitions.json", Paths.get("definitions.json"));

    assertUnreadable(
        generateWith("definitions.json"),
        "definitions.json",
        "java.nio.file.FileSystemException: ");
  }

  @Test
  void aFileInShiftJisIsUnreadable() throws IOException {
    writeBytes("root/receipt/definitions.json", NARROW.getBytes(Charset.forName("Shift_JIS")));

    assertUnreadable(generateWith("definitions.json"), "definitions.json", NOT_UTF8);
  }

  @Test
  void aFileInUtf16WithAByteOrderMarkIsUnreadable() throws IOException {
    writeBytes(
        "root/receipt/definitions.json", ("\uFEFF" + NARROW).getBytes(StandardCharsets.UTF_16LE));

    assertUnreadable(generateWith("definitions.json"), "definitions.json", NOT_UTF8);
  }

  @Test
  void aFileInUtf8WithAByteOrderMarkIsUsed() throws IOException {
    write("root/receipt/definitions.json", "\uFEFF" + NARROW);

    assertNarrowUsed(generateWith("definitions.json"));
  }

  // ---- A named file that is a link --------------------------------------------

  @Test
  void aRelativeLinkToAFileElsewhereInTheRootIsFollowed() throws IOException {
    write("root/_shared/definitions.json", NARROW);
    link("root/receipt/definitions.json", Paths.get("../_shared/definitions.json"));

    assertNarrowUsed(generateWith("definitions.json"));
  }

  @Test
  void anAbsoluteLinkToAFileElsewhereInTheRootIsFollowed() throws IOException {
    link("root/receipt/definitions.json", write("root/_shared/definitions.json", NARROW));

    assertNarrowUsed(generateWith("definitions.json"));
  }

  @Test
  void parentSegmentsInTheLinkApplyWhereTheLinkBeforeThemLanded() throws IOException {
    Path deep = Files.createDirectories(dir.resolve("root/nested/deep"));
    write("root/nested/definitions.json", NARROW);
    link("root/hop", deep);
    link("root/receipt/definitions.json", Paths.get("../hop/../definitions.json"));

    assertNarrowUsed(generateWith("definitions.json"));
  }

  @ParameterizedTest
  @MethodSource("linksOutOfTheRoot")
  void aLinkOutOfTheRootIsRefused(String target, String name) throws IOException {
    link("root/receipt/" + name, write(target, NARROW));

    assertEscape(generateWith(name));
  }

  static Stream<Arguments> linksOutOfTheRoot() {
    return Stream.of(
        Arguments.of("outside/definitions.json", "definitions.json"),
        Arguments.of("outside/definitions.yml", "definitions.yml"),
        Arguments.of("root-evil/definitions.json", "definitions.json"));
  }

  @Test
  void aLinkToADirectoryOutOfTheRootIsRefused() throws IOException {
    link("root/receipt/definitions.json", Files.createDirectories(dir.resolve("outside")));

    assertEscape(generateWith("definitions.json"));
  }

  // ---- The shape of the root, and the links of a template ---------------------

  @Test
  void aRelativeRootAdmitsAnAbsoluteLinkInsideIt() throws IOException {
    link("root/receipt/definitions.json", write("root/_shared/definitions.json", NARROW));
    Path relative = Paths.get("").toAbsolutePath().relativize(dir.resolve("root"));

    assertNarrowUsed(
        generate(client().templates(relative + "/").definitionsFile("definitions.json").build()));
  }

  @Test
  void theRootMayBeTheWorkingDirectory() throws IOException {
    // Java cannot move its working directory, so the template goes into the one directory of it
    // that is the build's own: `target` is the template's name, and `.` is the root.
    Path template = Paths.get("target", "templates.yml");
    Path definitions = Paths.get("target", "definitions.json");
    Files.writeString(template, TEMPLATE);
    try {
      Files.writeString(definitions, NARROW);
      ShojikuClient client = client().templates(".").definitionsFile("definitions.json").build();

      assertNarrowUsed(client.generate("target", PARAMS));
    } finally {
      Files.deleteIfExists(definitions);
      Files.delete(template);
    }
  }

  @Test
  void aTemplateLinkThatLeavesTheRootThroughAnotherLinkIsRefused() throws IOException {
    Path outside = Files.createDirectories(dir.resolve("outside/sub")).getParent();
    Files.writeString(outside.resolve("sub/templates.yml"), TEMPLATE);
    link("root/hop", outside);
    link("root/linked", Paths.get("hop/sub"));

    assertEquals(
        "template_escapes_root",
        client().templates(root()).build().generate("linked", PARAMS).failure().kind());
  }

  @Test
  void anAbsoluteTemplateLinkIntoARootWhoseParentIsALinkIsUsed() throws IOException {
    write("real/root/shared/templates.yml", TEMPLATE);
    link("current", dir.resolve("real"));
    link("real/root/linked", dir.resolve("real/root/shared"));

    assertNothingUndeclared(
        client()
            .templates(dir.resolve("current/root").toString())
            .build()
            .generate("linked", PARAMS));
  }

  @ParameterizedTest
  @ValueSource(strings = {"..shared", "hop/../x"})
  void aTemplateLinkThatStaysInsideTheRootIsUsed(String target) throws IOException {
    Files.createDirectories(dir.resolve("root/nested/deep"));
    write("root/nested/x/templates.yml", TEMPLATE);
    write("root/..shared/templates.yml", TEMPLATE);
    link("root/hop", dir.resolve("root/nested/deep"));
    link("root/linked", Paths.get(target));

    assertNothingUndeclared(client().templates(root()).build().generate("linked", PARAMS));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "../../outside/templates.yml",
        "../../root-evil/templates.yml",
        "../hop/templates.yml",
        "../../outside",
        ABSOLUTE
      })
  void aTemplateFileThatLinksOutOfTheRootIsRefused(String target) throws IOException {
    Path outside = write("outside/templates.yml", TEMPLATE);
    write("root-evil/templates.yml", TEMPLATE);
    link("root/hop", Paths.get("../outside"));
    Files.delete(dir.resolve("root/receipt/templates.yml"));
    link("root/receipt/templates.yml", target.equals(ABSOLUTE) ? outside : Paths.get(target));
    // Out of the root too, and not what is reported: templates.yml comes first.
    link("root/receipt/definitions.yml", outside);

    Result<DocumentArtifact> result = generate(client().templates(root()).build());

    assertEquals(List.of(), result.diagnostics());
    assertEquals(Step.GENERATE, result.failure().step());
    assertEquals("template_escapes_root", result.failure().kind());
    assertEquals("the template resolves outside the template root", result.failure().message());
    assertNull(result.failure().cause());
  }

  @ParameterizedTest
  @ValueSource(strings = {"../_shared/templates.yml", ABSOLUTE})
  void aTemplateFileThatLinksInsideTheRootIsUsed(String target) throws IOException {
    Path shared = write("root/_shared/templates.yml", TEMPLATE);
    Files.delete(dir.resolve("root/receipt/templates.yml"));
    link("root/receipt/templates.yml", target.equals(ABSOLUTE) ? shared : Paths.get(target));
    link("current", Paths.get("root"));

    assertNothingUndeclared(generate(client().templates(root()).build()));
    assertNothingUndeclared(
        generate(client().templates(dir.resolve("current").toString()).build()));
  }

  @ParameterizedTest
  @ValueSource(strings = {"../../outside/templates.yml", "templates.yml"})
  void aTemplateFileWhoseLinkLeadsNowhereIsUnreadable(String target) throws IOException {
    Files.delete(dir.resolve("root/receipt/templates.yml"));
    link("root/receipt/templates.yml", Paths.get(target));

    Failure failure = generate(client().templates(root()).build()).failure();

    assertEquals(Step.GENERATE, failure.step());
    assertEquals("template_unreadable", failure.kind());
    assertEquals("the template could not be read", failure.message());
    assertEquals("io", failure.cause().kind());
  }

  static Stream<Arguments> linksThatMove() {
    return Stream.of(
        Arguments.of("current", null),
        Arguments.of("current", "definitions.yml"),
        Arguments.of("one/receipt", "definitions.yml"));
  }

  @ParameterizedTest
  @MethodSource("linksThatMove")
  void whereALinkLedIsKeptToWhenItMovesMeanwhile(String moved, String definitionsFile)
      throws Exception {
    // A release switch: a link moves to an empty directory while a template is being read, and the
    // rest still comes from where the link led at first.
    write("one/first/definitions.yml", WIDE);
    Files.createDirectory(dir.resolve("empty"));
    Files.createDirectory(dir.resolve("one/empty"));
    link("one/receipt", Paths.get("first"));
    link("current", Paths.get("one"));
    String fifo = dir.resolve("one/first/templates.yml").toString();
    assertEquals(0, new ProcessBuilder("mkfifo", fifo).start().waitFor());
    String current = dir.resolve("current").toString();
    ShojikuClient client = client().templates(current).definitionsFile(definitionsFile).build();

    // Reading a FIFO waits for its writer, which moves the link first.
    Process writer =
        new ProcessBuilder(
                "sh",
                "-c",
                "exec 3>\"$1\"; ln -sfn empty \"$2\"; cat \"$3\" >&3",
                "sh",
                fifo,
                dir.resolve(moved).toString(),
                dir.resolve("root/receipt/templates.yml").toString())
            .start();
    try {
      assertNothingUndeclared(
          assertTimeoutPreemptively(Duration.ofSeconds(10), () -> generate(client)));
      assertEquals(Paths.get("empty"), Files.readSymbolicLink(dir.resolve(moved)));
    } finally {
      writer.destroy();
    }
  }

  // ---- Where the name comes from ----------------------------------------------

  @Test
  void theConfiguredNameIsTakenWhenTheClientIsGivenNone() throws IOException {
    write("root/receipt/narrow.json", NARROW);
    Configuration.configure(config -> config.withDefinitionsFile("narrow.json"));

    assertNarrowUsed(generate(client().templates(root()).build()));
  }

  @Test
  void theClientsOwnNameBeatsTheConfiguredOne() throws IOException {
    write("root/receipt/narrow.json", NARROW);
    write("root/receipt/wide.json", WIDE);
    Configuration.configure(config -> config.withDefinitionsFile("narrow.json"));

    assertNothingUndeclared(generateWith("wide.json"));
  }

  @Test
  void aStrictClientUsesTheName() throws IOException {
    write("root/receipt/narrow.json", NARROW);

    assertNarrowUsed(
        generate(client().templates(root()).definitionsFile("narrow.json").strict(true).build()));
  }

  @Test
  void theNameSurvivesEveryOtherDerivationAndAMerge() {
    Config named =
        Config.empty()
            .withDefinitionsFile("a.json")
            .withTemplates("/t")
            .withFontDirs(List.of("/f"))
            .withLocaleDirs(List.of("/l"))
            .withLang("ja-JP")
            .withLibrary("/lib.so")
            .withLogger(message -> {})
            .withStrict(true)
            .withProviders(Map.of())
            .withEnv(false);

    assertEquals("a.json", named.definitionsFile());
    assertEquals("a.json", named.merge(Config.empty()).definitionsFile());
    assertEquals(
        "b.json", named.merge(Config.empty().withDefinitionsFile("b.json")).definitionsFile());
    assertEquals("/t", named.withDefinitionsFile("b.json").templates());
    assertNull(Config.empty().definitionsFile());
  }

  // ---- Names it refuses -------------------------------------------------------
  // The name is an application's setting rather than a request, so a bad one is misuse, raised
  // where the client is built: before the engine is opened, and whether or not a template root is
  // configured.

  static Stream<Arguments> unusableNames() {
    return Stream.of(
        Arguments.of("/etc/passwd", "/etc/passwd", SEPARATOR),
        Arguments.of("C:\\Windows\\system32", "C:\\Windows\\system32", SEPARATOR),
        Arguments.of("C:receipt", "C:receipt", DRIVE),
        Arguments.of("\\\\host\\share", "\\\\host\\share", SEPARATOR),
        Arguments.of("../definitions.yml", "../definitions.yml", SEPARATOR),
        Arguments.of("receipt/../../etc", "receipt/../../etc", SEPARATOR),
        Arguments.of("business/receipt", "business/receipt", SEPARATOR),
        Arguments.of("business\\receipt", "business\\receipt", SEPARATOR),
        Arguments.of("rec\0eipt", "receipt", CONTROL),
        Arguments.of("receipt\nextra", "receiptextra", CONTROL),
        Arguments.of("rec\u007feipt", "receipt", CONTROL),
        // Nothing is left of this one either; the control character is said first.
        Arguments.of("..\n", "..", CONTROL),
        Arguments.of("CON", "CON", DEVICE),
        Arguments.of("nul", "nul", DEVICE),
        Arguments.of("PRN.yml", "PRN.yml", DEVICE),
        Arguments.of("COM1", "COM1", DEVICE),
        Arguments.of("LPT9", "LPT9", DEVICE),
        Arguments.of("CON.", "CON.", DEVICE),
        Arguments.of("CON ", "CON ", DEVICE),
        Arguments.of(".", ".", NOTHING_LEFT),
        Arguments.of("..", "..", NOTHING_LEFT),
        Arguments.of("...", "...", NOTHING_LEFT),
        Arguments.of(". . ", ". . ", NOTHING_LEFT),
        Arguments.of(".\u3000", ".\u3000", NOTHING_LEFT),
        Arguments.of("x".repeat(200) + "/", "x".repeat(80), SEPARATOR));
  }

  @ParameterizedTest
  @MethodSource("unusableNames")
  void anUnusableNameIsMisuse(String name, String echoed, String reason) {
    UsageException error = assertThrows(UsageException.class, () -> refused(name));

    assertEquals("`" + echoed + "` is not a definitions file name: " + reason, error.getMessage());
  }

  @ParameterizedTest
  // One list of blanks for every SDK, rather than each language's own.
  @ValueSource(strings = {"", "   ", " \t\n\013\f\r", "\u3000\u3000"})
  void aBlankNameIsEmpty(String name) {
    UsageException error = assertThrows(UsageException.class, () -> refused(name));

    assertEquals("a definitions file name must not be empty", error.getMessage());
  }

  // U+2003 is not in the list, though the language counts it as white space.
  @Test
  void aNameOfOnlyAnEmSpaceIsNotBlank() {
    assertUnreadable(generateWith("\u2003"), "\u2003", NO_SUCH_FILE);
  }

  @Test
  void aConfiguredNameIsRefusedWhenAClientIsBuiltNotWhenItIsSet() {
    Configuration.configure(config -> config.withDefinitionsFile(".."));

    UsageException error = assertThrows(UsageException.class, () -> refused(null));

    assertEquals("`..` is not a definitions file name: " + NOTHING_LEFT, error.getMessage());
  }

  @Test
  void aUsableNameGetsAsFarAsTheEngine() {
    // The control for the refusals above: the same client goes on to look for the engine.
    assertThrows(LibraryNotFoundException.class, () -> refused("definitions.json"));
  }

  // What the rules above must not catch: dots and spaces are refused only when nothing else is
  // there.
  @ParameterizedTest
  @ValueSource(strings = {".definitions", "..definitions.json", "my definitions.json", "定義.json"})
  void aNameWithMoreThanDotsAndSpacesIsAccepted(String name) throws IOException {
    write("root/receipt/" + name, NARROW);

    assertNarrowUsed(generateWith(name));
  }

  private static final Map<String, Object> PARAMS =
      Map.of("customer", Map.of("name", "Yamada Shoji K.K.", "rank", "gold"));

  private static void refused(String name) {
    ShojikuClient.builder().library("/nonexistent").env(false).definitionsFile(name).build();
  }

  private static Result<DocumentArtifact> generate(ShojikuClient client) {
    return client.generate("receipt", PARAMS);
  }

  private Result<DocumentArtifact> generateWith(String definitionsFile) {
    return generate(client().templates(root()).definitionsFile(definitionsFile).build());
  }

  private static void assertNarrowUsed(Result<DocumentArtifact> result) {
    assertTrue(result.failed());
    assertEquals("document", result.failure().kind());
    assertEquals(
        List.of("params_unknown_key null warning", "unknown_data_key sections.body.items[0] error"),
        result.diagnostics().stream()
            .map(d -> d.code() + " " + d.path() + " " + d.severity())
            .toList());
  }

  private static void assertNothingUndeclared(Result<DocumentArtifact> result) {
    assertTrue(result.success(), () -> String.valueOf(result.failure()));
    assertEquals(List.of(), result.diagnostics());
  }

  // The cause's text is this SDK's own, so only how it starts is pinned.
  private static void assertUnreadable(
      Result<DocumentArtifact> result, String name, String reason) {
    assertTrue(result.failed());
    assertEquals(List.of(), result.diagnostics());
    Failure failure = result.failure();
    assertEquals(Step.GENERATE, failure.step());
    assertEquals("definitions_unreadable", failure.kind());
    assertEquals("the definitions file `" + name + "` could not be read", failure.message());
    Failure cause = failure.cause();
    assertEquals(Step.GENERATE, cause.step());
    assertEquals("io", cause.kind());
    assertTrue(cause.message().startsWith(reason), cause.message());
    assertNull(cause.cause());
  }

  private static void assertEscape(Result<DocumentArtifact> result) {
    assertTrue(result.failed());
    assertEquals(List.of(), result.diagnostics());
    Failure failure = result.failure();
    assertEquals(Step.GENERATE, failure.step());
    assertEquals("definitions_escapes_root", failure.kind());
    assertEquals("the definitions file resolves outside the template root", failure.message());
    assertNull(failure.cause());
  }

  private String root() {
    return dir.resolve("root").toString();
  }

  private Path write(String path, String content) throws IOException {
    return writeBytes(path, content.getBytes(StandardCharsets.UTF_8));
  }

  private Path writeBytes(String path, byte[] content) throws IOException {
    Path file = dir.resolve(path);
    Files.createDirectories(file.getParent());
    return Files.write(file, content);
  }

  private void link(String path, Path target) throws IOException {
    Path link = dir.resolve(path);
    Files.createDirectories(link.getParent());
    Files.createSymbolicLink(link, target);
  }
}
