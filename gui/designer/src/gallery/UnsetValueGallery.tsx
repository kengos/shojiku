// The rows of an item's unset fields: the value the item renders with and where
// it comes from, for each place that can make it, beside a set field and a style
// line taken off the item. The values are fixed; nothing is written back.

import { surfaceFields } from '@shojiku/designer-core';
import { COMPOSITES } from '../panel/schema/composites';
import { SchemaFields } from '../panel/schema/SchemaFields';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { Panel, PROPERTY_PANEL_WIDTH } from './Panel';

/** An item in a named style, inside something that sets a size, in a document
 * with a default line height. */
const CASCADE: CascadeContext = {
  surface: { kind: 'itemStyle', type: 'text' },
  own: { style: undefined, styleNames: ['Heading'] },
  registry: {
    Heading: {
      fontWeight: 'bold',
      color: '#b91c1c',
      textDecoration: 'underline',
      borderColor: 'blue',
      borderWidth: { bottom: 1 },
    },
  },
  layers: {
    outer: [{ style: { fontSize: 12, textCombineUpright: 'all' }, styleNames: undefined }],
    defaults: [{ style: { lineHeight: 1.6 }, styleNames: undefined }],
  },
  floor: {},
  capabilities: undefined,
};

const KEYS = [
  'fontSize',
  'fontWeight',
  'lineHeight',
  'color',
  'letterSpacing',
  'textDecoration',
  'borderColor',
  'borderWidth',
  'textCombineUpright',
];
const FIELDS = surfaceFields({ kind: 'style' }, COMPOSITES).filter(({ key }) => KEYS.includes(key));

/** The examples keep their values, and open nothing. */
const keep = () => undefined;

const EXAMPLES = [
  { title: 'Nothing set', values: {} },
  { title: 'Set on the item', values: { fontSize: 9, textDecoration: 'none' } },
] as const;

export function UnsetValueGallery() {
  return (
    <section aria-labelledby="unset-values" className="p-4 pb-0">
      <h2 id="unset-values" className="m-0 mb-2 text-base font-semibold text-text">
        Values of an item's unset fields
      </h2>
      <div className="flex flex-wrap items-start gap-6">
        {EXAMPLES.map(({ title, values }) => (
          <Panel key={title} title={title} width={PROPERTY_PANEL_WIDTH}>
            <SchemaFields
              fields={FIELDS}
              values={values}
              context={{
                shape: 'Style',
                unset: { effective: (key) => effectiveValueIn(CASCADE, key), onSource: keep },
              }}
              onEdit={keep}
            />
          </Panel>
        ))}
      </div>
    </section>
  );
}
