package jp.kengos.shojiku;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Predicate;
import java.util.regex.Pattern;

/**
 * Which names are one plain file-system segment on EVERY platform.
 *
 * <p>A calculation and nothing else: a name goes in, and the explanation of why it is refused — or
 * null — comes out. What a refusal MEANS belongs to the caller, and so does the check for a blank
 * name.
 *
 * <p>THE RULES ARE THE UNION ACROSS PLATFORMS, NOT THE HOST'S. Windows is a first-class target, so
 * a backslash is a separator, {@code C:name} is drive-relative, {@code \\host\share} is a UNC path
 * and CON/NUL are reserved devices — every one of them refused on EVERY platform. A name that is
 * valid on one machine is valid on all of them, which is the only way the same application deploys
 * to both.
 */
final class NameRules {

  /**
   * Reserved DOS device names.
   *
   * <p>Windows resolves these no matter what directory you are in and no matter what extension you
   * append.
   */
  private static final Set<String> DEVICES = buildDevices();

  // A name is ONE segment. Refusing both separators outright subsumes traversal,
  // absolute paths and nested lookups in a single rule — the simplest thing six
  // other SDKs can mirror without drifting.
  private static final Pattern SEPARATORS = Pattern.compile("[/\\\\]");
  private static final Pattern DRIVE_RELATIVE = Pattern.compile("\\A[A-Za-z]:");
  private static final Pattern TRAILING_DOTS_AND_SPACES = Pattern.compile("[.\\s]+\\z");

  /** Each rule, and what a caller is told when it fires. */
  private static final List<Rule> RULES =
      List.of(
          new Rule(
              NameRules::isSeparator,
              "a name is one segment, so `/` and `\\` are never part of it "
                  + "(which is also what makes `..` traversal impossible)"),
          new Rule(NameRules::isControl, "it contains a control character"),
          new Rule(
              NameRules::isDriveRelative,
              "it is drive-relative, which Windows resolves against that drive's current directory"),
          new Rule(NameRules::isDevice, "it is a reserved device name on Windows"));

  private NameRules() {}

  /** Why {@code name} is refused, or null when no rule refuses it. */
  static String refusal(String name) {
    for (Rule rule : RULES) {
      if (rule.fires().test(name)) {
        return rule.explanation();
      }
    }
    return null;
  }

  private static Set<String> buildDevices() {
    Set<String> devices = new java.util.HashSet<>(Set.of("CON", "PRN", "AUX", "NUL"));
    for (int n = 1; n <= 9; n++) {
      devices.add("COM" + n);
      devices.add("LPT" + n);
    }
    return Set.copyOf(devices);
  }

  private static boolean isSeparator(String name) {
    return SEPARATORS.matcher(name).find();
  }

  private static boolean isControl(String name) {
    return name.chars().anyMatch(Character::isISOControl);
  }

  private static boolean isDriveRelative(String name) {
    return DRIVE_RELATIVE.matcher(name).find();
  }

  /**
   * Trailing dots and spaces are STRIPPED by Windows before it resolves a name.
   *
   * <p>So {@code CON.} and {@code "CON "} are the CON device just as {@code CON} is. Without that
   * strip they slip past this rule and are refused later, by containment — still refused, but with
   * a message about a missing template rather than about a reserved name.
   */
  private static boolean isDevice(String name) {
    String stem = TRAILING_DOTS_AND_SPACES.matcher(name.split("\\.", -1)[0]).replaceAll("");
    return DEVICES.contains(stem.toUpperCase(Locale.ROOT));
  }

  private record Rule(Predicate<String> fires, String explanation) {}
}
