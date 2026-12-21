import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";

// INC-2709-09: Capacitor.addListener devuelve una PROMESA con el handle; si el cleanup de un
// efecto lee `.remove` de la promesa, el listener nunca se libera y cada cambio de sesión
// (login/logout/cambio de usuario) deja otro vivo. Doble sintético de transporte: cuenta los
// listeners activos por evento y no toca red ni dinero reales.
test("cambiar de sesión no acumula listeners nativos de primer plano", async ({ page }) => {
  await page.addInitScript(() => {
    const live = { appStateChange: new Set(), backButton: new Set(), bankNotif: new Set() };
    window.__live = live;
    const reg = (ev, fn) => { live[ev] && live[ev].add(fn);
      return Promise.resolve({ remove: () => { live[ev] && live[ev].delete(fn); } }); };
    window.Capacitor = { Plugins: { App: { addListener: reg, exitApp() {} }, MiCartera: { addListener: reg } } };
  });
  await seedLoggedInDashboard(page);
  // Captura el callback de onAuthStateChange del cliente doble para cambiar de usuario varias veces.
  await page.addInitScript(() => {
    const d = Object.getOwnPropertyDescriptor(window, "supabase");
    Object.defineProperty(window, "supabase", { configurable: true, enumerable: true, set: d.set,
      get() { const lib = d.get(); if (!lib) return lib;
        return { createClient: () => { const c = lib.createClient(); const o = c.auth.onAuthStateChange;
          c.auth.onAuthStateChange = (cb) => { window.__authCb = cb; return o(cb); }; return c; } }; } });
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load") && window.__authCb);
  const count = () => page.evaluate(() => ({ a: window.__live.appStateChange.size, n: window.__live.bankNotif.size, b: window.__live.backButton.size }));
  await page.waitForTimeout(500);
  const base = await count();
  expect(base.a).toBeGreaterThan(0);
  for (let i = 0; i < 6; i++) {
    await page.evaluate((i) => window.__authCb("SIGNED_IN", { user: { id: "user-" + i, email: "u" + i + "@test.local" } }), i);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(500);
  expect(await count()).toEqual(base);
});

// El alta de bankNotif puede quedar pendiente mientras cambia uid. No resolverla al registrar
// evita que el guardián confunda un cleanup inmediato correcto con la carrera del puente.
test("el aviso nativo recoge handles tardíos y deja inertes las sesiones retiradas", async ({ page }) => {
  await page.addInitScript(() => {
    const records = [], live = new Set();
    window.__bankNative = { records, live };
    const reg = (ev, fn) => {
      if (ev !== "bankNotif") return Promise.resolve({ remove() {} });
      const r = { fn, removed: 0, resolve: null };
      records.push(r); live.add(r);
      return new Promise(resolve => { r.resolve = () => resolve({ remove() { r.removed++; live.delete(r); } }); });
    };
    window.Capacitor = { Plugins: { App: { addListener: reg, exitApp() {} }, MiCartera: { addListener: reg } } };
  });
  await seedLoggedInDashboard(page, { hasBankLink: true, settings: { bankSyncOnNotif: true } });
  await page.addInitScript(() => {
    const d = Object.getOwnPropertyDescriptor(window, "supabase");
    Object.defineProperty(window, "supabase", { configurable: true, enumerable: true, set: d.set,
      get() { const lib = d.get(); if (!lib) return lib;
        return { createClient: () => { const c = lib.createClient(), o = c.auth.onAuthStateChange;
          c.auth.onAuthStateChange = cb => { window.__authCb = cb; return o(cb); }; return c; } }; } });
    // Contar la decisión de programar sin ejecutar ni simular operaciones bancarias.
    const writes = [], original = Storage.prototype.setItem;
    window.__bankQuotaWrites = writes;
    Storage.prototype.setItem = function(k, v) { if (k === "_bankNotifSyncAt") writes.push(v); return original.call(this, k, v); };
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load") && window.__authCb && window.__bankNative.records.length > 0);
  const initial = await page.evaluate(() => window.__bankNative.records.length);
  expect(initial).toBeGreaterThan(0);
  for (let i = 0; i < 6; i++) {
    await page.evaluate(i => window.__authCb("SIGNED_IN", { user: { id: "late-" + i, email: "late-" + i + "@test.local" } }), i);
    await page.waitForFunction(n => window.__bankNative.records.length === n, initial + i + 1);
  }
  await page.evaluate(() => window.__bankNative.records.forEach(r => r.resolve()));
  await page.waitForFunction(() => window.__bankNative.live.size === 1);
  expect(await page.evaluate(() => window.__bankNative.records.slice(0, -1).every(r => r.removed === 1))).toBe(true);
  /* Se cuenta lo que hace el propio aviso, en el mismo turno: con el banco de vuelta, la lectura sola al
     entrar (`bankAutoToca`, con su tope) también programa la suya y no es de ningún listener retirado. */
  const avisan = (desde, hasta) => page.evaluate(([desde, hasta]) => {
    const w = window.__bankQuotaWrites.length, p = window.__bankScheduled;
    window.__bankNative.records.slice(desde, hasta).forEach(r => r.fn());
    return { writes: window.__bankQuotaWrites.length - w, scheduled: window.__bankScheduled - p };
  }, [desde, hasta]);
  await page.evaluate(() => {
    window.__bankScheduled = 0;
    window.mcScheduleIdle = function() { window.__bankScheduled++; };
    localStorage.removeItem("_bankNotifSyncAt"); localStorage.removeItem("_bankNotifSyncDay"); localStorage.removeItem("_bankNotifSyncUsed");
  });
  /* El banco sembrado es de e2e-user. Hasta la 4.26.301 la cuenta que entraba detrás lo heredaba, y aquí
     se pedía que el aviso de late-5 lo leyera; desde la 302 cada cuenta lleva solo lo suyo. El 0 se mide
     con su cartera ya puesta y quieta: antes de eso también daría 0, pero por llegar pronto. */
  const asentada = async (dueno) => {
    await page.evaluate(() => { window.__cartera = null; });
    await page.waitForFunction((dueno) => {
      const raw = localStorage.getItem("micartera_v3"), v = window.__cartera, ahora = performance.now();
      if (!raw || JSON.parse(raw)._historyOwner !== dueno) { window.__cartera = null; return false; }
      if (!v || v.raw !== raw) { window.__cartera = { raw, desde: ahora }; return false; }
      return ahora - v.desde >= 600;
    }, dueno, { polling: 50 });
    return page.evaluate(() => { const s = JSON.parse(localStorage.getItem("micartera_v3")); return { banco: !!s.hasBankLink, aviso: !!(s.settings || {}).bankSyncOnNotif }; });
  };
  expect(await asentada("late-5")).toEqual({ banco: false, aviso: false });
  expect(await avisan(-1)).toEqual({ writes: 0, scheduled: 0 });
  // Vuelve la dueña y recupera lo suyo: con sus gates en positivo, un callback retirado que siguiera
  // activo sí leería el banco, y así su 0 distingue inerte de oculto tras el opt-in apagado.
  // Sin su fila en la nube: si no, la bajada tapaba que lo apartado en el móvil no hubiera vuelto.
  await page.evaluate(() => { window.__e2eCloudRows.app_state = []; });
  await page.evaluate(() => window.__authCb("SIGNED_IN", { user: { id: "e2e-user", email: "e2e@test.local" } }));
  await page.waitForFunction(n => window.__bankNative.records.length === n, initial + 7);
  await page.evaluate(() => window.__bankNative.records.at(-1).resolve());
  await page.waitForFunction(() => window.__bankNative.live.size === 1);
  expect(await page.evaluate(() => { const r = window.__bankNative.records; return { retiradas: r.slice(0, -1).every(x => x.removed === 1), viva: r.at(-1).removed }; })).toEqual({ retiradas: true, viva: 0 });
  expect(await asentada("e2e-user")).toEqual({ banco: true, aviso: true });
  expect(await avisan(0, -1)).toEqual({ writes: 0, scheduled: 0 });
  expect(await avisan(-1)).toEqual({ writes: 1, scheduled: 1 });
});
