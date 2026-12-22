# Changelog

## [v0.1.69] - 2026-12-22

- Never compile a route without the guard its author wrote. `@ratelimit` accepts constant expressions and named constants (`5 * MINUTE`), and works on a `@rest` or `@service` class for every route without a limit of its own. Anything that cannot become a guard is now a compile error: other argument shapes, `@auth` with arguments, guards on streams, plain functions and methods without a route, names such as `@Auth` or `@rateLimit`, and a controller that extends a guarded class without repeating the guard. A transform that implements such a name itself must remove the decorator.
- Keep one value per key in `JSON` objects. `set` replaces an existing key, `JSON.parse` keeps the last value like JavaScript, and `objectKeys()` returns a copy. Lookups in objects with more than 16 keys use an index whose cost clients cannot raise by choosing the keys: reading all members of a 10,000-key object takes 1 ms instead of 119 ms.
- Read JSON integers beyond 64 bits as the nearest double, like JavaScript, instead of wrapping them to a small value, and reject leading zeros. `asI64()` of a number above the signed range returns `i64.MAX_VALUE`, not a negative value.
- Never let a failed ToilDB operation pass for a success or an answer. `Events.append`, `Counter.add`, `Capacity.setTotal`, `Documents.exists` and `Membership.contains` trap when the store is unavailable, like the other operations that cannot report it. `Unique.release` returns whether the caller owned the key, and traps on failure. `create`, `enqueue`, `confirm` and `cancel` still return `false`, and `Db.lastError()` now tells a failure from a plain refusal.
- Run `finally` blocks when `break` or `continue` leaves the `try` or `catch` block, and run every enclosing one from the inside out for `return` as well. A `return` from an inlined function with `finally` no longer returns from its caller, and `return call()` with a `void` call no longer drops the call.
- Build URLs in the generated `Server.REST` client by whole path segments, so `:id` never fills part of `:idx`, and reject path parameters that are empty, `.` or `..`, which would request a different route.
- Keep the promise that malformed `@data` input clears `DataReader.ok` instead of trapping: lengths near 2^31 no longer overflow the bounds check, a message cannot ask for more array elements than it has bytes (plus 65,536 for elements without fields), and arrays nest at most 512 deep, like JSON.
- Merge AssemblyScript's current `main`, commit `14096d0a` (#3053), which aligns automatic semicolon insertion with TypeScript.
- Make modules smaller without any work at startup. A shrinking build stores a static string in one data segment instead of two when there are many, and `toildb.types` lists only the types a collection stores. A server module of 802 KB becomes 749 KB and loads about a quarter faster.
- Build and test with TypeScript 7.1.2 only, through its stable API paths, and run the migration suite in `npm test`.

## [v0.1.68] - 2026-11-17

- Merge AssemblyScript's current `main`, commit `b6bda05c29c9eb7d07d7f6cb2703508483b30493` (v0.28.20), including faster calendar calculations and the compact-imports feature flag. Preserve ToilScript's unsigned `Date.now()` host ABI and all fork compiler, standard library, metadata, and editor extensions.
- Upgrade to stable Binaryen 132.0.0. Update C API feature flags, expression IDs, memory orders, atomic fences, and renamed glue functions. Keep atomic loads, stores, read-modify-write operations, compare-exchange, and fences sequentially consistent; validate all 604 inlined API constants and every glue export in the test suite.
- Refresh root dependencies and loader transitive dependencies, and update rtrace plotting to d3 7.9.2 and jsdom 31.0.1 with a reproducible lockfile. The standalone rtrace plotting package now requires Node 22.22.2, 24.15.0, or 26 and later.
- Retain TypeScript 6.0.3 for its JavaScript compiler API and the current typescript-eslint peer requirement. Continue testing generated editor declarations with the latest stable native TypeScript 7.0.2 alias.
- Serialize dynamic `JSON` values and objects with a structural `toJSON()` method, without a base class or decorator. Preserve nested arrays, nullable objects, and scalar or string results from custom serializers.

## [v0.1.67] - 2026-10-28

- Format u128/u256 decimal strings in 10^19 chunks using native-limb division, replacing per-bit conversion. Maximum-value probes through the native meter improved from 101,229,762 to 505,638 gas for u128 and from 388,102,795 to 952,570 for u256.
- Generate lowercase and contextual casing properties from pinned Unicode 17 data. Fix final sigma across word boundaries and long runs of case-ignorable characters, including newly cased scripts.
- Select literal normalization forms before emitting code/data, excluding composition tables from NFD/NFKD-only modules; dynamic forms remain runtime-validated.
- Emit strategy tag 3 for `RateLimit.TrailingWindow`.

