const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const action = process.argv[2] || 'up';
if (!['up', 'down'].includes(action)) {
  console.error('[db] Use up or down. Down removes every applied migration in reverse order.');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('[db] DATABASE_URL is required.');
  process.exit(1);
}

const directory = path.resolve(__dirname, '../supabase/migrations');
const files = fs.readdirSync(directory).filter(file => /^\d+_[a-z0-9_]+\.sql$/.test(file) && !file.endsWith('_rollback.sql')).sort();
const statements = [
  'SELECT pg_advisory_xact_lock(60482003);',
  'CREATE SCHEMA IF NOT EXISTS brandmania_migrations;',
  'REVOKE ALL ON SCHEMA brandmania_migrations FROM PUBLIC, anon, authenticated;',
  'CREATE TABLE IF NOT EXISTS brandmania_migrations.applied (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now());',
  'REVOKE ALL ON brandmania_migrations.applied FROM PUBLIC, anon, authenticated;',
];

try {
  for (const file of action === 'up' ? files : [...files].reverse()) {
    const forward = fs.readFileSync(path.join(directory, file), 'utf8');
    const checksum = crypto.createHash('sha256').update(forward).digest('hex');
    statements.push(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM brandmania_migrations.applied WHERE name = '${file}' AND checksum <> '${checksum}') THEN RAISE EXCEPTION 'Applied migration checksum mismatch'; END IF; END $$;`);
    const exists = `EXISTS (SELECT 1 FROM brandmania_migrations.applied WHERE name = '${file}')`;
    statements.push(`SELECT ${action === 'up' ? 'NOT ' : ''}${exists} AS should_apply \\gset`, '\\if :should_apply');
    if (action === 'up') {
      statements.push(`\\echo Applying ${file}`, forward, `INSERT INTO brandmania_migrations.applied (name, checksum) VALUES ('${file}', '${checksum}');`);
    } else {
      const rollback = file.replace(/\.sql$/, '_rollback.sql');
      statements.push(`\\echo Reversing ${rollback}`, fs.readFileSync(path.join(directory, rollback), 'utf8'), `DELETE FROM brandmania_migrations.applied WHERE name = '${file}';`);
    }
    statements.push('\\endif');
  }
  execFileSync('psql', ['--no-psqlrc', '--no-password', '--single-transaction', '--set', 'ON_ERROR_STOP=1', '--file', '-'], {
    env: { ...process.env, PGDATABASE: process.env.DATABASE_URL, PGCONNECT_TIMEOUT: '10' },
    input: statements.join('\n'), encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
  });
  console.log(`[db] ${action} completed transactionally; already applied migrations were skipped.`);
} catch (error) {
  if (error.code === 'ENOENT' && error.path === 'psql' || error.code === 'ENOENT' && !error.path) {
    console.error('[db] psql is not installed or not on PATH.');
    process.exit(2);
  }
  console.error('[db] Migration failed; transaction rolled back. Check database access, migration checksums and SQL locally. Provider diagnostics are withheld to protect credentials.');
  process.exit(1);
}
