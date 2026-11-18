import { deepStrictEqual } from "node:assert"; export function assertEquals(a: unknown, b: unknown, msg?: string) { deepStrictEqual(a, b, msg); }
export function assert(c: unknown, msg?: string): asserts c { if (!c) throw new Error(msg ?? "assertion failed"); }
