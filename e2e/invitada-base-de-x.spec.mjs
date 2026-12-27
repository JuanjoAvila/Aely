/* INVARIANTE: SOLO SUBE A LA FILA DE X UN ESTADO CUYA BASE SALIÓ DE LA FILA DE X (verif-p2d 3.ª, 04/12/2026;
 * docs/ios/CARTERA-COMPARTIDA.md §10). Con la primera lectura de la fila de X retrasada, la invitada apunta
 * algo ANTES de que llegue: la base apartada (vacía, marcada como de X) recibía el sello `_savedAt` de la
 * edición, ganaba a la nube y la fila de X acababa VACÍA. Ahora esa base lleva `_sinBase` hasta adoptar la
 * fila de X: no sube, no gana, y lo apuntado se conserva ENCIMA de la fila de X. Base: la sonda S1 del
 * verificador. Variantes: un gasto, un ajuste (ciclo de cobro) y un gasto con recarga antes de llegar. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";
const X = "33333333-3333-4333-8333-333333333333";
test.setTimeout(170000);
async function sembrar(page, retraso) {
  await seedLoggedInDashboard(page, { __seedOnce: true, __cloudPersist: true, __cloudDelays: { app_state: retraso },
    __cloudRpc: { datos_mi_dueno: { data: X, error: null } } });
  await page.addInitScript(({ X }) => {
    if (sessionStorage.getItem("_baseDeX")) return; sessionStorage.setItem("_baseDeX", "1");
    const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), ahora = Date.now(), hoy = new Date().toISOString().slice(0, 10);
    const mia = Object.assign({}, s, { _historyOwner: "e2e-user", _savedAt: ahora - 3000,
      accounts: (s.accounts || []).concat({ id: "mia-inv", ent: "efectivo", name: "MiaInvitada", value: 123 }), budget: 4321, monthStartNet: 987654,
      expenses: [{ id: "g1", date: hoy, amount: 77.77, merchant: "GASTO-INVITADA-UNO", category: "otros", source: "manual" }] });
    localStorage.setItem("micartera_v3", JSON.stringify(mia));
    const at = ahora - 86400000;
    const deX = Object.assign({}, s, { _historyOwner: X, _savedAt: at, accounts: [{ id: "dex", ent: "sabadell", name: "DeXTitular", value: 5000 }],
      budget: 1717, monthStartNet: 2828, oneoffs: [{ id: "ox", name: "PUNTUAL-DE-X", amount: 99 }],
      assets: [{ id: "ax", name: "ACTIVO-DE-X", value: 7777 }], catOverrides: { "tienda x": "CAT-DE-X" } });
    delete deX.expenses;
    window.__e2eCloudRows.app_state = [{ user_id: X, data: deX, updated_at: new Date(at).toISOString() }];
    window.__e2eCloudRows.expenses = [{ id: "550e8400-e29b-41d4-a716-446655440001", user_id: X, fecha: hoy, comercio: "GASTO-DE-X", importe: 10, cat: "otros", source: "manual", _e2ePullVisible: true }];
    if (window.__e2ePersistCloud) window.__e2ePersistCloud();
  }, { X });
}
function medir(page) {
  return page.evaluate(({ X }) => {
    const fx = (window.__e2eCloudRows.app_state || []).find((r) => r.user_id === X), dx = (fx && fx.data) || {}, tx = JSON.stringify(dx);
    const falta = ["DeXTitular", "PUNTUAL-DE-X", "ACTIVO-DE-X", "CAT-DE-X"].filter((m) => !tx.includes(m));
    if (dx.budget !== 1717) falta.push("budget=" + dx.budget); if (dx.monthStartNet !== 2828) falta.push("monthStartNet=" + dx.monthStartNet);
    let local = {}, exp = null; try { local = JSON.parse(localStorage.getItem("micartera_v3") || "{}"); exp = JSON.parse(localStorage.getItem("micartera_v3_exp") || "null"); } catch (e) {}
    const gastos = Array.isArray(exp) ? exp : exp && Array.isArray(exp.expenses) ? exp.expenses : local.expenses || [];
    // El número suelto, no dentro de otro: «4321» salía también en una hora guardada (1798043214000), según el segundo en que arrancaba (24/12/2026).
    return { xLeFalta: falta, xDeInvitada: ["MiaInvitada", "GASTO-INVITADA", "4321", "987654"].filter((m) => new RegExp("(?<!\\d)" + m + "(?!\\d)").test(tx)),
      gastosEnX: (window.__e2eCloudRows.expenses || []).filter((r) => r.user_id === X).map((r) => r.comercio + ":" + r.importe),
      xCiclo: (dx.settings || {}).budgetCycle, localCiclo: (local.settings || {}).budgetCycle, localSinBase: !!local._sinBase,
      localCuentas: (local.accounts || []).map((a) => a.name), localGastos: gastos.map((e) => e.merchant + ":" + e.amount) };
  }, { X });
}
async function abrir(page) {
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30000 });
  const news = page.getByRole("button", { name: /Entendido|Got it/i });
  if (await news.count()) await news.first().click().catch(() => {});
  await page.waitForFunction(() => (window.__e2eRpcCalls || []).some((c) => c.name === "datos_mi_dueno"), null, { timeout: 20000 });
  await page.waitForTimeout(800);
}
async function apuntarSiete(page) {
  await page.locator(".botnav-fab").click();
  const sheet = page.locator(".v4-sheet"); await expect(sheet).toBeVisible();
  await page.waitForTimeout(600);
  await sheet.locator(".v4-keys").getByRole("button", { name: "7", exact: true }).click();
  await sheet.locator(".v4-cta").click();
  await page.waitForTimeout(900);
}
function filaDeXIntacta(fin) {
  expect(fin.xLeFalta, "la fila de X conserva TODO lo suyo").toEqual([]);
  expect(fin.xDeInvitada, "nada de su cartera propia en la fila de X").toEqual([]);
  expect(fin.gastosEnX.filter((g) => /INVITADA/.test(g)), "ningun gasto propio suyo en la tabla de X").toEqual([]);
  expect(fin.localCuentas, "el movil acaba viendo la cartera de X").toContain("DeXTitular");
  expect(fin.localSinBase, "adoptada la fila de X, la base ya salio de ella").toBe(false);
}

test("B1 apunta un gasto antes de que llegue la fila de X: la fila sigue entera y el gasto se conserva", async ({ page }) => {
  await sembrar(page, 12000); await abrir(page);
  await apuntarSiete(page);
  const durante = await medir(page);
  expect(durante.localCuentas.includes("DeXTitular"), "se apunto ANTES de llegar la fila de X").toBe(false);
  expect.soft(durante.localSinBase, "la base apartada lleva la marca").toBe(true);
  await page.waitForTimeout(45000);
  const fin = await medir(page); console.log("B1 => " + JSON.stringify(fin));
  filaDeXIntacta(fin);
  expect(fin.gastosEnX.some((g) => /:7$/.test(g)), "el gasto apuntado esta en la tabla de X").toBe(true);
  expect(fin.localGastos.some((g) => /:7$/.test(g)), "y en el movil").toBe(true);
});

test("B2 cambia un ajuste (ciclo de cobro) antes de que llegue la fila de X: va encima de la fila de X", async ({ page }) => {
  await sembrar(page, 15000); await abrir(page);
  const antes = (await medir(page)).localCiclo;
  await page.locator(".v4-avatar").click();
  await page.getByRole("button", { name: /Ir a Ajustes/i }).click();
  const ajustes = page.locator(".settings-push.open");
  await ajustes.getByRole("button", { name: /Dinero/ }).first().click();
  await ajustes.getByRole("button", { name: /Ciclo de cobro/ }).click();
  await expect.poll(async () => (await medir(page)).localCiclo).toBe(!antes);
  const durante = await medir(page);
  expect(durante.localCuentas.includes("DeXTitular"), "se cambio ANTES de llegar la fila de X").toBe(false);
  await page.waitForTimeout(45000);
  const fin = await medir(page); console.log("B2 => " + JSON.stringify(fin));
  filaDeXIntacta(fin);
  expect(fin.localCiclo, "el ajuste que cambio se conserva en el movil").toBe(!antes);
  expect(fin.xCiclo, "y sube a la fila de X").toBe(!antes);
});

test("B3 apunta un gasto y recarga antes de que llegue la fila de X: la marca sobrevive y la fila sigue entera", async ({ page }) => {
  await sembrar(page, 12000); await abrir(page);
  await apuntarSiete(page);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(1500);
  expect.soft((await medir(page)).localSinBase, "tras recargar sigue sin base de X").toBe(true);
  await page.waitForTimeout(45000);
  const fin = await medir(page); console.log("B3 => " + JSON.stringify(fin));
  filaDeXIntacta(fin);
  expect(fin.localGastos.some((g) => /:7$/.test(g)), "el gasto apuntado sigue en el movil").toBe(true);
});
