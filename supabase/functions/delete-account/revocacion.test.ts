import assert from "node:assert/strict";
import { estadoBorrado } from "../_shared/datos.ts";
import { REVOCAR_TOPE_MS, revocarSesionesGuardadas } from "../_shared/eb-revocar.ts";

// Se ejecuta el texto del handler real; solo se sustituyen sus fronteras (SDK, Auth, proveedor).
// P3-06: borrar la cuenta revoca antes los consentimientos de Enable Banking, y si no se puede,
// borra igual: el derecho a borrar no depende del proveedor.
type Row = Record<string, unknown>;
let serial = 0;

async function montar(opts: { sesiones: (string | null)[]; revocar?: (s: (string | null)[], o?: { topeMs?: number }) => Promise<Row[]>; renov?: string[]; renovRota?: boolean; pass?: boolean; miembros?: string[]; owner?: string[] }) {
  const traza: string[] = [];
  const consola: string[] = [];
  let handler!: (req: Request) => Promise<Response>;
  const admin = {
    from(tabla: string) {
      const q: Row = {};
      let columnas = "";
      q.select = (cols: string) => { columnas = cols; traza.push("select " + tabla + " " + cols); return q; };
      q.delete = () => { traza.push("delete " + tabla); return q; };
      const f: [string, unknown][] = [];
      q.eq = (k: string, v: unknown) => { f.push([k, v]); traza.push("eq " + k + "=" + v); return q; };
      q.limit = () => q;
      q.like = (k: string, v: unknown) => { traza.push("like " + k + "=" + v); return q; };
      // Cartera compartida: miembros del titular «u-sintetico» (o de quien diga `owner`).
      const filas = () => tabla === "data_share_members"
        ? (opts.miembros || []).map((m, i) => ({ member_id: m, owner_id: (opts.owner || [])[i] || "u-sintetico" }))
          .filter((x: Row) => f.every(([k, v]) => x[k] === v))
        : opts.sesiones.map((s, i) => ({ session_id: s, renov: opts.renov?.[i] ? { session_id: opts.renov[i] } : null }));
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve(opts.renovRota && columnas.includes("renov")
        ? { data: null, error: { message: "sin columna" } } : { data: filas(), error: null }).then(ok);
      return q;
    },
    auth: { admin: { deleteUser: async () => { traza.push("deleteUser"); return { error: null }; } } },
  };
  const usuario = {
    auth: {
      getUser: async () => ({ data: { user: { id: "u-sintetico", email: "x@example.invalid" } } }),
      signInWithPassword: async () => ({ error: opts.pass === false ? { message: "bad" } : null }),
    },
  };
  let clientes = 0;
  const mock = {
    Deno: { serve: (fn: typeof handler) => handler = fn, env: { get: () => "sintetico" } },
    createClient: (_u: string, key: string) => { clientes++; return key === "sintetico" && clientes === 2 ? admin : usuario; },
    jsonResp: (o: unknown, status = 200) => new Response(JSON.stringify(o), { status }),
    withCors: (f: typeof handler) => f,
    readInput: async (req: Request) => ({ ok: true, body: await req.json() }),
    rateLimit: async () => ({ ok: true }),
    estadoBorrado,
    revocarSesionesGuardadas: async (s: (string | null)[], o?: { topeMs?: number }) => {
      traza.push("revocar " + s.length);
      return opts.revocar ? opts.revocar(s, o) : s.map(() => ({ ok: true }));
    },
    setTimeout: (f: () => void, ms: number) => setTimeout(f, ms / 100),
    console: { error: (...a: unknown[]) => consola.push(a.join(" ")) },
  };
  const key = "__delete_account_" + serial++;
  (globalThis as Record<string, unknown>)[key] = mock;
  const source = "const {" + Object.keys(mock).join(",") + "}=(globalThis as any)[" + JSON.stringify(key) + "];\n"
    + (await Deno.readTextFile(new URL("./index.ts", import.meta.url))).replace(/^import .*?;\r?\n/gm, "");
  try {
    await import("data:application/typescript," + encodeURIComponent(source));
  } finally { delete (globalThis as Record<string, unknown>)[key]; }
  const res = await handler(new Request("https://edge.invalid", { method: "POST", body: JSON.stringify({ password: "p" }) }));
  return { res, traza, consola };
}

Deno.test("revoca las sesiones guardadas ANTES de borrar filas y usuario", async () => {
  const { res, traza, consola } = await montar({ sesiones: ["enc:v1:a", null, "legacy"] });
  assert.equal(res.status, 200);
  const i = traza.indexOf("revocar 2");
  assert.ok(i >= 0, "solo las que tienen session_id: " + traza.join(" | "));
  assert.ok(i < traza.indexOf("delete bank_links") && i < traza.indexOf("deleteUser"));
  assert.deepEqual(consola, []);
});

