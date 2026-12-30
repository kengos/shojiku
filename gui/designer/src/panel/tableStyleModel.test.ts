import { describe, expect, it } from 'vitest';
import { readBand, readTableStyle } from './tableStyleModel';

const EMPTY = {
  textAlign: '',
  backgroundColor: '',
  color: '',
  fontWeight: '',
  fontFamily: '',
  fontSize: '',
  fontStyle: '',
  verticalAlign: '',
};

describe('readBand', () => {
  it('reads a band’s properties out of its style map', () => {
    expect(
      readBand({
        style: {
          textAlign: 'center',
          backgroundColor: '#dbe7ff',
          color: '#222222',
          fontWeight: 'bold',
          fontFamily: 'noto-sans',
          fontSize: '9pt',
          fontStyle: 'italic',
          verticalAlign: 'top',
        },
      }),
    ).toEqual({
      textAlign: 'center',
      backgroundColor: '#dbe7ff',
      color: '#222222',
      fontWeight: 'bold',
      fontFamily: 'noto-sans',
      fontSize: '9pt',
      fontStyle: 'italic',
      verticalAlign: 'top',
    });
  });

  it('shows a bare numeric size as its numeral, and drops a non-finite one', () => {
    expect(readBand({ style: { fontSize: 9 } }).fontSize).toBe('9');
    expect(readBand({ style: { fontSize: 9.5 } }).fontSize).toBe('9.5');
    expect(readBand({ style: { fontSize: { pt: 9 } } }).fontSize).toBe('');
  });

  it('degrades a band that is not a map to unset, whatever the document carries', () => {
    for (const owner of ['header', 42, ['header'], null, undefined, true]) {
      expect(readBand(owner)).toEqual(EMPTY);
    }
  });

  it('degrades a style that is not a map to unset', () => {
    for (const style of ['bold', ['bold'], 7, null]) {
      expect(readBand({ style })).toEqual(EMPTY);
    }
  });

  it('drops a non-string property rather than stringifying it', () => {
    expect(readBand({ style: { textAlign: 3, backgroundColor: { r: 1 } } })).toEqual(EMPTY);
  });
});

describe('readTableStyle', () => {
  it('reads the header band, the body band and the zebra overlay independently', () => {
    const view = readTableStyle({
      type: 'table',
      header: { style: { fontWeight: 'bold' } },
      row: { style: { color: '#111111' }, alternateStyle: { backgroundColor: '#f6f8fa' } },
    });
    expect(view.header).toEqual({ ...EMPTY, fontWeight: 'bold' });
    expect(view.row).toEqual({ ...EMPTY, color: '#111111' });
    expect(view.zebra).toBe('#f6f8fa');
  });

  it('reads zebra as off when the overlay is absent and on when it carries a fill', () => {
    expect(readTableStyle({ type: 'table' }).zebra).toBe('');
    expect(readTableStyle({ row: { alternateStyle: {} } }).zebra).toBe('');
    expect(readTableStyle({ row: { alternateStyle: { backgroundColor: '#eee111' } } }).zebra).toBe(
      '#eee111',
    );
  });

  it('reads zebra as off when the overlay is a sequence rather than a map', () => {
    expect(readTableStyle({ row: { alternateStyle: ['#f6f8fa'] } }).zebra).toBe('');
    expect(readTableStyle({ row: 'striped' }).zebra).toBe('');
  });

  it('reports the table’s own fill, which the engine paints nowhere', () => {
    expect(readTableStyle({ style: { backgroundColor: '#00ff00' } }).ineffectiveFill).toBe(
      '#00ff00',
    );
    expect(readTableStyle({ style: { borderWidth: 0.5 } }).ineffectiveFill).toBe('');
    expect(readTableStyle({ type: 'table' }).ineffectiveFill).toBe('');
  });

  it('reports a hostile colour verbatim so it stays visible and clearable', () => {
    // Reported, NOT sanitized: the render site decides what may reach a style
    // (`isHexColor`), while the panel must still show the user what the file
    // says so they can remove it.
    const view = readTableStyle({
      header: { style: { backgroundColor: 'url(javascript:alert(1))' } },
      style: { backgroundColor: 'expression(1)' },
    });
    expect(view.header.backgroundColor).toBe('url(javascript:alert(1))');
    expect(view.ineffectiveFill).toBe('expression(1)');
  });

  it('degrades an unreadable node to an all-unset view rather than throwing', () => {
    for (const node of [undefined, null, 'table', 7, ['table']]) {
      const view = readTableStyle(node);
      expect(view.header).toEqual(EMPTY);
      expect(view.row).toEqual(EMPTY);
      expect(view.zebra).toBe('');
      expect(view.ineffectiveFill).toBe('');
    }
  });
});
