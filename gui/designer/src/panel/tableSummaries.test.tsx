// The one-line summaries a closed table section shows, in both tabs, rendered
// through the real English catalog — so a case pins the sentence a reader
// sees, not a key. Every section's unset/default arm, the arms its controls
// can author, and the hostile shapes its read model degrades.

import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { I18nProvider, useI18n } from '../i18n/context';
import { readBorder } from './borderModel';
import { borderEditorKeys } from './borderTypes';
import { readGroupsView } from './groupModel';
import { textParts } from './itemSectionSummaries';
import type { KeyRowList } from './schema/keyRowList';
import type { SummaryPart } from './summaryPart';
import { borderParts, borderWidthRaw } from './tableBorderSummary';
import {
  type ClosedTable,
  closedEmpty,
  closedPages,
  closedRows,
  closedStyle,
} from './tableClosedSections';
import {
  columnsSummary,
  controlHelp,
  groupsSummary,
  helpText,
  lengthText,
  type SummaryI18n,
} from './tableContentSummaries';
import { bandSummary, conditionsSummary, styleNamesSummary } from './tableDecorationSummaries';
import { bandStyleNames, readBand, readTableStyle } from './tableStyleModel';

function i18nFor(locale: string): SummaryI18n {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <I18nProvider locale={locale}>{children}</I18nProvider>
  );
  return renderHook(() => useI18n(), { wrapper }).result.current;
}

const en = i18nFor('en');
const ja = i18nFor('ja');
/** The table `raw`, as its closed sections read it. */
const table = (raw: unknown, capabilities?: readonly string[]): ClosedTable => ({
  i18n: en,
  read: (path) => (path === 't' ? raw : undefined),
  path: 't',
  capabilities,
});

describe('the shared helpers', () => {
  it('prints a bare number in points and anything else verbatim', () => {
    expect(lengthText('20')).toBe('20pt');
    expect(lengthText('20.5')).toBe('20.5pt');
    expect(lengthText('-0.5')).toBe('-0.5pt');
    expect(lengthText('20.25')).toBe('20.25pt');
    expect(lengthText('wide-1')).toBe('wide-1');
    expect(lengthText('20pt')).toBe('20pt');
    expect(lengthText('5%')).toBe('5%');
    // A value the text read cannot show reads as a dash, not a blank.
    expect(lengthText('')).toBe('—');
  });

  it('joins a section help from its lines, dropping the ones passed as empty', () => {
    expect(helpText('General.', '')).toBe('General.');
    expect(helpText('', 'General.')).toBe('General.');
    expect(helpText('General.', 'Switch: does x.')).toBe('General.\nSwitch: does x.');
  });

  it('leads a control help line with the control’s own label, per locale', () => {
    expect(
      controlHelp(en, 'panel.field.mergeEmptyCells', 'panel.tableSection.empty.helpMerge'),
    ).toMatch(/^Merge empty cells: In a data row/);
    expect(
      controlHelp(ja, 'panel.field.keepTogether', 'panel.tableSection.pages.helpKeep'),
    ).toMatch(/^途中で分けない：/);
  });
});

