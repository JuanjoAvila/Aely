/**
 * BORRAR CUENTA SE LLEVA TODO (12/12/2026, [vender] lista de salida fila 17).
 *
 * Sin BD real: se leen las migraciones y la Edge `delete-account`. Lo que vigila:
 *  1. Toda columna que apunte a `auth.users` lleva `on delete cascade`. Sin ella, `deleteUser` o bien
 *     falla (FK que lo impide) o bien deja filas huérfanas con datos de alguien que pidió irse (RGPD 17).
 *  2. Toda tabla con una columna de persona (`user_id`, `owner_id`, `member_id`, `created_by`) la tiene
 *     enlazada con cascada a `auth.users` (o a otra tabla nuestra que cuelga de ella). Una tabla nueva con `user_id uuid` a secas pasaría el punto 1
 *     y se quedaría fuera del borrado sin que nadie lo viera: es el caso que motivó este test.
 *  3. Lo que guarda datos de la persona SIN clave hacia ella (hoy `rate_limits`, por `bucket`) lo borra
 *     a mano la Edge, y la Edge borra de verdad el usuario de Auth (de donde cuelga la cascada).
 *  4. `state_backups` (copias del servidor) cae por los dos lados: cascada al borrar y purga de 30 días
 *     en `retencion_plazos()` aunque la persona no vuelva a abrir la app (0034).
 * Y una prueba del propio comprobador con SQL inventado, para que un regex roto no dé un verde mudo.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const migDir = path.join(root, "supabase", "migrations");
const edge = fs.readFileSync(path.join(root, "supabase", "functions", "delete-account", "index.ts"), "utf8");

function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}`); throw e; }
}

const COL_PERSONA = /^(user_id|owner_id|member_id|created_by)$/;
// Tablas con datos de la persona sin FK a auth.users, y cómo las limpia delete-account.
const SIN_FK = { rate_limits: /from\("rate_limits"\)\.delete\(\)\.like\("bucket",[^)]*user\.id/ };

// Devuelve los fallos de un SQL (ya sin comentarios). `nombre` para el mensaje.
function fallos(sql, nombre) {
  const out = [];
  // 1. Cualquier referencia a auth.users, también en ALTER TABLE ... ADD COLUMN.
  for (const m of sql.matchAll(/references\s+auth\.users\s*\(\s*id\s*\)([^,;\n]*)/gi)) {
    if (!/on\s+delete\s+cascade/i.test(m[1])) out.push(`${nombre}: «${m[0].trim()}» sin on delete cascade`);
  }
  // 2. Columnas de persona en CREATE TABLE.
  for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?(\w+)\s*\(([\s\S]*?)\n\s*\)\s*;/gi)) {
    for (const linea of m[2].split("\n")) {
      const c = linea.trim().match(/^(\w+)\s+uuid\b(.*)$/i);
      if (!c || !COL_PERSONA.test(c[1])) continue;
      // Vale también colgar con cascada de otra tabla nuestra (data_share_members.owner_id →
      // data_shares → auth.users): esa tabla pasa por esta misma comprobación.
      if (!/references\s+(?:auth\.users|public\.\w+)\s*\(\s*\w+\s*\)\s*on\s+delete\s+cascade/i.test(c[2])) {
        out.push(`${nombre}: ${m[1]}.${c[1]} no cuelga de auth.users con cascada`);
      }
    }
  }
  return out;
}

console.log("cascada-borrado");

const migs = fs.readdirSync(migDir).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
const sqls = migs.map((f) => [f, fs.readFileSync(path.join(migDir, f), "utf8").replace(/--[^\n]*/g, "")]);

t("el comprobador caza una tabla con user_id sin cascada (y deja pasar la buena)", () => {
  const malo = "create table if not exists public.x (\n  id int,\n  user_id uuid not null\n);";
  const malo2 = "alter table public.y add column owner_id uuid references auth.users(id);";
  const bueno = "create table if not exists public.z (\n  user_id uuid primary key references auth.users(id) on delete cascade\n);";
  assert.equal(fallos(malo, "t").length, 1);
  assert.equal(fallos(malo2, "t").length, 1);
  assert.deepEqual(fallos(bueno, "t"), []);
});

t("toda tabla con datos de una persona se va con su cuenta (cascada desde auth.users)", () => {
  const todos = sqls.flatMap(([f, s]) => fallos(s, f));
  assert.deepEqual(todos, [], "fuera de la cascada de borrar cuenta:\n" + todos.join("\n"));
  // Y que el comprobador mire algo: hoy hay más de diez tablas colgando de auth.users.
  const n = sqls.reduce((a, [, s]) => a + (s.match(/references\s+auth\.users/gi) || []).length, 0);
  assert.ok(n >= 10, `solo ${n} referencias a auth.users: ¿se ha roto la lectura de migraciones?`);
});

t("lo que no tiene FK a la persona lo borra delete-account a mano, y borra el usuario de Auth", () => {
  for (const [tabla, re] of Object.entries(SIN_FK)) {
    assert.ok(sqls.some(([, s]) => new RegExp(`create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?public\\.${tabla}\\b`, "i").test(s)), `${tabla} ya no existe: quítala de SIN_FK`);
    assert.match(edge, re, `delete-account no limpia ${tabla}`);
  }
  assert.match(edge, /auth\.admin\.deleteUser\(user\.id\)/, "delete-account ya no borra el usuario de Auth: la cascada no salta");
});

t("state_backups: cascada al borrar cuenta y purga de 30 días en el servidor", () => {
  const sb = sqls.find(([f]) => /state_backups/.test(f));
  assert.ok(sb, "falta la migración de state_backups");
  assert.match(sb[1], /create table[^;]*state_backups[\s\S]*?user_id\s+uuid[^,\n]*references\s+auth\.users\(id\)\s+on\s+delete\s+cascade/i);
  const ret = sqls.find(([f]) => /_retencion\.sql$/.test(f));
  assert.ok(ret, "falta la migración de retención");
  assert.match(ret[1], /\('state_backups'(?:::text)?,\s*'day'(?:::text)?,\s*30\)/, "state_backups salió de retencion_plazos() o cambió de plazo");
  assert.match(ret[1], /cron\.schedule\(/, "la purga ya no está programada en pg_cron");
});
