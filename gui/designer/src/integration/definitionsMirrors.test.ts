// @vitest-environment node
//
// The facts about definitions that the data-item editor keeps a copy of, each
// asked of the REAL wasm engine (never a mock): the longest `enum`, the
// `(type, format)` → field-type table and the labels-ignored rule on it, what a
// `precision` may be, the keys of a declared display format, and the field-type
// names a template format may not take. The types of a field are read from the
// engine's key catalog. The engine reads definitions with a crate
// from another repository, so there is no source here to compare a copy with;
// what the engine answers is the reference.
// A format the engine learns that `FORMATS` below does not list goes unseen:
// add it there when docdefs is raised to a version that has one.
// Loads the `make engine:wasm` pkg exactly as the other integration suites do.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { enumValues } from '@shojiku/designer-core';
import { beforeAll, describe, expect, it } from 'vitest';
import { MAX_ENUM_VALUES } from '../data/enumModel';
import { engineFieldType, memberMismatch } from '../data/enumRules';
import type { EngineTransport } from '../engine/transport';
import type { Diagnostic } from '../engine/types';
import { createWasmTransport, type WasmEngine } from '../engine/wasmTransport';
import { RESERVED_FORMAT_NAMES } from '../formats/model';

const REPO = new URL('../../../../', import.meta.url);
const PKG_JS = new URL('engine/wasm/pkg/shojiku_wasm.js', REPO);
const PKG_WASM = new URL('engine/wasm/pkg/shojiku_wasm_bg.wasm', REPO);

interface WasmModule {
  initSync(input: { module: BufferSource }): unknown;
  Engine: new () => WasmEngine & { setLocale(id: string, overlay?: string | null): void };
}

async function loadModule(): Promise<WasmModule> {
  if (!existsSync(fileURLToPath(PKG_WASM))) {
    throw new Error('engine/wasm/pkg is missing — run `make engine:wasm` before the gui gates');
  }
  const mod = (await import(PKG_JS.href)) as unknown as WasmModule;
  mod.initSync({ module: readFileSync(fileURLToPath(PKG_WASM)) });
  return mod;
}

const TEMPLATE = 'sections: { body: { type: flow, items: [] } }';

type Member = string | number | boolean;

let transport: EngineTransport;

beforeAll(async () => {
  const mod = await loadModule();
  const engine = new mod.Engine();
  engine.setLocale('en-US', null);
  transport = createWasmTransport(engine);
});

/** What the engine says about definitions of one field `f`. */
async function validateField(field: object): Promise<readonly Diagnostic[]> {
  const definitions = JSON.stringify({ type: 'object', properties: { f: field } });
  return (await transport.validate(TEMPLATE, '{}', definitions)).items;
}

const refusals = (items: readonly Diagnostic[]) =>
  items.filter((d) => d.severity === 'error').map((d) => d.message);

describe('the longest enum', () => {
  const field = (n: number) => ({
    type: 'string',
    enum: Array.from({ length: n }, (_, i) => `v${i}`),
  });

  it('is read at MAX_ENUM_VALUES and refused one past it', async () => {
    expect(refusals(await validateField(field(MAX_ENUM_VALUES)))).toEqual([]);
    const [refusal] = refusals(await validateField(field(MAX_ENUM_VALUES + 1)));
    expect(refusal).toContain(`${MAX_ENUM_VALUES}`);
    expect(refusal).toContain('enum');
  });
});

const TYPES = enumValues('SchemaType');

describe('the field type of (type, format)', () => {
  const FORMATS = [
    ...['', 'date', 'date-time', 'image', 'currency', 'percentage', 'quantity'],
    // Formats of OpenAPI and hints the engine has no field type for.
    ...['time', 'duration', 'email', 'uri', 'uuid', 'password', 'float', 'int64', 'person-name'],
  ];
  // The engine writes this one type without the hyphen of its format.
  const named = (type: string) => (type === 'date-time' ? 'datetime' : type);

  for (const type of TYPES) {
    it(`${type}: the engine ignores labels exactly on what is not text, by that type`, async () => {
      for (const format of FORMATS) {
        const items = await validateField({
          type,
          ...(format === '' ? {} : { format }),
          enum: [{ value: 'a', label: '' }],
        });
        expect(refusals(items)).toEqual([]);
        const ignored = items.filter((d) => d.code === 'definitions_enum_labels_ignored');
        const mapped = engineFieldType(type, format);
        expect(
          ignored.map((d) => d.args.type),
          `(${type}, ${format})`,
        ).toEqual(mapped === 'string' ? [] : [named(mapped)]);
      }
    });
  }

  it('warns about no label where no member has one', async () => {
    const items = await validateField({ type: 'number', enum: [1, 2] });
    expect(items.map((d) => d.code)).not.toContain('definitions_enum_labels_ignored');
  });
});

describe('a member of another type', () => {
  // A member of each type that holds one, and the same value in another type.
  const EXAMPLES: Readonly<Record<string, readonly [Member, Member]>> = {
    string: ['1', 1],
    number: [1, '1'],
    integer: [2, '2'],
    boolean: [true, 'true'],
  };

  it('has an example for every type that holds members', () => {
    const holding = TYPES.filter((type) => type !== 'object' && type !== 'array');
    expect(Object.keys(EXAMPLES).sort()).toEqual([...holding].sort());
  });

  it('is matched by no value of the field, which `memberMismatch` flags', async () => {
    const said = async (type: string, member: Member, value: unknown) => {
      const schema = { type: 'object', properties: { f: { type, enum: [member] } } };
      const params = JSON.stringify({ f: value });
      const { items } = await transport.validate(TEMPLATE, params, JSON.stringify(schema));
      return items.some((d) => d.code === 'params_enum_mismatch');
    };
    for (const [type, [own, other]] of Object.entries(EXAMPLES)) {
      expect([memberMismatch(type, own), await said(type, own, own)], type).toEqual([false, false]);
      expect([memberMismatch(type, other), await said(type, other, own)], type).toEqual([
        true,
        true,
      ]);
    }
  });
});

describe('the display keys', () => {
  it('takes a whole number of 32 bits as precision, and nothing else', async () => {
    for (const precision of [0, 20, 2 ** 32 - 1]) {
      expect(refusals(await validateField({ type: 'number', precision }))).toEqual([]);
    }
    for (const precision of [-1, 1.5, 2 ** 32, '2']) {
      const [refusal] = refusals(await validateField({ type: 'number', precision }));
      expect(refusal).toContain('properties.f.precision');
    }
  });

  it('reads a display format as an id and an optional label', async () => {
    const formats = (...displayFormats: object[]) =>
      validateField({ type: 'number', displayFormats });
    expect(refusals(await formats({ id: 'a' }, { id: 'b', label: 'B' }))).toEqual([]);
    expect(refusals(await formats({ label: 'B' }))).toHaveLength(1);
    const [unknown] = refusals(await formats({ id: 'a', lable: 'B' }));
    // The whole list of keys: a new one has to be added to the editor.
    expect(unknown).toContain('expected `id` or `label`');
  });
});

describe('the names of the field types', () => {
  it('are refused as the name of a template format, and another name is not', async () => {
    const reserved = async (name: string) => {
      const formats = { [name]: { type: 'date', pattern: 'yyyy' } };
      const template = JSON.stringify({ formats, sections: { body: { type: 'flow', items: [] } } });
      const { items } = await transport.validate(template);
      return items.some((d) => d.code === 'reserved_format_name');
    };
    for (const name of RESERVED_FORMAT_NAMES) {
      expect(await reserved(name), name).toBe(true);
    }
    expect(await reserved('fiscal')).toBe(false);
  });
});
