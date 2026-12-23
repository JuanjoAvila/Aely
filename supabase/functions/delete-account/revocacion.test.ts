import assert from "node:assert/strict";
import { estadoBorrado } from "../_shared/datos.ts";

// Se ejecuta el texto del handler real; solo se sustituyen sus fronteras (SDK, Auth, proveedor).
// P3-06: borrar la cuenta revoca antes los consentimientos de Enable Banking, y si no se puede,
// borra igual: el derecho a borrar no depende del proveedor.
type Row = Record<string, unknown>;
let serial = 0;

async function montar(opts: { sesiones: (string | null)[]; revocar?: (s: (string | null)[]) => Promise<Row[]>; pass?: boolean; miembros?: string[]; owner?: string[] }) {
  const traza: string[] = [];
  const consola: string[] = [];
  let handler!: (req: Request) => Promise<Response>;
  const admin = {
    from(tabla: string) {
      const q: Row = {};
      q.select = (cols: string) => { traza.push("select " + tabla + " " + cols); return q; };
      q.delete = () => { traza.push("delete " + tabla); return q; };
      const f: [string, unknown][] = [];
      q.eq = (k: string, v: unknown) => { f.push([k, v]); traza.push("eq " + k + "=" + v); return q; };
      q.limit = () => q;
      q.like = (k: string, v: unknown) => { traza.push("like " + k + "=" + v); return q; };
      // Cartera compartida: miembros del titular «u-sintetico» (o de quien diga `owner`).
      const filas = () => tabla === "data_share_members"
        ? (opts.miembros || []).map((m, i) => ({ member_id: m, owner_id: (opts.owner || [])[i] || "u-sintetico" }))
          .filter((x: Row) => f.every(([k, v]) => x[k] === v))
        : opts.sesiones.map((s) => ({ session_id: s }));
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: filas(), error: null }).then(ok);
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
    revocarSesionesGuardadas: async (s: (string | null)[]) => {
      traza.push("revocar " + s.length);
      return opts.revocar ? opts.revocar(s) : s.map(() => ({ ok: true }));
    },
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
