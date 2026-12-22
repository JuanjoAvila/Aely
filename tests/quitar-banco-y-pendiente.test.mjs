#!/usr/bin/env node
/**
 * LOS TRES SUSTOS DE CAIXABANK (11/9/2026), contados por él de una tirada:
 *
 *   1. «la caixa no conecta… total que eso al sincronizar no sale ni un aviso ni nada, he tenido
 *      que venir aquí para ver qué pasaba».
 *   2. «decidí quitar la caixa… correcto, lo mismo, estado pendiente y no se quitó».
 *   3. «se me ocurre ir a cartera para ver si ya no estaba el banco quitado y adivina, estaba».
 *
 * Los tres salen del mismo sitio: un enlace `pending` es invisible para todo el circuito, y
 * quitar un banco solo limpiaba la mitad del estado.
 *
 * · El aviso: `bank-sync` solo consultaba los enlaces `active`/`expired`/`error`, así que un
 *   banco a medio autorizar no llegaba ni a la respuesta. `bankIssuesOf` ahora acepta también las
 *   filas crudas de `bank_links` y saca de ahí los `pending`. Se arregla en el CLIENTE a
 *   propósito: el servidor va sin desplegar y así le llega por OTA.
 * · La cuenta que se quedaba: quitar un banco purgaba `obAccounts`, pero una cuenta PROMOCIONADA
 *   (la que tiene rol) vive en `state.accounts` con su `bankIban`, y ahí seguía con la chapita
 *   «del banco» y el saldo congelado.
 *
 * Aquí se prueba la LÓGICA, que es donde estaba el fallo: `trasQuitarBanco` (08), la misma función
 * que llama la pantalla. Quitar un banco se lleva sus cuentas y nunca sus movimientos
 * ([[tr-duplicados-saga]]).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const cli = loadPureLogicFromFile();

let fallos = 0;
const t = (nombre, fn) => {
  try { fn(); console.log(`  ✓ ${nombre}`); }
  catch (e) { fallos++; console.error(`  ✗ ${nombre}\n      ${e.message}`); }
};

console.log("quitar un banco, y el que se quedó a medias");

/* ---------- 1. El aviso del banco a medio conectar ---------- */

t("un enlace «pending» sale como aviso, aunque el sync no lo mencione", () => {
  const issues = cli.bankIssuesOf([], [{ aspsp_name: "CaixaBank", status: "pending" }]);
  assert.equal(issues.length, 1, "el banco a medio conectar tiene que avisar");
  assert.equal(issues[0].kind, "pending");
  assert.equal(issues[0].ent, "caixabank");
});

t("un enlace «active» no avisa de nada", () => {
  assert.deepEqual(cli.bankIssuesOf([], [{ aspsp_name: "CaixaBank", status: "active" }]), []);
});

t("el caducado de siempre sigue avisando igual (no se ha roto nada)", () => {
  const issues = cli.bankIssuesOf([{ aspsp: "Sabadell", ok: false, expired: true }], []);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "expired");
});

t("un banco no sale DOS veces por estar en las dos listas", () => {
  const issues = cli.bankIssuesOf(
    [{ aspsp: "CaixaBank", ok: false, expired: true }],
    [{ aspsp_name: "CaixaBank", status: "pending" }]
  );
  assert.equal(issues.length, 1, "se avisa una vez, no dos");
});

t("y el servidor, cuando se despliegue, también lo manda", () => {
  const issues = cli.bankIssuesOf([{ aspsp: "CaixaBank", ok: false, pending: true }], []);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "pending");
});

/* ---------- 2 y 3. Quitar el banco y qué pasa con su cuenta ---------- */

const estado = () => ({
  accounts: [
    { id: "a1", ent: "caixabank", name: "CaixaBank", value: 1.28, role: "fijos", bankIban: "ES00" },
    { id: "a2", ent: "sabadell", name: "Nómina", value: 200, role: "ambos", bankIban: "ES11" },
  ],
  obAccounts: [{ key: "k1", aspsp: "CaixaBank", ent: "caixabank", value: 40 }],
  settings: { expenseBanks: ["caixabank", "sabadell"], obHidden: [{ key: "k9", iban: null, ent: "caixabank" }, { key: "s9", iban: null, ent: "sabadell" }] },
  expenses: [{ id: "e1", ent: "caixabank", amount: 12, date: "2026-09-02" }],
  bankIssues: [
    { aspsp: "CaixaBank", ent: "caixabank", kind: "pending" },
    { aspsp: "Banco de Sabadell", ent: "sabadell", kind: "expired" },
  ],
});
const quitaCaixa = (elige) => cli.trasQuitarBanco(estado(), "CaixaBank", elige || "keep");

