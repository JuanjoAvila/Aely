// Aislamiento entre usuarios en Supabase, comprobado EN ESTÁTICO (sin red ni BD viva).
//
// Por qué existe: el repo es público y la app es de dinero real de varias familias. Una tabla
// nueva en `public` que nazca sin RLS, o con una política que no filtre por `auth.uid()`, deja
// los datos de todos a la vista de cualquiera con la anon key (que va en el cliente). Eso no lo
// ve ningún e2e —la app sigue funcionando igual— y en Supabase no salta ningún aviso al migrar.
//
// Qué hace: recorre supabase/migrations/*.sql EN ORDEN, como los aplicaría la BD, y reconstruye
// el estado final de cada tabla: si tiene RLS y qué políticas siguen vivas (un `drop policy`
// borra la anterior; la 0016 sustituye la del admin por email por una basada en profiles).
// Falla si:
//   1. una tabla de `public` no tiene `enable row level security`;
//   2. una tabla no tiene ninguna política y no está en SIN_POLITICAS con su porqué;
//   3. una política viva no ata la fila al usuario (`auth.uid()`, directo o vía un helper
//      SECURITY DEFINER de AYUDANTES que lo use dentro), o es un `using (true)`;
//   4. una tabla de SIN_POLITICAS no revoca los grants de anon/authenticated (si no, el día
//      que alguien le ponga una política floja queda abierta sin más).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = "supabase/migrations";
let fallos = 0;
function bad(que, detalle) { fallos++; console.error("  ✗ " + que + (detalle ? " — " + detalle : "")); }
function ok(que) { console.log("  ✓ " + que); }

// Tablas que NUNCA se leen desde el cliente: RLS activo y CERO políticas = nadie entra salvo la
// service role (que se salta RLS). Añadir aquí una tabla exige escribir el porqué.
const SIN_POLITICAS = {
  cron_secrets: "secreto del cron de keepalive de MyInvestor; solo lo lee la Edge Function con service role (0011)",
  rate_limits: "contador de peticiones de las Edge Functions; solo lo toca check_rate_limit (security definer) (0019)",
  lapidas_renombre_log: "bitácora de la limpieza de lápidas de renombres; solo la escriben funciones con service role (0032)",
};

// Funciones SECURITY DEFINER que filtran por auth.uid() por dentro. Existen para no recursar en
// las políticas del Hogar (0014/0015). Se comprueba abajo que de verdad usan auth.uid().
// datos_dueno_delegado (0035): el titular que comparte su cartera con quien llama.
const AYUDANTES = ["is_household_member", "datos_dueno_delegado"];

const ficheros = readdirSync(DIR).filter((f) => /^\d+_.*\.sql$/.test(f)).sort();
const tablas = new Map(); // nombre -> { origen, rls, politicas: Map(nombre -> {cuerpo, origen}) }
const cuerposAyudantes = new Map();
const revocados = new Set();

for (const f of ficheros) {
  let sql = readFileSync(join(DIR, f), "utf8");
  // Cuerpos $$...$$ de funciones: se guardan para validar los ayudantes y se quitan para poder
  // trocear por «;» sin cortar a media función.
  sql = sql.replace(/create\s+or\s+replace\s+function\s+(?:public\.)?(\w+)[\s\S]*?\$\$([\s\S]*?)\$\$/gi, (m, nombre, cuerpo) => {
    cuerposAyudantes.set(nombre.toLowerCase(), cuerpo);
    return "";
  });
  sql = sql.replace(/\$\$[\s\S]*?\$\$/g, "");
  sql = sql.replace(/--[^\n]*/g, "");
  for (const st0 of sql.split(";")) {
    const st = st0.replace(/\s+/g, " ").trim();
    if (!st) continue;
    let m;
    if ((m = st.match(/^create table (?:if not exists )?(?:public\.)?"?(\w+)"?/i))) {
      const t = m[1].toLowerCase();
      if (!tablas.has(t)) tablas.set(t, { origen: f, rls: false, politicas: new Map() });
    } else if ((m = st.match(/^alter table (?:if exists )?(?:only )?(?:public\.)?"?(\w+)"? (enable|disable) row level security/i))) {
      const t = tablas.get(m[1].toLowerCase());
      if (t) t.rls = m[2].toLowerCase() === "enable";
    } else if ((m = st.match(/^drop policy (?:if exists )?"?([\w]+)"? on (?:public\.)?"?(\w+)"?/i))) {
      const t = tablas.get(m[2].toLowerCase());
      if (t) t.politicas.delete(m[1].toLowerCase());
    } else if ((m = st.match(/^create policy "?([\w]+)"? on (?:public\.)?"?(\w+)"?(.*)$/i))) {
      const t = tablas.get(m[2].toLowerCase());
      if (t) t.politicas.set(m[1].toLowerCase(), { cuerpo: m[3], origen: f });
      else bad("política sobre tabla desconocida", m[1] + " en " + f);
    } else if ((m = st.match(/^revoke all on (?:table )?(?:public\.)?"?(\w+)"? from (.*)$/i))) {
      if (/anon/i.test(m[2]) && /authenticated/i.test(m[2])) revocados.add(m[1].toLowerCase());
    }
  }
}

