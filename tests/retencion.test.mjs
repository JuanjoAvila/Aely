/**
 * RETENCIÓN DE DATOS EN LA NUBE (2/12/2026, [vender] V4, migración 0034).
 *
 * Sin BD real: se lee el SQL de la migración y se comprueba lo que, si se rompe, borra lo que no
 * debe o deja de borrar lo que se prometió.
 *  1. Los plazos salen de UN sitio (`retencion_plazos`) y son los que dice la política publicada.
 *  2. Nunca entra en la purga una tabla con datos financieros del usuario (esos se van con la cuenta).
 *  3. La purga es acotada (lote + condición de antigüedad), solo service_role, idempotente en el cron.
 *  4. La selección «caducado» deja vivo lo que está justo en el límite (simulación de la condición).
 *  5. docs/RETENCION.md y las tres políticas de privacidad dicen los mismos plazos.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const migDir = path.join(root, "supabase", "migrations");
const file = fs.readdirSync(migDir).find((f) => /^\d{4}_retencion\.sql$/.test(f));

function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}`); throw e; }
}

console.log("retencion");

assert.ok(file, "falta la migración NNNN_retencion.sql");
const sql = fs.readFileSync(path.join(migDir, file), "utf8");
// Sin comentarios: que una frase de la cabecera no haga pasar una comprobación del código.
const code = sql.replace(/--[^\n]*/g, "");

function plazos() {
  const m = code.match(/function public\.retencion_plazos\(\)[\s\S]*?\$fn\$([\s\S]*?)\$fn\$/);
  assert.ok(m, "no encuentro el cuerpo de retencion_plazos()");
  const out = {};
  for (const r of m[1].matchAll(/\('(\w+)'(?:::text)?,\s*'(\w+)'(?:::text)?,\s*(\d+)\)/g)) out[r[1]] = { col: r[2], dias: Number(r[3]) };
  return out;
}
const P = plazos();

t("el número no choca con la 0032/0033 de claude/vender-bd", () => {
  assert.ok(Number(file.slice(0, 4)) >= 34, file);
});

t("plazos: app_events 365, state_backups 30, lapidas_renombre_log 180", () => {
  assert.deepEqual(P, {
    app_events: { col: "created_at", dias: 365 },
    state_backups: { col: "day", dias: 30 },
    lapidas_renombre_log: { col: "created_at", dias: 180 },
  });
});

t("state_backups no promete menos que lo que la app enseña (30 días en backupState)", () => {
  const core = fs.readFileSync(path.join(root, "src", "modules", "00-core.js"), "utf8");
  const m = core.match(/backupState[\s\S]*?Date\.now\(\)-(\d+)\*86400000/);
  assert.ok(m, "no encuentro la poda del cliente en backupState");
  assert.equal(P.state_backups.dias, Number(m[1]), "cliente y servidor deben podar al mismo plazo");
});

t("ninguna tabla con datos financieros del usuario entra en la purga", () => {
  const intocables = ["app_state", "expenses", "bank_links", "broker_links", "myinvestor_links",
    "ingest_tokens", "households", "household_members", "household_snapshots", "profiles"];
  for (const tb of intocables) assert.ok(!(tb in P), `${tb} no debe purgarse por antigüedad`);
  assert.ok(!/\b(delete\s+from|truncate)\s+(public\.)?(app_state|expenses|bank_links|broker_links|myinvestor_links|profiles)\b/i.test(code));
  assert.ok(!/\btruncate\b/i.test(code), "nada de TRUNCATE");
});