t("la cuenta del banco quitado sale de Cartera", () => {
  /* Decisión SUYA del 11/9, viendo la primera versión: «si quito un banco, se va fuera, y ya con
     las decisiones lógicamente que me dejaste». La 4.19.63 solo le quitaba el `bankIban` y dejaba
     la cuenta; la enseñó y dijo que no. */
  const out = quitaCaixa();
  assert.equal(out.accounts.find((x) => x.id === "a1"), undefined, "la cuenta del banco quitado no puede quedarse en Cartera");
});

t("y sus cuentas extra de Open Banking sí se van", () => {
  const out = quitaCaixa();
  assert.equal((out.obAccounts || []).length, 0);
});

t("los gastos de ese banco NO se tocan", () => {
  const s = estado();
  assert.equal(cli.trasQuitarBanco(s, "CaixaBank", "stop").expenses, s.expenses, "nunca se borran movimientos al quitar un banco");
});

t("los otros bancos se quedan intactos (dos bancos sembrados a propósito)", () => {
  const out = quitaCaixa();
  const sab = out.accounts.find((x) => x.id === "a2");
  assert.equal(sab.bankIban, "ES11", "Sabadell sigue siendo del banco");
});

t("sus gastos dejan de contar solo si lo pidió", () => {
  assert.equal(quitaCaixa("stop").settings.expenseBanks.join(), "sabadell");
  assert.equal(quitaCaixa("keep").settings.expenseBanks.join(), "caixabank,sabadell");
});

t("las cuentas que escondió se olvidan con su banco, no las de los demás", () => {
  assert.equal(quitaCaixa().settings.obHidden.map((h) => h.key).join(), "s9");
});

t("al quitar, el aviso pending de ESE banco sale de bankIssues", () => {
  const out = quitaCaixa();
  assert.equal((out.bankIssues || []).length, 1, "solo queda el de Sabadell");
  assert.equal(out.bankIssues[0].aspsp, "Banco de Sabadell");
});

t("dropBankIssue no inventa array nuevo si no había nada que quitar", () => {
  assert.ok(typeof cli.dropBankIssue === "function",
    "dropBankIssue tiene que vivir en el sandbox (¿olvidaste npm run build?)");
  const prev = [{ aspsp: "Sabadell", kind: "expired" }];
  assert.equal(cli.dropBankIssue(prev, "CaixaBank"), prev);
});

/* ---------- El guardián: que la pantalla siga haciendo esto ---------- */

t("la pantalla de Mis bancos usa esa función al desconectar, sin una copia suya", () => {
  /* Hasta el 22/12 aquí se probaba una réplica del `set` de la pantalla. Si alguien vuelve a escribir
     allí su propia versión, lo de arriba seguiría en verde sin probar la app. */
  const src = readFileSync(new URL("../src/modules/10-app-components.js", import.meta.url), "utf8");
  const i = src.indexOf("cloud.bankDisconnect(");
  assert.notEqual(i, -1, "no encuentro la desconexión en 10-app-components.js");
  const bloque = src.slice(i, src.indexOf("loadLinks();", i));
  assert.equal(bloque.split(/\bset\(/).length, 2, "al desconectar se guarda el estado una sola vez");
  assert.ok(bloque.includes("set(function(s){ return trasQuitarBanco(s, name, elige); });"),
    "el `set` de bankDisconnect tiene que ser `trasQuitarBanco`");
  assert.ok(/teniaCuenta=.*cuentaDeBancoQuitado\(a, ent\)/.test(bloque),
    "el aviso de que su cuenta sale de Cartera usa la misma regla que la saca");
});

if (fallos) { console.error(`\nquitar-banco-y-pendiente: ${fallos} fallo(s)`); process.exit(1); }
console.log("\nquitar-banco-y-pendiente: OK");
