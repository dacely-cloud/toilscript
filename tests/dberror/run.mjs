// Compile a tiny ToilDB program and instantiate it against a host that returns
// each class of negative status. A read that returns `null` must be
// distinguishable: `null` + `DbError.None` is an absent row, `null` + anything
// else is a typed `TDLnnn` failure the guest can branch on.
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const tmp = mkdtempSync(join(tmpdir(), "dberror-"));
const app = join(tmp, "app.ts");
const out = join(tmp, "out.wasm");

function fail(msg) {
    console.error(`DbError test suite: ${msg}`);
    rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
}

writeFileSync(
    app,
    `
@data
class Key {
  id: string = "";
  constructor(id: string = "") { this.id = id; }
}

@data
class User {
  name: string = "";
}

@database
class App {
  @collection static users: Documents<Key, User>;
  @collection static pages: View<Key, User>;
  @collection static log: Events<Key, User>;
  @collection static hits: Counter<Key>;
  @collection static names: Unique<Key, User>;
  @collection static blocked: Membership<Key, User>;
  @collection static seats: Capacity<Key>;
}

/// A read that misses returns null; the typed reason is Db.lastError().
export function readMiss(): i32 {
  const v = App.users.get(new Key("alice"));
  if (v != null) return -1;
  return <i32>Db.lastError();
}

export function readBatch(): i32 {
  App.users.getMany([new Key("alice")]);
  return 0;
}

export function cas(expectMissing: bool): bool {
  const value = new User(); value.name = "new";
  const expected = new User(); expected.name = "old";
  return App.users.compareExchange(new Key("alice"), expectMissing ? null : expected, value);
}

export function publishPage(): void { App.pages.publish(new Key("alice"), new User()); }
export function deletePage(): void { App.pages.delete(new Key("alice")); }

/// Each call reports 0 or 1, or traps. Writes without a result report 1.
export function call(op: i32): bool {
  const key = new Key("alice");
  if (op == 0) App.log.append(key, new User());
  else if (op == 1) App.hits.add(key, 1);
  else if (op == 2) App.seats.setTotal(key, 5);
  else if (op == 3) return App.names.release(key, new User());
  else if (op == 4) return App.users.exists(key);
  else if (op == 5) return App.blocked.contains(key, new User());
  else if (op == 6) return App.users.create(key, new User());
  else if (op == 7) return App.users.enqueue(key, new User());
  else if (op == 8) return App.seats.confirm(key, 1);
  else if (op == 9) return App.seats.cancel(key, 1);
  return true;
}
export function lastError(): i32 { return <i32>Db.lastError(); }

export function logMessage(): bool { return Log.info("hello server"); }

/// The pure status decoder, across every band.
export function pureDecode(): i32 {
  if (Db.errorOf(0) != DbError.None) return -1;          // success
  if (Db.errorOf(7) != DbError.None) return -2;          // a stashed length
  if (Db.errorOf(-1) != DbError.None) return -3;         // buffer too small
  if (Db.errorOf(-2) != DbError.None) return -4;         // absent
  if (Db.errorOf(-1001) != DbError.InvalidHandle) return -5;
  if (Db.errorOf(-1002) != DbError.TenantMismatch) return -6;
  if (Db.errorOf(-1003) != DbError.AlreadyExists) return -7;
  if (Db.errorOf(-1004) != DbError.Conflict) return -8;
  if (Db.errorOf(-1006) != DbError.Codec) return -9;
  if (Db.errorOf(-1011) != DbError.OpNotAllowedInKind) return -10;
  if (Db.errorOf(-1021) != DbError.ByteBudget) return -11;
  if (Db.errorOf(-1025) != DbError.QuotaExceeded) return -12;
  if (Db.errorOf(-1030) != DbError.FillThrottled) return -13;
  if (Db.errorOf(-1031) != DbError.Unavailable) return -14;
  if (Db.errorOf(-1040) != DbError.HotPartition) return -15;
  if (Db.errorOf(-1041) != DbError.ColdStorm) return -16;
  if (Db.errorOf(-1070) != DbError.SchemaUnavailable) return -17;
  if (Db.errorOf(-1090) != DbError.CatalogOutsideAdmin) return -18;
  if (Db.errorOf(-1999) != DbError.Unknown) return -19;   // in-band, unknown code
  if (Db.errorOf(-3) != DbError.Unknown) return -20;      // below the sentinels
  return 0;
}

/// isRetryable is exactly the set of failures a read can actually hand back.
export function retryClassification(): i32 {
  if (Db.isRetryable(DbError.None)) return -1;
  if (!Db.isRetryable(DbError.FillThrottled)) return -2;
  if (!Db.isRetryable(DbError.Unavailable)) return -3;
  if (!Db.isRetryable(DbError.HotPartition)) return -4;
  if (!Db.isRetryable(DbError.ColdStorm)) return -5;
  // Hard faults trap, and are not retryable even when decoded from a raw status.
  if (Db.isRetryable(DbError.QuotaExceeded)) return -6;
  if (Db.isRetryable(DbError.Backend)) return -7;
  if (Db.isRetryable(DbError.Conflict)) return -8;
  if (Db.isRetryable(DbError.Unknown)) return -9;
  return 0;
}
`,
);