describe('content-tab summaries', () => {
  it('columns: the count, and the source only once one is bound', () => {
    expect(columnsSummary(en, 9, 'items')).toBe('Columns: 9 · Data: items');
    expect(columnsSummary(en, 0, '')).toBe('Columns: 0');
    expect(columnsSummary(ja, 9, 'items')).toBe('9列・データ：items');
  });

  it('rows: the engine defaults while nothing is authored', () => {
    expect(closedRows(table({}))).toBe('Row height auto (min 24pt) · Header Auto · Padding 4pt');
  });

  it('rows: a fixed height the text read cannot show reads as a dash', () => {
    expect(closedRows(table({ row: { height: { x: 1 } } }))).toBe(
      'Row height fixed — · Header Auto · Padding 4pt',
    );
  });

  it('rows: a fixed height, an authored header height and padding', () => {
    const view = table({ row: { height: 30 }, header: { height: 22 }, cellPadding: 6 });
    expect(closedRows(view)).toBe('Row height fixed 30pt · Header 22pt · Padding 6pt');
  });

  it('rows: an authored minimum, and a relative height shown verbatim', () => {
    expect(closedRows(table({ row: { minHeight: '5%' } }))).toBe(
      'Row height auto (min 5%) · Header Auto · Padding 4pt',
    );
  });

  it('rows: only the padding against an engine without row heights', () => {
    expect(closedRows(table({ row: { height: 30 } }, []))).toBe('Padding 4pt');
  });

  it('pages: the switches that are on, by the engine defaults', () => {
    expect(closedPages(table({}), 'flow')).toBe('Rows continue · Header repeats');
    expect(closedPages(table({ autoPageBreak: true, repeatHeader: true }), 'flow')).toBe(
      'Rows continue · Header repeats',
    );
    expect(closedPages(table({ keepTogether: true }), 'flow')).toBe(
      'Rows continue · Header repeats · Not split',
    );
  });

  it('pages: keep-together is named as its row is against an engine without it', () => {
    expect(closedPages(table({ keepTogether: true }, []), 'flow')).toBe(
      'Rows continue · Header repeats · Do not split On',
    );
  });

  it('pages: a switch that is off is named as its row is', () => {
    const view = table({ autoPageBreak: false, repeatHeader: false });
    expect(closedPages(view, 'flow')).toBe('Continue on next page Off · Repeat header row Off');
  });

  it('pages: a bounded table does not cross pages, and names what it authors', () => {
    expect(closedPages(table({}), 'bounded')).toBe('Does not cross pages (drawn as one block)');
    expect(closedPages(table({ keepTogether: true }), 'bounded')).toBe(
      'Does not cross pages (drawn as one block) · Do not split On',
    );
  });

  it('empty: the zero-row choice and the merge switch', () => {
    expect(closedEmpty(table({}))).toBe('0 rows: Hide the table · Empty cells: not merged');
    const view = table({ emptyBehavior: 'reserve', mergeEmptyCells: true });
    expect(closedEmpty(view)).toBe('0 rows: Show the header row only · Empty cells: merged left');
  });

  it('empty: the merge switch is named as its row is against an engine without it', () => {
    expect(closedEmpty(table({}, []))).toBe('0 rows: Hide the table');
    expect(closedEmpty(table({ mergeEmptyCells: true }, []))).toBe(
      '0 rows: Hide the table · Merge empty cells On',
    );
  });

  it('groups: none, and the labels as a list', () => {
    expect(groupsSummary(en, [])).toBe('None');
    const groups = readGroupsView({
      headerGroups: [{ label: 'Item', span: 2 }, { span: 1 }, { label: 'Price', span: 3 }],
    });
    expect(groupsSummary(en, groups ?? [])).toBe('Groups: 3 (Item, (unnamed), and Price)');
  });

  it('degrades a hostile table to the defaults rather than throwing', () => {
    const view = table('not a table');
    expect(closedRows(view)).toBe('Row height auto (min 24pt) · Header Auto · Padding 4pt');
    expect(groupsSummary(en, readGroupsView({ headerGroups: 'x' }) ?? [])).toBe('None');
  });
});

