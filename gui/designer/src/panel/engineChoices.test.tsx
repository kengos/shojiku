// The controls that offer an engine choice (`textAlign`, `fit`, …) list what the
// engine's key catalog lists. Each row draws one control twice: with the
// catalog as it is, against the words spelled out here, and with one value
// added to every choice, the way an engine release would add it. The added
// value has no translation and no icon, so it must show as its own spelling.

import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldOtherTools } from '../data/OtherToolsSection';
import { type EditorController, useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import { EMPTY_CASCADE } from '../testkit/cascade';
import { itemDocument } from '../testkit/entryTable/entry';
import { fakeProbe } from '../testkit/formatCatalog';
import { AlignControl } from '../toolbar/AlignControl';
import { AlignRow } from './AlignRow';
import { BandForm } from './BandForm';
import { BorderPen } from './BorderPen';
import { AlignSegment, VAlignSegment } from './bandFieldParts';
import { CharGridInkFields } from './CharGridInkFields';
import { CharGridSection } from './CharGridSection';
import { readCharGrid } from './charGrid';
import { readCharGridInk } from './charGridInk';
import { FitField } from './FitField';
import { FormatForm } from './FormatForm';
import { GridGapFields, gridFillOrderOp } from './GridGapFields';
import type { ItemPanelProps } from './itemPanelProps';
import { JustifySelect } from './JustifySelect';
import { LinePointsEditor } from './LinePointsEditor';
import { LineStyleEditor } from './LineStyleEditor';
import type { ContainerLayout } from './layoutModel';
import { readLinePoints } from './linePoints';
import { OverflowField } from './OverflowFields';
import { PropertyPanel } from './PropertyPanel';
import { RepeatSection } from './RepeatSection';
import { KeyRows } from './schema/KeyRows';
import { STYLE_FIELDS } from './styleFieldSpecs';
import { TableEmptyBody } from './TableSettingsSection';
import { TextLookFields } from './TextLookFields';
import { emptyBehaviorOp } from './tableSettingsOps';
import { TYPESETTING_KEYS, typesettingOptions } from './typesettingModel';

/** What an engine release adds to every choice, and takes out of it; both empty
 * = the catalog as it is. */
const release = vi.hoisted(() => ({ adds: [] as string[], drops: [] as string[] }));

vi.mock('@shojiku/designer-core', async (original) => {
  const core = await original<typeof import('@shojiku/designer-core')>();
  return {
    ...core,
    enumValues: (name: string) => [
      ...core.enumValues(name).filter((value) => !release.drops.includes(value)),
      ...release.adds,
    ],
  };
});

afterEach(() => {
  release.adds = [];
  release.drops = [];
});

const P = 'sections.body.items[0]';

function controller(node: unknown): EditorController {
  return {
    text: '',
    read: (path: string) => (path === P ? node : undefined),
    apply: vi.fn(() => ({ ok: true })),
    applyAll: vi.fn(() => ({ ok: true })),
  } as unknown as EditorController;
}

/** What a section takes from the item panel, for an item of this type. */
const itemProps = (type: string, node: object) =>
  ({
    controller: controller({ type, ...node }),
    path: P,
    view: { type },
    gridStep: 0,
  }) as unknown as ItemPanelProps;

const NO_EFFECT = {
  value: '',
  cascade: '',
  own: '',
  origin: 'unset',
  styleName: '',
  cascadeOrigin: 'unset',
  cascadeStyleName: '',
} as const;
const none = () => {};

/** The words a native select offers. */
const select = (label: string) => () =>
  [...(screen.getByLabelText(label) as HTMLSelectElement).options].map((o) => o.textContent);
/** The words a segmented control offers. */
const segments = (name: string) => () =>
  within(screen.getByRole('group', { name }))
    .getAllByRole('radio')
    .map((radio) => radio.closest('label')?.textContent);
/** The words a drop-down list offers. */
const listbox = (name: string) => () => {
  fireEvent.click(screen.getByRole('button', { name }));
  return screen.getAllByRole('option').map((option) => option.textContent);
};
/** The names of a group's icon buttons. */
const buttons = (name: string) => () =>
  within(screen.getByRole('group', { name }))
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label'));

const container = (mode: ContainerLayout['mode']) =>
  ({ mode, hasHeight: true, columnsIsList: false, justifyContent: 'start' }) as ContainerLayout;

const CONTROLS: readonly (readonly [
  string,
  () => ReactElement,
  () => readonly (string | null | undefined)[],
  readonly string[],
])[] = [
  [
    'the toolbar alignment',
    () => <AlignControl eff={NO_EFFECT} active="" onPick={none} />,
    () => {
      fireEvent.click(screen.getByRole('button', { name: 'Alignment' }));
      return screen.getAllByRole('menuitemradio').map((item) => item.getAttribute('aria-label'));
    },
    ['Align left', 'Align center', 'Align right'],
  ],
  [
    'a table band alignment',
    () => <AlignSegment value="" onChange={none} />,
    segments('Text alignment'),
    ['Left', 'Center', 'Right'],
  ],
  [
    'a table band vertical alignment',
    () => <VAlignSegment value="" onChange={none} />,
    segments('Vertical alignment'),
    ['Top', 'Middle', 'Bottom'],
  ],
  [
    'the alignment suggested to other tools',
    () => (
      <FieldOtherTools
        definitions={'type: object\nproperties:\n  a: { type: string }\n'}
        keysPath={['properties', 'a']}
        editable
        onDefEdit={() => null}
      />
    ),
    segments('Suggested alignment when placed'),
    ['Not set', 'Left', 'Center', 'Right'],
  ],
  [
    'the vertical alignment of a text',
    () => <TextLookFields type="text" path={P} controller={controller({})} ctx={EMPTY_CASCADE} />,
    select('Vertical alignment'),
    ['Top (not set)', 'Top', 'Middle', 'Bottom'],
  ],
  [
    'what a text does past its box',
    () => (
      <OverflowField
        styleKey="textOverflow"
        path={P}
        controller={controller({})}
        ctx={EMPTY_CASCADE}
      />
    ),
    select('Text overflow'),
    [
      'Let it stick out (not set)',
      'Let it stick out',
      'Shrink to fit',
      'Shorten with "…"',
      'Cut off at the edge',
    ],
  ],
  [
    'what a text does past its box, with clip',
    () => (
      <OverflowField
        styleKey="textOverflow"
        path={P}
        controller={controller({})}
        ctx={EMPTY_CASCADE}
        capabilities={['style.textOverflow', 'style.textOverflow.clip']}
      />
    ),
    select('Text overflow'),
    [
      'Let it stick out (not set)',
      'Let it stick out',
      'Shrink to fit',
      'Shorten with "…"',
      'Cut off at the edge',
    ],
  ],
  [
    'what a text does past its box, before clip',
    () => (
      <OverflowField
        styleKey="textOverflow"
        path={P}
        controller={controller({})}
        ctx={EMPTY_CASCADE}
        capabilities={['style.textOverflow']}
      />
    ),
    select('Text overflow'),
    ['Let it stick out (not set)', 'Let it stick out', 'Shrink to fit', 'Shorten with "…"'],
  ],
  [
    'what a box does past its edge',
    () => (
      <OverflowField styleKey="overflow" path={P} controller={controller({})} ctx={EMPTY_CASCADE} />
    ),
    select('Content overflow'),
    ['Let it stick out (not set)', 'Let it stick out', 'Cut off at the edge'],
  ],
  [
    'an image fit',
    () => <FitField value="" capabilities={undefined} onCommit={none} />,
    listbox('Fit mode'),
    [
      '(Default: fit inside)',
      'Fit inside (nothing cut, space may remain)',
      'Fill the box (overflow is cut)',
      'Stretch (the proportions change)',
      'Original size (anything larger than the box is cut)',
    ],
  ],
  [
    'an image fit before cover and none',
    () => <FitField value="" capabilities={[]} onCommit={none} />,
    listbox('Fit mode'),
    [
      '(Default: fit inside)',
      'Fit inside (nothing cut, space may remain)',
      'Stretch (the proportions change)',
    ],
  ],
  [
    'which pages a band repeats on',
    () => <BandForm controller={controller({})} path={P} band="header" />,
    select('Prints on'),
    ['Every page', 'First page only', 'All but the first page', 'Last page only'],
  ],
  [
    'the border pen',
    () => <BorderPen pen={{ width: 1, color: '', style: 'solid' }} setPen={none} />,
    select('Line type'),
    ['Solid', 'Double', 'Dashed', 'Dotted'],
  ],
  [
    'the border pen before the patterned styles',
    () => (
      <BorderPen
        pen={{ width: 1, color: '', style: 'solid' }}
        setPen={none}
        capabilities={['style.border', 'style.borderStyle']}
      />
    ),
    select('Line type'),
    ['Solid', 'Double'],
  ],
  [
    'a line item stroke',
    () => (
      <LineStyleEditor
        view={{ width: '', color: '', style: 'solid' }}
        path={P}
        controller={controller({})}
      />
    ),
    select('Line type'),
    ['Solid', 'Double', 'Dashed', 'Dotted'],
  ],
  [
    'a character grid direction',
    () => {
      const editor = controller({});
      return (
        <CharGridSection
          view={readCharGrid(editor.read, P)}
          ink={readCharGridInk(editor.read, P)}
          controller={editor}
          path={P}
          gridStep={0}
        />
      );
    },
    segments('Writing direction'),
    ['Horizontal', 'Vertical'],
  ],
  [
    'a character grid line-breaking rule',
    () => <CharGridInkFields ink={readCharGridInk(() => undefined, P)} dispatch={none} path={P} />,
    listbox('Line-break rules'),
    ['School standard', 'None'],
  ],
  [
    'the point of an item a line end is attached to',
    () => {
      const editor = controller({ type: 'line', from: { item: 'a' }, to: { x: 0, y: 0 } });
      return (
        <LinePointsEditor
          view={readLinePoints(editor.read, P)}
          path={P}
          controller={editor}
          gridStep={0}
        />
      );
    },
    select('Start edge'),
    ['Centre (default)', 'top', 'right', 'bottom', 'left', 'center'],
  ],
  [
    'the fill order of a repeat grid',
    () => <RepeatSection {...itemProps('repeat', { grid: {} })} />,
    segments('Fill order'),
    ['Fill across', 'Fill down'],
  ],
  [
    'the fill order of a container grid',
    () => <GridGapFields controller={controller({})} path={P} box={{}} />,
    segments('Fill order'),
    ['Across, then down', 'Down, then across'],
  ],
  [
    'a QR code error correction',
    () => (
      <KeyRows
        target={{ surface: { kind: 'item', type: 'qr_code' }, path: P, base: [] }}
        section="content"
        controller={controller({})}
        capabilities={undefined}
      />
    ),
    select('Error correction'),
    [
      'M: medium (about 15%) (not set)',
      'L: low (about 7%)',
      'M: medium (about 15%)',
      'Q: quartile (about 25%)',
      'H: high (about 30%)',
    ],
  ],
  [
    'what an empty table draws',
    () => (
      <TableEmptyBody context={{ path: P, controller: controller({}), capabilities: undefined }} />
    ),
    select('When there are 0 rows'),
    ['Hide the whole table', 'Show the header row only'],
  ],
  [
    'the leftover space of a row',
    () => <JustifySelect layout={container('row')} onPick={none} />,
    listbox('Leftover space'),
    [
      'Pack to the left',
      'Pack to the center (left–right)',
      'Pack to the right',
      'Spread out, ends at the edges',
      'Spread out, half gaps at the edges',
      'Spread out, equal gaps everywhere',
    ],
  ],
  [
    'the alignment in a row',
    () => <AlignRow mode="row" alignItems="start" baseline onPick={none} />,
    buttons('Align children'),
    [
      'Align top',
      'Align middle (top–bottom)',
      'Align bottom',
      'Stretch to fill',
      'Line up the first line of text',
    ],
  ],
  [
    'the alignment in a stack',
    () => <AlignRow mode="column" alignItems="start" baseline onPick={none} />,
    buttons('Align children'),
    ['Align left', 'Align center (left–right)', 'Align right', 'Stretch to full width'],
  ],
  [
    'the kind of a named format',
    () => (
      <FormatForm
        open
        mode="create"
        controller={controller({})}
        existingNames={[]}
        probe={fakeProbe()}
        onClose={none}
      />
    ),
    select('Kind'),
    ['Date', 'Date & time'],
  ],
];

describe('the controls that offer an engine choice', () => {
  it.each(CONTROLS)('%s: offers what the engine takes today', (_name, control, offered, words) => {
    render(<I18nProvider locale="en">{control()}</I18nProvider>);
    expect(offered()).toEqual(words);
  });

  it.each(CONTROLS)('%s: offers a value a release adds', (_name, control, offered, words) => {
    release.adds = ['added_value'];
    render(<I18nProvider locale="en">{control()}</I18nProvider>);
    expect(offered()).toEqual([...words, 'added_value']);
  });
});

describe('the kind of a column', () => {
  const COLUMN = `${P}.columns[0]`;

  it('shows a type a release adds by its spelling, and says nothing more of it', () => {
    release.adds = ['added_value'];
    const text = itemDocument(
      '{ type: table, data: { key: rows }, columns: [{ label: a, type: added_value }, { label: b, type: image }] }',
    );
    function Panel({ path }: { readonly path: string }) {
      const editor = useEditor(text);
      return (
        <I18nProvider locale="en">
          <PropertyPanel controller={editor} path={path} />
        </I18nProvider>
      );
    }
    const { rerender } = render(<Panel path={COLUMN} />);
    const kind = screen.getByRole('button', { name: 'Column type' });
    expect(kind.textContent).toBe('added_value');
    expect(kind.getAttribute('aria-describedby')).toBeNull();
    expect(listbox('Column type')()).toEqual([
      'Text',
      'QR code',
      'Image',
      'added_value',
      'Free layout',
    ]);
    rerender(<Panel path={P} />);
    expect(screen.getByText('Type: added_value')).toBeTruthy();
  });
});

describe('picking a value a release adds', () => {
  it('writes that value as a grid fill order', () => {
    expect(gridFillOrderOp(P, 'added_value')).toEqual({
      op: 'setScalar',
      path: 'sections.body.items[0]',
      keys: ['box', 'direction'],
      value: 'added_value',
    });
  });

  it('writes that value as what an empty table shows', () => {
    release.adds = ['added_value'];
    expect(emptyBehaviorOp(P, 'collapse', 'added_value')).toEqual({
      op: 'setScalar',
      path: 'sections.body.items[0]',
      keys: ['emptyBehavior'],
      value: 'added_value',
    });
  });
});

describe('the icon beside a choice', () => {
  /** Each option's icon markup, `null` where it has none. */
  const icons = (role: string) =>
    screen.getAllByRole(role).map((option) => {
      const icon = (option.closest('label') ?? option).querySelector('svg');
      return icon === null ? null : icon.innerHTML;
    });
  const DRAWN: readonly (readonly [string, () => ReactElement, () => (string | null)[], number])[] =
    [
      [
        'the toolbar alignment',
        () => <AlignControl eff={NO_EFFECT} active="" onPick={none} />,
        () => {
          fireEvent.click(screen.getByRole('button', { name: 'Alignment' }));
          return icons('menuitemradio');
        },
        3,
      ],
      [
        'a table band alignment',
        () => <AlignSegment value="" onChange={none} />,
        () => icons('radio'),
        3,
      ],
      [
        'a table band vertical alignment',
        () => <VAlignSegment value="" onChange={none} />,
        () => icons('radio'),
        3,
      ],
      [
        'an image fit',
        () => <FitField value="" capabilities={undefined} onCommit={none} />,
        () => {
          fireEvent.click(screen.getByRole('button', { name: 'Fit mode' }));
          // The first row is the default, which has no picture.
          return icons('option').slice(1);
        },
        4,
      ],
    ];

  it.each(DRAWN)(
    '%s: is its own for each value, and absent for an added one',
    (_n, draw, read, count) => {
      release.adds = ['added_value'];
      render(<I18nProvider locale="en">{draw()}</I18nProvider>);
      const drawn = read();
      expect(drawn.at(-1)).toBeNull();
      expect(new Set(drawn.slice(0, -1).filter((icon) => icon !== null)).size).toBe(count);
    },
  );
});

describe('a value the engine does not take', () => {
  it('is not offered as an image fit, though the field has a picture for it', () => {
    release.drops = ['cover'];
    render(
      <I18nProvider locale="en">
        <FitField value="" capabilities={undefined} onCommit={none} />
      </I18nProvider>,
    );
    expect(listbox('Fit mode')()).toEqual([
      '(Default: fit inside)',
      'Fit inside (nothing cut, space may remain)',
      'Stretch (the proportions change)',
      'Original size (anything larger than the box is cut)',
    ]);
  });

  it('shows as itself when the definitions suggest it, even where a word matches it', () => {
    // `none` is where the unset segment's words are, not an alignment.
    render(
      <I18nProvider locale="en">
        <FieldOtherTools
          definitions={
            'type: object\nproperties:\n  a: { type: string, recommendedStyle: { textAlign: none } }\n'
          }
          keysPath={['properties', 'a']}
          editable
          onDefEdit={() => null}
        />
      </I18nProvider>,
    );
    expect(segments('Suggested alignment when placed')()).toEqual([
      'Not set',
      'Left',
      'Center',
      'Right',
      'none',
    ]);
  });
});

describe('the vertical alignment of a text', () => {
  const draw = (capabilities: readonly string[]) =>
    render(
      <I18nProvider locale="en">
        <TextLookFields
          type="text"
          path={P}
          controller={controller({})}
          ctx={EMPTY_CASCADE}
          capabilities={capabilities}
        />
      </I18nProvider>,
    );

  it('is offered where the engine declares the key, and only there', () => {
    const { unmount } = draw(['style.letterSpacing']);
    expect(screen.queryByLabelText('Vertical alignment')).toBeNull();
    unmount();
    draw(['style.verticalAlign']);
    expect(screen.getByLabelText('Vertical alignment')).toBeTruthy();
  });
});

describe('the option lists the style and typesetting rows read', () => {
  const lists = () => ({
    ...Object.fromEntries(
      STYLE_FIELDS.filter((spec) => spec.kind === 'select').map((spec) => [spec.key, spec.options]),
    ),
    ...Object.fromEntries(TYPESETTING_KEYS.map((key) => [key, typesettingOptions(key, undefined)])),
  });

  it('are the engine values today', () => {
    expect(lists()).toEqual({
      fontWeight: ['normal', 'bold'],
      fontStyle: ['normal', 'italic'],
      textAlign: ['left', 'center', 'right'],
      writingMode: ['horizontal_tb', 'vertical_rl'],
      textOrientation: ['mixed', 'upright'],
      textCombineUpright: ['none', 'digits2', 'digits3', 'digits4', 'all'],
      lineBreak: ['normal', 'strict', 'loose', 'anywhere'],
      textSpacingTrim: ['space_all', 'normal', 'trim_start'],
      hangingPunctuation: ['none', 'allow_end', 'force_end'],
    });
  });

  it('carry a value a release adds, tate-chu-yoko aside: its options are the select’s own', () => {
    release.adds = ['added_value'];
    expect(lists()).toEqual({
      fontWeight: ['normal', 'bold', 'added_value'],
      fontStyle: ['normal', 'italic', 'added_value'],
      textAlign: ['left', 'center', 'right', 'added_value'],
      writingMode: ['horizontal_tb', 'vertical_rl', 'added_value'],
      textOrientation: ['mixed', 'upright', 'added_value'],
      textCombineUpright: ['none', 'digits2', 'digits3', 'digits4', 'all'],
      lineBreak: ['normal', 'strict', 'loose', 'anywhere', 'added_value'],
      textSpacingTrim: ['space_all', 'normal', 'trim_start', 'added_value'],
      hangingPunctuation: ['none', 'allow_end', 'force_end', 'added_value'],
    });
  });
});
