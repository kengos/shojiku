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

  describe('the measured width', () => {
    function inContainer(box: string, child: string): Editor {
      return editorOf(`{ type: container, box: ${box}, items: [${child}] }`);
    }
    const CHILD = `${PATH}.items[0]`;

    it('names a widthless child of a ROW', () => {
      expect(causes(inContainer('{ direction: row }', '{ type: text, text: x }'), CHILD)).toEqual([
        'width',
      ]);
    });

    it('does not name a row child with its own width, a zero basis, or a position', () => {
      for (const child of [
        '{ type: text, text: x, box: { w: 40 } }',
        '{ type: text, text: x, box: { flexBasis: 0 } }',
        '{ type: text, text: x, box: { x: 0, y: 0 } }',
      ]) {
        expect(causes(inContainer('{ direction: row }', child), CHILD), child).toEqual([]);
      }
    });

    it('does not name a child of a COLUMN, which sizes across, not from its text', () => {
      expect(causes(inContainer('{}', '{ type: text, text: x }'), CHILD)).toEqual([]);
    });

    it('names a text NESTED in widthless containers that a row or an auto column measures', () => {
      const deep = `${PATH}.items[0].items[0]`;
      expect(
        causes(
          inContainer(
            '{ direction: row }',
            '{ type: container, items: [{ type: text, text: x }] }',
          ),
          deep,
        ),
      ).toEqual(['width']);
      expect(
        causes(
          inContainer(
            '{ type: grid, columns: [auto] }',
            '{ type: container, items: [{ type: text, text: x }] }',
          ),
          deep,
        ),
      ).toEqual(['width']);
      // A row child with basis 0 is not measured by THAT row — but the climb
      // continues, and a column all the way up measures nothing.
      expect(
        causes(
          inContainer(
            '{}',
            '{ type: container, box: { direction: row }, items: [{ type: text, text: x, box: { flexBasis: 0 } }] }',
          ),
          deep,
        ),
      ).toEqual([]);
      // A container with its own width stops the climb.
      expect(
        causes(
          inContainer(
            '{ direction: row }',
            '{ type: container, box: { w: 80 }, items: [{ type: text, text: x }] }',
          ),
          deep,
        ),
      ).toEqual([]);
      // A grid is not measured THROUGH: a text in a grid inside a row is the grid's question.
      expect(
        causes(
          inContainer(
            '{ direction: row }',
            '{ type: container, box: { type: grid, columns: [1fr] }, items: [{ type: text, text: x }] }',
          ),
          deep,
        ),
      ).toEqual([]);
    });

    it('does not name a text outside any `items` list — a table column cell', () => {
      const editor = editorOf(
        '{ type: table, data: { key: rows }, columns: [{ label: A, cell: { type: text, text: x } }] }',
      );
      expect(causes(editor, `${PATH}.columns[0].cell`)).toEqual([]);
    });

    it('does not name a VERTICAL text — the engine measures no vertical block', () => {
      expect(
        causes(
          inContainer(
            '{ direction: row }',
            '{ type: text, text: x, style: { writingMode: vertical_rl } }',
          ),
          CHILD,
        ),
      ).toEqual([]);
    });

    it('does not name a text that a repeat cell makes vertical', () => {
      const inCell = (cellStyle: string) =>
        editorOf(
          `{ type: repeat, data: { key: rows }, cell: { ${cellStyle}items: [{ type: container, box: { direction: row }, items: [{ type: text, text: x }] }] } }`,
        );
      const path = `${PATH}.cell.items[0].items[0]`;
      expect(causes(inCell(''), path)).toEqual(['width']);
      expect(causes(inCell('style: { writingMode: vertical_rl }, '), path)).toEqual([]);
    });

    it('names a child of a grid with an `auto` column, and not of one without', () => {
      expect(
        causes(
          inContainer('{ type: grid, columns: [auto, 1fr] }', '{ type: text, text: x }'),
          CHILD,
        ),
      ).toEqual(['width']);
      expect(
        causes(
          inContainer('{ type: grid, columns: [1fr, 1fr] }', '{ type: text, text: x }'),
          CHILD,
        ),
      ).toEqual([]);
      expect(
        causes(inContainer('{ type: grid, columns: 2 }', '{ type: text, text: x }'), CHILD),
      ).toEqual([]);
    });
  });

  it('lists several causes in a fixed order', () => {
    const editor = editorOf(
      '{ type: container, box: { direction: row }, items: [{ type: text, text: x, style: { textOverflow: ellipsis, hangingPunctuation: allow_end } }] }',
    );
    expect(causes(editor, `${PATH}.items[0]`)).toEqual(['ellipsis', 'width', 'hanging']);
  });
});