describe('decoration-tab summaries', () => {
  const NO_FILL: KeyRowList = {
    fields: [],
    values: {},
    context: { shape: 'Style', unset: 'initial' },
  };
  const style = (raw: unknown) => closedStyle(table(raw), NO_FILL);

  it('style: the matching preset, or custom', () => {
    expect(style({})).toBe('Plain');
    expect(style({ row: { alternateStyle: { backgroundColor: '#f6f8fa' } } })).toBe('Banded');
    expect(style({ header: { style: { backgroundColor: '#123456' } } })).toBe('Custom');
    expect(style({ style: { borderWidth: { top: 1 } } })).toBe('Custom');
    expect(style({ style: { borderWidth: null } })).toBe('Plain');
  });

  it('style: says the header row is hidden', () => {
    expect(style({ header: { visuallyHidden: true } })).toBe('Plain · Header row hidden');
  });

  const said = (parts: readonly SummaryPart[]) =>
    parts
      .map(({ words }) => words)
      .filter(Boolean)
      .join(' · ');

  const PICTURE = borderEditorKeys(undefined);
  function border(table: Record<string, unknown>, styles: Record<string, unknown> = {}) {
    const reads: Record<string, unknown> = { t: table, styles };
    const read = (p: string) => reads[p];
    return said(borderParts(en, readBorder(read, 't'), borderWidthRaw(read, 't'), PICTURE));
  }

  it('border: the engine default grid while nothing is authored', () => {
    expect(border({})).toBe('Grid 0.5pt (default)');
  });

  it('border: one width is the grid; 0 removes it', () => {
    expect(border({ style: { borderWidth: 1 } })).toBe('Grid 1pt');
    expect(border({ style: { borderWidth: 0 } })).toBe('No grid');
  });

  it('border: a line style and colour ride along when every side agrees', () => {
    expect(
      border({ style: { borderWidth: 2, borderStyle: 'dashed', borderColor: '#ff0000' } }),
    ).toBe('Grid 2pt · Dashed · #ff0000');
    // Solid is the default and says nothing.
    expect(border({ style: { borderWidth: 2, borderStyle: 'solid' } })).toBe('Grid 2pt');
  });

  it('border: a per-side map is an outer frame even when its sides are equal', () => {
    // The FORM decides on a table, not whether the widths differ.
    expect(border({ style: { borderWidth: { top: 2, right: 2, bottom: 2, left: 2 } } })).toBe(
      'Outer frame (per side)',
    );
    expect(border({ styleNames: ['framed'] }, { framed: { borderWidth: { top: 1 } } })).toBe(
      'Outer frame (per side)',
    );
  });

  it('border: a hostile shape claims nothing', () => {
    // The side-map parse reads both as no border; the summary must not say
    // "frame" or "no grid" over an editor showing nothing.
    expect(border({ style: { borderWidth: [] } })).toBe('');
    expect(border({ style: { borderWidth: '2pt' } })).toBe('');
  });

  it('border: sides that differ are an outer frame', () => {
    expect(border({ style: { borderWidth: { top: 2, bottom: 1 } } })).toBe(
      'Outer frame (per side)',
    );
  });

  it('border: per-side colours and styles are left out of a uniform width', () => {
    expect(
      border({
        style: {
          borderWidth: 1,
          borderStyle: { top: 'dashed', bottom: 'dotted' },
          borderColor: { top: '#111111' },
        },
      }),
    ).toBe('Grid 1pt');
  });

  it('border: a width from a named style counts as authored', () => {
    expect(border({ styleNames: ['ruled'] }, { ruled: { borderWidth: 1 } })).toBe('Grid 1pt');
  });

  it('band: nothing set, and each authored property', () => {
    expect(bandSummary(en, readTableStyle({}).header, [])).toBe('Not set');
    expect(bandSummary(en, readTableStyle({}).header, [], true)).toBe('Not set');
    const header = readTableStyle({
      header: {
        style: {
          textAlign: 'center',
          backgroundColor: '#1f3a6b',
          color: '#ffffff',
          fontWeight: 'bold',
        },
      },
    }).header;
    expect(bandSummary(en, header, [])).toBe('Center · Fill #1f3a6b · Text #ffffff · Bold');
  });

  it('band: an explicit regular weight is reported, an unknown value verbatim', () => {
    const row = readTableStyle({
      row: { style: { fontWeight: 'normal', textAlign: 'justify' } },
    }).row;
    expect(bandSummary(en, row, [])).toBe('justify · Regular');
    const odd = readTableStyle({ row: { style: { fontWeight: '900' } } }).row;
    expect(bandSummary(en, odd, [])).toBe('900');
  });

  it('band: named styles on the band are listed, since they set its look too', () => {
    const table = { row: { styleNames: ['zebra', 7, 'total'] } };
    expect(bandSummary(en, readTableStyle(table).row, bandStyleNames(table, 'row'))).toBe(
      'Styles zebra and total',
    );
    expect(bandStyleNames({ header: { styleNames: 'x' } }, 'header')).toEqual([]);
  });

  it('band: the type face, italic and vertical alignment are reported too', () => {
    const header = readTableStyle({
      header: {
        style: { fontFamily: 'noto-sans', fontSize: 9, fontStyle: 'italic', verticalAlign: 'top' },
      },
    }).header;
    expect(bandSummary(en, header, [], true)).toBe('noto-sans · 9pt · Italic · Top');
    const odd = readTableStyle({
      row: { style: { fontStyle: 'oblique', verticalAlign: 'baseline', fontSize: '1em' } },
    }).row;
    expect(bandSummary(en, odd, [], true)).toBe('1em · oblique · baseline');
    // Without the engine honouring it, the body band does not report one.
    expect(bandSummary(en, odd, [])).toBe('1em · oblique');
  });

  it('text: its type face, weight, colour and alignments', () => {
    const text = (style: object) => said(textParts(en, readBand({ style }), ''));
    expect(text({})).toBe('');
    expect(
      text({
        fontFamily: 'noto-sans',
        fontSize: '9pt',
        fontWeight: 'bold',
        color: '#333333',
        textAlign: 'right',
        verticalAlign: 'bottom',
      }),
    ).toBe('noto-sans · 9pt · Bold · Text #333333 · Right · Bottom');
    expect(text({ fontWeight: '900', textAlign: 'justify' })).toBe('900 · justify');
  });

  it('conditions: none, or the rule count', () => {
    expect(conditionsSummary(en, 0)).toBe('None');
    expect(conditionsSummary(en, 2)).toBe('Rules: 2');
  });

  it('named styles: none, or the names as a list', () => {
    expect(styleNamesSummary(en, [])).toBe('None');
    expect(styleNamesSummary(en, ['a', 'b'])).toBe('a and b');
  });
});
