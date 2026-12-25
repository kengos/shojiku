package jp.kengos.shojiku;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * Resolving a template NAME to the sources behind it.
 *
 * <p>A name is an identifier, never a path. A bundle format will take this lookup over later, so
 * nothing outside this class may assume a directory is how names resolve — callers ask for {@code
 * "receipt_ja"} and get sources back.
 *
 * <p>What a name may look like is {@link NameRules}, the same on every platform.
 */
final class TemplateRoot {

  static final String TEMPLATE_FILE = "templates.yml";
  static final String DEFINITIONS_FILE = "definitions.yml";

  private final String path;

  TemplateRoot(String path) {
    this.path = path;
  }

  String path() {
    return path;
  }

  /** Resolve {@code name}, or throw {@link RejectedException} naming why it will not. */
  Sources resolve(String name) {
    reject(name);
    Path real = contained(Paths.get(path, name));
    return new Sources(
        read(real.resolve(TEMPLATE_FILE)),
        optional(real.resolve(DEFINITIONS_FILE)),
        real.toString());
  }

  private static void reject(String name) {
    if (name == null || name.isBlank()) {
      throw new RejectedException("template_name", "a template name must not be empty");
    }
    String refusal = NameRules.refusal(name);
    if (refusal != null) {
      throw new RejectedException(
          "template_name", "`" + Texts.bounded(name) + "` is not a template name: " + refusal);
    }
  }

  /**
   * The check a name-shape rule cannot make.
   *
   * <p>After following whatever the filesystem has there, is the answer still inside the root? A
   * symlink is what this exists for — it passes every rule above and still points out.
   *
   * <p>The existence check is explicit, so a missing template is named as one rather than falling
   * through to a confusing read error. And the containment test is STRUCTURAL rather than a string
   * prefix compare, which a sibling directory named {@code root-evil} would beat.
   */
  private Path contained(Path directory) {
    Path root;
    Path real;
    try {
      root = Paths.get(path).toRealPath();
      real = directory.toRealPath();
    } catch (IOException | RuntimeException error) {
      throw new RejectedException(
          "template_not_found", "no template by that name", String.valueOf(error.getMessage()));
    }

    if (isInside(real, root)) {
      return real;
    }
    throw new RejectedException(
        "template_escapes_root", "the template resolves outside the template root");
  }

  /** Whether {@code real} is the root or lies under it. Both are resolved paths. */
  private static boolean isInside(Path real, Path root) {
    return real.equals(root) || isUnder(real, root);
  }

  private static boolean isUnder(Path real, Path root) {
    for (Path parent = real.getParent(); parent != null; parent = parent.getParent()) {
      if (parent.equals(root)) {
        return true;
      }
    }
    return false;
  }

  private static String read(Path file) {
    try {
      return Files.readString(file, StandardCharsets.UTF_8);
    } catch (IOException | RuntimeException error) {
      throw new RejectedException(
          "template_unreadable",
          "the template could not be read",
          String.valueOf(error.getMessage()));
    }
  }

  private static String optional(Path file) {
    return Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) || Files.isRegularFile(file)
        ? read(file)
        : null;
  }
}
