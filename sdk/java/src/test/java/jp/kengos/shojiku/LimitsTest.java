package jp.kengos.shojiku;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.lang.reflect.Field;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * The {@code limits} setting, driven from the client: how large a document may be.
 *
 * <p>The engine checks the keys and the values, so what is asserted here is what reaches it, and
 * what an application sees when it says no.
 */
class LimitsTest extends Fixtures {

  private static final Map<String, Long> NONE = Map.of();

  @Test
  void aLoweredLimitRefusesADocumentAndIsNamed() {
    Result<DocumentArtifact> result = render(2, maxPages(1));

    assertTrue(result.failed());
    assertEquals("document", result.failure().kind());
    Diagnostic overflow =
        result.diagnostics().stream()
            .filter(each -> each.code().equals("page_overflow"))
            .findFirst()
            .orElseThrow();
    assertEquals(1.0, overflow.args().get("max"));
    assertEquals("maxPages", overflow.args().get("setting"));
  }

  @Test
  void aRaisedLimitTakesADocumentOverTheDefault() {
    assertTrue(
        render(501, null).diagnostics().stream()
            .anyMatch(each -> each.code().equals("page_overflow")));
    assertEquals(501, render(501, maxPages(501)).unwrap().pageCount());
  }

  @Test
  void aSourceThatIsNotReadNamesTheLimitAtTheEndOfTheMessage() {
    Result<DocumentArtifact> result = render(2, Map.of("maxTemplateBytes", 100L));

    assertEquals("parse", result.failure().kind());
    assertEquals(
        "template is over a limit: the input is "
            + pages(2).length()
            + " bytes, over the 100-byte input cap (`maxTemplateBytes`)",
        result.failure().message());
  }

  @Test
  void aTemplateOfTheTemplateRootIsLimitedToo() {
    Result<DocumentArtifact> result =
        client().limits(Map.of("maxTemplateBytes", 100L)).build().generate("receipt", null);

    assertTrue(result.failure().message().endsWith("(`maxTemplateBytes`)"));
  }

  @Test
  void theRequestThatCarriesTheSourcesIsLimited() {
    String message = refusal(Map.of("maxRequestBytes", 100L));

    assertTrue(message.startsWith("the engine refused the call (status 4): "), message);
    assertTrue(message.endsWith("100-byte cap (`maxRequestBytes`)\",\"step\":\"call\"}"), message);
  }

  @Test
  void aRaisedLimitTakesARequestOverTheDefault() {
    String params = "{}" + " ".repeat(4 * 1024 * 1024);
    ShojikuClient raised = client().limits(Map.of("maxRequestBytes", 8_388_608L)).build();
    ShojikuClient plain = client().build();

    UsageException error =
        assertThrows(
            UsageException.class, () -> plain.generateSource(pages(2), null, null, params, null));
    assertTrue(error.getMessage().contains("(`maxRequestBytes`)"));
    assertTrue(raised.generateSource(pages(2), null, null, params, null).success());
  }

  @Test
  void limitsThatSetNothingChangeNoByte() {
    byte[] plain = client().build().generateSource(pages(2)).unwrap().bytes();

    assertArrayEquals(plain, render(2, null).unwrap().bytes());
    assertArrayEquals(plain, render(2, NONE).unwrap().bytes());
    assertArrayEquals(plain, render(2, maxPages(2)).unwrap().bytes());
  }

  @Test
  void aMistakeThrowsTheEnginesOwnWords() {
    // The type of the setting leaves no other mistake: a value is a whole number or null, and a map
    // has a key once.
    assertEquals(
        invalidLimit("unknown limit `maxPagez`"),
        refusal(Collections.singletonMap("maxPagez", 1L)));
    assertEquals(invalidLimit("unknown limit `max_pages`"), refusal(Map.of("max_pages", 1L)));
    assertEquals(
        invalidLimit("the limit `maxPages` is 0; it must be from 1 to 4294967294"),
        refusal(maxPages(0)));
    assertEquals(
        invalidLimit("the limit `maxPages` must be a whole number"), refusal(maxPages(-1)));
    assertEquals(
        invalidLimit("the limit `maxPages` must be a whole number"),
        refusal(Collections.singletonMap("maxPages", null)));
  }

  @Test
  void aMistakeIsFoundByTheFirstRenderAndStopsNothingElse() {
    ShojikuClient wrong = client().limits(maxPages(0)).build();

    assertTrue(wrong.engineInfo().containsKey("limits"));
    assertTrue(wrong.sign(rendered(client().build()), signer()).success());
    assertThrows(UsageException.class, () -> wrong.generate("receipt", null));
  }

  @Test
  void aClientKeepsTheLimitsItWasBuiltWith() {
    Map<String, Long> limits = new HashMap<>(maxPages(1));
    ShojikuClient client = client().limits(limits).build();
    limits.put("maxPages", 2L);

    assertTrue(client.generateSource(pages(2)).failed());
  }

  @Test
  void aClientTakesTheConfiguredLimitsUnlessItHasItsOwn() {
    Configuration.configure(config -> config.withLimits(maxPages(1)));

    assertTrue(render(2, null).failed());
    assertTrue(render(2, maxPages(2)).success());
    // The whole set is replaced, so neither of these has `maxPages`.
    assertTrue(render(2, Map.of("maxListEntries", 5L)).success());
    assertTrue(render(2, NONE).success());
  }

