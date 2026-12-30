import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Diagnostic } from '../engine/types';
import { I18nProvider } from '../i18n/context';
import type { TextCollision } from './collisions';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import type { ReadNode } from './fixModel';

function draw(node: ReactElement, locale: 'en' | 'ja' = 'ja') {
  return render(<I18nProvider locale={locale}>{node}</I18nProvider>);
}

/** A read that finds nothing, so no diagnostic yields a fix (the existing rows). */
const noFix: ReadNode = () => undefined;

const withPath: Diagnostic = {
  severity: 'warning',
  code: 'undefined_style_name',
  category: 'style',
  message: 'styleName `heading` is not defined in the `styles` registry',
  args: { name: 'heading' },
  path: 'sections.body.items[0]',
  origin: 'core/src/validate.rs:42',
};

const pathless: Diagnostic = {
  severity: 'error',
  code: 'image_source_missing',
  category: 'data',
  message: 'image items need `src` or `data`',
  args: {},
};

describe('DiagnosticsPanel', () => {
  it('shows the empty state when there are no diagnostics', () => {
    draw(
      <DiagnosticsPanel diagnostics={[]} onSelect={vi.fn()} read={noFix} onApplyFix={vi.fn()} />,
    );
    expect(screen.getByText('問題はありません。')).toBeDefined();
  });

  it('renders localized message + severity from code and args', () => {
    draw(
      <DiagnosticsPanel
        diagnostics={[withPath]}
        onSelect={vi.fn()}
        read={noFix}
        onApplyFix={vi.fn()}
      />,
    );
    expect(
      screen.getByText('styleName `heading` は `styles` レジストリに定義されていません'),
    ).toBeDefined();
    expect(screen.getByText('警告')).toBeDefined();
  });

  it('never renders the engine origin', () => {
    const { container } = draw(
      <DiagnosticsPanel
        diagnostics={[withPath]}
        onSelect={vi.fn()}
        read={noFix}
        onApplyFix={vi.fn()}
      />,
    );
    expect(container.textContent).not.toContain('validate.rs');
  });

  it('selects the diagnostic path when a path-carrying row is clicked', () => {
    const onSelect = vi.fn();
    draw(
      <DiagnosticsPanel
        diagnostics={[withPath]}
        onSelect={onSelect}
        read={noFix}
        onApplyFix={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onSelect).toHaveBeenCalledWith('sections.body.items[0]');
  });

  it('renders a pathless diagnostic as an inert row (no button)', () => {
    draw(
      <DiagnosticsPanel
        diagnostics={[pathless]}
        onSelect={vi.fn()}
        read={noFix}
        onApplyFix={vi.fn()}
      />,
    );
    expect(screen.getByText('image 項目には `src` か `data` が必要です')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    ['a params path', 'non_finite_number', 'params', '合計'],
    ['a params path that reads as a template path', 'parse_error', 'params', 'total'],
    ['a definitions path', 'parse_error', 'definitions', 'properties.total'],
    ['the root of the template', 'parse_error', 'template', '.'],
    ['a template path the engine cut', 'parse_error', 'template', 'sections.body.items[0].it…'],
  ])('renders %s as an inert row (no button)', (_name, code, what, path) => {
    const onSelect = vi.fn();
    const diag: Diagnostic = {
      severity: 'error',
      code,
      category: 'parse',
      message: 'x',
      args: { what, path, detail: 'why' },
      path,
    };
    draw(
      <DiagnosticsPanel
        diagnostics={[diag]}
        onSelect={onSelect}
        read={noFix}
        onApplyFix={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    fireEvent.click(screen.getByText('エラー'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('selects the place in the template a parse error names', () => {
    const onSelect = vi.fn();
    const diag: Diagnostic = {
      severity: 'error',
      code: 'non_finite_number',
      category: 'parse',
      message: 'x',
      args: { what: 'template', path: 'sections.body.items[0].x' },
      path: 'sections.body.items[0].x',
    };
    draw(
      <DiagnosticsPanel
        diagnostics={[diag]}
        onSelect={onSelect}
        read={noFix}
        onApplyFix={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onSelect).toHaveBeenCalledWith('sections.body.items[0].x');
  });

  it('renders an HTML-looking arg value as inert text, never as markup', () => {
    const hostile: Diagnostic = {
      severity: 'warning',
      code: 'undefined_style_name',
      category: 'style',
      message: 'x',
      args: { name: '<img src=x onerror="alert(1)">' },
    };
    const { container } = draw(
      <DiagnosticsPanel
        diagnostics={[hostile]}
        onSelect={vi.fn()}
        read={noFix}
        onApplyFix={vi.fn()}
      />,
    );
    // The value is interpolated by formatMessage and rendered by React as text —
    // it appears verbatim and injects no element.
    expect(container.textContent).toContain('<img src=x onerror="alert(1)">');
    expect(container.querySelector('img')).toBeNull();
  });

  describe('quick-fix button', () => {
    const fixable: Diagnostic = {
      severity: 'warning',
      code: 'layout_key_on_leaf',
      category: 'layout',
      message: 'box layout keys ignored here',
      args: {},
      path: 'sections.body.items[0]',
    };
    // A read that resolves the fixable node to one carrying a removable box key.
    const readGap: ReadNode = () => ({ box: { gap: 4 } });

    it('renders a 修正 button for a fixable diagnostic and applies the ops on click', () => {
      const onApplyFix = vi.fn();
      draw(
        <DiagnosticsPanel
          diagnostics={[fixable]}
          onSelect={vi.fn()}
          read={readGap}
          onApplyFix={onApplyFix}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: '修正' }));
      expect(onApplyFix).toHaveBeenCalledWith([
        { op: 'removeKey', path: 'sections.body.items[0]', keys: ['box', 'gap'] },
      ]);
    });

    it('offers the fix on a parse ERROR that names an unknown item key', () => {
      // The document does not parse at all, so this row is the only way back.
      const parse: Diagnostic = {
        severity: 'error',
        code: 'parse_error',
        category: 'parse',
        message: 'failed to parse template',
        args: { what: 'template', path: 'sections.body.items[1]', detail: 'x', key: 'styleNames' },
        path: 'sections.body.items[1]',
      };
      const onApplyFix = vi.fn();
      draw(
        <DiagnosticsPanel
          diagnostics={[parse]}
          onSelect={vi.fn()}
          read={() => ({ type: 'line', styleNames: ['a'] })}
          onApplyFix={onApplyFix}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: '修正' }));
      expect(onApplyFix).toHaveBeenCalledWith([
        { op: 'removeKey', path: 'sections.body.items[1]', keys: ['styleNames'] },
      ]);
    });

    it('offers the fix on an unused binding declaration', () => {
      // The declaration a hand-written (or AI-written) document orphaned: the
      // panel reaches the registry entry, so the row is actionable rather than
      // a warning the user has to find in the file themselves.
      const onApplyFix = vi.fn();
      const unused: Diagnostic = {
        severity: 'warning',
        code: 'unused_binding',
        category: 'data',
        message: 'binding declaration `who` is not used',
        args: { name: 'who' },
        path: 'sections.body.items[0].bindings.who',
      };
      draw(
        <DiagnosticsPanel
          diagnostics={[unused]}
          onSelect={vi.fn()}
          read={() => ({ bindings: { who: { key: 'customer.name' } } })}
          onApplyFix={onApplyFix}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: '修正' }));
      expect(onApplyFix).toHaveBeenCalledWith([
        { op: 'removeKey', path: 'sections.body.items[0]', keys: ['bindings', 'who'] },
      ]);
    });

    it('renders one button PER candidate, each applying its own ops', () => {
      // Two equally valid answers: only the author knows which source to keep,
      // so both are offered rather than one being picked for them.
      const onApplyFix = vi.fn();
      const conflict: Diagnostic = {
        severity: 'error',
        code: 'image_source_conflict',
        category: 'data',
        message: 'image items must set either src or data',
        args: {},
        path: 'sections.body.items[0]',
      };
      draw(
        <DiagnosticsPanel
          diagnostics={[conflict]}
          onSelect={vi.fn()}
          read={() => ({ src: 'data:image/png;base64,AA==', data: { key: 'logo' } })}
          onApplyFix={onApplyFix}
        />,
      );
      // Clicking the SECOND button must apply the SECOND batch — asserting only
      // that "something fired" would pass with both buttons wired to one fix.
      fireEvent.click(screen.getByRole('button', { name: 'data を残す' }));
      expect(onApplyFix).toHaveBeenCalledWith([
        { op: 'removeKey', path: 'sections.body.items[0]', keys: ['src'] },
      ]);
      fireEvent.click(screen.getByRole('button', { name: 'src を残す' }));
      expect(onApplyFix).toHaveBeenLastCalledWith([
        { op: 'removeKey', path: 'sections.body.items[0]', keys: ['data'] },
      ]);
      // EACH button carries its own instant tooltip, and neither reaches for a
      // native `title` — the chrome convention holds per button, not per row.
      expect(document.querySelectorAll('[data-sj-tip]').length).toBe(2);
      expect(document.querySelector('[title]')).toBeNull();
    });

    it('names the value a rewrite will author, rather than just the action', () => {
      // A removal is fully described by the message; a write puts a number the
      // author never typed into their document, so the button carries it.
      const overflow: Diagnostic = {
        severity: 'warning',
        code: 'flow_item_overflow',
        category: 'layout',
        message: 'item overflows the flow region',
        args: { over: 41.3, avail: 451 },
        path: 'sections.body.items[0]',
      };
      draw(
        <DiagnosticsPanel
          diagnostics={[overflow]}
          onSelect={vi.fn()}
          read={() => ({ type: 'rect', box: { w: 500, h: 20 } })}
          onApplyFix={vi.fn()}
        />,
      );
      expect(screen.getByRole('button', { name: '幅を 458.7pt に縮める' })).toBeTruthy();
    });

    it('gives the 修正 button an instant-tooltip label (never a native title)', () => {
      const { container } = draw(
        <DiagnosticsPanel
          diagnostics={[fixable]}
          onSelect={vi.fn()}
          read={readGap}
          onApplyFix={vi.fn()}
        />,
      );
      // The TipBubble carries the explanatory label (decorative, aria-hidden);
      // the native `title` attribute is banned by the chrome convention.
      expect(screen.getByText(/元に戻せます/)).toBeDefined();
      expect(container.querySelector('[title]')).toBeNull();
    });

    it('shows the 修正 button on a pathless-but-fixable diagnostic (orientation)', () => {
      const orientation: Diagnostic = {
        severity: 'warning',
        code: 'orientation_ignored',
        category: 'layout',
        message: 'orientation ignored',
        args: {},
      };
      draw(
        <DiagnosticsPanel
          diagnostics={[orientation]}
          onSelect={vi.fn()}
          read={() => ({ orientation: 'landscape' })}
          onApplyFix={vi.fn()}
        />,
      );
      expect(screen.getByRole('button', { name: '修正' })).toBeDefined();
    });

    it('renders no 修正 button when the diagnostic has no mechanical fix', () => {
      draw(
        <DiagnosticsPanel
          diagnostics={[withPath]}
          onSelect={vi.fn()}
          read={readGap}
          onApplyFix={vi.fn()}
        />,
      );
      expect(screen.queryByRole('button', { name: '修正' })).toBeNull();
    });
  });

  describe('GUI advisories', () => {
    const collision: TextCollision = {
      page: 0,
      a: { path: 'sections.header.items[1]', label: 'title' },
      b: { path: 'sections.header.items[2]', label: 'delivery_no' },
    };

    function drawAdvisories(
      advisories: readonly TextCollision[],
      onSelect: (path: string) => void = vi.fn(),
    ) {
      return draw(
        <DiagnosticsPanel
          diagnostics={[]}
          advisories={advisories}
          onSelect={onSelect}
          read={noFix}
          onApplyFix={vi.fn()}
        />,
      );
    }

    it('names both items and a one-based page number', () => {
      drawAdvisories([collision]);
      expect(
        screen.getByText('1 ページ目で `title` と `delivery_no` の文字が重なっています。'),
      ).toBeDefined();
      expect(screen.getByText('確認')).toBeDefined();
    });

    it('is not the empty state when only an advisory is present', () => {
      // The reported defect: a document the engine passes cleanly still said
      // "no problems" while text sat on top of text.
      drawAdvisories([collision]);
      expect(screen.queryByText('問題はありません。')).toBeNull();
    });

    it('keeps the empty state when both lists are empty', () => {
      drawAdvisories([]);
      expect(screen.getByText('問題はありません。')).toBeDefined();
    });

    it('selects the first of the two items when the row is clicked', () => {
      const onSelect = vi.fn();
      drawAdvisories([collision], onSelect);
      fireEvent.click(screen.getByRole('button'));
      expect(onSelect).toHaveBeenCalledWith('sections.header.items[1]');
    });

    it('renders engine diagnostics and advisories together', () => {
      draw(
        <DiagnosticsPanel
          diagnostics={[withPath]}
          advisories={[collision]}
          onSelect={vi.fn()}
          read={noFix}
          onApplyFix={vi.fn()}
        />,
      );
      expect(
        screen.getByText('styleName `heading` は `styles` レジストリに定義されていません'),
      ).toBeDefined();
      expect(screen.getByText('確認')).toBeDefined();
    });

    it('renders an HTML-looking item label as inert text, never as markup', () => {
      const { container } = drawAdvisories([
        {
          page: 0,
          a: { path: 'a', label: '<img src=x onerror="alert(1)">' },
          b: { path: 'b', label: 'other' },
        },
      ]);
      expect(container.textContent).toContain('<img src=x onerror="alert(1)">');
      expect(container.querySelector('img')).toBeNull();
    });

    it('renders one row per collision', () => {
      drawAdvisories([
        collision,
        {
          page: 1,
          a: { path: 'sections.body.items[0]', label: 'total' },
          b: { path: 'sections.body.items[1]', label: 'note' },
        },
      ]);
      expect(screen.getAllByRole('button')).toHaveLength(2);
    });
  });
});
