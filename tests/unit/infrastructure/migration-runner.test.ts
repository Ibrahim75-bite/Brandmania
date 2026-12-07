import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function run(action = 'up', databaseUrl: string | undefined = 'postgres://user:private-password@db/test', failure?: object) {
  const calls: { executable: string; args: string[]; options: any }[] = [];
  const output: string[] = [];
  const proc = { argv: ['node', 'migrate.js', action], env: { DATABASE_URL: databaseUrl }, exitCode: 0, exit(code: number) { this.exitCode = code; throw new Error('exit'); } };
  try {
    vm.runInNewContext(fs.readFileSync('scripts/migrate.js', 'utf8'), {
      __dirname: path.resolve('scripts'), process: proc,
      console: { log: (s: string) => output.push(s), error: (s: string) => output.push(s) },
      require(name: string) {
        if (name === 'fs' || name === 'node:fs') return fs;
        if (name === 'path' || name === 'node:path') return path;
        if (name === 'crypto' || name === 'node:crypto') return require('node:crypto');
        return { execFileSync(executable: string, args: string[], options: any) { calls.push({ executable, args, options }); if (failure) throw failure; return ''; } };
      },
    });
  } catch (error) { if ((error as Error).message !== 'exit') throw error; }
  return { calls, output: output.join('\n'), code: proc.exitCode };
}

describe('real migration runner', () => {
  it('runs ordered forward SQL transactionally and guards applied migrations with durable history', () => {
    const { calls, code } = run();
    expect(code).toBe(0);
    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call.executable).toBe('psql');
    expect(call.args).toEqual(expect.arrayContaining(['--no-psqlrc', '--single-transaction', '--set', 'ON_ERROR_STOP=1']));
    expect(call.args.join(' ')).not.toContain('private-password');
    expect(call.options.env.PGDATABASE).toContain('private-password');
    expect(call.options.input).toContain('pg_advisory_xact_lock');
    expect(call.options.input).toContain('brandmania_migrations.applied');
    expect(call.options.input).toContain('\\if');
    const forward = call.options.input as string;
    expect(forward.indexOf('20261102000001_production_hardening.sql')).toBeLessThan(forward.indexOf('20261206000001_email_suppressions.sql'));
    expect(forward.indexOf('20261206000001_email_suppressions.sql')).toBeLessThan(forward.indexOf('20261206000002_booking_events.sql'));
    expect(forward).not.toContain('_rollback.sql');
  });

  it('rolls back in explicit reverse order', () => {
    const { calls } = run('down');
    const sql = calls[0]?.options.input ?? '';
    expect(sql.indexOf('20261206000002_booking_events_rollback.sql')).toBeGreaterThan(-1);
    expect(sql.indexOf('20261206000002_booking_events_rollback.sql')).toBeLessThan(sql.indexOf('20261206000001_email_suppressions_rollback.sql'));
    expect(sql.indexOf('20261206000001_email_suppressions_rollback.sql')).toBeLessThan(sql.indexOf('20261102000001_production_hardening_rollback.sql'));
  });

  it.each([['up', '', undefined, 1], ['invalid', 'db', undefined, 1], ['up', 'db', { code: 'ENOENT', message: 'private-password' }, 2], ['up', 'db', { status: 3, stderr: 'private-password' }, 1]] as const)('fails honestly and never prints credentials (%s)', (action, url, failure, code) => {
    const result = run(action, url, failure);
    expect(result.code).toBe(code);
    expect(result.output).not.toContain('private-password');
    expect(result.output).not.toContain('successfully');
  });
});
