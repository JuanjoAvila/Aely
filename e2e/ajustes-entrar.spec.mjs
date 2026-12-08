import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* ENTRAR DESDE AJUSTES (08/12). En el iPad, con la bienvenida pasada sin cuenta, Ajustes no tenía
   forma de iniciar sesión: el login solo se abría desde la bienvenida, y Compartir cartera, Cuenta
   y el banco piden sesión. Sin sesión tiene que salir la fila «Iniciar sesión» y abrir el login
   encima de Ajustes; al entrar, Ajustes enseña ya lo de la cuenta. Con sesión, Ajustes no cambia.

   La sesión empieza vacía sobre el doble de la nube de `fixtures.mjs`: `getSession` no devuelve a
   nadie hasta que se entra con correo y contraseña, y entonces avisa con SIGNED_IN, como supabase-js. */
async function sinSesion(page) {
  await seedLoggedInDashboard(page);
  await page.addInitScript(() => {
    const d = Object.getOwnPropertyDescriptor(window, "supabase");
    let lib = null;
    Object.defineProperty(window, "supabase", {
      configurable: true, enumerable: true,
      get() { return lib; },
      set(v) {
        d.set(v);
        const real = d.get();
        if (!real || typeof real.createClient !== "function") { lib = real; return; }
        lib = { createClient: (...a) => {
          const c = real.createClient(...a), avisos = [], getS = c.auth.getSession;
          let dentro = false;
          c.auth.getSession = async () => (dentro ? getS() : { data: { session: null } });
          c.auth.onAuthStateChange = (cb) => {
            avisos.push(cb);
            setTimeout(() => cb("INITIAL_SESSION", null), 0);
            return { data: { subscription: { unsubscribe: () => {} } } };
          };
          c.auth.signInWithPassword = async () => {
            dentro = true;
            const s = (await getS()).data.session;
            setTimeout(() => avisos.forEach((cb) => cb("SIGNED_IN", s)), 0);
            return { data: { session: s, user: s.user }, error: null };
          };
          return c;
        } };
      },
    });
  });
}
async function abrirAjustes(page) {
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
}
const tx = (page, key) => page.evaluate((k) => t(k), key);
const exacto = (s) => new RegExp("^\\s*" + s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*$");
const filaDe = (page, label) => page.locator(".settings-push button.set-row").filter({ has: page.locator(".sr-lb", { hasText: exacto(label) }) });

test("sin sesión, Ajustes ofrece Iniciar sesión, abre el login encima y al entrar enseña la cuenta", async ({ page }) => {
  await sinSesion(page);
  await abrirAjustes(page);
  const entrar = filaDe(page, await tx(page, "au_signin"));
  const compartir = filaDe(page, await tx(page, "cd_title"));
  const cuenta = filaDe(page, await tx(page, "st_account"));
  await expect(entrar).toHaveCount(1);
  await expect(compartir).toHaveCount(0);
  await expect(cuenta).toHaveCount(0);
  await entrar.scrollIntoViewIfNeeded();
  await entrar.click();
  // El login de siempre, en modo entrar, por ENCIMA de Ajustes (que sigue abierto debajo).
  await expect(page.getByTestId("auth-title")).toHaveText(await tx(page, "au_signin"));
  const correo = page.locator('input[type="email"]');
  await expect(correo).toBeVisible();
  await expect(page.locator(".settings-push.open")).toHaveCount(1);
  await correo.fill("e2e@test.local");
  await page.locator('input[type="password"]').fill("secreta123");
  await page.getByRole("button", { name: exacto(await tx(page, "au_enter")) }).click();
  // Al entrar se cierra el login y se vuelve a Ajustes, ya con lo que pide sesión.
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
  await expect(page.locator(".settings-push.open")).toHaveCount(1);
  await expect(entrar).toHaveCount(0);
  await expect(compartir).toHaveCount(1);
  await expect(cuenta).toHaveCount(1);
});

test("con sesión, Ajustes no enseña Iniciar sesión y sí Compartir cartera y Cuenta", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await abrirAjustes(page);
  await expect(filaDe(page, await tx(page, "cd_title"))).toHaveCount(1);
  await expect(filaDe(page, await tx(page, "st_account"))).toHaveCount(1);
  await expect(filaDe(page, await tx(page, "au_signin"))).toHaveCount(0);
});
