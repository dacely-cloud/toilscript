// Execute the generated REST, service RPC and free RPC guards. The stub runtime
// records the returned cookies and whether an unauthorized handler was entered.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const root = mkdtempSync(join(tmpdir(), 'auth-guards-'));
try {
  const runtime = join(root, 'node_modules/toiljs/server');
  mkdirSync(runtime, { recursive: true });
  writeFileSync(join(runtime, 'runtime.ts'), `
export class Request { method: i32 = 0; path: string = '/guard'; body: Uint8Array = new Uint8Array(0); }
export class Response {
  status: i32 = 200; cookies: i32 = 0;
  static text(value: string, status: i32 = 200): Response { const r = new Response(); r.status = status; return r; }
  static bytes(value: Uint8Array): Response { return new Response(); }
  static internalError(value: string): Response { return Response.text(value, 500); }
  setCookie(cookie: i32): Response { this.cookies = this.cookies * 10 + cookie; return this; }
}
export class RouteContext {}
export function matchRoute(pattern: string, req: Request): RouteContext | null { return new RouteContext(); }
export class Rest { static register(fn: (req: Request) => Response | null): void {} }
export class Rpc { static register(id: u32, fn: (body: Uint8Array) => Response): void {} }
`);
  writeFileSync(join(root, 'app.ts'), `
import { Request, Response } from 'toiljs/server/runtime';
@global namespace AuthService {
  export let valid: bool = false;
  export function hasSession(): bool { return valid; }
  export function clearSession(): i32 { return 1; }
  export function clearUserCookie(): i32 { return 2; }
}
@global enum RateLimit { TrailingWindow = 3 }
@global namespace RateLimitService {
  export let strategy: i32 = -1;
  export function guard(route:i32, tag:i32, limit:i32, window:i32):Response|null {
    strategy=tag; return Response.text('limited',429);
  }
}
let calls: i32 = 0;
@rest('limited') class Limited {
  @ratelimit(RateLimit.TrailingWindow,10,3600) @get('/') run():Response { calls++; return Response.text('ok'); }
}
export function trailingProbe():i32 {
  calls=0;
  const response=new Limited().__tryRoute(new Request())!;
  return RateLimitService.strategy*1000000+response.status*1000+calls;
}

@auth @rest('guard') class Guard {
  @get('/') run(): Response { calls++; return Response.text('ok'); }
}
@rest('method') class MethodGuard {
  @auth @get('/') run(): Response { calls++; return Response.text('ok'); }
}
@auth @service class Service {
  @remote run(): i32 { calls++; return 1; }
}
@service class MethodService {
  @auth @remote run(): i32 { calls++; return 1; }
}
@auth @remote function guardedFn(): i32 { calls++; return 1; }
function id(name: string): u32 {
  let h: u32 = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) h = (h ^ <u32>name.charCodeAt(i)) * 0x01000193;
  return h;
}
export function probe(surface: i32, valid: bool): i32 {
  AuthService.valid = valid; calls = 0;
  let response: Response;
  if (surface == 0) response = new Guard().__tryRoute(new Request())!;
  else if (surface == 1) response = new MethodGuard().__tryRoute(new Request())!;
  else if (surface == 2) response = new Service().__rpcDispatch(id('Service.run'), new Uint8Array(0));
  else if (surface == 3) response = new MethodService().__rpcDispatch(id('MethodService.run'), new Uint8Array(0));
  else response = __toilRpcFn_guardedFn(new Uint8Array(0));
  return response.status * 1000 + response.cookies * 10 + calls;
}
`);
  const out = join(root, 'app.wasm');
  const compiled = spawnSync(process.execPath, [resolve('bin/toilscript.js'), 'app.ts', '-o', out, '--runtime', 'stub'], { cwd: root, encoding: 'utf8' });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  const { instance } = await WebAssembly.instantiate(readFileSync(out), { env: { abort() { throw new Error('Wasm abort'); } } });
  assert.equal(instance.exports.trailingProbe(),3429000,'named trailing strategy reaches the guard and refuses the handler');
  for (let surface = 0; surface < 5; surface++) {
    assert.equal(instance.exports.probe(surface, 0), 401120, `surface ${surface} rejects and clears both cookies`);
    assert.equal(instance.exports.probe(surface, 1), 200001, `surface ${surface} calls authenticated handler without clearing cookies`);
  }

  // Constant expressions, named constants and class-level limits reach the guard with their values.
  const globals = `
import { Request, Response } from 'toiljs/server/runtime';
@global namespace AuthService {
  export function hasSession(): bool { return false; }
  export function clearSession(): i32 { return 1; }
  export function clearUserCookie(): i32 { return 2; }
}
@global enum RateLimit { FixedWindow = 0, SlidingWindow = 1, TokenBucket = 2, TrailingWindow = 3 }
@global namespace RateLimitService {
  export let route: i32 = -1;
  export let seen: i32 = 0;
  export function guard(id: i32, tag: i32, limit: i32, window: i32): Response | null {
    route = id; seen = tag * 100000 + limit * 1000 + window; return Response.text('limited', 429);
  }
}
`;
  const build = (source) => {
    writeFileSync(join(root, 'case.ts'), globals + source);
    const result = spawnSync(process.execPath, [resolve('bin/toilscript.js'), 'case.ts', '-o', join(root, 'case.wasm'), '--runtime', 'stub'], { cwd: root, encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  };
  const accepted = build(`
const LIMIT = 7;
const MINUTE: i32 = 60;
const STRATEGY = RateLimit.TokenBucket;
@rest('a') class A { @ratelimit(RateLimit.SlidingWindow, LIMIT, 5 * MINUTE) @get('/') run(): Response { return Response.text('ok'); } }
@rest('b') class B { @ratelimit(STRATEGY, 2 + 3, 5 * 60) @get('/') run(): Response { return Response.text('ok'); } }
@ratelimit(RateLimit.TrailingWindow, 9, 60) @rest('c') class C {
  @get('/') run(): Response { return Response.text('ok'); }
  @ratelimit(RateLimit.FixedWindow, 1, 2) @post('/') own(): Response { return Response.text('ok'); }
  @put('/') other(): Response { return Response.text('ok'); }
}
@ratelimit(RateLimit.TrailingWindow, 8, 60) @service class S { @remote run(): i32 { return 1; } }
@ratelimit(RateLimit.SlidingWindow, LIMIT * 2, MINUTE) @remote function free(): i32 { return 1; }
@auth() @rest('d') class D { @get('/') run(): Response { return Response.text('ok'); } }
class Plain { run(): i32 { return 1; } }
@author('someone') @rest('e') class E extends Plain { @get('/') go(): Response { return Response.text('ok'); } }
function id(name: string): u32 {
  let h: u32 = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) h = (h ^ <u32>name.charCodeAt(i)) * 0x01000193;
  return h;
}
function req(method: i32): Request { const r = new Request(); r.method = method; return r; }
export function seen(which: i32): i32 {
  RateLimitService.seen = -1;
  let r: Response | null = null;
  if (which == 0) r = new A().__tryRoute(req(0));
  else if (which == 1) r = new B().__tryRoute(req(0));
  else if (which == 2) r = new C().__tryRoute(req(0));
  else if (which == 3) r = new C().__tryRoute(req(1));
  else if (which == 4) r = new C().__tryRoute(req(2));
  else if (which == 5) r = new S().__rpcDispatch(id('S.run'), new Uint8Array(0));
  else if (which == 6) r = __toilRpcFn_free(new Uint8Array(0));
  return r != null && r.status == 429 ? RateLimitService.seen : -1;
}
export function route(): i32 { return RateLimitService.route; }
export function bareCall(): i32 { return new D().__tryRoute(req(0))!.status; }
`);
  assert.equal(accepted.status, 0, accepted.output);
  const cases = (await WebAssembly.instantiate(readFileSync(join(root, 'case.wasm')), { env: { abort() { throw new Error('Wasm abort'); } } })).instance.exports;
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((which) => cases.seen(which)),
    [107300, 205300, 309060, 1002, 309060, 308060, 114060], 'strategy, limit and window values reach the guard');
  const routes = [2, 3, 4].map((which) => { cases.seen(which); return cases.route(); });
  assert.equal(new Set(routes).size, 3, 'every route of a limited class keeps its own budget');
  assert.equal(cases.bareCall(), 401, '@auth() guards like @auth');

  // A guard that cannot be built is a compile error, never a route without its guard.
  const route = (decorators, before = '') => before + `@rest('x') class X { ${decorators} @get('/') run(): Response { return Response.text('ok'); } }`;
  const rejected = [
    ['variable limit', route('@ratelimit(RateLimit.FixedWindow, limit, 60)', 'let limit = 5;\n'), /@ratelimit.*constant/],
    ['call as window', route('@ratelimit(RateLimit.FixedWindow, 5, window())', 'function window(): i32 { return 60; }\n'), /@ratelimit.*constant/],
    ['negative limit', route('@ratelimit(RateLimit.FixedWindow, -5, 60)'), /@ratelimit.*constant/],
    ['missing window', route('@ratelimit(RateLimit.FixedWindow, 5)'), /@ratelimit\(strategy, limit, window\)/],
    ['no arguments', route('@ratelimit'), /@ratelimit\(strategy, limit, window\)/],
    ['extra argument', route('@ratelimit(RateLimit.FixedWindow, 5, 60, 1)'), /@ratelimit\(strategy, limit, window\)/],
    ['object argument', route('@ratelimit({ limit: 5, window: 60 })'), /@ratelimit\(strategy, limit, window\)/],
    ['unknown strategy', route('@ratelimit(RateLimit.Sliding, 5, 60)'), /RateLimit\.SlidingWindow/],
    ['string strategy', route("@ratelimit('sliding', 5, 60)"), /RateLimit\.SlidingWindow/],
    ['strategy out of range', route('@ratelimit(9, 5, 60)'), /RateLimit\.SlidingWindow/],
    ['malformed class limit', `@ratelimit(RateLimit.FixedWindow, 5) @rest('x') class X { @get('/') run(): Response { return Response.text('ok'); } }`, /@ratelimit\(strategy, limit, window\)/],
    ['two limits', route('@ratelimit(RateLimit.FixedWindow, 5, 60) @ratelimit(RateLimit.FixedWindow, 50, 3600)'), /Duplicate decorator/],
    ['auth with a role', route("@auth('admin')"), /@auth.*argument/],
    ...['Auth', 'authenticated', 'requireAuth', 'authorize', 'aut', 'atuh'].map((name) => [`@${name}`, route(`@${name}`), new RegExp(`@${name}.*@auth`)]),
    ...['rateLimit', 'rate_limit', 'RateLimited', 'ratelimt', 'throttle'].map((name) => [`@${name}`, route(`@${name}(RateLimit.FixedWindow, 5, 60)`), new RegExp(`@${name}.*@ratelimit`)]),
    ['near miss on a free remote', '@Auth @remote function f(): i32 { return 1; }', /@Auth.*@auth/],
    ['method without a route', `@rest('x') class X { @auth run(): i32 { return 1; } @get('/') go(): Response { return Response.text('ok'); } }`, /@auth.*route/],
    ['service method without @remote', '@service class S { @auth run(): i32 { return 1; } @remote go(): i32 { return 1; } }', /@auth.*@remote/],
    ['plain class', '@auth class P { run(): i32 { return 1; } }\nexport function p(): i32 { return new P().run(); }', /@auth.*@rest/],
    ['plain function', '@auth export function p(): i32 { return 1; }', /@auth.*@remote/],
    ['field', `@rest('x') class X { @auth value: i32 = 0; @get('/') go(): Response { return Response.text('ok'); } }`, /not valid here/],
    ['derived class of a guarded controller', `@auth @rest('b') class B { @get('/') run(): Response { return Response.text('ok'); } }\n@rest('x') class X extends B { @get('/') go(): Response { return Response.text('ok'); } }`, /'X'.*@auth.*'B'/],
    ['derived through a plain class', `@auth @rest('b') class B { @get('/') run(): Response { return Response.text('ok'); } }\nclass M extends B {}\n@rest('x') class X extends M { @get('/') go(): Response { return Response.text('ok'); } }`, /'X'.*@auth.*'B'/],
    ['derived class of a limited controller', `@ratelimit(RateLimit.FixedWindow, 5, 60) @rest('b') class B { @get('/') run(): Response { return Response.text('ok'); } }\n@rest('x') class X extends B { @get('/') go(): Response { return Response.text('ok'); } }`, /'X'.*@ratelimit.*'B'/],
    ['stream class', `@auth @stream('chat') class Chat { @connect open(): void {} }`, /@auth.*@connect/],
    ['stream hook', `@stream('chat') class Chat { @auth @connect open(): void {} }`, /@auth.*@connect/],
  ];
  const wrong = [];
  for (const [name, source, message] of rejected) {
    const result = build(source);
    if (result.status === 0) wrong.push(`${name}: compiled`);
    else if (!message.test(result.output)) wrong.push(`${name}: ${result.output.trim().slice(0, 300)}`);
    else if (/\bat .*\.js:/.test(result.output)) wrong.push(`${name}: crashed`);
  }
  assert.deepEqual(wrong, [], 'guards that cannot be built are compile errors');
  assert.equal(build(`@auth @rest('b') class B { @get('/') run(): Response { return Response.text('ok'); } }\n@auth @rest('x') class X extends B { @get('/') go(): Response { return Response.text('ok'); } }`).status, 0, 'a derived controller may repeat @auth');
  console.log('auth guard test: ALL PASS');
} finally {
  rmSync(root, { recursive: true, force: true });
}
