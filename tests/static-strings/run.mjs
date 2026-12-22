// Compile one program full of static strings with every runtime and check that a shrinking build
// stores each in one data segment, that all read back exactly, object headers included, and that
// neither a build which does not shrink nor one with few strings changes the layout. Strings must
// not need work when the module starts: the edge meters startup far below a request.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tmp = mkdtempSync(join(tmpdir(), "static-strings-"));

// every length up to several SIMD widths, varint boundaries, and characters that do not fit a byte
const strings = ["", "\0", "\xff".repeat(9), "é latin", "日本語", "mixed ü 漢字", "😀 pair"];
for (let i = 1; i <= 300; ++i) strings.push(`${i}:` + "abcdefghijklmnopqrstuvwxyz".repeat(12).substring(0, i));
for (const length of [126, 127, 128, 129, 16383, 16384, 16385]) strings.push("v".repeat(length));

const program = `
${strings.map((s, i) => `export function s${i}(): string { return ${JSON.stringify(s)}; }`).join("\n")}
const table: string[] = ["row one", "row two", "Zeile drei"];
const numbers: i32[] = [7, 8, 9];
const more: string[] = ["after the numbers", "last"];
export function joined(): string {
  return table.join("|") + numbers.join(",") + more.join("|");
}
export function equal(): bool { return "row" + " one" == table[0] && more[1].length == 4; }
`;

/** Number of segments in the data section. */
function dataSegments(bytes) {
  let pos = 8;
  const varint = () => {
    let value = 0, shift = 0, byte;
    do { byte = bytes[pos++]; value |= (byte & 0x7f) << shift; shift += 7; } while (byte & 0x80);
    return value;
  };
  while (pos < bytes.length) {
    const id = bytes[pos++], size = varint();
    if (id == 11) return varint();
    pos += size;
  }
  return 0;
}

function compile(name, args, source = program) {
  const file = join(tmp, name + ".ts"), out = join(tmp, name + ".wasm");
  writeFileSync(file, source);
  const run = spawnSync("node", [join(root, "bin", "toilscript.js"), file, "-o", out, ...args], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return readFileSync(out);
}

function check(name, bytes, start) {
  const env = { abort() { throw new Error("abort"); } };
  const exports = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env }).exports;
  const read = (ptr) => {
    const view = new DataView(exports.memory.buffer);
    const size = view.getUint32(ptr - 4, true);
    assert.equal(ptr % 16, 0, "alignment");
    assert.equal(view.getUint32(ptr - 8, true), 2, "class id");
    assert.equal(view.getUint32(ptr - 16, true), 0, "collector fields");
    let text = "";
    for (let i = 0; i < size; i += 2) text += String.fromCharCode(view.getUint16(ptr + i, true));
    return text;
  };
  strings.forEach((s, i) => assert.equal(read(exports[`s${i}`]()), s, `${name}: string ${i}`));
  if (start) exports[start]();
  assert.equal(read(exports.joined()), "row one|row two|Zeile drei7,8,9after the numbers|last", name);
  assert.equal(exports.equal(), 1, name);
}

try {
  const plain = compile("plain", ["-O3", "--runtime", "stub"]);
  check("plain", plain);
  const segments = dataSegments(plain);
  for (const runtime of ["stub", "minimal", "incremental"]) {
    for (const simd of [[], ["--enable", "simd"]]) {
      const name = runtime + (simd.length ? "-simd" : "");
      const packed = compile(name, ["-O3", "--shrinkLevel", "1", "--runtime", runtime, ...simd]);
      check(name, packed);
      if (runtime == "stub") {
        assert.ok(segments - dataSegments(packed) > strings.length, `${name}: ${segments} to ${dataSegments(packed)} segments`);
        assert.ok(packed.length < plain.length, `${name}: ${plain.length} to ${packed.length} bytes`);
      }
    }
  }
  check("exported start", compile("start", ["-O3", "--shrinkLevel", "1", "--runtime", "stub", "--exportStart", "_start"]), "_start");
  check("converged", compile("converged", ["-O3", "--shrinkLevel", "1", "--converge", "--runtime", "stub", "--memoryBase", "65536"]));
  const few = 'export function a(): string { return "one"; } export function b(): string { return "two"; }';
  const small = compile("few", ["-O3", "--shrinkLevel", "1", "--runtime", "stub"], few);
  const { a, memory } = new WebAssembly.Instance(new WebAssembly.Module(small)).exports;
  assert.equal(new DataView(memory.buffer).getUint32(a() - 20, true), 28, "a small module keeps the size field");
  console.log(`static strings: ALL PASS (${strings.length} strings)`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
