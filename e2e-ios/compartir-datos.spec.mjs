import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { seedLoggedInDashboard, dismissNews } from "../e2e/fixtures.mjs";

/* COMPARTIR CARTERA (P4 de docs/ios/CARTERA-COMPARTIDA.md, 05/12/2026). La hoja de Ajustes contra la
   nube simulada de `fixtures.mjs` (nunca la BD real). Las RPC de la 0035 llevan estado propio en
   sessionStorage para sobrevivir a la recarga que hace la app al unirse o salir.
   La identidad del arnés («e2e-user») no es un uuid: «no eres miembro» se contesta como un servidor sin
   la función (PGRST202), que el cliente apunta igual, como cartera propia.
   iPad: `MC_IOS_IPAD=1 … --project=webkit --project=webkit-ipad`. Las capturas de iPad van a
   `MC_CAPTURAS_DIR` (o a test-results-ios/capturas/). */
const X = "33333333-3333-4333-8333-333333333333";
const BUENO = "7F3A9C21B4E8D605";

async function nube(page, inicial) {
  await page.addInitScript(({ inicial, BUENO }) => {
    const KEY = "_cdNube";
    const st = JSON.parse(sessionStorage.getItem(KEY) || "null") || inicial;
    const guarda = () => sessionStorage.setItem(KEY, JSON.stringify(st));
    const filas = () => {
      if (window.__e2eCloudRows) window.__e2eCloudRows.data_share_members = st.dueno
        ? [{ member_id: "e2e-user", owner_id: st.dueno, joined_at: "2026-12-01T10:00:00Z" }] : st.miembros.slice();
    };
    guarda(); filas();
    const falta = (n) => ({ data: null, error: { code: "PGRST202", message: "Could not find the function public." + n } });
    const ok = (d) => ({ data: d, error: null });
    const rpcs = {
      datos_mi_dueno: () => (st.sinServidor || !st.dueno ? falta("datos_mi_dueno") : ok(st.dueno)),
      datos_crear_invitacion: () => (st.sinServidor ? falta("datos_crear_invitacion") : ok({ ok: true, invite_code: BUENO, expires_at: "2026-12-07T10:00:00Z" })),
      datos_unirse: (a) => (st.sinServidor ? falta("datos_unirse") : a.p_code === BUENO ? ((st.dueno = st.otro), ok({ ok: true, owner_id: st.otro })) : ok({ ok: false, code: "invalid_code" })),
      datos_salir: () => (st.dueno ? ((st.dueno = null), ok({ ok: true })) : ok({ ok: false, code: "not_member" })),
      datos_expulsar: (a) => ((st.miembros = st.miembros.filter((m) => m.member_id !== a.p_member)), ok({ ok: true })),
    };
    const d = Object.getOwnPropertyDescriptor(window, "supabase");
    Object.defineProperty(window, "supabase", {
      configurable: true, enumerable: true, get: d.get,
      set(lib) {
        d.set(lib);
        const w = d.get();
        if (!w || typeof w.createClient !== "function") return;
        const cc = w.createClient;
        w.createClient = function () {
          const c = cc.apply(this, arguments), base = c.rpc;
          c.rpc = async (n, a) => {
            if (!rpcs[n]) return base(n, a);
            (window.__cdLlamadas || (window.__cdLlamadas = [])).push(n);
            const r = rpcs[n](a || {});
            guarda(); filas();
            return r;
          };
          return c;
        };
      },
    });
  }, { inicial: Object.assign({ dueno: null, otro: X, miembros: [], sinServidor: false }, inicial), BUENO });
}