  @Test
  void aConfigurationKeepsItsLimitsWhateverElseIsSet() {
    Map<String, Long> limits = maxPages(1);
    Config config =
        Config.empty()
            .withLimits(limits)
            .withTemplates("t")
            .withFontDirs(List.of())
            .withLocaleDirs(List.of())
            .withLang("ja-JP")
            .withLibrary("l")
            .withLogger(null)
            .withStrict(false)
            .withProviders(Map.of())
            .withEnv(false)
            .withDefinitionsFile("d");

    assertEquals(limits, config.limits());
  }

  @Test
  void clientsShareNoLimitsAlsoWhileAllOfThemRender() {
    List<ShojikuClient> clients =
        IntStream.rangeClosed(1, 4)
            .mapToObj(most -> client().limits(maxPages(most)).build())
            .toList();

    List<Boolean> made =
        IntStream.range(0, 20)
            .parallel()
            .mapToObj(index -> clients.get(index % 4).generateSource(pages(3)).success())
            .toList();

    assertEquals(IntStream.range(0, 20).mapToObj(index -> index % 4 >= 2).toList(), made);
  }

  @Test
  void anOlderLibraryRendersAsBeforeForAClientThatSetsNone(@TempDir Path directory)
      throws IOException {
    String library = olderLibrary(directory);

    assertArrayEquals(
        render(2, null).unwrap().bytes(),
        client().library(library).build().generateSource(pages(2)).unwrap().bytes());
    assertTrue(client().library(library).limits(NONE).build().generateSource(pages(2)).success());
  }

  @Test
  void anOlderLibraryIsRefusedWithWhatToDoAboutItForAClientThatSetsOne(@TempDir Path directory)
      throws IOException {
    String library = olderLibrary(directory);
    ShojikuClient client = client().library(library).limits(maxPages(2)).build();

    AbiMismatchException error =
        assertThrows(AbiMismatchException.class, () -> client.generateSource(pages(2)));

    assertEquals(
        library
            + " does not advertise `capi.limits`, so it cannot take `limits`. "
            + "Use an engine library of the same version as this package, or a newer one.",
        error.getMessage());
  }

  @Test
  void theEngineIsAskedOnceForAClientThatRendersSeveralTimes() throws ReflectiveOperationException {
    ShojikuClient client = client().limits(maxPages(2)).build();
    AtomicInteger asked = questions(client);

    for (int render = 0; render < 3; render++) {
      assertTrue(client.generateSource(pages(2)).success());
    }

    assertEquals(1, asked.get());
  }

  @Test
  void theEngineIsAskedAgainAfterARefusal(@TempDir Path directory)
      throws IOException, ReflectiveOperationException {
    ShojikuClient client = client().library(olderLibrary(directory)).limits(maxPages(2)).build();
    AtomicInteger asked = questions(client);

    assertThrows(AbiMismatchException.class, () -> client.generateSource(pages(2)));
    assertThrows(AbiMismatchException.class, () -> client.generateSource(pages(2)));

    assertEquals(2, asked.get());
  }

  /**
   * How often {@code client} asks what its engine can do from here on, counted where the call
   * crosses: its bound library is replaced by one that counts and passes every call on.
   */
  private static AtomicInteger questions(ShojikuClient client) throws ReflectiveOperationException {
    AtomicInteger asked = new AtomicInteger();
    Field engine = ShojikuClient.class.getDeclaredField("engine");
    Field bound = Engine.class.getDeclaredField("bound");
    engine.setAccessible(true);
    bound.setAccessible(true);
    Object original = bound.get(engine.get(client));
    bound.set(
        engine.get(client),
        Proxy.newProxyInstance(
            ShojikuLibrary.class.getClassLoader(),
            new Class<?>[] {ShojikuLibrary.class},
            (proxy, method, arguments) -> {
              if (method.getName().equals("shojiku_engine_info")) {
                asked.incrementAndGet();
              }
              return method.invoke(original, arguments);
            }));
    return asked;
  }

  /** One item to a page: an item is 25 pt high and the flow is 30. */
  private static String pages(int count) {
    return "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n"
        + "    box: { x: 0, y: 0, w: 400, h: 30 }\n    items:\n"
        + "      - { type: text, text: x, box: { h: 25 } }\n".repeat(count);
  }

  private static Map<String, Long> maxPages(long most) {
    return Map.of("maxPages", most);
  }

  private static Result<DocumentArtifact> render(int count, Map<String, Long> limits) {
    return client().limits(limits).build().generateSource(pages(count));
  }

  private static String refusal(Map<String, Long> limits) {
    return assertThrows(UsageException.class, () -> render(2, limits)).getMessage();
  }

  private static String invalidLimit(String message) {
    return "the engine refused the call (status 3): {\"kind\":\"invalid_limit\",\"message\":\""
        + message
        + "\",\"step\":\"request\"}";
  }

  /**
   * The real library with the capability and the function under other names of the same length:
   * neither is found in it, as in an older one.
   */
  private static String olderLibrary(Path directory) throws IOException {
    // Latin-1 maps each byte to one character and back.
    String contents = Files.readString(Path.of(LIBRARY), StandardCharsets.ISO_8859_1);
    assertTrue(contents.contains("capi.limits") && contents.contains("shojiku_render_with\0"));
    Path path = directory.resolve(Path.of(LIBRARY).getFileName());
    Files.writeString(
        path,
        contents
            .replace("capi.limits", "capi.limitz")
            .replace("shojiku_render_with\0", "shojiku_render_wixh\0"),
        StandardCharsets.ISO_8859_1);
    return path.toString();
  }
}
