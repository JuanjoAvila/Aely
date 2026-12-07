/**
 * COBERTURA RLS DE LAS MIGRACIONES (06/12/2026, camino-a-vender §1 RLS). Estático: lee los .sql, sin BD.
 *
 * Supabase expone `public` por PostgREST: una tabla sin RLS la lee entera cualquiera con la anon key.
 * Este test recorre supabase/migrations en orden y, al final de la última, exige:
 *  1. Toda tabla creada (y no borrada) tiene ENABLE ROW LEVEL SECURITY y nadie se lo quita después.
 *  2. Ninguna política es `using (true)` / `with check (true)` ni se abre `to anon`.
 *  3. Toda política PERMISIVA está ligada al usuario: `auth.uid()` directo, o una función de
 *     `public` cuyo cuerpo (su última definición) usa `auth.uid()`, o es solo `to service_role`.
 *     Las RESTRICTIVAS solo recortan (se suman con AND), así que basta con que no sean `true`.
 *  4. Las tablas con RLS y sin ninguna política (solo service_role, que se salta RLS) están en
 *     SOLO_SERVICE_ROLE: una tabla nueva sin políticas es una decisión, no un olvido.
 * `alter policy` no se interpreta: si aparece, el test falla para que alguien lo enseñe aquí.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const migDir = path.join(root, "supabase", "migrations");

// Tablas con RLS activo y SIN políticas a propósito: el cliente no entra, solo las Edge con service_role.
const SOLO_SERVICE_ROLE = new Set([
  "cron_secrets",          // 0011: secreto del cron de keepalive
  "rate_limits",           // 0019: contadores del limitador, solo vía check_rate_limit (security definer)
  "lapidas_renombre_log",  // 0032: registro de lápidas levantadas, solo service_role
]);

// Excepciones explícitas a la regla 2/3 (tabla -> motivo). Hoy ninguna: si hiciera falta una, va aquí
// con su porqué y se anota como hallazgo, no se relaja la regla.
const EXCEPCIONES = new Map();

function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}`); throw e; }
}

function sinComentarios(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");
}

const ID = String.raw`"?(\w+)"?`;
const TABLA = String.raw`(?:public\.)?"?(\w+)"?`;
const EVENTOS = new RegExp([
  String.raw`(?<ct>create\s+table\s+(?:if\s+not\s+exists\s+)?${TABLA})`,
  String.raw`(?<dt>drop\s+table\s+(?:if\s+exists\s+)?${TABLA})`,
  String.raw`(?<rn>alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${TABLA}\s+rename\s+to\s+${ID})`,
  String.raw`(?<en>alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${TABLA}\s+enable\s+row\s+level\s+security)`,
  String.raw`(?<di>alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${TABLA}\s+(?:disable|no\s+force)\s+row\s+level\s+security)`,
  String.raw`(?<cp>create\s+policy\s+${ID}\s+on\s+${TABLA}([^;]*);)`,
  String.raw`(?<dp>drop\s+policy\s+(?:if\s+exists\s+)?${ID}\s+on\s+${TABLA})`,
  String.raw`(?<ap>alter\s+policy\s+${ID})`,
  String.raw`(?<fn>create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?(\w+)"?\s*\()`,
].join("|"), "gi");

/** Recorre los ficheros [{name, sql}] en orden y devuelve el estado final. */
export function analizar(ficheros) {
  const tablas = new Map();    // nombre -> { rls, origen }
  const politicas = new Map(); // "tabla.nombre" -> { tabla, nombre, cuerpo, origen }
  const funciones = new Map(); // nombre -> cuerpo de la última definición
  const raros = [];
  for (const { name, sql } of ficheros) {
    const txt = sinComentarios(sql);
    EVENTOS.lastIndex = 0;
    let m;
    while ((m = EVENTOS.exec(txt))) {
      const g = m.slice(1);
      const origen = name;
      if (m.groups.ct) {
        const tb = g[1].toLowerCase();
        if (!tablas.has(tb)) tablas.set(tb, { rls: false, origen });
      } else if (m.groups.dt) {
        const tb = g[3].toLowerCase();
        tablas.delete(tb);
        for (const k of [...politicas.keys()]) if (k.startsWith(tb + ".")) politicas.delete(k);
      } else if (m.groups.rn) {
        const de = g[5].toLowerCase(), a = g[6].toLowerCase();
        if (tablas.has(de)) { tablas.set(a, tablas.get(de)); tablas.delete(de); }
      } else if (m.groups.en) {
        const tb = g[8].toLowerCase();
        if (tablas.has(tb)) tablas.get(tb).rls = true;
        else raros.push(`${origen}: enable RLS de una tabla que no se crea en las migraciones: ${tb}`);
      } else if (m.groups.di) {
        const tb = g[10].toLowerCase();
        if (tablas.has(tb)) tablas.get(tb).rls = false;
      } else if (m.groups.cp) {
        const nombre = g[12].toLowerCase(), tb = g[13].toLowerCase();
        politicas.set(`${tb}.${nombre}`, { tabla: tb, nombre, cuerpo: g[14], origen });
      } else if (m.groups.dp) {
        politicas.delete(`${g[17].toLowerCase()}.${g[16].toLowerCase()}`);
      } else if (m.groups.ap) {
        raros.push(`${origen}: alter policy ${g[19]} (el test no lo interpreta; enséñaselo)`);
      } else if (m.groups.fn) {
        // Cuerpo entre el primer $tag$ tras la cabecera y su cierre.
        const resto = txt.slice(EVENTOS.lastIndex);
        const ab = /\$(\w*)\$/.exec(resto);
        if (ab) {
          const ini = ab.index + ab[0].length;
          const fin = resto.indexOf(ab[0], ini);
          if (fin > 0) {
            funciones.set(g[21].toLowerCase(), resto.slice(ini, fin));
            EVENTOS.lastIndex += fin + ab[0].length;
          }
        }
      }
    }
  }
  return { tablas, politicas, funciones, raros };
}

