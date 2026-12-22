/**
 * ToilScript-native ambient declarations.
 *
 * Zero-import natives the ToilScript compiler provides directly: the `@main`
 * entry decorator and the big-integer global types (u128 / i128 / u256 / i256,
 * implemented in std/assembly/bignum). They live in this ambient `.d.ts`
 * (referenced from index.d.ts) so editors and type-checking recognize them; the
 * compiler handles `@main` and resolves the real bignum classes on its own.
 */

/**
 * Marks a single top-level function as the module entry point. The compiler
 * exports it as the WebAssembly export `main`, no `export` keyword needed.
 * Exactly one `@main` is allowed per module.
 */
declare function main(): void;

// Typed as their decorator targets (class decorators take the constructor; the method
// decorator takes target/key/descriptor) so editors accept the bare forms. The compiler
// handles them natively and ignores these declarations.

/**
 * Marks a class as a serializable data type: the compiler generates a compact,
 * self-identifying binary codec (`encode`/`decode`) plus a `toJSON`/`fromJSON`
 * view, and (with `--rpcModule`) a matching typed client class.
 */
declare function data(target: Function): void;

/** Binary writer used by compiler-generated @data.encodeInto. */
declare class DataWriter {
  constructor(capacity?: i32);
  writeU8(value: u8): DataWriter;
  writeU16(value: u16): DataWriter;
  writeU32(value: u32): DataWriter;
  writeU64(value: u64): DataWriter;
  writeI8(value: i8): DataWriter;
  writeI16(value: i16): DataWriter;
  writeI32(value: i32): DataWriter;
  writeI64(value: i64): DataWriter;
  writeF32(value: f32): DataWriter;
  writeF64(value: f64): DataWriter;
  writeBool(value: bool): DataWriter;
  writeBytes(value: Uint8Array): DataWriter;
  writeString(value: string): DataWriter;
  writeU128(value: u128): DataWriter;
  writeI128(value: i128): DataWriter;
  writeU256(value: u256): DataWriter;
  writeI256(value: i256): DataWriter;
  length(): i32;
  toBytes(): Uint8Array;
}

/** Binary reader used by compiler-generated @data.decodeFrom. */
declare class DataReader {
  constructor(bytes: Uint8Array);
  ok: bool;
  readU8(): u8;
  readU16(): u16;
  readU32(): u32;
  readU64(): u64;
  readI8(): i8;
  readI16(): i16;
  readI32(): i32;
  readI64(): i64;
  readF32(): f32;
  readF64(): f64;
  readBool(): bool;
  readBytes(): Uint8Array;
  readString(): string;
  readU128(): u128;
  readI128(): i128;
  readU256(): u256;
  readI256(): i256;
  remaining(): i32;
}

/**
 * Marks a FIELD of a `@data` (or `@user`) class as globally unique: the compiler
 * emits a per-field uniqueness constraint into the collection catalog so the edge
 * can enforce it on write (via the `Unique` family). Field-level, unlike the class
 * decorators above; applied bare on a `string` or `Uint8Array` field
 * (`@unique email: string;`). Arrays and nested `@data` fields are not supported.
 */
declare function unique(target: Object, propertyKey: string | symbol): void;

/**
 * Marks a function (free, or a method of an `@service` class) as a client-callable
 * RPC endpoint. The server build emits it onto the typed client `Server` surface.
 */
declare function remote<T>(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<T>): void;

/**
 * Marks a class as an RPC service: its `@remote` methods are namespaced under the
 * client `Server` (e.g. `Server.<service>.<method>()`).
 */
declare function service(target: Function): void;

// --- HTTP layer (@rest / @route), handled natively by the compiler; typed here for editors ---

/** HTTP method for `@route({ method: Methods.GET, ... })`. */
declare enum Methods { GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS }

/** Body/response codec for `@route({ stream: DataStream.JSON, ... })`. */
declare enum DataStream { JSON, Binary }

interface RestOptions { stream?: DataStream }
interface RouteOptions { method: Methods; path: string; stream?: DataStream }
/** A legacy method decorator (the return of a `@route`/`@get`/... factory). */
type ToilRouteDecorator = <T>(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<T>) => void;

/** Marks a class as an HTTP controller mounted at `prefix` (default `/`). */
declare function rest(target: Function): void;
declare function rest(prefix?: string): (target: Function) => void;
declare function rest(options: RestOptions): (target: Function) => void;

/** Declares an HTTP route on a `@rest` method (`@route({ method, path, stream })`). */
declare function route(options: RouteOptions): ToilRouteDecorator;
/** HTTP verb shortcuts for `@route` (`@del` for DELETE, since `delete` is a reserved word). */
declare function get(path: string): ToilRouteDecorator;
declare function post(path: string): ToilRouteDecorator;
declare function put(path: string): ToilRouteDecorator;
declare function del(path: string): ToilRouteDecorator;
declare function patch(path: string): ToilRouteDecorator;
declare function head(path: string): ToilRouteDecorator;
declare function options(path: string): ToilRouteDecorator;

// --- route response/security decorators, handled natively by the compiler ---

/** Cache a route's response: `@cache(edgeMinutes, browserSeconds?, privateScope?, allowAuth?)`. */
declare function cache(edgeMinutes: i32, browserSeconds?: i32, privateScope?: bool, allowAuth?: bool): ToilRouteDecorator;

/** Rate-limiting strategy for `@ratelimit`. Values match the runtime `RateLimit` enum. */
declare enum RateLimit { FixedWindow, SlidingWindow, TokenBucket, TrailingWindow }

/**
 * Rate-limit a route or a `@remote`: `@ratelimit(strategy, limit, window)`. The arguments must be
 * compile-time constants. On a `@rest` or `@service` class it applies to every route without a
 * `@ratelimit` of its own, and each route keeps its own budget.
 */