Validation includes the official Unicode normalization corpus through literal and dynamic forms, every simple lowercase mapping, large-integer reference comparisons, compiler fixtures and route-guard execution.

## [v0.1.66] - 2026-10-18

- Emit plain `@data` / `@user` editor declarations with `--editorTypes`, including typed instance encoders and static decoders. Supports TypeScript 7.0.2 and WebStorm without JavaScript language-service plugins.
- Complete TypeScript 6 plugin codec signatures and static DataWriter/DataReader typings.
- Resolve explicit SDK type directives from installed packages as well as the dialect's built-in types under TypeScript 7.
- Add sorted cursor indexes, atomic partition batches, derive change and continuation APIs, document scans, budget snapshots, Job startup metadata, and explicit collection replication/placement metadata.
- Add strict u256 parsing, checked integer arithmetic, Unicode normalization and properties, generated encoded sizes, and a shared TypeScript/ToilScript subset. Reject unsupported RegExp at compile time.

Validation includes TypeScript 6 and 7 editor checks with real-error controls, compiled codec round trips, database API suites, Unicode conformance, checked arithmetic comparisons, and the full compiler suite.

## [v0.1.65] - 2026-10-13

- No changes


## [v0.1.64] - 2026-10-13

- No changes


## [v0.1.63] - 2026-10-04

- Add request-safe Events `get` and `last` point reads with stored-schema decoding.
- Add bounded Unique `lookupMany` batch owner lookup.
- Declare Documents `enqueue` in the ambient TypeScript API, test TypeScript/WASM parity, and clarify write acceptance semantics.


## [v0.1.62] - 2026-09-28

- No changes


## [v0.1.61] - 2026-09-28

- No changes


## [v0.1.60] - 2026-07-10

- No changes


## [v0.1.59] - 2026-07-09

- No changes


## [v0.1.58] - 2026-07-08

- No changes


## [v0.1.57] - 2026-07-07

- No changes


## [v0.1.56] - 2026-07-06

- No changes


## [v0.1.55] - 2026-07-05

- No changes


## [v0.1.54] - 2026-07-04

- No changes


## [v0.1.53] - 2026-07-03

- No changes


## [v0.1.52] - 2026-07-03

- No changes


## [v0.1.51] - 2026-07-03

- No changes


## [v0.1.50] - 2026-06-29

- No changes


## [v0.1.49] - 2026-06-28

- No changes


## [v0.1.49] - 2026-06-28

