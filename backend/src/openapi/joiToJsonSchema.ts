import type Joi from 'joi';

export type JsonSchema = Record<string, unknown>;

type Described = {
  type?: string;
  flags?: { presence?: string; only?: boolean };
  allow?: unknown[];
  rules?: Array<{ name: string; args?: Record<string, unknown> }>;
  keys?: Record<string, Described>;
  items?: Described[];
};

// describe() prints a pattern as "/src/flags"; a RegExp can appear in hand-built descriptions.
function patternSource(regex: unknown): string | undefined {
  if (regex instanceof RegExp) return regex.source;
  if (typeof regex !== 'string') return undefined;
  const match = /^\/(.*)\/[a-z]*$/s.exec(regex);
  return match ? match[1] : regex;
}

function applyRules(out: JsonSchema, d: Described, names: Record<string, string>): void {
  for (const rule of d.rules ?? []) {
    const limit = rule.args?.limit;
    if (rule.name === 'email') out.format = 'email';
    else if (rule.name === 'integer' && out.type === 'number') out.type = 'integer';
    else if (rule.name === 'pattern') {
      const pattern = patternSource(rule.args?.regex);
      if (pattern !== undefined) out.pattern = pattern;
    } else if (typeof limit === 'number' && names[rule.name]) out[names[rule.name]] = limit;
  }
}

function convert(d: Described): JsonSchema {
  let out: JsonSchema;
  switch (d.type) {
    case 'string':
      out = { type: 'string' };
      applyRules(out, d, { min: 'minLength', max: 'maxLength' });
      break;
    case 'number':
      out = { type: 'number' };
      applyRules(out, d, { min: 'minimum', max: 'maximum' });
      break;
    case 'boolean':
      out = { type: 'boolean' };
      break;
    case 'date':
      out = { type: 'string', format: 'date-time' };
      break;
    case 'array':
      out = { type: 'array' };
      if (d.items?.length === 1) out.items = convert(d.items[0]);
      applyRules(out, d, { min: 'minItems', max: 'maxItems' });
      break;
    case 'object': {
      out = { type: 'object' };
      const keys = d.keys ?? {};
      const properties: Record<string, JsonSchema> = {};
      const required: string[] = [];
      for (const [name, child] of Object.entries(keys)) {
        properties[name] = convert(child);
        if (child.flags?.presence === 'required') required.push(name);
      }
      out.properties = properties;
      if (required.length) out.required = required;
      return out;
    }
    default:
      // Unknown types stay free-form: a generator must not fail on a schema it cannot describe.
      return {};
  }
  // valid() lists the only accepted values; allow() just adds extras, so it is no enum.
  if (d.flags?.only && d.allow) {
    const values = d.allow.filter((v) => ['string', 'number', 'boolean'].includes(typeof v));
    if (values.length) out.enum = values;
  }
  return out;
}

export function joiToJsonSchema(schema: Joi.Schema): JsonSchema {
  return convert(schema.describe() as unknown as Described);
}