declare function ratelimit(strategy: RateLimit, limit: i32, window: i32): ((target: Function) => void) & ToilRouteDecorator;

/**
 * Require a valid session (`@auth`), 401 otherwise: on a `@rest` or `@service` class, one of its
 * routes or `@remote` methods, or a free `@remote` function. A class extending a guarded class must
 * repeat it. Streams check the session in `@connect`.
 */
declare function auth(target: Function): void;
declare function auth(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>): void;

/** Declare the authenticated-user type (`@user class User { ... }`); enables `AuthService.getUser()`. */
declare function user(target: Function): void;

// --- L4 daemon (@daemon / @scheduled) + streams (@stream + lifecycle hooks),
//     handled natively by the compiler; typed here so editors accept the bare forms ---

/** Marks the single L4 daemon class: instantiated once on the global cold box,
 *  its instance fields preserved for the box lifetime. At most one `@daemon` per
 *  project. May declare a zero-arg `onStart(): void`, run once at boot. Cold
 *  artifact only (a `@daemon` is a compile error in the hot/request build). */
declare function daemon(target: Function): void;

/** Declares a `@daemon` method as a scheduled task fired on each due tick. `spec`
 *  is an interval (`"30s"` / `"5m"` / `"1h"` / `"1d"`) or a 5-field cron string
 *  (e.g. `"15 9 * * 1-5"`, weekdays 9:15). The handler must be `(): void` (no parameters, no return). */
declare function scheduled(spec: string): (target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>) => void;

/** Stream placement scope for `@stream({ scope })`: `Regional` (0, L2) or
 *  `Continental` (1, L3). Values match the runtime stream codec. */
declare enum StreamScope { Regional, Continental }

/** Optional `@stream` config object. Set `message` to a `@data` class to receive
 *  decoded packets; omit it for the raw-bytes default (`StreamPacket`). */
interface StreamOptions {
  scope?: StreamScope;
  message?: Function;
  maxFrameBytes?: i32;
  ingressRingBytes?: i32;
}

/** Marks a class as a stream protocol handler (runs on L2/L3 nodes). Its
 *  `@connect`/`@message`/`@close`/`@disconnect` methods are the live lifecycle
 *  hooks. A project that uses `@stream` may NOT declare any `@service`
 *  or `@remote` anywhere (compiler-enforced). Hot/stream artifact only.
 *
 *  Three forms (mirroring `@rest`): bare `@stream` (the routing name is the class
 *  name), `@stream("name")` (an explicit mount name / routing key, e.g. `/name`),
 *  or `@stream({ scope, message, ... })` for the full config object. */
declare function stream(target: Function): void;
declare function stream(name?: string): (target: Function) => void;
declare function stream(options: StreamOptions): (target: Function) => void;

/** Stream lifecycle-hook method decorators on a `@stream` class. `@connect` runs
 *  on open (returns `StreamOutbound`); `@message` handles an inbound packet;
 *  `@close` is a graceful close; `@disconnect` is an abrupt transport loss. */
declare function connect(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>): void;
declare function message(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>): void;
declare function close(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>): void;
declare function disconnect(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>): void;

// Stream handler argument/return types. Ambient (like the bignum natives below):
// the compiler/runtime provides the real classes; declared here so `@stream`
// handler signatures type-check in any editor.

/** The connection-open context passed to `@connect`. Read-only; the host writes it (stream id +
 *  transport + the upgrade authority/path) into the box before the hook fires. Mirrors the real
 *  injected `@global class StreamInbound` exactly: `authority()` and `path()` are METHODS. */
declare class StreamInbound {
  get streamId(): u64;
  get transport(): i32;
  authority(): string;
  path(): string;
}

/** The accept/reject + optional first-frame decision returned by
 *  `@connect` / `@message`. */
declare class StreamOutbound {
  static accept(): StreamOutbound;
  static reply(body: Uint8Array): StreamOutbound;
  static reject(reason: u16): StreamOutbound;
  static empty(): StreamOutbound;
}

/** The close context passed to `@close` (a graceful or host-initiated close,
 *  distinct from `@disconnect`). */
declare class StreamConnectionEvent {
  get connectionId(): u64;
  get reason(): u16;
  get durationMs(): u64;
}

/** The default (raw-bytes) `@message` parameter: a thin view over the host
 *  ingress ring. The ring slot is reused after the hook returns, so copy via
 *  `bytes()` to retain. */
declare class StreamPacket {
  get connectionId(): u64;
  get length(): i32;
  bytes(): Uint8Array;
  at(i: i32): u8;
}

// --- ToilDB (@database / @collection + the @query/@action/... function kinds),
//     handled natively by the compiler; typed here so editors accept the bare forms ---

/** Marks a class as a ToilDB database: each `@collection` field becomes a typed,
 *  lazily-resolved collection handle (`App.users.get(...)`). */
declare function database(target: Function): void;

declare interface CollectionOptions {
  replication?: "edgeCache" | "allPopsHot" | "allPopsFull" | "regionalHot" | "homeFull_edgeTail" | "localOnly";
  placement?: "hashKey" | "local";
  fillMaxWaitMs?: i32;
  maxWaitMs?: i32;
  fillStale?: string;
  stale?: string;
}

/** Declares a `@database` field as a collection - a `Documents`/`View`/`Unique`/
 *  `Counter`/`Events`/`Membership`/`Capacity` handle. Prefer the `static` form,
 *  `@collection static users: Documents<UserId, User>` (no `!` - a definite
 *  assignment assertion on a static field is a TS1255 error, and the compiler
 *  demotes the field so none is needed), so `App.users` type-checks in any editor
 *  with no language-service plugin. The instance form (`@collection users!: ...`)
 *  still works but needs the toilscript TS plugin to type the static `App.users`
 *  access. */