console.log("rls-aislamiento: " + ficheros.length + " migraciones, " + tablas.size + " tablas en public");

if (tablas.size < 10) bad("el parser encuentra las tablas", "solo " + tablas.size + " (¿cambió el formato de las migraciones?)");

for (const nombre of AYUDANTES) {
  const cuerpo = cuerposAyudantes.get(nombre);
  if (!cuerpo) bad("ayudante " + nombre + " definido en las migraciones");
  else if (!/auth\.uid\(\)/i.test(cuerpo)) bad("ayudante " + nombre + " filtra por auth.uid()");
}

const atadoAlUsuario = new RegExp("auth\\.uid\\(\\)|(?:public\\.)?(?:" + AYUDANTES.join("|") + ")\\(", "i");

for (const [nombre, t] of [...tablas].sort()) {
  const etiqueta = nombre + " (" + t.origen + ")";
  if (!t.rls) { bad(etiqueta + ": RLS activo", "falta `alter table public." + nombre + " enable row level security`"); continue; }
  if (t.politicas.size === 0) {
    if (!SIN_POLITICAS[nombre]) { bad(etiqueta + ": tiene políticas por usuario", "RLS sin políticas y no está en SIN_POLITICAS con su porqué"); continue; }
    if (!revocados.has(nombre)) { bad(etiqueta + ": revoca anon/authenticated", "tabla de solo servidor sin `revoke all ... from anon, authenticated`"); continue; }
    ok(etiqueta + ": RLS, solo servidor — " + SIN_POLITICAS[nombre]);
    continue;
  }
  if (SIN_POLITICAS[nombre]) bad(etiqueta + ": está en SIN_POLITICAS pero tiene políticas", "sácala de la lista");
  let sana = true;
  for (const [pn, p] of t.politicas) {
    // Una RESTRICTIVA solo recorta (se suma con AND a las permisivas), no abre nada por sí sola: la
    // de cabecera de 0035 filtra por la cabecera `x-aely-datos`, no por el usuario, y está bien así.
    if (/^\s*as restrictive\b/i.test(p.cuerpo)) continue;
    if (/\b(?:using|with check)\s*\(\s*true\s*\)/i.test(p.cuerpo)) { bad(etiqueta + ": " + pn + " no es `using (true)`", p.origen); sana = false; }
    else if (!atadoAlUsuario.test(p.cuerpo)) { bad(etiqueta + ": " + pn + " filtra por auth.uid()", p.origen); sana = false; }
  }
  if (sana) ok(etiqueta + ": RLS + " + t.politicas.size + " política(s) por usuario");
}

for (const n of Object.keys(SIN_POLITICAS)) if (!tablas.has(n)) bad("SIN_POLITICAS." + n + " existe en las migraciones", "excepción huérfana: bórrala");

if (fallos) { console.error("rls-aislamiento: " + fallos + " fallo(s)"); process.exit(1); }
console.log("rls-aislamiento: OK");