- Add the per-domain Analytics API: `Analytics.self()` / `Analytics.site(domain)` / `Analytics.listSites(cursor, limit)` — a site reads its own analytics; the `dacely.com` domain reads any site.
- Harden the analytics frame decode against a truncated/corrupt frame (bound the count loops by the reader's `ok` flag).

## [v0.1.48] - 2026-06-26

- No changes


## [v0.1.47] - 2026-06-26

- No changes


## [v0.1.46] - 2026-06-26

- No changes


## [v0.1.45] - 2026-06-26

- No changes


## [v0.1.44] - 2026-06-25

- No changes


## [v0.1.43] - 2026-06-25

- No changes


## [v0.1.42] - 2026-06-24

- No changes


## [v0.1.41] - 2026-06-24

- No changes


## [v0.1.38] - 2026-06-21

- No changes


## [v0.1.37] - 2026-06-21

- No changes


## [v0.1.36] - 2026-06-20

### Other Changes

- fix(ts-plugin): skip static @collection fields (TS2300) ([#19](https://github.com/dacely-cloud/toilscript/pull/19)) by @BlobMaster41




## [v0.1.35] - 2026-06-20

- No changes


## [v0.1.33] - 2026-06-19

### Other Changes

- feat(database): support @collection static (plugin-free Db.coll typing) ([#17](https://github.com/dacely-cloud/toilscript/pull/17)) by @BlobMaster41




## [v0.1.32] - 2026-06-19

- No changes


## [v0.1.31] - 2026-06-18

### Dependencies

- chore(deps-dev): bump esbuild from 0.28.0 to 0.28.1 ([#7](https://github.com/dacely-cloud/toilscript/pull/7)) by @dependabot[bot]

### Other Changes

- breaking: rename Record handle to Documents, key-first generics, no import ([#16](https://github.com/dacely-cloud/toilscript/pull/16)) by @BlobMaster41




## [v0.1.30] - 2026-06-18

### Other Changes

- fix: type @database static collection handles in the editor ([#15](https://github.com/dacely-cloud/toilscript/pull/15)) by @BlobMaster41




## [v0.1.29] - 2026-06-18

### Other Changes

- feat: ToilDB membership family (Membership handle + dbKindCheck) ([#13](https://github.com/dacely-cloud/toilscript/pull/13)) by @BlobMaster41
- feat: ToilDB capacity family + ambient handles/decorators (no import) ([#14](https://github.com/dacely-cloud/toilscript/pull/14)) by @BlobMaster41




## [v0.1.28] - 2026-06-17

### Other Changes

- feat(toildb): @database codegen + @data Uint8Array; type SubtleCrypto ABI ids ([#11](https://github.com/dacely-cloud/toilscript/pull/11)) by @BlobMaster41
- feat: ToilDB view + getMany handles + @query/@action permission check ([#12](https://github.com/dacely-cloud/toilscript/pull/12)) by @BlobMaster41




## [v0.1.27] - 2026-06-16

### Other Changes

- feat(types): type @ratelimit strategy as the RateLimit enum ([#10](https://github.com/dacely-cloud/toilscript/pull/10)) by @BlobMaster41




## [v0.1.26] - 2026-06-16

### Other Changes

- fix(ts-plugin): export-match @data/@user codec augmentation (TS2395) ([#9](https://github.com/dacely-cloud/toilscript/pull/9)) by @BlobMaster41




## [v0.1.25] - 2026-06-15

- No changes


## [v0.1.24] - 2026-06-15

- fix(types): declare the @cache / @auth / @user / @ratelimit decorators in toilscript.d.ts so editors stop reporting "Cannot find name" on them


## [v0.1.23] - 2026-06-15

### Other Changes

- feat: @ratelimit(strategy, limit, window) route decorator ([#8](https://github.com/dacely-cloud/toilscript/pull/8)) by @BlobMaster41




## [v0.1.23] - 2026-06-15

- feat(parser): @ratelimit(strategy, limit, window) route decorator ([#8](https://github.com/dacely-cloud/toilscript/pull/8))


## [v0.1.22] - 2026-06-13

- No changes


## [v0.1.22] - 2026-06-13

- feat(parser): @auth / @user decorators + typed AuthService.getUser()
- feat(parser): @cache(ttl) decorator for route responses


## [v0.1.21] - 2026-06-13

- No changes


## [v0.1.20] - 2026-06-13

- No changes


## [v0.1.19] - 2026-06-12

- No changes


## [v0.1.18] - 2026-06-08

### Other Changes

- fix(crypto): global crypto usable from global scope + typed in the editor ([#6](https://github.com/dacely-cloud/toilscript/pull/6)) by @BlobMaster41




## [v0.1.17] - 2026-06-08

### Other Changes

- fix: serialize bigint REST bodies and type generated encode() as ArrayBuffer-backed ([#2](https://github.com/dacely-cloud/toilscript/pull/2)) by @BlobMaster41
- feat(crypto): synchronous Web Crypto / SubtleCrypto std module ([#3](https://github.com/dacely-cloud/toilscript/pull/3)) by @BlobMaster41




## [v0.1.16] - 2026-06-08

- Add a synchronous Web Crypto / SubtleCrypto standard-library module
  (`std/assembly/crypto.ts` + `crypto/{algorithms,key,subtle}.ts` +
  `bindings/webcrypto.ts`), backed by metered `env.crypto.*` host functions. The
  surface: `crypto.subtle.digest/encrypt/decrypt/sign/verify/importKey/exportKey/
  deriveBits/deriveKey`, `crypto.getRandomValues`, `crypto.randomUUID`, plus
  ergonomic helpers (`crypto.sha256`/`sha512`/`hmacSha256`, `*Text` string
  variants, `crypto.toHex`). Algorithms: SHA-1/256/384/512 (+SHA-3), HMAC,
  PBKDF2, HKDF, AES-GCM/CBC/CTR, ECDSA (P-256/P-384), Ed25519, ECDH, X25519.
- Deliberate deviations from the web spec: the API is synchronous (no Promises);
  algorithm parameters are small classes (`AesGcmParams`, ...) not object
  literals; key usages are an `i32` bitmask; `deriveKey` takes an explicit bit
  length. RSA, on-host key generation, and the `jwk` format are not provided —
  RSA was dropped because the only pure-Rust implementation has an unfixable
  timing side-channel (RUSTSEC-2023-0071); keys are imported, never generated.
- `crypto.getRandomValues` moved out of `bindings/dom.ts` (the old
  `getRandomValuesN` import) into the new module, backed by `crypto.fill_random`.


## [v0.1.15] - 2026-06-06

- The generated client module (`--rpcModule`) is now lint-clean. It leads with `/* eslint-disable */` (it is auto-generated, not meant to be edited or linted), and the generated REST client builds its error messages with a template literal instead of `string + number` concatenation, which `@typescript-eslint/restrict-plus-operands` flags. No behavior or type change; regenerate with a server build to pick it up.


## [v0.1.14] - 2026-06-06

- Editor: the codec members the compiler injects into a `@data` class are now TYPED in the editor, not merely error-free. The language-service plugin declaration-merges typed signatures onto each `@data` class (appending ambient decls to the file the editor sees), so `value.toJSON()` is `JSON`, `value.encode()` is `Uint8Array`, and `Type.decode(bytes)` / `Type.fromJSON(j)` return the class, with autocomplete. A typo or a member on a non-`@data` type still errors. Also adds the ambient declaration for the globalized `JSON` value tree (`JSON.obj()`/`arr()`/`parse()`/`stringify()`, `.set()`/`.push()`/`.get()`/`.toString()`, the `is*`/`as*` accessors). Editor-only; compiler behavior is unchanged.


## [v0.1.13] - 2026-06-06

- No changes


## [v0.1.13] - 2026-06-06

- Editor: the language-service plugin now stops a class, method, or function that is used only via a toil-native decorator (`@data`, `@rest`, `@service`, `@remote`, `@route` and the verb shortcuts, `@main`, ...) from being reported as unused ("declared but never used", `TS6133` / `TS6196`), in both the semantic and the suggestion (greying) streams. The check is scoped to the known toil decorators, so an undecorated unused declaration is still flagged. Compiler behavior is unchanged.


## [v0.1.12] - 2026-06-06

- Editor: the language-service plugin now also hides the false `TS2339` ("Property '<m>' does not exist on type '<T>'") for the members the compiler injects into a `@data` class - `encode` / `encodeInto` / `decode` / `decodeFrom` / `toJSON` / `fromJSON` / `dataId`, both instance and static. The suppression is scoped by type to `@data` classes, so a typo, or the same member name on any other type, still surfaces. This lets server code build and return a `Response` carrying a serialized `@data` body (e.g. `Response.json(value.toJSON().toString()).setHeader(...)`) without spurious editor errors. Compiler behavior is unchanged.


## [v0.1.11] - 2026-06-06

- No changes


## [v0.1.11] - 2026-06-06

- Add the `@rest` / `@route` HTTP layer. Tag a class `@rest("prefix")` and its methods with `@route({ method, path, stream })` or a verb shortcut (`@get` / `@post` / `@put` / `@del` / `@patch` / `@head` / `@options`) to declare HTTP routes. Each controller self-registers, so a handler that calls `Rest.dispatch(req)` serves every route: HTTP method plus the prefix-joined path with `:param` capture, request-body decode and response encode per `DataStream.JSON` / `DataStream.Binary`. Adds globalized `Methods` and `DataStream` enums and their ambient editor declarations.
- Extend `--rpcModule` to also emit a working, typed `Server.REST.<controller>.<route>(args)` `fetch` client (URL building, path params, JSON/binary body, typed response parse) into the generated client module, alongside the existing `@data` classes and the `@remote`/`@service` surface. Route `:param` names are emitted as safe object keys (quoted unless a plain identifier), so a hostile route path cannot inject code into the generated client.
- Security: bound JSON parse nesting depth at 512. The recursive-descent parser had no depth limit, so a small hostile input (e.g. a body of `[[[[...`) could overflow the stack and trap the instance, reachable wherever untrusted JSON is parsed (now including `@rest` JSON-stream request bodies). Over-nested input now fails as an ordinary parse error; valid JSON is unaffected.
- Merge the upstream fix to evaluate a `call_indirect` callee before its arguments (#2994), adapted for the fork's closures code path.


## [v0.1.10] - 2026-06-05

- No changes


## [v0.1.10] - 2026-06-05

- Add ambient editor declarations for the `@data`/`@remote`/`@service` decorators (typed as their decorator targets: class decorators take the constructor, the method decorator takes target/key/descriptor) so IDEs resolve them instead of reporting `TS2304: Cannot find name 'data'`. The bundled TS language-service plugin already suppresses the remaining decorator-grammar notices. Compiler behavior unchanged.


## [v0.1.9] - 2026-06-05

### Other Changes

- fix(rpc): bound @data array decode (CWE-770) + hard-error on unsupported types ([#1](https://github.com/dacely-cloud/toilscript/pull/1)) by @BlobMaster41




## [v0.1.9] - 2026-06-05

- Harden the `@data` codegen against hostile input: the generated array decoders now stop at the bytes actually present (`&& r.ok` / `&&__r.ok`) instead of looping on the wire-supplied element count, so a tiny payload claiming billions of elements can no longer exhaust memory (CWE-770). No change to the wire format or to well-formed decoding.
- Emit a hard compile error for an unsupported `@data` field or `@remote` parameter/return type (a `Map`, a nested array, a non-`@data` class, ...) instead of silently generating an uncompilable client module.


## [v0.1.8] - 2026-06-05

- Add the `@data` binary codec: tag a class `@data` and the compiler generates `encode`/`decode` (compact, self-identifying, little-endian, with a stable FNV-1a typeId at the message boundary) plus a `toJSON`/`fromJSON` view, over scalars, `bool`, `string`, native `u128`/`i128`/`u256`/`i256`, nested `@data`, and `Array<T>`. Round-trip covered by `npm run test:data`.
- Add `@remote` and `@service` decorators plus `--rpcModule <path.ts>` (and `--rpcRuntime`, default `toiljs/io`): the server build emits one TypeScript module describing the client-callable surface, an `export class` per `@data` type (positional constructor, `encodeInto`/`encode`/`decodeFrom`/`decode`/`dataId`, declared field modifiers preserved), plus `declare global { const Server }`, so a client gets a typed `Server.fn()` / `Server.service.method()` API (all async) with no imports.


## [v0.1.7] - 2026-06-05

- Add a native `JSON` standard-library global (no import): a dynamic value tree (`JSON.obj()/arr()/of()/nul()` with chainable `.set()/.push()`, serialized via `toString()`, so a type can implement `toJSON(): JSON`), the typed serializer `JSON.stringify<T>` (booleans, signed and unsigned integers, floats with NaN and Infinity mapping to null, escaped strings, null, and arrays), and `JSON.parse` (recursive descent yielding the value tree, returning an error value on malformed input rather than trapping). Value accessors include `isNull` through `isError`, `asBool`/`asF64`/`asI64`/`asU64`/`asString`, and `length`/`at`/`has`/`get`/`objectKeys`. Covered by an exhaustive `npm run test:json` suite.


## [v0.1.6] - 2026-06-05

- Relocate the big-integer ambient declarations (`u128`/`i128`/`u256`/`i256`) into `std/assembly/toilscript.d.ts` alongside `@main`, and drop the now-unused compiled `std/assembly/toilscript.ts`. No API change, the types resolve exactly as before.


## [v0.1.5] - 2026-06-05

- Add native `u128`, `i128` and `u256` (plus `i256`) integer types: an audited 128/256-bit integer implementation lives in `std/assembly/bignum` (Apache-2.0), promoted to global types via a top-level library entry, with ambient declarations for editors. Usable with no import, like the built-in integer types.
- Add `std/ts-plugin.cjs`, a TypeScript Language Service plugin that suppresses the decorator-grammar false positives (TS1206, TS1249) stock TypeScript emits for toil-native decorators (`@main`, `@inline`, `@unmanaged`, ...) in editors. Wired into `std/assembly.json` so every project extending it gets a clean editor (VS Code, WebStorm) with no source-level `@ts-ignore`. Editor-only, does not affect `toilscript`/asc builds, and real type errors are still reported.
- Tighten the `@main` declaration from `(...args: any[]): any` to a strict generic decorator signature (no `any`).


## [v0.1.4] - 2026-05-31

- No changes

## [v0.1.2] - 2026-05-30

- No changes


## [v0.1.2] - 2026-05-30

- Rename the CLI from `asc` to `toilscript` (bin `bin/toilscript.js`, bundle `dist/cli.js`, `./cli` export, help text)
- Rename `asinit` -> `toilinit` and `asconfig` -> `toilconfig` (scaffolder bin + config test fixtures)
- README logo now uses `media/icon.png`

## [v0.1.1] - 2026-05-30

- No changes


## [v0.1.0] - 2026-05-30

- No changes


All notable changes to this project will be documented in this file.

This changelog is automatically generated from merged pull requests.