/** Problemas de una política (lista vacía = bien). */
export function problemasPolitica(p, funciones) {
  const c = p.cuerpo.toLowerCase();
  const out = [];
  if (/\b(using|with\s+check)\s*\(\s*\(?\s*true\s*\)?\s*\)/.test(c)) out.push("usa (true)");
  const roles = /\bto\s+([\w\s,"]+?)(?=\s+using\b|\s+with\b|$)/.exec(c);
  const listaRoles = roles ? roles[1].split(",").map((s) => s.trim().replace(/"/g, "")) : ["public"];
  if (listaRoles.includes("anon")) out.push("abierta a anon");
  const restrictiva = /\bas\s+restrictive\b/.test(c);
  if (!restrictiva) {
    const soloService = listaRoles.length > 0 && listaRoles.every((r) => r === "service_role");
    const directo = /auth\.uid\(\)/.test(c);
    const viaFuncion = [...c.matchAll(/(?:public\.)?(\w+)\s*\(/g)]
      .some(([, f]) => funciones.has(f) && /auth\.uid\(\)/i.test(funciones.get(f)));
    if (!soloService && !directo && !viaFuncion) out.push("permisiva sin auth.uid() ni service_role");
  }
  return out;
}

function leerMigraciones() {
  return fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()
    .map((name) => ({ name, sql: fs.readFileSync(path.join(migDir, name), "utf8") }));
}

console.log("rls-cobertura");

const { tablas, politicas, funciones, raros } = analizar(leerMigraciones());

t("el recorrido encuentra las tablas de siempre (el parser no se ha quedado ciego)", () => {
  for (const tb of ["expenses", "app_state", "bank_links", "households", "broker_links", "data_shares", "entitlements"]) {
    assert.ok(tablas.has(tb), "no encuentro la tabla " + tb);
  }
  assert.ok(politicas.size >= 20, "pocas políticas encontradas: " + politicas.size);
});

t("nada que el test no sepa leer (alter policy, enable de tablas fantasma)", () => {
  assert.deepEqual(raros, []);
});

t("toda tabla de las migraciones tiene RLS activo", () => {
  const sin = [...tablas].filter(([, v]) => !v.rls).map(([k, v]) => `${k} (${v.origen})`);
  assert.deepEqual(sin, [], "tablas sin ENABLE ROW LEVEL SECURITY: " + sin.join(", "));
});

t("ninguna política es (true), ni to anon, y las permisivas van ligadas a auth.uid() o service_role", () => {
  const malas = [];
  for (const p of politicas.values()) {
    if (EXCEPCIONES.has(p.tabla)) continue;
    const pr = problemasPolitica(p, funciones);
    if (pr.length) malas.push(`${p.tabla}.${p.nombre} (${p.origen}): ${pr.join("; ")}`);
  }
  assert.deepEqual(malas, []);
});

t("tablas sin políticas = exactamente SOLO_SERVICE_ROLE", () => {
  const conPol = new Set([...politicas.values()].map((p) => p.tabla));
  const sinPol = [...tablas.keys()].filter((k) => !conPol.has(k)).sort();
  assert.deepEqual(sinPol, [...SOLO_SERVICE_ROLE].sort(),
    "una tabla sin políticas solo vale si está en SOLO_SERVICE_ROLE (y una de la lista que gane políticas sale de ella)");
});

t("entitlements (0036): RLS, una sola política de LECTURA ligada al uid, y ninguna que deje escribir", () => {
  assert.equal(tablas.get("entitlements")?.rls, true);
  const pols = [...politicas.values()].filter((p) => p.tabla === "entitlements");
  assert.deepEqual(pols.map((p) => p.nombre), ["entitlements_own_read"]);
  assert.match(pols[0].cuerpo, /^\s*for\s+select\s+to\s+authenticated\s+using\s*\(\s*auth\.uid\(\)\s*=\s*user_id\s*\)/i);
  const sql = leerMigraciones().map((m) => sinComentarios(m.sql)).join("\n");
  assert.match(sql, /revoke\s+all\s+on\s+table\s+public\.entitlements\s+from\s+anon,\s*authenticated/i);
  assert.doesNotMatch(sql, /grant\s+[^;]*\b(insert|update|delete|all)\b[^;]*on\s+(table\s+)?public\.entitlements\s+to\s+[^;]*\b(anon|authenticated)\b/i);
});

t("el detector muerde: SQL sintético sin RLS, con (true) y suelta salen rojos", () => {
  const r = analizar([{ name: "x.sql", sql: [
    "create table if not exists public.a (id int, user_id uuid);",
    "create table public.b (id int);",
    "alter table public.b enable row level security;",
    "create policy b_todo on public.b for select to authenticated using (true);",
    "create policy b_suelta on public.b for select to authenticated using (id > 0);",
    "-- alter table public.a enable row level security;",
  ].join("\n") }]);
  assert.equal(r.tablas.get("a").rls, false, "un ENABLE comentado no cuenta");
  assert.equal(r.tablas.get("b").rls, true);
  assert.deepEqual(problemasPolitica(r.politicas.get("b.b_todo"), r.funciones),
    ["usa (true)", "permisiva sin auth.uid() ni service_role"]);
  assert.deepEqual(problemasPolitica(r.politicas.get("b.b_suelta"), r.funciones),
    ["permisiva sin auth.uid() ni service_role"]);
  const d = analizar([{ name: "y.sql", sql:
    "create table public.c (id int);\nalter table public.c enable row level security;\nalter table public.c disable row level security;" }]);
  assert.equal(d.tablas.get("c").rls, false, "un DISABLE posterior quita el RLS");
});

console.log(`rls-cobertura: ${tablas.size} tablas, ${politicas.size} políticas, OK`);