declare function collection(target: Object, propertyKey: string | symbol): void;
declare function collection(options: CollectionOptions): (target: Object, propertyKey: string | symbol) => void;

/** ToilDB function kinds (spec 6) - the data ops a function may issue. `@query`
 *  is read-only; `@action` adds bounded writes/claims; `@derive` publishes
 *  views/rollups; `@job` is background work; `@admin` is control-plane only. The
 *  compiler enforces the family x kind matrix (a `@query` calling `.patch` is a
 *  compile error). */
declare function query(target: Function): void;
declare function query(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>): void;
declare function action(target: Function): void;
declare function action(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>): void;
declare function job(target: Function): void;
declare function job(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>): void;
declare function derive(target: Function): void;
declare function derive(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>): void;
declare function admin(target: Function): void;
declare function admin(target: Object, propertyKey: string | symbol, descriptor: TypedPropertyDescriptor<any>): void;

// The ToilDB collection HANDLES are ambient globals (NO import, like the bignum
// natives below) - the compiler provides them (`std/assembly/toildb`, `@global`);
// these typings let editors recognize `@collection users!: Documents<UserId,
// User>` and `App.users.get(...)`. Every handle is KEY-FIRST (`<K, V>`, matching
// `Map`/`Record`). `K`/`V`/`M` are `@data` types (the codec the host marshals).

/** The outcome of `Documents.upsert` (spec 8.3). */
declare const enum UpsertResult {
  /** The row did not exist and was created. */
  Created = 0,
  /** The row already existed and was overwritten. */
  Updated = 1,
  /** A `@unique` field value is already owned by another record; nothing written. */
  Conflict = 2,
}

/** A mutable keyed-entity collection (spec 7.1): user profiles, items, sessions. */
declare class DocumentSnapshot<V> {
  value: V;
  encoded: Uint8Array;
  constructor(value: V, encoded: Uint8Array);
}

declare class DocumentEntry<K,V> {
  key:K; snapshot:DocumentSnapshot<V>; encodedKey:Uint8Array;
  readonly value:V;
}
declare class DocumentPage<K,V> {
  entries:DocumentEntry<K,V>[]; cursor:Uint8Array|null;
}
declare class Documents<K, V> {
    partition<P>(key: P): AtomicDocuments<K, V>;
  /** Background only. Empty pages can carry a continuation cursor. */
  scan(limit:i32,cursor?:Uint8Array|null):DocumentPage<K,V>;
  get(key: K): V | null;
  require(key: K): V;
  /** Whether the record exists. Traps when the store cannot tell. */
  exists(key: K): bool;
  getMany(keys: K[]): (V | null)[];
  /** Create the record if absent. False when it exists, or when `Db.lastError()` names a failure. */
  create(key: K, value: V): bool;
  patch(key: K, value: V): V;
  /** Replace if stored bytes equal expected; null expects absence. Owner-cell only,
   *  rejects @unique values. False on mismatch; other failures abort. */
  compareExchange(key: K, expected: V | null, value: V): bool;
  compareDelete(key: K, expected: V): bool;
  getSnapshot(key: K): DocumentSnapshot<V> | null;
  getCurrentSnapshot(key: K): DocumentSnapshot<V> | null;
  compareExchangeSnapshot(key: K, expected: DocumentSnapshot<V> | null, value: V): bool;
  compareDeleteSnapshot(key: K, expected: DocumentSnapshot<V>): bool;
  /** Create-or-overwrite in one op (blind last-writer-wins); replaces the two-op
   *  `if (!create(k,v)) patch(k,v)` idiom. Right for writing a whole value; wrong
   *  for read-modify-write of accumulating state (a balance/count), where a
   *  concurrent write would be lost - use `counter.add` or a caller-observed
   *  conditional write there. The key is tenant-scoped, so a race is only ever
   *  the same tenant's own writes. See {@link UpsertResult}. */
  upsert(key: K, value: V): UpsertResult;
  /** Submit a replacement of an existing record; true when accepted, false on
   *  absence or rejection (see `Db.lastError()`). Does not compare against an earlier application read. */
  enqueue(key: K, value: V): bool;
  delete(key: K): void;
  getDelete(key: K): V | null;
}

/** A precomputed, read-optimized projection (spec 7.2): pages, leaderboards. */
declare class View<K, V> {
  get(key: K): V | null;
  require(key: K): V;
  delete(key: K): void;
  publish(key: K, value: V): void;
}

/** The result of a `unique.claim` (spec 8.6). */
declare class ClaimResult<V> {
  claimed: bool;
  owner: V | null;
  constructor(claimed: bool, owner: V | null);
}

/** A globally-unique claim collection (spec 7.6): usernames, emails, slugs. */
declare class Unique<K, V> {
  lookup(key: K): V | null;
  /** Bounded owner lookup in input order; null for unclaimed keys. */
  lookupMany(keys: K[]): Array<V | null>;
  claim(key: K, value: V): ClaimResult<V>;
  /** Release `key`. False when another value owns it; traps when the release failed. */
  release(key: K, value: V): bool;
}

/** A page in encoded-member byte order, with an opaque continuation cursor. */
/** Ordered entries backed by membership storage. Index stable @data IDs. */
declare class SortedIndex<K, V> {
  add(key: K, order: string, value: V): void;
  remove(key: K, order: string, value: V): void;
  page(key: K, limit: i32, cursor?: Uint8Array | null): SortedIndexPage<V>;
}
declare class SortedIndexPage<V> { readonly items: V[]; readonly cursor: Uint8Array | null; }
declare class SortKey {
  static u64(value: u64): string;
  static descendingU64(value: u64): string;
}

