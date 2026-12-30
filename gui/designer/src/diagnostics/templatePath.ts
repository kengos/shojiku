// The one answer to "where in the template is this diagnostic about": the path
// a click may select and a fix may read. A diagnostic's `path` is not always
// one, so whatever hands it to the document asks here first.

import { parsePath } from '@shojiku/designer-core';
import type { Diagnostic } from '../engine/types';

/** The diagnostic's `path` when it is a node path of the template. A path into
 * the params or the definitions (`args.what`) is a data key, and the document
 * throws on one the path grammar refuses (`.`, or one the engine cut). */
export function templatePath({ path, args }: Diagnostic): string | undefined {
  if (path === undefined || args.what === 'params' || args.what === 'definitions') {
    return undefined;
  }
  try {
    parsePath(path);
  } catch {
    return undefined;
  }
  return path;
}
