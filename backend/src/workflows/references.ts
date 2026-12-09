// `{{ source.key }}` references between nodes (contract section 7).
//
// Parsing and substitution are plain string work: a reference names a value,
// it is never evaluated. There is no expression language, no function call,
// no property path beyond one level — so there is nothing to inject.

const REF = /\{\{\s*([a-z][a-z0-9_]*)\.([a-z][a-z0-9_]*)\s*\}\}/g;

export interface Reference {
  source: string;
  key: string;
  raw: string;
}

export function parseReferences(value: string): { refs: Reference[]; malformed: boolean } {
  const refs: Reference[] = [];
  for (const m of value.matchAll(REF)) refs.push({ source: m[1], key: m[2], raw: m[0] });
  // Anything that still looks like a placeholder after removing the valid ones
  // is a typo the user should hear about at save time, not a literal "{{".
  const rest = value.replace(REF, '');
  return { refs, malformed: rest.includes('{{') || rest.includes('}}') };
}

/** True when the whole value is exactly one reference (types must then match). */
export function isWholeReference(value: string): boolean {
  const { refs } = parseReferences(value);
  return refs.length === 1 && value.trim() === refs[0].raw;
}

export class MissingValueError extends Error {
  readonly code = 'RUN_MISSING_VALUE';
  constructor(readonly reference: string) {
    super(`No value for ${reference}`);
  }
}

/**
 * Replaces every reference by its value, as text. A reference with no value
 * fails the node (contract 7: deterministic; never an empty string).
 */
export function substitute(value: string, values: Map<string, Record<string, string>>): string {
  return value.replace(REF, (raw, source: string, key: string) => {
    const v = values.get(source)?.[key];
    if (v === undefined || v === null) throw new MissingValueError(raw);
    return String(v);
  });
}
