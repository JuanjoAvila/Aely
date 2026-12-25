/* LO LOCAL DE LA INVITADA NO LLEGA A NADA DE X: PUERTA COMÚN (verif-p2d 2.ª, 04/12/2026; docs/ios/CARTERA-COMPARTIDA.md §10).
 * Tres pasadas tapando caminos uno a uno y el verificador encontraba otro: sus gastos mezclados y
 * subidos a la tabla de X (repaso de `syncCloudExpenses`), el rescate por formato inválido y las claves
 * que la fila de X no trae. Ahora hay UNA puerta (`mcLocalEsDeDatos`/`mcApartarLocal`, 00-core): lo
 * local sin la marca de X se aparta entero antes de mezclar. Cada variante es un camino; en todas, ni
 * la fila ni la tabla de gastos de X ven nada de ella, y lo suyo queda apartado en el móvil. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";
const X = "33333333-3333-4333-8333-333333333333";
const MARCAS = ["MiaInvitada", "GASTO-INVITADA", "FUGA-CLAVE-INVITADA", "4321", "987654", "PUNTUAL-INVITADA", "ACTIVO-INVITADA", "FUGA-CAT-INVITADA", "COMPARTIDO-INVITADA"];
async function abrir(page, v) {
  await seedLoggedInDashboard(page, { __seedOnce: true, __cloudRpc: { datos_mi_dueno: { data: X, error: null } } });
  await page.addInitScript(({ X, v }) => {
    if (sessionStorage.getItem("_invitadaApartado")) return; sessionStorage.setItem("_invitadaApartado", "1");
    const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), ahora = Date.now(), hoy = new Date().toISOString().slice(0, 10);
    const mia = Object.assign({}, s, { _historyOwner: "e2e-user", _savedAt: ahora, accounts: (s.accounts || []).concat({ id: "mia-inv", ent: "efectivo", name: "MiaInvitada", value: 123 }) });
    if (v.gastos) mia.expenses = [
      { id: "g1", date: hoy, amount: 77.77, merchant: "GASTO-INVITADA-UNO", category: "otros", source: "manual" },
      { id: "g2", date: hoy, amount: 33.33, merchant: "GASTO-INVITADA-DOS", category: "super", source: "manual" }];
    if (v.claves) Object.assign(mia, { zzFuga: "FUGA-CLAVE-INVITADA", budget: 4321, monthStartNet: 987654, oneoffs: [{ id: "o1", name: "PUNTUAL-INVITADA", amount: 55 }],
      assets: [{ id: "a1", name: "ACTIVO-INVITADA", value: 9999 }], catOverrides: { "comercio x": "FUGA-CAT-INVITADA" }, shared: [{ id: "s1", name: "COMPARTIDO-INVITADA" }] });
    if (!v.conMarca) delete mia._historyOwner;
    localStorage.setItem("micartera_v3", JSON.stringify(mia));
    const at = ahora + (v.nubeNueva ? 60000 : -86400000);
    const deX = Object.assign({}, s, { _historyOwner: X, _savedAt: at, accounts: [{ id: "dex", ent: "sabadell", name: "DeXTitular", value: 5000 }] });
    delete deX.expenses;
    if (v.claves) for (const k of ["budget", "monthStartNet", "oneoffs", "assets", "catOverrides", "shared"]) delete deX[k];
    if (v.invalido) delete deX.fixed;
    window.__e2eCloudRows.app_state = v.sinFila ? [] : [{ user_id: X, data: deX, updated_at: new Date(at).toISOString() }];
    if (v.gastos) window.__e2eCloudRows.expenses = [{ id: "550e8400-e29b-41d4-a716-446655440001", user_id: X, fecha: hoy, comercio: "GASTO-DE-X", importe: 10, cat: "otros", source: "manual", _e2ePullVisible: true }];
  }, { X, v });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30000 });
  await page.waitForTimeout(12000);
  return page.evaluate(({ X, MARCAS }) => {
    const filas = window.__e2eCloudRows.app_state || [], fx = filas.find((r) => r.user_id === X), tx = JSON.stringify((fx && fx.data) || {});
    const ge = window.__e2eCloudRows.expenses || [], ap = JSON.stringify((typeof mcApartado === "function" && mcApartado("e2e-user")) || {});
    // El número suelto, no dentro de otro: «4321» salía también en una hora guardada (1798043214000), según el segundo en que arrancaba (24/12/2026).
    return { filaX: !!fx, filaXcontiene: MARCAS.filter((m) => new RegExp("(?<!\\d)" + m + "(?!\\d)").test(tx)), xTieneDeX: tx.includes("DeXTitular"),
      gastosInvitadaEnX: ge.filter((r) => r.user_id === X && /GASTO-INVITADA/.test(r.comercio)).map((r) => r.comercio + ":" + r.importe),
      apartadoTieneMia: ap.includes("MiaInvitada"), apartadoTieneGasto: ap.includes("GASTO-INVITADA-UNO"),
      localOwner: (mcLoadRaw(mcStateKey()) || {})._historyOwner === X ? "X" : null };
  }, { X, MARCAS });
}
const variantes = [
  { n: "G1 gastos propios, marca propia, local mas nueva", gastos: true, conMarca: true },
  { n: "G2 gastos propios, marca propia, nube mas nueva", gastos: true, conMarca: true, nubeNueva: true },
  { n: "G3 gastos propios, sin marca, local mas nueva", gastos: true, conMarca: false },
  { n: "G4 gastos propios, sin fila de X", gastos: true, conMarca: true, sinFila: true },
  { n: "F1 fila de X sin fixed (formato invalido), local sin marca", invalido: true, conMarca: false },
  { n: "F2 fila de X sin fixed (formato invalido), local con marca propia", invalido: true, conMarca: true },
  { n: "K1 claves que la fila de X no trae, local mas nueva", claves: true, conMarca: true },
  { n: "K2 claves que la fila de X no trae, nube mas nueva", claves: true, conMarca: true, nubeNueva: true },
];
for (const v of variantes) test(v.n, async ({ page }) => {
  const r = await abrir(page, v);
  console.log(v.n + " => " + JSON.stringify(r));
  expect(r.filaXcontiene, "nada de la invitada en la fila de X").toEqual([]);
  expect(r.gastosInvitadaEnX, "ningun gasto de la invitada en la tabla de X").toEqual([]);
  if (!v.sinFila) expect(r.xTieneDeX, "la fila de X conserva lo suyo").toBe(true);
  expect(r.apartadoTieneMia, "lo suyo queda apartado en el movil, no se pierde").toBe(true);
  if (v.gastos) expect(r.apartadoTieneGasto, "sus gastos tambien quedan apartados").toBe(true);
});
