// What the reader is told before a plain text gets its first span: each cause,
// on horizontal and vertical blocks, read from a REAL editor.

import { Editor } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { conversionCauses } from './conversionCauses';

const PATH = 'sections.body.items[0]';

function editorOf(item: string, extra = ''): Editor {
  return Editor.create(`${extra}sections:\n  body:\n    type: flow\n    items:\n      - ${item}\n`);
}

describe('conversionCauses', () => {
  const causes = (editor: Editor, path = PATH) => conversionCauses((p) => editor.read(p), path);

  it('names nothing for a plain absolutely-placed text', () => {
    expect(causes(editorOf('{ type: text, text: x, box: { x: 0, y: 0, w: 10 } }'))).toEqual([]);
  });

  it("names the item's OWN overflow value — shrink or ellipsis — own or through a named style", () => {
    for (const value of ['shrink', 'ellipsis']) {
      expect(
        causes(editorOf(`{ type: text, text: x, style: { textOverflow: ${value} } }`)),
      ).toEqual([value]);
    }
    const named = editorOf(
      '{ type: text, text: x, styleNames: [fit] }',
      'styles:\n  fit:\n    textOverflow: shrink\n',
    );
    expect(causes(named)).toEqual(['shrink']);
    expect(causes(editorOf('{ type: text, text: x, style: { textOverflow: clip } }'))).toEqual([]);
  });

  it('names the overflow value on a vertical block too', () => {
    for (const value of ['shrink', 'ellipsis']) {
      expect(
        causes(
          editorOf(
            `{ type: text, text: x, style: { textOverflow: ${value}, writingMode: vertical_rl } }`,
          ),
        ),
      ).toEqual([value]);
    }
  });

  it('names hanging punctuation on a horizontal block only', () => {
    expect(
      causes(editorOf('{ type: text, text: x, style: { hangingPunctuation: allow_end } }')),
    ).toEqual(['hanging']);
    expect(
      causes(editorOf('{ type: text, text: x, style: { hangingPunctuation: none } }')),
    ).toEqual([]);
    expect(
      causes(
        editorOf(
          '{ type: text, text: x, style: { hangingPunctuation: force_end, writingMode: vertical_rl } }',
        ),
      ),
    ).toEqual([]);
  });

  it('names nothing for a text its container sizes from the content', () => {
    // A text with spans has the same content width as the plain one it was.
    for (const box of ['{ direction: row }', '{ type: grid, columns: [auto, 1fr] }']) {
      const editor = editorOf(`{ type: container, box: ${box}, items: [{ type: text, text: x }] }`);
      expect(causes(editor, `${PATH}.items[0]`), box).toEqual([]);
    }
  });

  it('names hanging punctuation by the direction a repeat cell gives the text', () => {
    const inCell = (cellStyle: string) =>
      editorOf(
        `{ type: repeat, data: { key: rows }, cell: { ${cellStyle}items: [{ type: text, text: x, style: { hangingPunctuation: allow_end } }] } }`,
      );
    const path = `${PATH}.cell.items[0]`;
    expect(causes(inCell(''), path)).toEqual(['hanging']);
    expect(causes(inCell('style: { writingMode: vertical_rl }, '), path)).toEqual([]);
  });

  it('lists several causes in a fixed order', () => {
    const editor = editorOf(
      '{ type: container, box: { direction: row }, items: [{ type: text, text: x, style: { textOverflow: ellipsis, hangingPunctuation: allow_end } }] }',
    );
    expect(causes(editor, `${PATH}.items[0]`)).toEqual(['ellipsis', 'hanging']);
  });
});
