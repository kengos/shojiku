package jp.kengos.shojiku;

/**
 * The library loaded but is not one this package can use as asked.
 *
 * <p>It implements a different ABI revision than this package was written against, so its symbols
 * may mean something else, or it is older than the limits a client sets.
 */
public class AbiMismatchException extends ShojikuException {

  /**
   * Creates the exception.
   *
   * @param message what the library lacks, and what was expected
   */
  public AbiMismatchException(String message) {
    super(message);
  }
}
