export type Kind = "individual" | "company" | "";
export type Nullable = "a" | "b" | null;
export type Mixed = number | string;
export function setKind(k: Kind): string { return k; }
export function setNullable(n: Nullable): string | null { return n; }
