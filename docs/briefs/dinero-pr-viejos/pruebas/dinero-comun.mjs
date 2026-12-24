/* Piezas comunes de las pruebas de dinero. Datos inventados. Se copia a tests/ de un clon de beta. */
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createLogicSandbox, extractPureLogicSource } from "../../../../scripts/load-pure-logic.mjs";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
export const UID = "00000000-0000-4000-8000-000000000001";
const src = extractPureLogicSource(fs.readFileSync(path.join(root, "public/index.html"), "utf8"));
const core = fs.readFileSync(path.join(root, "src/modules/00-core.js"), "utf8");

/** Una app con el reloj parado en `iso`. */
export function app(iso) {
  const now = Date.parse(iso);
  class Reloj extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const c = createLogicSandbox({ Date: Reloj });
  vm.runInNewContext(src, c, { filename: "app" });
  return c;
}
/** El método REAL de `cloud` (00-core.js), con la nube que se le pase. */
export function metodo(c, name, sb) {
  const a = core.indexOf("    async " + name + "("), b = core.indexOf("\n    },", a);
  if (a < 0 || b < 0) throw new Error("no está cloud." + name);
  c.__sb = sb;
  try { return vm.runInContext("(function(sb){return ({" + core.slice(a, b + 6).trim() + "})." + name + ";})(__sb)", c); }
  finally { delete c.__sb; }
}

/* PostgreSQL de verdad, vacío y de usar y tirar, con las migraciones del repo para `expenses`.
   DINERO_PG = carpeta del socket. DINERO_MIGRACION=1 le añade la propuesta del 254. */
export const pgListo = !!process.env.DINERO_PG;
export function sql(q) {
  return execFileSync("psql", ["-h", process.env.DINERO_PG, "-U", "postgres", "-d", "dinero", "-v", "ON_ERROR_STOP=1", "-qAt"], { input: q, encoding: "utf8" }).trim();
}
export function tablaNueva() {
  const pg = (db, q) => { const r = spawnSync("psql", ["-h", process.env.DINERO_PG, "-U", "postgres", "-d", db, "-v", "ON_ERROR_STOP=1", "-qAt"], { input: q, encoding: "utf8" }); if (r.status) throw new Error(r.stderr); };
  pg("postgres", "drop database if exists dinero;"); pg("postgres", "create database dinero;");
  pg("dinero", `do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
    do $$ begin create role service_role; exception when duplicate_object then null; end $$;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $f$ select nullif(current_setting('app.uid',true),'')::uuid $f$;
    grant usage on schema auth to authenticated; insert into auth.users values('${UID}');`);
  for (const n of ["0001", "0005", "0017", "0020", "0021", "0025"]) {
    const f = fs.readdirSync(path.join(root, "supabase/migrations")).find(x => x.startsWith(n + "_"));
    pg("dinero", fs.readFileSync(path.join(root, "supabase/migrations", f), "utf8"));
  }
  if (process.env.DINERO_MIGRACION) propuesta();
}
/** Aplica la propuesta del 254 ("") o su marcha atrás (".marcha-atras"). */
export const propuesta = (cual = "") => sql(fs.readFileSync(path.join(root, "docs/briefs/dinero-pr-viejos/migracion/254-bancos-distintos" + cual + ".sql"), "utf8"));
const lit = s => "$j$" + JSON.stringify(s) + "$j$";
/** Lo que hace PostgREST con el upsert de la app: INSERT … ON CONFLICT (…) DO NOTHING RETURNING, con RLS. */
export function nubePg() {
  const session = { user: { id: UID } };
  return { auth: { getSession: async () => ({ data: { session } }) }, from: () => ({ upsert(input, o) {
    const filas = [].concat(input), cols = Object.keys(filas[0]).join(",");
    if (!o.ignoreDuplicates) throw new Error("se esperaba ignoreDuplicates");
    const out = sql(`begin; set local role authenticated; set local app.uid='${UID}';
      insert into public.expenses(${cols}) select ${cols} from json_populate_recordset(null::public.expenses, ${lit(filas)}::json)
      on conflict (${o.onConflict}) do nothing returning id; commit;`);
    const res = { data: out ? out.split("\n").map(id => ({ id })) : [], error: null };
    return { then: (a, b) => Promise.resolve({ data: null, error: null }).then(a, b), select: async () => res };
  } }) };
}
export const filasPg = () => JSON.parse(sql("select coalesce(json_agg(e order by e.id desc),'[]') from public.expenses e;"));
