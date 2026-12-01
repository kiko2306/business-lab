// Regenerates docs/openapi.json from the real app. Run via
// `./scripts/check.sh backend openapi`; spec.drift.test.ts fails when the
// committed file differs from what this writes.
import fs from 'fs';
import path from 'path';
import { createApp } from '../app';
import { generateOpenApi } from './generate';

const target = path.resolve(__dirname, '../../../docs/openapi.json');
fs.writeFileSync(target, JSON.stringify(generateOpenApi(createApp()), null, 2) + '\n');
console.log(`wrote ${target}`);
