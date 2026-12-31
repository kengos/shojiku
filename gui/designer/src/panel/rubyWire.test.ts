// @vitest-environment node
//
// The drift guard for the ruby model's copies of the engine: how it counts an
// entry's characters, and the item struct that carries `ruby` and `rubySize`.
// Same shape as `linkWire.test.ts`.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RUBY_CAPABILITY } from './rubyModel';

const ENGINE = new URL('../../../../engine/', import.meta.url);

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, ENGINE)), 'utf8');
}

describe('the ruby wire the panel mirrors', () => {
  it('counts the characters of an entry the way the engine does', () => {
    expect(read('core/src/validate/ruby.rs')).toContain('s.chars().nth(MAX_RUBY_LEN).is_some()');
  });

  it('finds both keys on the text item struct, and the capability that gates them', () => {
    const items = read('core/src/template/items.rs');
    const text = items.slice(items.indexOf('pub struct TextItem'));
    const body = text.slice(0, text.indexOf('\n}\n'));
    expect(body).toContain('pub ruby: Vec<RubyPair>');
    expect(body).toContain('#[serde(rename = "rubySize"');
    expect(read('authoring/src/capabilities/list/items.rs')).toContain(`"${RUBY_CAPABILITY}",`);
  });
});
