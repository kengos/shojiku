// The line that names where a value comes from: its words for each source, and
// where it is a button.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/context';
import { SourceLine, type SourceLineProps } from './SourceLine';
import type { ValueSource } from './valueInEffect';

function draw(props: SourceLineProps, locale = 'en') {
  return render(
    <I18nProvider locale={locale}>
      <SourceLine {...props} />
    </I18nProvider>,
  );
}

const STYLE: ValueSource = { kind: 'style', name: '見出し' };

describe('SourceLine', () => {
  it('names each source', () => {
    const words = (source: ValueSource) => {
      const { container, unmount } = draw({ source });
      const text = container.textContent;
      unmount();
      return text;
    };
    expect(words(STYLE)).toBe('From style "見出し"');
    expect(words({ kind: 'header' })).toBe("From the header row's settings");
    expect(words({ kind: 'row' })).toBe("From the body rows' settings");
    expect(words({ kind: 'table' })).toBe("From the table's settings");
    expect(words({ kind: 'container' })).toBe('Inherited from the level above');
    expect(words({ kind: 'document' })).toBe('From document defaults');
  });

  it('adds a value the field cannot show', () => {
    draw({ source: STYLE, unread: 'blue' });
    expect(screen.getByText('From style "見出し" (blue)')).toBeTruthy();
  });

  it('says that the value is one for each side', () => {
    draw({ source: { kind: 'row' }, bySide: true });
    expect(
      screen.getByText("From the body rows' settings (each side has its own border)"),
    ).toBeTruthy();
  });

  it('opens the part of the document settings that edits a style or the defaults', () => {
    const onOpen = vi.fn();
    draw({ source: STYLE, onOpen });
    draw({ source: { kind: 'document' }, onOpen });
    fireEvent.click(screen.getByRole('button', { name: 'From style "見出し", Document settings' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'From document defaults, Document settings' }),
    );
    expect(onOpen.mock.calls).toEqual([['styles'], ['defaults']]);
  });

  it('is named in Japanese by the source and where it goes', () => {
    draw({ source: STYLE, unread: 'blue', onOpen: vi.fn() }, 'ja');
    const button = screen.getByRole('button', {
      name: 'スタイル「見出し」由来（blue）、文書設定へ',
    });
    expect(button.textContent).toBe('スタイル「見出し」由来（blue）');
    expect(button.classList.contains('underline')).toBe(true);
  });

  it('is text for a container, and where nothing opens', () => {
    draw({ source: { kind: 'container' }, onOpen: vi.fn() });
    draw({ source: STYLE });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws the name of a style as text', () => {
    const { container } = draw({ source: { kind: 'style', name: '<b>{x}</b>' } });
    expect(container.textContent).toBe('From style "<b>{x}</b>"');
    expect(container.querySelector('b')).toBeNull();
  });
});