declare class MembershipPage<M> {
  members: M[];
  cursor: Uint8Array | null;
  constructor(members: M[], cursor: Uint8Array | null);
}

/** An unordered set (spec 7.3): followers, tags, ACLs, room members. */
declare class Membership<K, M> {
  /** Whether `member` is in the set. Traps when the store cannot tell. */
  contains(key: K, member: M): bool;
  add(key: K, member: M): void;
  remove(key: K, member: M): void;
  list(key: K, limit: i32): M[];
  listPage(key: K, limit: i32, cursor?: Uint8Array | null): MembershipPage<M>;
}

/** A finite, strongly-consistent resource via escrow (spec 7.7): stock, seats. */
declare class Capacity<K> {
  available(key: K): i64;
  reserve(key: K, amount: i64, ttlMs: i64): u64;
  /** Finalize a hold. False when the id is not valid, or when `Db.lastError()` names a failure. */
  confirm(key: K, reservationId: u64): bool;
  /** Release a hold. False when it is not held, or when `Db.lastError()` names a failure. */
  cancel(key: K, reservationId: u64): bool;
  setTotal(key: K, total: i64): void;
}

/** A commutative integer counter (spec 7.4): likes, view counts, inventory. */
declare class Counter<K> {
  get(key: K): i64;
  add(key: K, delta: i64): void;
}

/** An append-only event log (spec 7.5): activity feeds, audit trails. */
declare class EventRef {
  sequence: u64;
  hlc: u64;
  constructor(sequence?: u64, hlc?: u64);
}
declare class EventEntry<V> { reference: EventRef; value: V; constructor(reference: EventRef, value: V); }
declare class EventPage<V> { entries: EventEntry<V>[]; cursor: u64; hasMore: bool; constructor(entries: EventEntry<V>[], cursor: u64, hasMore: bool); }
declare class Events<K, V> {
  reference(key: K, eventId: string): EventRef | null;
  redact(key: K, reference: EventRef): bool;
  entries(key: K, limit?: i32, after?: u64): EventPage<V>;
  /** Read an event by its appendOnce eventId, or null if absent. */
  get(key: K, eventId: string): V | null;
  /** Read the newest appended event, or null for an empty stream. */
  last(key: K): V | null;
  appendOnce(key: K, eventId: string, event: V): bool;
  append(key: K, event: V): void;
  latest(key: K, limit: i32): V[];
  since(key: K, limit: i32): V[];
}

/** Every per-domain metric, by stable numeric id (the wire contract). `0..=41` are cumulative
 *  COUNTERS (rate = value/seconds); `42..=45` are the avg/peak series of the two GAUGES. */
declare const enum MetricId {
  Requests = 0, BytesOutL1 = 1, BytesInL1 = 2,
  Status2xx = 3, Status3xx = 4, Status4xx = 5, Status5xx = 6,
  StaticHits = 7,
  ExecutorFullRejects = 8, UnknownHostRejects = 9, RateLimitedRejects = 10, GasUsed = 11,
  DbOps = 12, DbReads = 13, DbWrites = 14, DbErrors = 15, DbLatencyNsSum = 16,
  StreamAccepts = 17, StreamRejectWrongNode = 18, StreamRejectCapacity = 19, StreamRejectArtifact = 20,
  StreamRejectGuest = 21, StreamTraps = 22, StreamIdleTimeouts = 23, StreamBytesIn = 24,
  StreamBytesOut = 25, StreamBackpressureEvents = 26, StreamCloses = 27, StreamDisconnects = 28,
  DaemonStarts = 29, DaemonStartFailures = 30, DaemonTicksFired = 31, DaemonTicksSkippedNotLeader = 32,
  DaemonTicksFailed = 33, DaemonLeaderAcquires = 34, DaemonLeaderFenced = 35,
  DaemonHttpCallAttempts = 36, DaemonHttpCallFailures = 37, MemGrownBytes = 38, Emails = 39,
  CacheHits = 40, CacheMisses = 41,
  ConnectedStreamsAvg = 42, ConnectedStreamsPeak = 43, CommittedMemoryAvg = 44, CommittedMemoryPeak = 45,
}

/** A dashboard time range for `Analytics.series`. 1h/6h are per-minute; 60d/90d are per-day (90-day
 *  retention); the rest are per-hour (30-day). Append-only ids. */
declare const enum AnalyticsRange {
  H1 = 0, H6 = 1, H12 = 2, H24 = 3, D3 = 4, D7 = 5, D14 = 6, D30 = 7, D60 = 8, D90 = 9,
}

/** The sustained-rate window (seconds): requests are metered over a 3-minute ROLLING window, so a plan's
 *  sustained rate `X` (rps) permits `X * BURST_WINDOW_SECS` requests across it. */
declare const BURST_WINDOW_SECS: i32;

/** One tenant's analytics snapshot: lifetime totals (indexed by `MetricId`, no string keys), the two
 *  live gauge levels, and the request meters (burst 3-min bucket + 30-day quota, each with its cap;
 *  cap 0 = unmetered). Read a value by typed getter (`stats.requests`) or by id
 *  (`stats.metric(MetricId.Requests)`). */
