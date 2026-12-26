/* La primera apertura con la ardilla, como la toca una persona. La usan todas las pruebas que empiezan de cero. */
import { expect } from "@playwright/test";

export const hola = (page) => page.locator(".tt-hola .hola");
export const titulo = (page) => page.locator(".tt-hola .h-tx h1");
export const principal = (page) => page.locator(".tt-hola .h-bot .btn.pri");
export const saltar = (page) => page.locator(".tt-hola .h-sal");
export const yaTengo = (page) => page.locator(".tt-hola .h-bot .li").first();
export async function espera(page) {
  await expect(titulo(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
}
// «Crear cuenta» sale al final de las cinco pantallas; quien va directo pasa por «Ya tengo cuenta».
export async function aCrear(page) {
  await yaTengo(page).click();
  await page.locator(".tt-hola .h-bot .li").nth(1).click();
  await expect(page.locator(".tt-hola .h-ok")).toBeVisible();
}
export async function crea(page, mail, clave) {
  await aCrear(page);
  await page.locator(".tt-hola .c-ma").fill(mail);
  await page.locator(".tt-hola .c-pa").fill(clave);
  await page.locator(".tt-hola .h-ok").click();
  await principal(page).click();
  await expect(page.locator(".tt-hola .c-pa")).toHaveCount(0);
}
export async function entra(page, mail, clave) {
  await yaTengo(page).click();
  await page.locator(".tt-hola .c-ma").fill(mail);
  await page.locator(".tt-hola .c-pa").fill(clave);
  await principal(page).click();
}
// Tras la bienvenida, la ardilla ofrece «Conoce Fuvy»: quien no lo quiere dice «Ahora no», y no queda nada encima.
export async function saltaPaseo(page) {
  await page.locator(".tt.guia .boc-b button").last().click({ timeout: 20_000 });
  await expect(page.locator(".tt")).toHaveCount(0, { timeout: 10_000 });
}
