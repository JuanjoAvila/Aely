/* INVITADA CON CARTERA PROPIA NO PISA LA FILA DEL TITULAR (p2d, verificador, 04/12/2026; docs/ios/CARTERA-COMPARTIDA.md §10).
 * Una invitada que ya traía cartera en el móvil se une a X sin nada apuntado en `mc_datos_dueno`. Si
 * su estado local era más nuevo que la fila de X, la mezcla de `syncFromCloud` lo dejaba de base, lo
 * marcaba como de X y lo SUBÍA encima de la fila de X: la cartera de X desaparecía. Cinco variantes
 * (marca propia o ninguna, nube más nueva o más vieja, ya apuntada como propia): en ninguna la
 * cuenta de la invitada puede acabar en la fila de X y la fila de X conserva lo suyo. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";
const X = "33333333-3333-4333-8333-333333333333";
async function abrir(page, variante) {
  await seedLoggedInDashboard(page, { __seedOnce: true, __cloudRpc: { datos_mi_dueno: { data: X, error: null } } });
  await page.addInitScript(({ X, variante }) => {
    if (sessionStorage.getItem("_invitadaPropia")) return; sessionStorage.setItem("_invitadaPropia", "1");
    const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), ahora = Date.now();
    const mia = Object.assign({}, s, { _historyOwner: "e2e-user", _savedAt: variante.localVieja ? ahora - 30 * 86400000 : ahora, accounts: (s.accounts || []).concat({ id: "mia-invitada", ent: "efectivo", name: "MiaInvitada", value: 123 }) });
    if (!variante.conMarca) delete mia._historyOwner;
    if (variante.apuntadoPropio) localStorage.setItem("mc_datos_dueno", JSON.stringify({ "e2e-user": "e2e-user" }));
    localStorage.setItem("micartera_v3", JSON.stringify(mia));
    const at = ahora + (variante.nubeNueva ? 60000 : -86400000);
    const deX = Object.assign({}, s, { _historyOwner: X, _savedAt: at, accounts: [{ id: "dex-titular", ent: "sabadell", name: "DeXTitular", value: 5000 }] });
    window.__e2eCloudRows.app_state = [{ user_id: X, data: deX, updated_at: new Date(at).toISOString() }];
  }, { X, variante });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30000 });
  await page.waitForTimeout(8000);
  return page.evaluate((X) => {
    const filas = window.__e2eCloudRows.app_state || [], fx = filas.find((r) => r.user_id === X), local = mcLoadRaw(mcStateKey()) || {};
    const tx = JSON.stringify((fx && fx.data) || {}), tl = JSON.stringify(local);
    return { escrituras: window.__e2eStateWrites || 0, filas: filas.map((r) => r.user_id), xTieneMia: tx.includes("MiaInvitada"), xTieneDeX: tx.includes("DeXTitular"),
      localTieneMia: tl.includes("MiaInvitada"), localTieneDeX: tl.includes("DeXTitular"), localOwner: local._historyOwner || null, apuntado: localStorage.getItem("mc_datos_dueno") };
  }, X);
}
const variantes = [
  { n: "E local de hace 30 dias por reloj, nube de ayer, marca propia, nada apuntado", conMarca: true, nubeNueva: false, localVieja: true },
  { n: "A local mas nueva, marca propia, nada apuntado", conMarca: true, nubeNueva: false },
  { n: "B local mas nueva, sin marca, nada apuntado", conMarca: false, nubeNueva: false },
  { n: "C nube mas nueva, marca propia, nada apuntado", conMarca: true, nubeNueva: true },
  { n: "D local mas nueva, marca propia, apuntado propio (se une desde otro movil)", conMarca: true, nubeNueva: false, apuntadoPropio: true },
];
for (const v of variantes) test(v.n, async ({ page }) => {
  const r = await abrir(page, v);
  console.log(v.n + " => " + JSON.stringify(r));
  expect(r.xTieneMia, "la cuenta propia de la invitada NO puede acabar en la fila de X").toBe(false);
  expect(r.xTieneDeX, "la fila de X conserva lo suyo").toBe(true);
});