declare class TenantStats {
  metric(id: MetricId): u64;
  readonly requests: u64;
  readonly bytesOutL1: u64;
  readonly bytesInL1: u64;
  readonly status2xx: u64;
  readonly status3xx: u64;
  readonly status4xx: u64;
  readonly status5xx: u64;
  readonly staticHits: u64;
  readonly executorFullRejects: u64;
  readonly unknownHostRejects: u64;
  readonly rateLimitedRejects: u64;
  readonly gasUsed: u64;
  readonly dbOps: u64;
  readonly dbReads: u64;
  readonly dbWrites: u64;
  readonly dbErrors: u64;
  readonly dbLatencyNsSum: u64;
  readonly meanDbLatencyNs: u64;
  readonly streamAccepts: u64;
  readonly streamRejectWrongNode: u64;
  readonly streamRejectCapacity: u64;
  readonly streamRejectArtifact: u64;
  readonly streamRejectGuest: u64;
  readonly streamTraps: u64;
  readonly streamIdleTimeouts: u64;
  readonly streamBytesIn: u64;
  readonly streamBytesOut: u64;
  readonly streamBackpressureEvents: u64;
  readonly streamCloses: u64;
  readonly streamDisconnects: u64;
  readonly daemonStarts: u64;
  readonly daemonStartFailures: u64;
  readonly daemonTicksFired: u64;
  readonly daemonTicksSkippedNotLeader: u64;
  readonly daemonTicksFailed: u64;
  readonly daemonLeaderAcquires: u64;
  readonly daemonLeaderFenced: u64;
  readonly daemonHttpCallAttempts: u64;
  readonly daemonHttpCallFailures: u64;
  readonly memGrownBytes: u64;
  readonly emails: u64;
  readonly cacheHits: u64;
  readonly cacheMisses: u64;
  /** Fraction of cacheable responses served from cache (`hits / (hits + misses)`), 0.0 when none. */
  readonly cacheRatio: f64;
  connectedStreams: u64;
  committedMemory: u64;
  /** Fleet-global requests in the trailing 3-minute ROLLING window, and its allowance
   *  (`sustained_rps * BURST_WINDOW_SECS`; 0 = unmetered). Spikes are NOT tier-capped. */
  reqBurstUsed: u64;
  reqBurstCap: u64;
  /** Fleet-global requests in the current 30-day tumbling bucket, and the 30-day quota (0 = unmetered). */
  req30dUsed: u64;
  req30dCap: u64;
  /** Derived: the plan's SUSTAINED request rate (`reqBurstCap / BURST_WINDOW_SECS`), 0.0 when unmetered. */
  readonly sustainedRpsCap: f64;
  /** LIVE per-second gauges (rates), computed edge-side from the last completed minute bucket (idle 0.0),
   *  so no client diffing is needed. `f64` cannot overflow for any real value. */
  readonly rps: f64;
  readonly bytesInPerSec: f64;
  readonly bytesOutPerSec: f64;
  readonly streamBytesInPerSec: f64;
  readonly streamBytesOutPerSec: f64;
  readonly dbOpsPerSec: f64;
  readonly gasPerSec: f64;
  nowMs: u64;
}

/** One metric's time series for a range: `points` oldest→newest (per-bucket totals, `u64`), `bucketSecs`
 *  bucket width, `headMs` newest bucket end. `ratePerSec(i)` derives the per-second rate of point `i`;
 *  `sum()` folds the window into an `f64` cumulative (never a `u64` sum -> overflow-safe). */
declare class Series {
  metric: MetricId;
  bucketSecs: u32;
  headMs: u64;
  points: u64[];
  ratePerSec(i: i32): f64;
  sum(): f64;
}

/** A page of site names from `Analytics.listSites` (dacely.com only). When `hasMore` is
 *  true, pass the last `sites` entry back as the next call's cursor. */
declare class SiteList {
  sites: string[];
  hasMore: bool;
}

/** Per-domain analytics. `Analytics.self()` reads this site's own stats; the privileged
 *  `dacely.com` domain may read any site via `Analytics.site(domain)` (any other caller,
 *  or an unknown domain, gets `null`). The calling domain is decided host-side. */
declare class Analytics {
  static self(): TenantStats;
  static site(domain: string): TenantStats | null;
  static series(metric: MetricId, range: AnalyticsRange): Series;
  static siteSeries(domain: string, metric: MetricId, range: AnalyticsRange): Series | null;
  static listSites(cursor?: string, limit?: i32): SiteList;
}

/**
 * A typed ToilDB failure (`TDLnnn`, spec 27.1). A read that returns `null` either
 * found nothing (`Db.lastError() == DbError.None`) or hit one of the four RETRYABLE
 * availability signals. A HARD FAULT never reaches guest code: the host traps the
 * request rather than hand back a status the ABI would mistake for a benign result.
 */
declare const enum DbError {
  None = 0,
  /** TDL001. Hard fault: traps. */ InvalidHandle = 1,
  /** TDL002. Hard fault: traps. */ TenantMismatch = 2,
  /** TDL003. A write outcome. */ AlreadyExists = 3,
  /** TDL004. A write outcome. */ Conflict = 4,
  /** TDL005. Hard fault: traps. */ Unsupported = 5,
  /** TDL006. Hard fault: traps. */ Codec = 6,
  /** TDL007. Hard fault: traps. */ Backend = 7,
  /** TDL010. Hard fault: traps. */ OpNotAllowedForFamily = 10,
  /** TDL011. Hard fault: traps. */ OpNotAllowedInKind = 11,
  /** TDL020. Hard fault: traps. */ OpBudget = 20,
  /** TDL021. Hard fault: traps. */ ByteBudget = 21,
  /** TDL022. Hard fault: traps. */ DepthBudget = 22,
  /** TDL025. Hard fault: traps, so a guest never observes it. */ QuotaExceeded = 25,
  /** TDL030. Retryable. */ FillThrottled = 30,
  /** TDL031. Retryable. */ Unavailable = 31,
  /** TDL040. Retryable. */ HotPartition = 40,
  /** TDL041. Retryable. */ ColdStorm = 41,
  /** TDL070. Hard fault: traps. */ SchemaUnavailable = 70,
  /** TDL090. Hard fault: traps. */ CatalogOutsideAdmin = 90,
  /** A negative status carrying no known `TDLnnn`. */ Unknown = -1,
}