t("la purga borra solo lo caducado, por lotes, y salta tablas que no existan", () => {
  const purga = code.match(/function public\.retencion_purga[\s\S]*?\$fn\$([\s\S]*?)\$fn\$/)[1];
  assert.match(purga, /where %s limit \$2[\s\S]*retencion_cond\(p\.columna\)/);
  assert.ok(!/now\(\)\s*-/.test(purga), "la antigüedad sale de retencion_cond, no se repite");
  assert.match(purga, /to_regclass\(/);
  assert.match(purga, /from public\.retencion_plazos\(\)/, "los plazos se leen de retencion_plazos, no se repiten");
  const dry = code.match(/function public\.retencion_dryrun[\s\S]*?\$fn\$([\s\S]*?)\$fn\$/)[1];
  assert.match(dry, /from public\.retencion_plazos\(\)/);
  assert.match(dry, /to_regclass\(/);
  assert.ok(!/\bdelete\b/i.test(dry), "el dry-run no borra");
});

t("solo service_role; security definer siempre con search_path", () => {
  for (const fn of ["retencion_plazos()", "retencion_dryrun()", "retencion_purga(integer)"]) {
    assert.ok(code.includes(`revoke all on function public.${fn} from public, anon, authenticated;`), fn);
    assert.ok(code.includes(`grant execute on function public.${fn} to service_role;`), fn);
  }
  const defs = code.split(/create or replace function/).slice(1);
  for (const d of defs) if (/security definer/.test(d)) assert.match(d, /set search_path = public, pg_temp/);
});

t("cron idempotente y con nombre propio", () => {
  const un = code.indexOf("cron.unschedule('aely-retencion-purga')");
  const sc = code.search(/cron\.schedule\(\s*'aely-retencion-purga'/);
  assert.ok(un >= 0 && sc > un, "desprogramar antes de programar");
  const otros = fs.readdirSync(migDir).filter((f) => f !== file)
    .map((f) => fs.readFileSync(path.join(migDir, f), "utf8"));
  assert.ok(!otros.some((s) => s.includes("'aely-retencion-purga'")), "nombre de job repetido");
});

t("caducado = estrictamente más viejo que el plazo (simulación de la condición)", () => {
  const DIA = 86400000, ahora = Date.UTC(2026, 11, 2, 4, 37);
  const caduca = (ms, dias) => ms < ahora - dias * DIA;   // misma forma que `col < now() - make_interval(days => d)`
  for (const [, { dias }] of Object.entries(P)) {
    assert.equal(caduca(ahora - dias * DIA, dias), false, "el límite exacto se conserva");
    assert.equal(caduca(ahora - dias * DIA - 1, dias), true);
    assert.equal(caduca(ahora, dias), false);
  }
});

t("state_backups.day es DATE: se compara como fecha, no contra now() (a las 04:37 borraría el día entero)", () => {
  const cond = code.match(/function public\.retencion_cond[\s\S]*?\$fn\$([\s\S]*?)\$fn\$/)[1];
  assert.match(cond, /p_col = 'day'/);
  assert.match(cond, /\(now\(\) at time zone ''utc''\)::date - \$1/);
  const hoy = Math.floor(Date.UTC(2026, 11, 2, 4, 37) / 86400000);
  const caduca = (ms) => ms / 86400000 < hoy - 30;
  assert.equal(caduca(Date.UTC(2026, 10, 2)), false, "hoy-30 se conserva, como el cliente");
  assert.equal(caduca(Date.UTC(2026, 10, 1)), true);
  assert.equal(Date.UTC(2026, 10, 2) < Date.UTC(2026, 11, 2, 4, 37) - 30 * 86400000, true, "la forma con now() la habría borrado");
});

// Los «2 días» de la política salen de prune_rate_limits (0019), no de un número suelto.
const RATE_DIAS = (() => {
  const f = fs.readdirSync(migDir).find((x) => /^0019_/.test(x));
  const m = fs.readFileSync(path.join(migDir, f), "utf8").match(/function public\.prune_rate_limits[\s\S]*?interval '(\d+) days?'/);
  assert.ok(m, "no encuentro el plazo de prune_rate_limits en la 0019");
  return Number(m[1]);
})();

t("docs/RETENCION.md y privacy es/en/ca dicen los mismos plazos", () => {
  const doc = fs.readFileSync(path.join(root, "docs", "RETENCION.md"), "utf8");
  for (const [tb, { dias }] of Object.entries(P)) assert.match(doc, new RegExp("`" + tb + "`[^\\n]*\\b" + dias + "\\b"), tb);
  for (const f of ["privacy.html", "privacy.en.html", "privacy.ca.html"]) {
    const h = fs.readFileSync(path.join(root, "public", f), "utf8");
    const sec = h.match(/id="retencion"[\s\S]*?<\/ul>/);
    assert.ok(sec, `${f}: falta la sección id="retencion"`);
    assert.match(sec[0], new RegExp("\\b" + P.app_events.dias + "\\b"), `${f}: plazo de diagnóstico`);
    assert.match(sec[0], new RegExp("\\b" + P.state_backups.dias + "\\b"), `${f}: plazo de copias`);
    assert.match(sec[0], new RegExp("\\b" + RATE_DIAS + "\\b"), `${f}: plazo de registros anti-abuso (prune_rate_limits)`);
    assert.match(sec[0], new RegExp("\\b" + P.lapidas_renombre_log.dias + "\\b"), `${f}: plazo de lapidas_renombre_log`);
  }
});