Deno.test("si el proveedor falla, la cuenta se borra igual y el registro solo lleva clases cerradas", async () => {
  const { res, traza, consola } = await montar({
    sesiones: ["s1", "s2"],
    revocar: async () => [{ ok: true }, { ok: false, step: "revoke", status: 503, code: "ASPSP_ERROR" }],
  });
  assert.equal(res.status, 200);
  assert.ok(traza.includes("deleteUser"));
  assert.equal(consola.length, 1);
  assert.match(consola[0], /^delete-account: revocación no completada /);
  const detalle = JSON.parse(consola[0].replace(/^[^{]*/, ""));
  assert.deepEqual(detalle, { total: 2, fallos: [{ step: "revoke", status: 503, code: "ASPSP_ERROR" }] });
  assert.ok(!consola[0].includes("s1") && !consola[0].includes("s2"));
});

Deno.test("sin bancos no llama al proveedor", async () => {
  const { res, traza } = await montar({ sesiones: [] });
  assert.equal(res.status, 200);
  assert.ok(!traza.some((x) => x.startsWith("revocar")));
});

Deno.test("contraseña mal: ni revoca ni borra", async () => {
  const { res, traza } = await montar({ sesiones: ["s1"], pass: false });
  assert.equal(res.status, 403);
  assert.deepEqual(traza, []);
});

// R6 (docs/ios/CARTERA-COMPARTIDA.md §8): el CASCADE del titular se llevaría la cartera del otro.
Deno.test("titular con miembros: 409 y no revoca ni borra nada", async () => {
  const { res, traza } = await montar({ sesiones: ["s1"], miembros: ["u-pareja"] });
  assert.equal(res.status, 409);
  assert.ok(!traza.some((x) => x.startsWith("delete") || x.startsWith("revocar") || x === "deleteUser"), traza.join(" | "));
});

Deno.test("invitado: borra solo lo suyo y su pertenencia, nunca por el titular", async () => {
  // «u-sintetico» es aquí el MIEMBRO de la cartera de «u-titular».
  const { res, traza } = await montar({ sesiones: [], miembros: ["u-sintetico"], owner: ["u-titular"] });
  assert.equal(res.status, 200);
  assert.ok(traza.includes("delete data_share_members") && traza.includes("deleteUser"));
  // Retención (06/12): los buckets de rate_limits caen por SU uid y después de Auth, nunca por el del titular.
  const j = traza.indexOf("like bucket=%u-sintetico%");
  assert.ok(j > traza.indexOf("deleteUser") && traza[j - 1] === "delete rate_limits", traza.join(" | "));
  assert.ok(!traza.some((x) => x.includes("u-titular")), traza.join(" | "));
})

// Permisos de una renovación sin confirmar (0039): se cierran aparte. Chatin, 23/12: metidos en la
// misma lista de 20, con 11 bancos echaban fuera un permiso activo que la publicada sí cerraba.
// Aquí corre la revocación REAL sobre un proveedor sintético; los plazos van cien veces más rápido.
type Banco = { pide: string[]; cuando: Record<string, number> };
async function borrar(n: number, renovados: number, api: (id: string) => Promise<unknown>, renovRota = false) {
  const banco: Banco = { pide: [], cuando: {} };
  let t0 = 0;
  const m = await montar({
    sesiones: Array.from({ length: n }, (_, i) => "old-" + i),
    renov: Array.from({ length: renovados }, (_, i) => "new-" + i), renovRota,
    revocar: (s, o) => {
      t0 = t0 || Date.now();
      return revocarSesionesGuardadas(s, {
        jwt: "jwt", topeMs: (o?.topeMs ?? REVOCAR_TOPE_MS) / 100,
        api: (_j, path) => { const id = path.split("/")[2]; banco.pide.push(id); banco.cuando[id] = Date.now() - t0; return api(id); },
      }) as Promise<Row[]>;
    },
  });
  const tardo = Date.now() - t0;
  assert.equal(m.res.status, 200);
  assert.ok(m.traza.includes("deleteUser") && m.traza.includes("delete bank_links"));
  return { ...m, ...banco, tardo, old: banco.pide.filter((x) => x.startsWith("old-")).length, nuevos: banco.pide.filter((x) => x.startsWith("new-")).length };
}
const cuelga = () => new Promise(() => {});
const falla = () => Promise.reject(new Error("EB 503"));
const bien = () => Promise.resolve({});
const PROVEEDOR: [string, (id: string) => Promise<unknown>][] = [["bien", bien], ["falla", falla], ["no contesta", cuelga],
  ["solo se cuelgan los pendientes", (id) => id.startsWith("new-") ? cuelga() : bien()],
  ["solo se cuelga un activo", (id) => id === "old-0" ? cuelga() : bien()]];
for (const [modo, api] of PROVEEDOR) {
  Deno.test("todas las sesiones activas se cierran, con y sin renovaciones; proveedor: " + modo, async () => {
    for (const n of [1, 10, 11, 20, 25]) {
      for (const renovados of [0, 1, n]) {
        const r = await borrar(n, renovados, api);
        const caso = n + " bancos, " + renovados + " renovaciones";
        assert.equal(r.old, Math.min(n, 20), "activas, " + caso);
        assert.equal(r.nuevos, Math.min(renovados, 20), "pendientes, " + caso);
        assert.ok(r.pide.slice(0, r.old).every((x) => x.startsWith("old-")), "las activas van primero, " + caso);
        // 8 s reales son 80 ms aquí; el margen es del reloj de la máquina, no del código.
        assert.ok(r.tardo < 80 + 60, "no se alarga, " + caso + ": " + r.tardo);
        assert.ok(!r.consola.join().match(/old-|new-/), "el registro no lleva sesiones");
      }
    }
  });
}

Deno.test("si no se pueden leer los permisos pendientes, los activos se cierran y la cuenta se borra", async () => {
  const r = await borrar(11, 11, bien, true);
  assert.deepEqual([r.old, r.nuevos], [11, 0]);
});
