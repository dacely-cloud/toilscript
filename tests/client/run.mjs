// Generate the client of a small @rest controller, run it against a recording fetch, and check the
// URLs it requests. Path parameters often come from links or other users' data.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const root = mkdtempSync(join(tmpdir(), 'rest-client-'));
try {
  const runtime = join(root, 'node_modules/toiljs/server');
  mkdirSync(runtime, { recursive: true });
  writeFileSync(join(runtime, 'runtime.ts'), `
export class Request { method: i32 = 0; body: Uint8Array = new Uint8Array(0); }
export class Response { static text(value: string, status: i32 = 200): Response { return new Response(); } }
export class RouteContext {}
export function matchRoute(pattern: string, req: Request): RouteContext | null { return null; }
export class Rest { static register(fn: (req: Request) => Response | null): void {} }
`);
  writeFileSync(join(root, 'app.ts'), `
import { Response } from 'toiljs/server/runtime';
@rest('projects') class Projects {
  @get('/:id') one(): Response { return Response.text(''); }
  @post('/:id/delete') remove(): Response { return Response.text(''); }
  @get('/:idx/:id') two(): Response { return Response.text(''); }
  @get('/files/v:id/:name') file(): Response { return Response.text(''); }
}
@rest class Root {
  @get('/:org/:repo') repo(): Response { return Response.text(''); }
}
`);
  const client = join(root, 'client.ts');
  const compiled = spawnSync(process.execPath, [resolve('bin/toilscript.js'), 'app.ts', '-o', 'app.wasm', '--runtime', 'stub', '--rpcModule', 'client.ts'], { cwd: root, encoding: 'utf8' });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);

  const urls = [];
  const fetch = async (url, init) => { urls.push(`${init.method} ${url}`); return { ok: true }; };
  const code = stripTypeScriptTypes(readFileSync(client, 'utf8'), { mode: 'strip' })
    .replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const scope = {};
  new Function('globalThis', 'fetch', code)(scope, fetch);
  const { projects, root: top } = scope.__toilRest;

  const requested = async (call) => { urls.length = 0; await call(); return urls[0]; };
  assert.equal(await requested(() => projects.one({ params: { id: 7 } })), 'GET /projects/7');
  assert.equal(await requested(() => projects.one({ params: { id: 'a/b?c#d' } })), 'GET /projects/a%2Fb%3Fc%23d');
  assert.equal(await requested(() => projects.one({ params: { id: "$&$'" }, query: { q: 'x y' } })), "GET /projects/%24%26%24'?q=x+y");
  assert.equal(await requested(() => projects.one({ params: { id: '...' } })), 'GET /projects/...');
  assert.equal(await requested(() => projects.two({ params: { idx: 1, id: 2 } })), 'GET /projects/1/2');
  assert.equal(await requested(() => projects.two({ params: { id: 2, idx: 1 } })), 'GET /projects/1/2', 'names that start alike keep their place');
  assert.equal(await requested(() => projects.two({ params: { idx: ':id', id: 2 } })), 'GET /projects/%3Aid/2');
  assert.equal(await requested(() => projects.file({ params: { name: 'x' } })), 'GET /projects/files/v:id/x', 'only whole segments are parameters');

  // A value that would remove or rename path segments never reaches fetch.
  urls.length = 0;
  for (const id of ['..', '.', '']) {
    await assert.rejects(projects.remove({ params: { id } }), /path parameter "id"/);
  }
  await assert.rejects(top.repo({ params: { org: '', repo: 'example.com' } }), /path parameter "org"/);
  assert.deepEqual(urls, []);
  console.log('REST client test: ALL PASS');
} finally {
  rmSync(root, { recursive: true, force: true });
}
