#!/usr/bin/env node
/**
 * Cartera compartida con dos correos: MyInvestor (p2c, 03/12/2026). `myinvestor-connect` guarda el
 * enlace con el uid de DATOS (P5), así que en una cartera compartida la fila es del titular. Sin una
 * política de lectura delegada en la 0032 la invitada consulta la tabla y la RLS le devuelve cero
 * filas: ve «MyInvestor no conectado» con el enlace funcionando. No hay fuga, pero miente.
 * Lo que se vigila: lectura delegada (solo SELECT: las escrituras van por service role), la
 * restrictiva de cabecera como en bank_links, ningún permiso nuevo sobre los tokens y que el
 * rollback la quite. Y la prueba de que el test muerde: sin la política, falla.
 */
import assert from "node:assert/strict";
import fs from "node:fs";

const crudo = fs.readFileSync(new URL("../supabase/migrations/0032_datos_compartidos.sql", import.meta.url), "utf8");
const DELEGADO = "user_id = \\(select public\\.datos_dueno_delegado\\(\\)\\)";
const CAB = "\\(select public\\.datos_cabecera_uid\\(\\)\\) is null or user_id = \\(select public\\.datos_cabecera_uid\\(\\)\\)";

function fallosDe(texto) {
  const low = texto.replace(/--[^\n]*/g, "").toLowerCase().replace(/\s+/g, " ");
  const politica = (n) => { const i = low.indexOf("create policy " + n + " "); return i < 0 ? "" : low.slice(i, low.indexOf(";", i)); };
  const f = [];
  if (!new RegExp("on public\\.myinvestor_links for select to authenticated using \\(" + DELEGADO + "\\)$").test(politica("myinvestor_links_delegado_sel")))
    f.push("falta la lectura delegada myinvestor_links_delegado_sel (solo select, uid delegado)");
  if (!new RegExp("on public\\.myinvestor_links as restrictive for all to authenticated using \\(" + CAB + "\\)").test(politica("myinvestor_links_cabecera")))
    f.push("falta la restrictiva myinvestor_links_cabecera (con cabecera, solo las filas de esa cartera)");
  if (/create policy \w+ on public\.myinvestor_links (as permissive )?for (insert|update|delete|all)/.test(low))
    f.push("el miembro no escribe en myinvestor_links: eso lo hacen las funciones con service role");
  if (/grant [^;]*on (table )?public\.myinvestor_links to (authenticated|anon)/.test(low))
    f.push("la 0032 no da permisos nuevos sobre myinvestor_links (los tokens siguen fuera, grant de la 0010)");
  for (const p of ["myinvestor_links_delegado_sel", "myinvestor_links_cabecera"])
    if (!new RegExp("-- drop policy if exists " + p + " on public\\.myinvestor_links;").test(texto)) f.push("el rollback no quita " + p);
  return f;
}

let fallos = 0;
const t = (n, fn) => { try { fn(); console.log("  ✓ " + n); } catch (e) { fallos++; console.error("  ✗ " + n + "\n      " + (e && e.message)); } };
console.log("datos-myinvestor-sql");

t("0032: la invitada lee el estado del MyInvestor de la cartera, sin escribirlo ni ver tokens", () => {
  assert.deepEqual(fallosDe(crudo), []);
});
t("mutación: sin la lectura delegada (o sin la restrictiva) el test se pone rojo", () => {
  const sinDelegada = crudo.replace(/create policy myinvestor_links_delegado_sel[^;]*;/i, "");
  const sinCab = crudo.replace(/create policy myinvestor_links_cabecera[^;]*;/i, "");
  const conEscritura = crudo + "\ncreate policy mi_mal on public.myinvestor_links for update to authenticated using (true);\n";
  for (const [n, m] of [["sin delegada", sinDelegada], ["sin restrictiva", sinCab], ["con escritura", conEscritura]])
    assert.ok(fallosDe(m).length > 0, n + ": el test no lo detecta");
});

if (fallos) { console.error("\n" + fallos + " fallo(s)"); process.exit(1); }
