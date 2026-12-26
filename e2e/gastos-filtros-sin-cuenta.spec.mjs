import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosRoot, gastosAbreFiltros, GASTO_VIEJO } from "./fixtures.mjs";

/* El pie de Filtros decía «los gastos guardados en la nube se traen solos» también a quien usa la
   app sin cuenta, que no tiene nada en la nube (4.26.318). Con cuenta no cambia: lo vigila
   gastos-sincronizar-alcance. Datos inventados. */
async function sinSesion(page) {
  await page.addInitScript(() => {
    const d = Object.getOwnPropertyDescriptor(window, "supabase");
    let lib = null;
    Object.defineProperty(window, "supabase", { configurable: true, enumerable: true, get() { return lib; }, set(v) {
      d.set(v);
      const real = d.get();
      lib = real && { createClient: (...a) => {
        const c = real.createClient(...a);
        c.auth.getSession = async () => ({ data: { session: null } });
        c.auth.onAuthStateChange = (cb) => { setTimeout(() => cb("INITIAL_SESSION", null), 0); return { data: { subscription: { unsubscribe: () => {} } } }; };
        return c;
      } };
    } });
  });
}

for (const [lang, pie, nube] of [
  ["es", "Ves los gastos de este móvil. No consulta tus bancos.", /nube|llegan solos/i],
  ["en", "You see the expenses on this phone. Your banks aren't contacted.", /cloud|New expenses arrive/i],
  ["ca", "Veus les despeses d'aquest mòbil. No consulta els teus bancs.", /núvol|arriben soles/i],
]) test(`sin cuenta, el pie de Filtros no habla de la nube (${lang})`, async ({ page }) => {
  await seedLoggedInDashboard(page, { settings: { lang, autoPrices: false, theme: "green" }, expenses: [GASTO_VIEJO] });
  await sinSesion(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible();
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosRoot(page)).toBeVisible();
  await gastosAbreFiltros(page);
  const hoja = page.locator(".v4-gastos-filter-sheet");
  await page.waitForTimeout(500);   // da tiempo a que conteste la sesión: sin cuenta no puede cambiar
  await expect(hoja.getByText(pie, { exact: true })).toBeVisible();
  await expect(hoja).not.toContainText(nube);
});