async function listo(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function abrir(page, inicial, prep) {
  await seedLoggedInDashboard(page, { __seedOnce: true, settings: { lang: "es", autoPrices: false, theme: "green" } });
  await nube(page, inicial);
  if (prep) await page.addInitScript(prep, { X });
  await page.goto("/");
  await listo(page);
}
async function hoja(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  const fila = page.locator(".set-row", { hasText: "Compartir cartera" });
  await fila.scrollIntoViewIfNeeded();
  await fila.click();
  const h = page.locator('[data-sheet="compartir-datos"]');
  await expect(h).toBeVisible({ timeout: 5_000 });
  await expect(h.locator("[data-cd-rol], [data-cd-falta]")).toBeVisible({ timeout: 10_000 });
  return h;
}
async function captura(page, testInfo, nombre) {
  if (!/ipad/.test(testInfo.project.name)) return;
  const dir = process.env.MC_CAPTURAS_DIR || path.join("test-results-ios", "capturas");
  fs.mkdirSync(dir, { recursive: true });
  await page.waitForTimeout(600);   // que acabe el fundido del velo y la subida de la hoja
  await page.screenshot({ path: path.join(dir, nombre + "-" + testInfo.project.name + ".png") });
}
const confirmar = (page) => page.locator(".ask-btns .btn-primary, .ask-btns .btn-danger").last().click();

test("invitar muestra el código", async ({ page }, testInfo) => {
  await abrir(page, {});
  const h = await hoja(page);
  await expect(h.locator('[data-cd-rol="solo"]')).toBeVisible();
  await h.locator('[data-act="cd-invitar"]').click();
  await expect(h.locator(`[data-cd-code="${BUENO}"]`)).toHaveText("7F3A 9C21 B4E8 D605");
  await captura(page, testInfo, "invitar");
});

test("código malo avisa sin romper nada", async ({ page }, testInfo) => {
  await abrir(page, {});
  await page.evaluate(() => { window.__sinRecargar = 1; });
  const h = await hoja(page);
  await h.locator('[data-act="cd-tengo"]').click();
  await h.locator("[data-cd-input]").fill("abc");
  await h.locator('[data-act="cd-unirme"]').click();
  await expect(h.locator("[data-cd-aviso]")).toHaveText("Al código le faltan letras.");
  await h.locator("[data-cd-input]").fill("AAAA-BBBB-CCCC-DDDD");
  await h.locator('[data-act="cd-unirme"]').click();
  await confirmar(page);
  await expect(h.locator("[data-cd-aviso]")).toHaveText("Ese código no vale. Pide uno nuevo.");
  await captura(page, testInfo, "codigo-malo");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__sinRecargar), "no recarga").toBe(1);
  expect(String(await page.evaluate(() => localStorage.getItem("mc_datos_dueno"))), "sigue con lo propio").not.toContain(X);
  await expect(h).toBeVisible();
});

test("salir vuelve a lo propio", async ({ page }, testInfo) => {
  await abrir(page, { dueno: X }, ({ X }) => {
    const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), at = Date.now() - 3600000, iso = new Date(at).toISOString();
    const deX = Object.assign({}, s, { _historyOwner: X, _savedAt: at, accounts: [{ id: "dex", ent: "sabadell", name: "DeXTitular", value: 5000 }] });
    const mia = Object.assign({}, s, { _historyOwner: "e2e-user", _savedAt: at, accounts: [{ id: "mia", ent: "efectivo", name: "MiCuentaPropia", value: 777 }] });
    window.__e2eCloudRows.app_state = [{ user_id: X, data: deX, updated_at: iso }, { user_id: "e2e-user", data: mia, updated_at: iso }];
    if (sessionStorage.getItem("_cdSalir")) return;
    sessionStorage.setItem("_cdSalir", "1");
    localStorage.setItem("micartera_v3", JSON.stringify(deX));
    localStorage.setItem("mc_datos_dueno", JSON.stringify({ "e2e-user": X }));
  });
  const h = await hoja(page);
  await expect(h.locator('[data-cd-rol="miembro"]')).toBeVisible();
  await captura(page, testInfo, "miembro");
  await h.locator('[data-act="cd-salir"]').click();
  const recarga = page.waitForEvent("load", { timeout: 15_000 });
  await confirmar(page);
  await recarga;
  await listo(page);
  await expect.poll(() => page.evaluate(() => {
    const l = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), c = JSON.stringify(l.accounts || []);
    return [l._historyOwner, c.includes("MiCuentaPropia"), c.includes("DeXTitular")].join();
  }), { timeout: 20_000 }).toBe("e2e-user,true,false");
  // Las cuentas de la fila propia (la base de sincronización `_stateSync` es cosa del núcleo, no de esta hoja).
  const propia = await page.evaluate(() => JSON.stringify((((window.__e2eCloudRows.app_state || []).find((r) => r.user_id === "e2e-user") || {}).data || {}).accounts || []));
  expect(propia, "las cuentas de X no acaban en la fila propia").not.toContain("DeXTitular");
  expect(propia).toContain("MiCuentaPropia");
  expect(await page.evaluate(() => localStorage.getItem("mc_datos_dueno"))).toBe(JSON.stringify({ "e2e-user": "e2e-user" }));
  const h2 = await hoja(page);
  await expect(h2.locator('[data-cd-rol="solo"]')).toBeVisible();
});

test("sin la 0035 en el servidor lo dice y la app sigue igual", async ({ page }, testInfo) => {
  await abrir(page, { sinServidor: true });
  const h = await hoja(page);
  await h.locator('[data-act="cd-invitar"]').click();
  await expect(h.locator("[data-cd-falta]")).toContainText("aún no está disponible");
  await captura(page, testInfo, "sin-servidor");
  await h.getByRole("button", { name: "Entendido" }).click();
  await expect(page.locator('[data-sheet="compartir-datos"]')).toHaveCount(0);
  await expect(page.locator(".set-row", { hasText: "Compartir cartera" })).toBeVisible();
});

