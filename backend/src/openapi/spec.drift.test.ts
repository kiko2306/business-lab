import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

// No mocks: the pool is created lazily (utils/database.ts getPool), so importing
// the routers and building the app never connects to the database.
// createApp() lives in ../app (T2 extracts it from index.ts). It only builds
// the Express app and mounts routes: no listen, no ensureSchema, no
// schedulers, no Docker work. index.ts keeps those and calls createApp().
import { createApp } from '../app';
import { generateOpenApi } from './generate';

type Op = { security?: Array<Record<string, string[]>>; 'x-capability'?: string };
type Doc = { paths: Record<string, Record<string, Op>> };

// backend/src/openapi -> repo root. In the check.sh container the repo is
// mounted at /repo and the backend runs from /repo/backend, so this resolves
// to /repo/docs/openapi.json.
const SPEC_FILE = path.resolve(__dirname, '../../../docs/openapi.json');

describe('openapi spec drift', () => {
  it('docs/openapi.json matches the spec generated from the real app', () => {
    const generated = JSON.stringify(generateOpenApi(createApp()), null, 2) + '\n';
    const committed = fs.existsSync(SPEC_FILE) ? fs.readFileSync(SPEC_FILE, 'utf8') : '';
    expect(
      committed === generated,
      'docs/openapi.json is out of date: run ./scripts/check.sh backend openapi to regenerate docs/openapi.json',
    ).toBe(true);
  });
});

describe('openapi spec of the real app', () => {
  const doc = generateOpenApi(createApp()) as unknown as Doc;

  it('lists post /auth/login', () => {
    expect(doc.paths['/auth/login']?.post).toBeDefined();
  });

  it('lists get /services/status', () => {
    expect(doc.paths['/services/status']?.get).toBeDefined();
  });

  it('lists get /users with bearerAuth security and an x-capability', () => {
    const op = doc.paths['/users']?.get;
    expect(op).toBeDefined();
    expect(op?.security).toEqual([{ bearerAuth: [] }]);
    expect(typeof op?.['x-capability']).toBe('string');
    expect(op?.['x-capability']).toBeTruthy();
  });
});
