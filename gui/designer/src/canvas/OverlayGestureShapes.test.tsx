// Tests for OverlayGestureShapes.tsx: the alignment guide lines and the drop
// line as painted.
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DropLine, GuideLines } from './OverlayGestureShapes';

afterEach(() => vi.restoreAllMocks());

/** The four coordinates of a painted line. */
const coordinates = (line: Element) => ({
  x1: line.getAttribute('x1'),
  y1: line.getAttribute('y1'),
  x2: line.getAttribute('x2'),
  y2: line.getAttribute('y2'),
});

describe('GuideLines', () => {
  it('paints each guide at the render scale, outside pointer hit-testing', () => {
    // React reports two siblings with the same key through console.error.
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(
      <svg role="presentation">
        <GuideLines
          guides={[
            { x1: 1, y1: 2, x2: 3, y2: 4 },
            { x1: 5, y1: 6, x2: 7, y2: 8 },
          ]}
          scale={10}
        />
      </svg>,
    );
    const lines = [...container.querySelectorAll('line.sj-guide')].map((line) => ({
      ...coordinates(line),
      pointerEvents: (line as SVGLineElement).style.pointerEvents,
    }));
    expect(lines).toEqual([
      { x1: '10', y1: '20', x2: '30', y2: '40', pointerEvents: 'none' },
      { x1: '50', y1: '60', x2: '70', y2: '80', pointerEvents: 'none' },
    ]);
    expect(error).not.toHaveBeenCalled();
  });
});

describe('DropLine', () => {
  it('paints the line at the render scale', () => {
    const { container } = render(
      <svg role="presentation">
        <DropLine line={{ x1: 1, y1: 2, x2: 3, y2: 4 }} scale={10} />
      </svg>,
    );
    expect([...container.querySelectorAll('line.sj-drop-indicator')].map(coordinates)).toEqual([
      { x1: '10', y1: '20', x2: '30', y2: '40' },
    ]);
  });
});
