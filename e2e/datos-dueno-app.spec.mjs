/* ¿DE QUIÉN SON LOS DATOS? CABLEADO EN LA APP (p2c, 03/12/2026; docs/ios/CARTERA-COMPARTIDA.md §9).
 * El núcleo ya fallaba cerrado (sin nada apuntado y con `datos_mi_dueno` caída no contesta con el
 * uid propio), pero la App no lo preguntaba y seguía bajando y subiendo la cartera de la identidad.
 * De punta a punta, con la nube simulada de fixtures.mjs:
 *  - RPC caída y nada apuntado: ni se baja ni se sube nada (la invitada recién instalada sin red
 *    no siembra una cartera suya vacía).
 *  - Quien no comparte (BD sin 0035, como producción hoy): una sola pregunta al entrar y todo
 *    como siempre — el estado sube y queda apuntado que la cartera es suya. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";

async function abrir(page, overrides, preparar) {
  await seedLoggedInDashboard(page, Object.assign({ __seedOnce: true }, overrides));
  if (preparar) await page.addInitScript(preparar);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  // Más que el debounce de subida (1,2 s) y el arranque: si algo fuera a escribirse, ya habría salido.
  await page.waitForTimeout(4000);
  return page.evaluate(() => ({
    escrituras: window.__e2eStateWrites || 0,
    filas: (window.__e2eCloudRows.app_state || []).length,
    rpc: (window.__e2eRpcCalls || []).filter((c) => c.name === "datos_mi_dueno").length,
    apuntado: localStorage.getItem("mc_datos_dueno"),
    adoptada: JSON.stringify(mcLoadRaw(mcStateKey()) || {}).includes("NubePropiaP2D"),
  }));
}

test("RPC caída y dueño sin saber: no se baja ni se sube la cartera propia", async ({ page }) => {
  const r = await abrir(page, { __cloudRpc: { datos_mi_dueno: { data: null, error: { code: "XX000", status: 500, message: "caida" } } } });
  expect(r.rpc).toBeGreaterThanOrEqual(1);
  expect(r.escrituras).toBe(0);
  expect(r.filas).toBe(0);
  expect(r.apuntado).toBeNull();
});

test("quien no comparte: una pregunta al entrar y la cartera sube como siempre", async ({ page }) => {
  const r = await abrir(page, {});
  expect(r.rpc).toBe(1);
  expect(r.escrituras).toBeGreaterThanOrEqual(1);
  expect(r.filas).toBe(1);
  expect(JSON.parse(r.apuntado)).toEqual({ "e2e-user": "e2e-user" });
});

/* p2d, medio de dinero (verif-p2c): pasar a invitada de X con la nube de X SIN fila subía la cartera
 * propia de este móvil a la fila de X (INSERT con el uid de datos). Sin fila del titular no se crea
 * nada a su nombre: esa fila solo la da de alta X. */
test("invitada de X sin fila de X: la cartera propia no se sube a la de X", async ({ page }) => {
  const X = "33333333-3333-4333-8333-333333333333";
  const r = await abrir(page, { __cloudRpc: { datos_mi_dueno: { data: X, error: null } } });
  expect(r.rpc).toBeGreaterThanOrEqual(1);
  expect(JSON.parse(r.apuntado)).toEqual({ "e2e-user": X });
  expect(r.escrituras).toBe(0);
  expect(r.filas).toBe(0);
});

/* p2d: la puerta `datosDudoso` de syncFromCloud, por COMPORTAMIENTO (antes solo la vigilaba un regex).
 * Con la pregunta en vuelo, el arranque pide la bajada otra vez y `datosPregunta` la deja pasar; sin
 * la puerta se bajaba y se ADOPTABA la cartera de la identidad, que luego se mezclaba con la de X al
 * saberse el dueño. Las escrituras ya las para el envoltorio de CLOUD_WRITES: aquí se mira la bajada. */
test("pregunta del dueño lenta y al final caída: mientras tanto no se adopta la cartera propia", async ({ page }) => {
  // La identidad tiene fila propia en la nube, más nueva que lo local: si algo la baja, se adopta.
  const filaPropia = () => {
    if (window.__e2eCloudRows.app_state) return;
    const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), at = Date.now() + 60000;
    const data = Object.assign({}, s, { _savedAt: at, accounts: (s.accounts || []).concat({ id: "nube-propia", ent: "efectivo", name: "NubePropiaP2D", value: 777 }) });
    window.__e2eCloudRows.app_state = [{ user_id: "e2e-user", data, updated_at: new Date(at).toISOString() }];
  };
  const r = await abrir(page, { __cloudRpc: { datos_mi_dueno: { delayMs: 6000, data: null, error: { code: "XX000", status: 500, message: "caida" } } } }, filaPropia);
  expect(r.rpc).toBeGreaterThanOrEqual(1);
  expect(r.escrituras).toBe(0);
  expect(r.adoptada).toBe(false);
  expect(r.apuntado).toBeNull();
});