/* Cartera de X en la nube y la propia: para unirse (arranca solo) o para salir (arranca dentro). */
const filasNube = (esMiembro) => ({ X }) => {
  const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), at = Date.now() - 3600000, iso = new Date(at).toISOString();
  const deX = Object.assign({}, s, { _historyOwner: X, _savedAt: at, accounts: [{ id: "dex", ent: "sabadell", name: "DeXTitular", value: 5000 }] });
  const mia = Object.assign({}, s, { _historyOwner: "e2e-user", _savedAt: at, accounts: [{ id: "mia", ent: "efectivo", name: "MiCuentaPropia", value: 777 }] });
  window.__e2eCloudRows.app_state = [{ user_id: X, data: deX, updated_at: iso }, { user_id: "e2e-user", data: mia, updated_at: iso }];
  if (!esMiembro || sessionStorage.getItem("_cdSalir")) return;
  sessionStorage.setItem("_cdSalir", "1");
  localStorage.setItem("micartera_v3", JSON.stringify(deX));
  localStorage.setItem("mc_datos_dueno", JSON.stringify({ "e2e-user": X }));
};

test("unirse con código bueno recarga y ve la cartera del titular", async ({ page }) => {
  await abrir(page, {}, filasNube(false));
  const h = await hoja(page);
  await h.locator('[data-act="cd-tengo"]').click();
  await h.locator("[data-cd-input]").fill(BUENO);
  await h.locator('[data-act="cd-unirme"]').click();
  const recarga = page.waitForEvent("load", { timeout: 15_000 });
  await confirmar(page);
  await recarga;
  await listo(page);
  await expect.poll(() => page.evaluate(() => {
    const l = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), c = JSON.stringify(l.accounts || []);
    return [l._historyOwner, c.includes("DeXTitular")].join();
  }), { timeout: 20_000 }).toMatch(/,true$/);
  expect(await page.evaluate(() => localStorage.getItem("mc_datos_dueno"))).toContain(X);
});

test("el titular quita a un miembro y desaparece de la lista", async ({ page }) => {
  await abrir(page, { miembros: [{ member_id: "22222222-2222-4222-8222-222222222222", owner_id: "e2e-user", joined_at: "2026-12-01T10:00:00Z" }] });
  const h = await hoja(page);
  await expect(h.locator('[data-cd-rol="titular"]')).toBeVisible();
  await expect(h.locator('[data-cd-miembro="1"]')).toHaveCount(1);
  await h.locator('[data-cd-miembro="1"] button').click();
  await confirmar(page);
  await expect(h.locator('[data-cd-miembro="1"]')).toHaveCount(0);
  // Con la RPC rota (PGRST202) la hoja pasa a «falta» y deja de pintar miembros, así que el
  // toHaveCount(0) de arriba pasaba igual (verif-p4e2e, 2026-12-05): hay que exigir que la hoja
  // siga viva y sin aviso ni pantalla de «no disponible». Al quitar al ÚLTIMO miembro el titular
  // pasa a «solo» (no queda a quién compartir), por eso se exige «solo» y no «titular».
  await expect(h.locator('[data-cd-rol="solo"]')).toBeVisible();
  await expect(h.locator("[data-cd-aviso]")).toHaveCount(0);
  await expect(h.locator("[data-cd-falta]")).toHaveCount(0);
  expect(await page.evaluate(() => window.__cdLlamadas || [])).toContain("datos_expulsar");
});

/* HALLAZGO (verif-p4): tras salir, la base de sincronización no debería guardar la cartera ajena. */
test("tras salir, _stateSync.base no conserva la cartera ajena", async ({ page }) => {
  await abrir(page, { dueno: X }, filasNube(true));
  const h = await hoja(page);
  await h.locator('[data-act="cd-salir"]').click();
  const recarga = page.waitForEvent("load", { timeout: 15_000 });
  await confirmar(page);
  await recarga;
  await listo(page);
  await expect.poll(() => page.evaluate(() => JSON.stringify((JSON.parse(localStorage.getItem("micartera_v3") || "{}")).accounts || []).includes("MiCuentaPropia")), { timeout: 20_000 }).toBe(true);
  await page.waitForTimeout(1500);
  const sync = await page.evaluate(() => JSON.stringify((JSON.parse(localStorage.getItem("micartera_v3") || "{}"))._stateSync || {}));
  expect(sync, "la base no lleva la cartera de X").not.toContain("DeXTitular");
});
