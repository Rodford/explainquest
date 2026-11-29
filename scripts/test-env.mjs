import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { validateEnv } from '../src/lib/env-schema.mjs';
import path from 'node:path';

// Synthetic values only. No provider requests, credentials or .env files are created.
const fixture = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-public-key-only',
  SUPABASE_SERVICE_ROLE_KEY: 'EXQ82_PRIVATE_SUPABASE_CANARY_8174',
  OPENAI_API_KEY: 'EXQ82_PRIVATE_OPENAI_CANARY_6279',
  OPENAI_MODEL: 'test-model-not-for-api-calls',
};
const results = [];
function pass(name) { results.push({name,status:'PASS'}); console.log(`PASS ${name}`); }
const childEnv = {...process.env,...fixture,NEXT_TELEMETRY_DISABLED:'1'};
function run(args, env=childEnv) {
  return spawnSync(process.execPath,args,{env,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
}
try {
  assert.deepEqual(validateEnv(fixture),fixture);
  for (const key of Object.keys(fixture)) {
    for (const value of [undefined,'','   ']) {
      assert.throws(()=>validateEnv({...fixture,[key]:value}),e=>e.message.includes(key));
    }
  }
  pass('Every required variable rejects missing, empty and whitespace-only values');
  for(const url of ['not a URL','file:///private','ftp://example.com']) {
    assert.throws(()=>validateEnv({...fixture,NEXT_PUBLIC_SUPABASE_URL:url}));
  }
  pass('Malformed and non-HTTP(S) URLs are rejected');
  try { validateEnv({...fixture,NEXT_PUBLIC_SUPABASE_URL:'private-input-not-for-logs'}); }
  catch(e) { assert(!e.message.includes('private-input-not-for-logs')); for(const value of Object.values(fixture)) assert(!e.message.includes(value)); }
  pass('Validation errors identify variable names without exposing their values');

  // Blank overrides prevent any existing local .env file from masking these failures.
  for (const key of Object.keys(fixture)) {
    const result=run(['node_modules/next/dist/bin/next','build','--webpack'],{...childEnv,[key]:''});
    assert.notEqual(result.status,0);
    const output=(result.stdout??'')+(result.stderr??'');
    assert(output.includes('Missing or invalid environment configuration:') && output.includes(key));
    assert(!output.includes('Compiled successfully'));
    for(const secret of [fixture.SUPABASE_SERVICE_ROLE_KEY,fixture.OPENAI_API_KEY]) assert(!output.includes(secret));
    pass(`Production build fails before compilation when ${key} is empty`);
  }
  console.log('Building production artifacts with synthetic keys…');
  const build=run(['node_modules/next/dist/bin/next','build','--webpack']);
  if(build.status!==0) throw new Error(`Production build failed: ${(build.stdout??'')+(build.stderr??'')}`);
  pass('Production build succeeds with complete synthetic configuration');
  const audit=run(['scripts/audit-client.mjs']);
  assert.equal(audit.status,0,audit.stderr);
  pass(audit.stdout.trim());

  // Prove the audit detects an actual value leak, not just environment variable names.
  const {mkdtemp,rm}=await import('node:fs/promises');
  const injected=await mkdtemp('.next/static/exq82-audit-');
  try {
    await writeFile(`${injected}/canary.js`,`const accidentalLeak=${JSON.stringify(fixture.OPENAI_API_KEY)};`);
    assert.notEqual(run(['scripts/audit-client.mjs']).status,0);
  } finally {
    const resolved=path.resolve(injected);
    const parent=path.resolve('.next/static')+path.sep;
    assert(resolved.startsWith(parent) && path.basename(resolved).startsWith('exq82-audit-'));
    await rm(resolved,{recursive:true,force:true});
  }
  pass('Client audit rejects an intentionally injected secret value; test file removed');
  assert.equal(run(['scripts/audit-client.mjs']).status,0);
  const server=await readFile('src/lib/env.server.ts','utf8');
  assert(server.includes("import 'server-only'"));
  const publicSource=await readFile('src/lib/env.public.ts','utf8');
  assert(!publicSource.includes('SERVICE_ROLE') && !publicSource.includes('OPENAI_API_KEY'));
  pass('Server environment is marked server-only; public module contains only public variables');
} catch(e) { results.push({name:'Environment verification',status:'FAIL',error:e.message}); console.error(e.message); process.exitCode=1; }
finally {
  await mkdir('docs',{recursive:true});
  await writeFile('docs/EXQ-82-test-results.json',JSON.stringify({testedAt:new Date().toISOString(),scope:'Local production build using synthetic credentials; no provider calls or deployment',results},null,2)+'\n');
}
