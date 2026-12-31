package jp.kengos.shojiku;

import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * The {@code limits} setting, as the options document a render hands the engine.
 *
 * <p>A calculation over the configured value. The keys and the ranges are the engine's: it knows
 * which limits it has, and its message for a wrong one is what the application sees, at the first
 * render.
 */
final class Limits {

  private Limits() {}

  /**
   * The options document, or null when nothing is set.
   *
   * <p>Written once, when the client is built, so a map changed afterwards changes no client.
   */
  static byte[] options(Map<String, Long> configured) {
    if (configured == null || configured.isEmpty()) {
      return null;
    }
    return Json.write(Map.of("limits", configured)).getBytes(StandardCharsets.UTF_8);
  }
}
