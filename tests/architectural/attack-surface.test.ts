import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

function routes(directory: string, prefix = ''): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return routes(path.join(directory, entry.name), `${prefix}/${entry.name}`);
    return /^route\.(ts|tsx|js|jsx)$/.test(entry.name) ? [prefix || '/'] : [];
  });
}

describe('reviewed HTTP attack surface', () => {
  it('contains only approved route handlers', () => {
    expect(routes(path.resolve(__dirname, '../../src/app')).sort()).toEqual([
      '/api/health', '/api/ready', '/api/v1/communications/unsubscribe', '/api/v1/form-token',
      '/api/v1/inquiries', '/api/v1/privacy/deletion-request', '/api/v1/webhooks/calendly',
      '/llms-full.txt', '/llms.txt',
    ]);
  });
});