/** ToilDB diagnostics: tell an absent row from a failed read. */
declare class DbBudget {
  readonly ops: u32; readonly writes: u32; readonly bytes: u32;
  readonly maxOps: u32; readonly maxWrites: u32; readonly maxBytes: u32; readonly maxResultBytes: u32;
  readonly remainingOps: u32; readonly remainingWrites: u32; readonly remainingBytes: u32;
}
declare class DbChange { readonly database: string; readonly collection: string; readonly key: Uint8Array; }
declare class DbChanges { readonly fullRescan: bool; readonly keys: DbChange[]; }
declare class Db {
    static atomic<P>(partition: P, token: Uint8Array): AtomicBatch;
  static continueDerive(): void;
  static runDerive(database: string, method: string, body: () => void): void;
  static changes(): DbChanges;
  static budget(): DbBudget;
  /** The failure recorded by the most recent read that returned `null`, or `create`, `enqueue`,
   *  `confirm` or `cancel` that returned `false`. */
  static lastError(): DbError;
  /** Decode a raw negative host status into its typed failure. */
  static errorOf(status: i32): DbError;
  /** Whether `err` is a transient availability signal worth retrying. */
  static isRetryable(err: DbError): bool;
}

// The daemon (L4 cold box) scheduler surface is an ambient global, like the
// ToilDB handles above (`std/assembly/daemon`). It resolves ONLY inside a
// `@daemon` cold box: its host imports live in the `daemon` wasm module, which a
// request handler's module does not get.

/** A typed daemon failure. Positive values are the host's u16 subsystem codes. */
declare const enum DaemonError {
  None = 0,
  /** This node does not hold the lease; the host refused without acting. */
  NotLeader = 0x0401,
  /** The lease was lost while the call was in flight. */
  LeaseLost = 0x0402,
  /** The outbound request did not complete (SSRF guard, timeout, transport). */
  CallFailed = 0x0405,
  /** The response did not fit the buffer. The call ALREADY happened: do not retry. */
  ResponseTooLarge = -1,
  /** A request over a host cap (nothing sent), or a malformed response envelope. */
  BadEnvelope = -2,
  /** A negative status outside every band above. */
  Unknown = -3,
}

/** One `name: value` header of an outbound request or an inbound response. */
declare class DaemonHttpHeader {
  name: string;
  value: string;
  constructor(name: string, value: string);
}

/** An outbound HTTP request. `url` must be an absolute `http(s)` URL. */
declare class DaemonHttpRequest {
  method: string;
  url: string;
  headers: DaemonHttpHeader[];
  body: Uint8Array;
  constructor(method?: string, url?: string);
  /** Append a header. Returns `this` so calls chain. */
  header(name: string, value: string): DaemonHttpRequest;
  /** The wire envelope, or `null` when a field breaks a host cap. */
  encode(): Uint8Array | null;
}

/** An inbound HTTP response. `status` is 0 when the host failed before a reply. */
declare class DaemonHttpResponse {
  status: u16;
  headers: DaemonHttpHeader[];
  body: Uint8Array;
  /** A header's value (case-sensitive, first match), or `null`. */
  header(name: string): string | null;
  /** The body decoded as UTF-8. */
  text(): string;
  static decode(buf: Uint8Array, len: i32): DaemonHttpResponse | null;
}

/** The daemon scheduler surface, available inside a `@daemon` class. */
declare class Daemon {
  /** Whether THIS node currently holds the lease. A snapshot: re-check it. */
  static isLeader(): bool;
  /** The monotonic fencing token, or -1 when this node does not hold the lease. */
  static epoch(): i64;
  /** The number of registered `@scheduled` tasks. */
  static taskCount(): i32;
  /** The next fire time for `taskId` in epoch ms, or -1 when it never fires. */
  static nextFireMs(taskId: i32): i64;
  /** Let the host observe a lost lease. `None` means still leader. */
  static yieldNow(): DaemonError;
  /** Park for `ms` (host-clamped to 3s). `LeaseLost` means the task should stop. */
  static sleep(ms: i64): DaemonError;
  /** Make an outbound HTTP request, or `null` on failure (see `lastError()`). */
  static httpCall(request: DaemonHttpRequest, responseCap?: i32): DaemonHttpResponse | null;
  /** The failure recorded by the most recent `Daemon` call. */
  static lastError(): DaemonError;
}

// Big integers, native globals implemented in std/assembly/bignum. The
// arithmetic/bitwise/comparison operators
// (+ - * / % & | ^ << >> == != < > <= >=) are operator overloads resolved by
// the compiler; the equivalent static methods are listed for tooling.

/** A 128-bit unsigned integer. */
declare class u128 {
  lo: u64;
  hi: u64;
  constructor(lo?: u64, hi?: u64);

  static readonly Zero: u128;
  static readonly One: u128;
  static readonly Min: u128;
  static readonly Max: u128;

  static fromString(value: string, radix?: i32): u128;
  static fromI256(value: i256): u128;
  static fromU256(value: u256): u128;
  static fromI128(value: i128): u128;
  static fromU128(value: u128): u128;
  static fromI64(value: i64): u128;
  static fromU64(value: u64): u128;
  static fromF64(value: f64): u128;
  static fromF32(value: f32): u128;
  static fromI32(value: i32): u128;
  static fromU32(value: u32): u128;
  static fromBool(value: bool): u128;
  static fromBits(lo1: u32, lo2: u32, hi1: u32, hi2: u32): u128;
  static fromBytes<T>(array: T, bigEndian?: bool): u128;
  static fromBytesLE(array: u8[]): u128;
  static fromBytesBE(array: u8[]): u128;
  static fromUint8ArrayLE(array: Uint8Array): u128;
  static fromUint8ArrayBE(array: Uint8Array): u128;
  static from<T>(value: T): u128;