const compile = spawnSync(
    "node",
    [join(root, "bin", "toilscript.js"), app, "-o", out, "--runtime", "stub"],
    { stdio: "inherit" },
);
if (compile.status !== 0) fail("COMPILE FAILED");

let memory = null;
let getStatus = -2;
let casStatus = 1;
let casExpectedLen = 0;
let logged = "";
let viewStatus = 0;
let opStatus = 0;
function readString(ptr) {
    if (!ptr || !memory) return "";
    const u32 = new Uint32Array(memory.buffer);
    const len = u32[(ptr - 4) >>> 2];
    const u16 = new Uint16Array(memory.buffer, ptr, len >>> 1);
    return String.fromCharCode.apply(null, u16);
}

const imports = {
    env: {
        abort(msgPtr, filePtr, line, col) {
            const msg = readString(msgPtr);
            const file = readString(filePtr);
            throw new Error(`abort ${file}:${line}:${col}${msg ? " (" + msg + ")" : ""}`);
        },
        "data.resolve_collection"(_namePtr, _nameLen, outHandlePtr) {
            new DataView(memory.buffer).setUint32(outHandlePtr, 1, true);
            return 0;
        },
        "data.view_publish"() { return viewStatus; },
        "data.view_delete"() { return viewStatus; },
        "data.append"() { return opStatus; },
        "data.counter_add"() { return opStatus; },
        "data.capacity_set_total"() { return opStatus; },
        "data.unique_release"() { return opStatus; },
        "data.exists"() { return opStatus; },
        "data.membership_contains"() { return opStatus; },
        "data.create"() { return opStatus; },
        "data.enqueue"() { return opStatus; },
        "data.capacity_confirm"() { return opStatus; },
        "data.capacity_cancel"() { return opStatus; },
        server_log(level, ptr, len) {
            if (level !== 0) throw new Error("wrong log level");
            logged = new TextDecoder().decode(new Uint8Array(memory.buffer, ptr, len));
            return 1;
        },
        "data.compare_exchange"(_h, _kp, _kl, _ep, el) {
            casExpectedLen = el;
            return casStatus;
        },
        "data.get_many"() { return getStatus; },
        "data.get"() {
            return getStatus;
        },
        // Referenced by the compiled `get()` success path, which no case here takes.
        "data.take_result"() {
            throw new Error("BUG: take_result called after a negative status");
        },
        "data.result_schema_version"() {
            throw new Error("BUG: result_schema_version called after a negative status");
        },
    },
};

const wasm = readFileSync(out);
rmSync(tmp, { recursive: true, force: true });

// Any other host import the compiled program happens to declare is a hard error if
// reached: no case here should touch one, so a call means the guest took a path we
// did not intend to test.
for (const imp of WebAssembly.Module.imports(new WebAssembly.Module(wasm))) {
    if (imp.module !== "env" || imp.kind !== "function") continue;
    if (imports.env[imp.name] === undefined) {
        imports.env[imp.name] = () => {
            throw new Error(`BUG: unexpected host call env.${imp.name}`);
        };
    }
}

const { instance } = await WebAssembly.instantiate(wasm, imports);
memory = instance.exports.memory;
const x = instance.exports;

