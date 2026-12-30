// The five screens the number fields are on, each over a real editor.
//
// What the rest of the Designer hands these screens is fixed here and nowhere
// else, so a row says only which document is open and what is selected in it: the
// last render laid every item out as a box of 9pt, the canvas grid is off, the
// data item `n` is a number (of the document, and of each of its `rows`), and the
// engine has every capability.

import { Editor, MAX_TEMPLATE_BYTES, type OpError } from '@shojiku/designer-core';
import { act, render } from '@testing-library/react';
import { type ReactElement, useEffect, useState } from 'react';
import { DataEditorView } from '../../data/DataEditorView';
import { type EditorController, useEditor } from '../../editor/useEditor';
import { I18nProvider } from '../../i18n/context';
import { DocumentSettingsPage } from '../../panel/DocumentSettingsPage';
import { buildStyleFloor } from '../../panel/engineDefaults';
import { PropertyPanel } from '../../panel/PropertyPanel';
import type { PlacementGeometry } from '../../panel/placementGeometry';
import { TableColumnSheet } from '../../panel/TableColumnSheet';
import { FormatToolbar } from '../../toolbar/FormatToolbar';

const FLOOR = buildStyleFloor();
const DEFINITIONS = `type: object
properties:
  n: { type: number }
  rows: { type: array, items: { type: object, properties: { n: { type: number } } } }
`;
const nothing = () => {};

/** The size and place the last render gave the item at `path`. */
function laidOut(path: string): PlacementGeometry {
  const box = { x: 0, y: 0, w: 9, h: 9 };
  return {
    boxes: { pages: [[{ path, border: box, content: box }]] },
    margin: [0, 0, 0, 0],
    fresh: true,
  };
}

/** A screen of the template, `path` selected in it. */
type TemplateScreen = (editor: EditorController, path: string) => ReactElement;

const TEMPLATE_SCREENS = {
  panel: (editor, path) => (
    <PropertyPanel
      controller={editor}
      path={path}
      floor={FLOOR}
      definitions={DEFINITIONS}
      gridStep={0}
      geometry={laidOut(path)}
    />
  ),
  document: (editor) => (
    <DocumentSettingsPage
      controller={editor}
      maxBytes={MAX_TEMPLATE_BYTES}
      pages={[]}
      onClose={nothing}
    />
  ),
  toolbar: (editor, path) => (
    <FormatToolbar controller={editor} path={path} usage={null} floor={FLOOR} />
  ),
  columnSheet: (editor, path) => (
    <TableColumnSheet controller={editor} tablePath={path} dataKey="rows" groups={null} params="" />
  ),
} satisfies Record<string, TemplateScreen>;

/** `data` is the editor of the data items: its document is the definitions. */
export type Screen = keyof typeof TEMPLATE_SCREENS | 'data';

/** What a screen did to its document. */
export interface Session {
  /** The document now. */
  text: string;
  /** Whether it took an edit, one that leaves the text as it was among them. */
  edited: boolean;
  /** An edit it refused. */
  refused?: OpError;
  /** Puts another document in the open screen, as if none had been edited. The
   * data editor has no such way. */
  reopen?: (text: string) => void;
}

function TemplateHost({
  session,
  path,
  draw,
}: {
  readonly session: Session;
  readonly path: string;
  readonly draw: TemplateScreen;
}) {
  const editor = useEditor(session.text);
  const { text, subscribe, subscribeRefused, replaceDocument } = editor;
  useEffect(() => {
    session.reopen = (next) => {
      act(() => replaceDocument(next));
      session.text = next;
      session.edited = false;
      session.refused = undefined;
    };
  }, [session, replaceDocument]);
  useEffect(() => {
    session.text = text;
  }, [session, text]);
  useEffect(
    () =>
      subscribe(() => {
        session.edited = true;
      }),
    [session, subscribe],
  );
  useEffect(
    () =>
      subscribeRefused((error) => {
        session.refused = error;
      }),
    [session, subscribeRefused],
  );
  return draw(editor, path);
}

function DataHost({ session }: { readonly session: Session }) {
  const [definitions, setDefinitions] = useState(session.text);
  return (
    <DataEditorView
      definitions={definitions}
      params="{}"
      templateText="sections: {}"
      onDefinitionEdit={(op) => {
        const editor = Editor.create(session.text);
        const result = editor.apply(op);
        if (result.ok) {
          session.text = editor.text();
          session.edited = true;
          setDefinitions(session.text);
        } else {
          session.refused = result.error;
        }
        return null;
      }}
      onParamsChange={nothing}
      onClose={nothing}
    />
  );
}

/** Shows `screen` over the document `text` with `path` selected in it. The data
 * editor opens with nothing selected: its items are picked on the screen. */
export function openScreen(screen: Screen, text: string, path: string): Session {
  const session: Session = { text, edited: false };
  render(
    <I18nProvider locale="en">
      {screen === 'data' ? (
        <DataHost session={session} />
      ) : (
        <TemplateHost session={session} path={path} draw={TEMPLATE_SCREENS[screen]} />
      )}
    </I18nProvider>,
  );
  return session;
}