  static isEmpty(value: u128): bool;
  static or(a: u128, b: u128): u128;
  static xor(a: u128, b: u128): u128;
  static and(a: u128, b: u128): u128;
  static shl(value: u128, shift: i32): u128;
  static shr(value: u128, shift: i32): u128;
  static shr_u(value: u128, shift: i32): u128;
  static rotl(value: u128, shift: i32): u128;
  static rotr(value: u128, shift: i32): u128;
  static add(a: u128, b: u128): u128;
  static sub(a: u128, b: u128): u128;
  static mul(a: u128, b: u128): u128;
  static div(a: u128, b: u128): u128;
  static rem(a: u128, b: u128): u128;
  static div10(value: u128): u128;
  static rem10(value: u128): u128;
  static pow(base: u128, exponent: i32): u128;
  static sqrt(value: u128): u128;
  static sqr(value: u128): u128;
  static muldiv(a: u128, b: u128, c: u128): u128;
  static eq(a: u128, b: u128): bool;
  static ne(a: u128, b: u128): bool;
  static lt(a: u128, b: u128): bool;
  static gt(a: u128, b: u128): bool;
  static le(a: u128, b: u128): bool;
  static ge(a: u128, b: u128): bool;
  static ord(a: u128, b: u128): i32;
  static popcnt(value: u128): i32;
  static clz(value: u128): i32;
  static ctz(value: u128): i32;

  set(value: u128): this;
  setI64(value: i64): this;
  setU64(value: u64): this;
  setI32(value: i32): this;
  setU32(value: u32): this;
  isZero(): bool;
  not(): u128;
  neg(): u128;
  pos(): u128;
  sqr(): this;
  preInc(): this;
  preDec(): this;
  postInc(): u128;
  postDec(): u128;
  clone(): u128;
  as<T>(): T;
  toI64(): i64;
  toU64(): u64;
  toI32(): i32;
  toU32(): u32;
  toBool(): bool;
  toF64(): f64;
  toF32(): f32;
  toI128(): i128;
  toU128(): this;
  toI256(): i256;
  toU256(): u256;
  toBytes(bigEndian?: bool): u8[];
  toStaticBytes(bigEndian?: bool): StaticArray<u8>;
  toUint8Array(bigEndian?: bool): Uint8Array;
  toString(radix?: i32): string;
}

/** A 128-bit signed integer. */
declare class i128 {
  lo: u64;
  hi: i64;
  constructor(lo?: u64, hi?: i64);

  static readonly Zero: i128;
  static readonly One: i128;
  static readonly Min: i128;
  static readonly Max: i128;

  static fromString(value: string, radix?: i32): i128;
  static fromI256(value: i256): i128;
  static fromU256(value: u256): i128;
  static fromI128(value: i128): i128;
  static fromU128(value: u128): i128;
  static fromI64(value: i64): i128;
  static fromU64(value: u64): i128;
  static fromF64(value: f64): i128;
  static fromF32(value: f32): i128;
  static fromI32(value: i32): i128;
  static fromU32(value: u32): i128;
  static fromBits(lo1: i32, lo2: i32, hi1: i32, hi2: i32): i128;
  static fromBytes<T>(array: T, bigEndian?: bool): i128;
  static fromBytesLE(array: u8[]): i128;
  static fromBytesBE(array: u8[]): i128;
  static fromUint8ArrayLE(array: Uint8Array): i128;
  static fromUint8ArrayBE(array: Uint8Array): i128;
  static from<T>(value: T): i128;

  static isEmpty(value: i128): bool;
  static or(a: i128, b: i128): i128;
  static xor(a: i128, b: i128): i128;
  static and(a: i128, b: i128): i128;
  static shl(value: i128, shift: i32): i128;
  static shr_u(value: i128, shift: i32): i128;
  static add(a: i128, b: i128): i128;
  static sub(a: i128, b: i128): i128;
  static eq(a: i128, b: i128): bool;
  static ne(a: i128, b: i128): bool;
  static lt(a: i128, b: i128): bool;
  static gt(a: i128, b: i128): bool;
  static le(a: i128, b: i128): bool;
  static ge(a: i128, b: i128): bool;
  static ord(a: i128, b: i128): i32;
  static popcnt(value: i128): i32;
  static clz(value: i128): i32;
  static ctz(value: i128): i32;
  static abs(value: i128): i128;

  isNeg(): bool;
  isPos(): bool;
  isZero(): bool;
  not(): i128;
  neg(): i128;
  pos(): i128;
  toBytes(bigEndian?: bool): u8[];
  toStaticBytes(bigEndian?: bool): StaticArray<u8>;
  toUint8Array(bigEndian?: bool): Uint8Array;
}

/** A 256-bit unsigned integer. */
declare class u256 {
  lo1: u64;
  lo2: u64;
  hi1: u64;
  hi2: u64;
  constructor(lo1?: u64, lo2?: u64, hi1?: u64, hi2?: u64);

  static readonly Zero: u256;
  static readonly One: u256;
  static readonly Min: u256;
  static readonly Max: u256;

  static fromU256(value: u256): u256;
  static fromU128(value: u128): u256;
  static fromU64(value: u64): u256;
  static fromI64(value: i64): u256;
  static fromU32(value: u32): u256;
  static fromI32(value: i32): u256;
  static fromBits(l0: u32, l1: u32, l2: u32, l3: u32, h0: u32, h1: u32, h2: u32, h3: u32): u256;
  static fromBytes<T>(array: T, bigEndian?: bool): u256;
  static fromBytesLE(array: u8[]): u256;
  static fromBytesBE(array: u8[]): u256;
  static fromUint8ArrayLE(array: Uint8Array): u256;
  static fromUint8ArrayBE(array: Uint8Array): u256;
  static fromF64(value: f64): u256;
  static fromF32(value: f32): u256;
  static from<T>(value: T): u256;
  static fromString(str: string, radix?: i32): u256;
  /** Null on invalid digits, unsupported radix, empty input or overflow. */
  static tryParse(str: string, radix?: i32): u256 | null;