let failures = 0;
const check = (name, got, want) => {
    const ok = got === want;
    if (!ok) failures++;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: got ${got}, want ${want}`}`);
};

getStatus = -1020;
try { x.readBatch(); fail("batch failure did not abort"); }
catch (e) { check("batch abort includes status and key count", /getMany failed: status -1020.*keys=1/.test(String(e)), true); }
casStatus = 1;
check("CAS applied", x.cas(1), 1);
check("CAS absence uses expectedLen=-1", casExpectedLen, -1);
casStatus = 0;
check("CAS mismatch", x.cas(0), 0);
check("CAS existing encodes the caller expectation", casExpectedLen > 0, true);
casStatus = -1031;
try { x.cas(1); fail("CAS failure did not abort"); }
catch (e) { check("CAS abort retains host status", /compareExchange failed: status -1031/.test(String(e)), true); }
viewStatus = 0;
x.publishPage(); x.deletePage();
viewStatus = -(0x10000 + 0x0402);
for (const operation of [x.publishPage, x.deletePage]) {
    try { operation(); fail("fenced view write did not abort"); }
    catch (e) { check("fenced view write aborts before a fold can commit", /ToilDB view\.(publish|delete) failed: status -66562/.test(String(e)), true); }
}

// A write whose status a caller cannot see, and a question whose "no" would be a wrong answer, abort.
const attempt = (op) => {
    try { return x.call(op); } catch (e) { return String(e); }
};
for (const [op, name, success] of [
    [0, "events.append", 0], [1, "counter.add", 0], [2, "capacity.setTotal", 0], [3, "unique.release", 0],
    [4, "exists", 1], [5, "membership.contains", 1],
]) {
    opStatus = success;
    check(`${name} succeeds`, attempt(op), 1);
    for (const status of [-1030, -1031, -1040, -1041]) {
        opStatus = status;
        check(`${name} aborts on ${status}`, String(attempt(op)).includes(`ToilDB ${name} failed: status ${status}`), true);
    }
}
opStatus = 0;
check("exists: absent", attempt(4), 0);
check("contains: not a member", attempt(5), 0);
opStatus = -1004;
check("release: owned by another value", attempt(3), 0);

// The other calls answer false when nothing was written, and lastError() says whether that was a failure.
for (const [op, name, success, refusal] of [[6, "create", 0, -1003], [7, "enqueue", 0, -1003], [8, "confirm", 1, 0], [9, "cancel", 1, 0]]) {
    opStatus = success;
    check(`${name} succeeds`, attempt(op), 1);
    opStatus = -1031;
    check(`${name} unavailable -> false`, attempt(op), 0);
    check(`${name} unavailable -> lastError`, x.lastError(), 31);
    opStatus = refusal;
    check(`${name} refused -> false`, attempt(op), 0);
    check(`${name} refused -> no failure`, x.lastError(), 0);
}
check("Log emits successfully", x.logMessage(), 1);
check("Log passes UTF-8 to the server import", logged, "hello server");

check("pure status decoder", x.pureDecode(), 0);
check("isRetryable classifies the returnable set", x.retryClassification(), 0);

// `-2` ABSENT is a normal miss, not a failure.
getStatus = -2;
check("absent row -> null + DbError.None", x.readMiss(), 0);

// The ONLY typed failures a read can hand back. Every other TDL code is a hard
// fault that traps the request host-side (toil-backend `status_is_hard_fault`), so
// a guest can never observe it and there is nothing here to assert about it.
getStatus = -1030;
check("TDL030 -> FillThrottled", x.readMiss(), 30);
getStatus = -1031;
check("TDL031 -> Unavailable", x.readMiss(), 31);
getStatus = -1040;
check("TDL040 -> HotPartition", x.readMiss(), 40);
getStatus = -1041;
check("TDL041 -> ColdStorm", x.readMiss(), 41);
getStatus = -1234;
check("unknown in-band code -> Unknown", x.readMiss(), -1);

// A later absent read must CLEAR the previous failure, not leave it stale.
getStatus = -2;
check("absent read clears the prior failure", x.readMiss(), 0);

console.log(failures === 0 ? "\nDbError test suite: ALL PASS" : `\nDbError: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
