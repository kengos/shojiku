package jp.kengos.shojiku;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * Resolving a template NAME to the sources behind it.
 *
 * <p>A name is an identifier, never a path. A bundle format will take this lookup over later, so
 * nothing outside this class may assume a directory is how names resolve — callers ask for {@code
 * "receipt_ja"} and get sources back.
 *
 * <p>What a name may look like is {@link NameRules}, the same on every platform. Which file holds
 * the definitions, and whether it may be missing, is {@link DefinitionsFile}.
 */
final class TemplateRoot {

  static final String TEMPLATE_FILE = "templates.yml";

  private final String path;
  private final DefinitionsFile definitions;

  TemplateRoot(String path, DefinitionsFile definitions) {
    this.path = path;
    this.definitions = definitions;
  }

  String path() {
    return path;
  }

  /**
   * Resolve {@code name}, or throw {@link RejectedException} naming why it will not.
   *
   * <p>The root is followed ONCE, and everything below is looked up in and compared with that
   * answer: a root that is a link may be moved to another release meanwhile, and nothing in the old
   * one has left it.
   */
  Sources resolve(String name) {
    reject(name);
    Path root = realRoot();
    Path real = contained(root, name);
    return new Sources(template(root, real), definitions(root, real), real.toString());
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

  private Path realRoot() {
    try {
      return Paths.get(path).toRealPath();
    } catch (IOException | RuntimeException error) {
      throw notFound(error);
    }
  }

  private static Path contained(Path root, String name) {
    try {
      // Made into a path in here: Java refuses to for a name no file can have.
      return templateInside(root, root.resolve(name));
    } catch (RejectedException refused) {
      throw refused;
    } catch (IOException | RuntimeException error) {
      throw notFound(error);
    }
  }

  private static RejectedException notFound(Exception error) {
    return new RejectedException(
        "template_not_found", "no template by that name", String.valueOf(error.getMessage()));
  }

  private static Path templateInside(Path root, Path file) throws IOException {
    return inside(
        root, file, "template_escapes_root", "the template resolves outside the template root");
  }

  private static Path definitionsInside(Path root, Path file) throws IOException {
    return inside(
        root,
        file,
        "definitions_escapes_root",
        "the definitions file resolves outside the template root");
  }

  /**
   * The check a name-shape rule cannot make.
   *
   * <p>After following whatever the filesystem has there, is the answer still inside the root? A
   * symlink is what this exists for — it passes every rule a name has and still points out.
   *
   * <p>The answer is the resolved path, and the files are opened through it. The containment test
   * is STRUCTURAL rather than a string prefix compare, which a sibling directory named {@code
   * root-evil} would beat.
   *
   * @throws RejectedException when it is outside, as the caller words it
   * @throws IOException when nothing is there, or it cannot be reached
   */
  private static Path inside(Path root, Path file, String kind, String message) throws IOException {
    Path real = file.toRealPath();
    if (!isInside(real, root)) {
      throw new RejectedException(kind, message);
    }
    return real;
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

  private static String template(Path root, Path directory) {
    try {
      return read(templateInside(root, directory.resolve(TEMPLATE_FILE)));
    } catch (IOException | SecurityException error) {
      throw unreadableTemplate(error);
    }
  }

  private static String read(Path real) {
    try {
      return Files.readString(real, StandardCharsets.UTF_8);
    } catch (IOException | RuntimeException error) {
      throw unreadableTemplate(error);
    }
  }

  private static RejectedException unreadableTemplate(Exception error) {
    return new RejectedException(
        "template_unreadable",
        "the template could not be read",
        String.valueOf(error.getMessage()));
  }

  // Outside the root is refused, a directory included. Inside it, anything but a regular file is no
  // definitions, and so is a link that leads nowhere.
  private static String optional(Path root, Path file) {
    Path real;
    try {
      real = definitionsInside(root, file);
    } catch (IOException error) {
      return null;
    }
    return Files.isRegularFile(real) ? read(real) : null;
  }

  private String definitions(Path root, Path directory) {
    return definitions.required()
        ? required(root, directory)
        : optional(root, directory.resolve(definitions.name()));
  }

  // A definitions file the application named. Read through the path the containment check answered
  // for, so what was checked is what is opened.
  private String required(Path root, Path directory) {
    try {
      Path real = definitionsInside(root, directory.resolve(definitions.name()));
      // Asked before opening: opening a FIFO blocks until something writes to it.
      if (!Files.isRegularFile(real)) {
        throw unreadableDefinitions("the file is not a regular file");
      }
      return utf8(Files.readAllBytes(real));
    } catch (CharacterCodingException error) {
      throw unreadableDefinitions("the file is not valid UTF-8");
    } catch (IOException | InvalidPathException | SecurityException error) {
      // The class name too: the message of a file-system exception may be only a path.
      throw unreadableDefinitions(error.toString());
    }
  }

  // The bytes as they are, never guessed at or repaired: a file in another encoding is refused
  // rather than read as damaged text.
  private static String utf8(byte[] bytes) throws CharacterCodingException {
    return StandardCharsets.UTF_8
        .newDecoder()
        .onMalformedInput(CodingErrorAction.REPORT)
        .decode(ByteBuffer.wrap(bytes))
        .toString();
  }

  private RejectedException unreadableDefinitions(String reason) {
    return new RejectedException(
        "definitions_unreadable",
        "the definitions file `" + Texts.bounded(definitions.name()) + "` could not be read",
        reason);
  }
}