  static isEmpty(value: u256): bool;
  static add(a: u256, b: u256): u256;
  static sub(a: u256, b: u256): u256;
  static mul(a: u256, b: u256): u256;
  static or(a: u256, b: u256): u256;
  static xor(a: u256, b: u256): u256;
  static and(a: u256, b: u256): u256;
  static shr(value: u256, shift: i32): u256;
  static shr_u(value: u256, shift: i32): u256;
  static eq(a: u256, b: u256): bool;
  static ne(a: u256, b: u256): bool;
  static lt(a: u256, b: u256): bool;
  static gt(a: u256, b: u256): bool;
  static le(a: u256, b: u256): bool;
  static ge(a: u256, b: u256): bool;
  static popcnt(value: u256): i32;
  static clz(value: u256): i32;
  static ctz(value: u256): i32;

  set(value: u256): this;
  setI64(value: i64): this;
  setU64(value: u64): this;
  setI32(value: i32): this;
  setU32(value: u32): this;
  setU128(value: u128): this;
  isZero(): bool;
  not(): u256;
  neg(): u256;
  pos(): u256;
  postInc(): u256;
  postDec(): u256;
  clone(): u256;
  as<T>(): T;
  toI64(): i64;
  toU64(): u64;
  toI32(): i32;
  toU32(): u32;
  toBool(): bool;
  toI128(): i128;
  toU128(): u128;
  toU256(): this;
  toBytes(bigEndian?: bool): u8[];
  toStaticBytes(bigEndian?: bool): StaticArray<u8>;
  toUint8Array(bigEndian?: bool): Uint8Array;
  toString(radix?: i32): string;
}

/** A 256-bit signed integer (backs the signed conversions of the family). */
declare class i256 {
  lo1: i64;
  lo2: i64;
  hi1: i64;
  hi2: i64;
  constructor(lo1?: i64, lo2?: i64, hi1?: i64, hi2?: i64);

  static readonly Zero: i256;
  static readonly One: i256;
  static readonly Min: i256;
  static readonly Max: i256;

  static isEmpty(value: i256): bool;

  isNeg(): bool;
  isZero(): bool;
}

/**
 * The dynamic JSON value tree. A `@data` class's `toJSON()` returns one of these, and
 * `JSON.parse(...)` produces one. Globalized by std/assembly/json, so it needs no import.
 */
declare class JSON {
  /** A JSON null. */
  static nul(): JSON;
  /** An empty JSON object, build it with `.set(key, value)`. */
  static obj(): JSON;
  /** An empty JSON array, build it with `.push(value)`. */
  static arr(): JSON;
  /** Wrap a scalar/string/bool/array as a JSON value. */
  static of<T>(value: T): JSON;
  /** Parse JSON text into a value tree (returns an error value on malformed input). */
  static parse(text: string): JSON;
  /** Serialize a scalar/string/bool/array value to a JSON string. */
  static stringify<T>(value: T): string;

  /** Append a value to a JSON array; returns `this` for chaining. */
  push(value: JSON): JSON;
  /** Set a key on a JSON object, replacing its value if it exists; returns `this` for chaining. */
  set(key: string, value: JSON): JSON;

  isNull(): bool;
  isBool(): bool;
  isNumber(): bool;
  isString(): bool;
  isArray(): bool;
  isObject(): bool;

  asBool(): bool;
  asF64(): f64;
  asI64(): i64;
  asU64(): u64;
  asString(): string;

  /** Element count of an array (or 0). */
  length(): i32;
  /** Element at `index` of an array. */
  at(index: i32): JSON;
  /** Whether an object has `key`. */
  has(key: string): bool;
  /** Value for `key` on an object. */
  get(key: string): JSON;
  /** The keys of an object in insertion order, as a new array. */
  objectKeys(): Array<string>;

  /** Serialize this value tree to a JSON string. */
  toString(): string;
}

/** Server logging. At most 4096 UTF-8 bytes/message, 32 messages per call.
 *  Returns false when the message allowance is exhausted. */
declare class Log {
  static info(message: string): bool;
  static warn(message: string): bool;
  static error(message: string): bool;
}

/** Non-trapping primitive-integer arithmetic; value is zero when ok is false. */
declare class CheckedResult<T> { readonly ok: bool; readonly value: T; }
declare class Checked {
  static add<T>(a: T, b: T): CheckedResult<T>;
  static subtract<T>(a: T, b: T): CheckedResult<T>;
  static multiply<T>(a: T, b: T): CheckedResult<T>;
}

/** Unicode 17.0.0 General_Category and White_Space properties. */
declare class Unicode {
  static version(): string;
  static category(codePoint: i32): string;
  static isLetter(codePoint: i32): bool;
  static isMark(codePoint: i32): bool;
  static isNumber(codePoint: i32): bool;
  static isWhitespace(codePoint: i32): bool;
}

declare class AtomicDocuments<K,V> {
    get(key:K):V|null;
    getSnapshot(key:K):DocumentSnapshot<V>|null;
    require(key:K):V;
}
declare class AtomicBatch {
    constructor(encodedPartition:Uint8Array,token:Uint8Array);
    create<K,V>(collection:Documents<K,V>,key:K,value:V):AtomicBatch;
    compareExchange<K,V>(collection:Documents<K,V>,key:K,expected:DocumentSnapshot<V>|null,value:V):AtomicBatch;
    compareDelete<K,V>(collection:Documents<K,V>,key:K,expected:DocumentSnapshot<V>):AtomicBatch;
    commit():bool;
}
