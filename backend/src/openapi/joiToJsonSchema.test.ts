import { describe, it, expect } from 'vitest';
import Joi from 'joi';

// API under test (T1): `joiToJsonSchema(schema: Joi.Schema): JsonSchema` in
// ./joiToJsonSchema. Pure function, built on `schema.describe()`.
import { joiToJsonSchema } from './joiToJsonSchema';

describe('joiToJsonSchema', () => {
  it('converts a string with min, max and pattern', () => {
    expect(joiToJsonSchema(Joi.string().min(2).max(10).pattern(/^[a-z]+$/))).toEqual({
      type: 'string',
      minLength: 2,
      maxLength: 10,
      pattern: '^[a-z]+$',
    });
  });

  it('converts an email string to format email', () => {
    expect(joiToJsonSchema(Joi.string().email())).toEqual({ type: 'string', format: 'email' });
  });

  it('converts a number with min and max', () => {
    expect(joiToJsonSchema(Joi.number().min(1).max(5))).toEqual({
      type: 'number',
      minimum: 1,
      maximum: 5,
    });
  });

  it('converts a boolean', () => {
    expect(joiToJsonSchema(Joi.boolean())).toEqual({ type: 'boolean' });
  });

  it('converts valid() values to an enum', () => {
    expect(joiToJsonSchema(Joi.string().valid('a', 'b'))).toEqual({
      type: 'string',
      enum: ['a', 'b'],
    });
  });

  it('converts an array to type array with items', () => {
    expect(joiToJsonSchema(Joi.array().items(Joi.string()))).toEqual({
      type: 'array',
      items: { type: 'string' },
    });
  });

  it('lists the required keys of an object in required', () => {
    const out = joiToJsonSchema(
      Joi.object({
        name: Joi.string().required(),
        age: Joi.number(),
        email: Joi.string().email().required(),
      }),
    ) as { type: string; properties: Record<string, unknown>; required: string[] };
    expect(out.type).toBe('object');
    expect(Object.keys(out.properties).sort()).toEqual(['age', 'email', 'name']);
    expect([...out.required].sort()).toEqual(['email', 'name']);
  });

  it('omits required when no key is required', () => {
    const out = joiToJsonSchema(Joi.object({ a: Joi.string().optional() })) as {
      required?: string[];
    };
    expect(out.required).toBeUndefined();
  });

  it('converts nested objects', () => {
    const out = joiToJsonSchema(
      Joi.object({ inner: Joi.object({ x: Joi.number().required() }).required() }),
    ) as { properties: { inner: { type: string; required: string[] } } };
    expect(out.properties.inner.type).toBe('object');
    expect(out.properties.inner.required).toEqual(['x']);
  });

  it('converts an unknown Joi type to {} instead of throwing', () => {
    expect(joiToJsonSchema(Joi.binary())).toEqual({});
    expect(joiToJsonSchema(Joi.any())).toEqual({});
  });

  it('is deterministic for the same schema', () => {
    const make = () => Joi.object({ b: Joi.string().required(), a: Joi.number() });
    expect(JSON.stringify(joiToJsonSchema(make()))).toBe(JSON.stringify(joiToJsonSchema(make())));
  });
});
