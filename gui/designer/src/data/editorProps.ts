// The host-facing surface of the data-item editor, kept beside the shell so the
// props a host wires are readable without the composition around them (the same
// split the Designer's own `props.ts` uses).
//
// Optionality carries meaning here: an ABSENT callback disarms its affordance
// (no `onDefinitionEdit` = definitions are not editable at all), while a
// boolean flag narrows an armed one (`sampleDataReadOnly` on a mounted host
// keeps definitions editable while the engineer-owned params are not).

import type { Op } from '@shojiku/designer-core';
import type { FormatCatalog } from '../engine/types';
import type { FieldTarget } from '../palette/model';
import type { ValueSynth } from '../sample/synth';
import type { DefsNode } from './defsTree';
import type { RestructureRefusal } from './renamePlan';
import type { VariantControls } from './VariantBar';

/** Why an edit of the definitions changed nothing: the edit list would grow
 * past `MAX_DEFS_EDITS`, or a YAML alias is in the way. */
export type DefsEditRefusal = Extract<RestructureRefusal, 'edit_cap' | 'aliased'>;

export interface DataEditorViewProps {
  /** The EFFECTIVE definitions text (engineer file or workshop mode stub, with any
   * in-session edits already applied). Empty string = no definitions yet. */
  readonly definitions: string;
  /** The active variant's params JSON (the sample values). */
  readonly params: string;
  /** The current template YAML — the used/unused correlation reads its bindings. */
  readonly templateText: string;
  /** Report a CST-preserving definition edit (metadata set/clear, or an
   * add-field putValue). Absent = definitions not editable here. The refusal
   * comes back when nothing changed. */
  readonly onDefinitionEdit?: (op: Op) => DefsEditRefusal | null;
  /** Report a params edit (a sample value / row change). */
  readonly onParamsChange: (params: string) => void;
  /** Sample data read-only (a mounted host's engineer-owned params). Definitions
   * stay editable regardless. */
  readonly sampleDataReadOnly?: boolean;
  /** The edited definitions save to a PROJECT-scoped store (a mounted host): one
   * save changes what every template in the project validates against. When set
   * (and definitions are editable), the editor shows the impact-scope hint. */
  readonly definitionsProjectScoped?: boolean;
  /** The definitions were INFERRED from the sample data (workshop mode — no
   * engineer file). When set, the editor says so above the edited node. */
  readonly definitionsInferred?: boolean;
  readonly synth?: ValueSynth;
  readonly locale?: string;
  /** The document engine locale — the offset a new/offset-less datetime attaches. */
  readonly engineLocale?: string;
  readonly variants?: VariantControls;
  /** Panel-local sample undo (separate from the template ⌘Z). */
  readonly canUndo?: boolean;
  readonly onUndo?: () => void;
  /** The DEFINITION undo: the template's own undo stack (definitions edits
   * ride it), enabled while its newest step is a definitions one. Present when
   * definitions are editable; shown in the left rail so it is reachable with no
   * field selected and stays available on a mounted host where the sample is
   * read-only but the definitions are not. */
  readonly canUndoDefinition?: boolean;
  /** Returning `false` says nothing was taken back; a keys path says where an
   * undone rename put the node back (it stays selected). */
  readonly onUndoDefinition?: () => boolean | readonly string[] | undefined;
  /** What the definitions undo would take back, when it is a rename or a
   * delete (the undo control's description). */
  readonly undoDefinitionHint?: string;
  /** Rename / delete a data item with everything it carries — this template's
   * references and every sample variant's key (`useDefsRestructure`). Absent =
   * no rename / delete controls. */
  readonly restructure?: RestructureHost;
  /** The engine's format catalog for this document — what each display variant
   * renders, for a field's default display format and its samples. Absent = the
   * pickers offer no variants and show no samples. */
  readonly formatCatalog?: DataFormatCatalog;
  /** Open with this field already selected (entered from its own gear). The
   * view mounts fresh every time it opens — `EditorBody` swaps the whole grid
   * out — so this seeds the selection once and the user is free to navigate
   * away afterwards. A target naming a field the definitions do not carry
   * simply selects nothing. */
  readonly initialSelection?: FieldTarget;
  readonly onClose: () => void;
}

/** The format catalog as the editor reads it (`useFormatCatalog`): the
 * document's own, and one as if the document's currency were another code — a
 * field with its own currency is sampled in that currency. */
export interface DataFormatCatalog {
  readonly catalog: FormatCatalog | null;
  readonly atCurrency: (code: string) => Promise<FormatCatalog | null>;
}

/** The host's rename / delete over the three documents; each returns the
 * refusal when nothing changed. */
export interface RestructureHost {
  readonly rename: (node: DefsNode, name: string) => RestructureRefusal | null;
  readonly remove: (node: DefsNode) => RestructureRefusal | null;
}
