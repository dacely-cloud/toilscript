export type Kind = string;
export type Nullable = string | null;
export function setKind(k: Kind): string {
  return k;
}
export function setNullable(n: Nullable): string | null {
  return n;
}
// ERROR 100: "Not implemented: union types" in union-string-literal.ts(3,30+6)
