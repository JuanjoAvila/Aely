// Como el del PC, con las versiones viejas sacadas del historial.
import path from "node:path"; import { pathToFileURL } from "node:url";
const st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => ms ? st(f, ms, ...a) : setImmediate(f, ...a);
const lg = console.log; console.log = (...a) => String(a[0]).startsWith("toast:") || lg(...a);
export const fx = await import(pathToFileURL(path.resolve("tests/helpers/metas-moviles-fixture.mjs")));
export const V = { 330: fx.leeFuentes("commit:ffed721008921b69897b0c7c2fe115302f948a81"), 14: fx.leeFuentes("commit:7cbb8cf1d"), BETA: fx.leeFuentes(process.env.I80_FUENTES || undefined) };
export function azar(s) { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
