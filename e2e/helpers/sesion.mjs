/* Alta, entrada, salida y sesión que se cae desde fuera, con la pantalla y el SDK de verdad (nube-falsa).
 * Lo usan las pruebas de «sin sesión»: la del dinero y la de los avisos. */
import { expect } from "@playwright/test";

export const CLAVE = "una-clave-de-prueba-larga", UNO = "uno@example.invalid", DOS = "dos@example.invalid";
export const ID2 = "00000000-0000-4000-8000-0000000000e2";
export const raiz = (page) => page.locator(".page-scroll-host");
export const pestana = (page, tour) => page.locator('.botnav-tab[data-tour="' + tour + '"]').click();
export const idDe = (nube, mail) => nube.usuarios.get(mail).id;
export async function lista(page) { await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 }); }
export async function recarga(page) { await page.waitForTimeout(800); await page.reload(); await lista(page); await page.waitForTimeout(3500); }
export async function cierraAvisos(page) {
  await page.getByRole("button", { name: /^(Entendido|Got it|D'acord)$/i }).first().click({ timeout: 1500 }).catch(() => {});
  if (await page.locator(".wn-panel .bk-x").count()) await page.locator(".wn-panel .bk-x").click(); // las novedades, al entrar en un móvil nuevo
}
export async function empieza(page) {
  await page.locator(".v4-ob-skip").click();
  await page.locator(".tour-btns button").first().click({ timeout: 10_000 });
  await expect(page.locator(".tour-wrap")).toHaveCount(0);
}
export async function alta(page, mail) {
  await page.goto("/"); await lista(page);
  await page.locator(".v4-ob-link").nth(1).click();
  await page.locator('input[type="email"]').fill(mail);
  await page.locator('input[type="password"]').fill(CLAVE);
  await page.getByTestId("auth-accept").locator("input").check();
  await page.getByRole("button", { name: /^(Crear cuenta|Create account|Crea un compte)$/ }).click();
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
  await empieza(page);
}
export const sesiones = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /auth-token$/.test(k)).length);
// Con la hoja de entrar ya delante, venga de donde venga.
export async function tecleaEntrada(page, mail) {
  await page.locator('input[type="email"]').fill(mail);
  await page.locator('input[type="password"]').fill(CLAVE);
  await page.locator('input[type="password"] ~ button').first().click();
  await expect.poll(() => sesiones(page)).toBe(1);
  await page.waitForTimeout(4500); // la mezcla con la nube va después de entrar
}
export async function entrar(page, mail) {
  const bienvenida = page.locator(".v4-ob-link");
  if (await bienvenida.count()) await bienvenida.nth(0).click();
  else { await cierraAvisos(page); await pestana(page, "inicio"); await raiz(page).locator(".v4-avatar").first().click(); await page.locator('[data-act="perfil-entrar"]').click(); }
  await tecleaEntrada(page, mail);
}
// La sesión caduca con la app abierta (vuelta a primer plano) o con la app cerrada (al abrirla otra vez).
export async function cierraDesdeFuera(page, nube, conLaAppCerrada) {
  nube.cerrada = true;
  await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token$/.test(x)), s = JSON.parse(localStorage.getItem(k));
    s.expires_at = Math.floor(Date.now() / 1000) - 60; localStorage.setItem(k, JSON.stringify(s)); });
  if (conLaAppCerrada) { await page.reload(); await lista(page); }
  else await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); });
  await expect.poll(() => sesiones(page), { timeout: 15_000 }).toBe(0);
  await page.waitForTimeout(1500);
}
export async function salir(page) { // Perfil → Ajustes → Tu cuenta → Cerrar sesión, como en otra-cuenta
  await cierraAvisos(page); await pestana(page, "inicio"); await raiz(page).locator(".v4-avatar").first().click();
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  const cuenta = page.locator("button.set-row:visible", { hasText: "Tu cuenta" }).last();
  if (!await cuenta.evaluate((b) => b.nextElementSibling.classList.contains("open"))) await cuenta.click();
  await page.locator("button:visible", { hasText: "Cerrar sesión" }).last().click();
  await page.locator(".tabsheet button", { hasText: "Cerrar sesión" }).click();
  await expect.poll(() => sesiones(page)).toBe(0);
  await page.waitForTimeout(1500);
}
