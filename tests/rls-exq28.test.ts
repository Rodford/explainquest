import { PGlite } from '@electric-sql/pglite';
import { readdir, readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';

it('EXQ-28 and EXQ-23 enforce student isolation and roll back the SQL fixtures', async () => {
  const db = new PGlite();
  try {
    // Mirror the local auth setup used by the quest database tests.
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth, public to anon, authenticated, service_role;
    `);
    const migrations = (await readdir('supabase/migrations')).filter(f => f.endsWith('.sql')).sort();
    for (const file of migrations) {
      await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
    }

    // Execute the same transaction used by the PowerShell runner.
    const sql = await readFile('supabase/test-rls-exq28.sql', 'utf8');
    const summaries: string[] = [];
    await db.exec(sql, {
      onNotice: ({ message }) => {
        if (message?.startsWith('ALL ')) summaries.push(message);
      },
    });
    expect(summaries).toContain('ALL 79 RLS CHECKS PASSED');
    expect(summaries).toContain('ALL 120 EXQ23 MATRIX CASES AND 5 RLS-ENABLED CHECKS PASSED');
    expect((await db.query('select id from auth.users')).rows).toEqual([]);
  } finally {
    await db.close();
  }
}, 30000);
