import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* MODO VIAJE (VIAJE-01). Render puro de estado: lo que se ve en Gastos, Saldos y Cierre tiene que
   cuadrar con lo que hay (y entre sí), y lo del banco solo entra tras su toque. Se siembra un viaje
   con dos gastos ya puestos y tres movimientos del banco en esas fechas (uno en libras, una
   devolución y un Bizum de vuelta de Marta). */
const P = ["Yo", "Ana", "Marta", "Leo"];
const viaje = {
  id: "vj1", name: "Londres", emoji: "✈️", people: P,
  expenses: [
    { id: "x1", desc: "Vuelos", amount: 412, payer: "Yo", parts: P, date: "2026-11-14T08:00:00" },
    { id: "x2", desc: "Apartamento", amount: 480, payer: "Ana", parts: P, date: "2026-11-14T15:00:00" },
  ],
  viaje: { desde: "2026-11-14", hasta: "2026-11-17", yo: "Yo", pagos: [], descartados: [], cerrado: null },
};
const expenses = [
  { id: "b1", date: "2026-11-17T12:00:00", amount: 21.46, merchant: "Tesco", category: "super", source: "manual", origAmount: 18.5, origCur: "GBP" },
  { id: "b2", date: "2026-11-17T13:00:00", amount: -4.64, merchant: "Oyster refund", category: "transporte", source: "manual" },
  { id: "b3", date: "2026-11-20T10:00:00", amount: -200, merchant: "Bizum de Marta", category: "ingreso", source: "manual" },
  { id: "b4", date: "2026-11-02T10:00:00", amount: 30, merchant: "Mercadona", category: "super", source: "manual" },
];

async function abreViaje(page) {
  await seedLoggedInDashboard(page, { shared: [viaje], expenses });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await page.locator(".sh-card").filter({ hasText: "Londres" }).click();
  await expect(page.getByTestId("viaje")).toBeVisible();
}
const euros = (s) => Number(String(s).replace(/[^\d,-]/g, "").replace(",", "."));

test("Viaje › Gastos: el banco propone solo lo de esas fechas y entra con su toque", async ({ page }) => {
  await abreViaje(page);
  const total = page.getByTestId("viaje-total");
  expect(euros(await total.textContent())).toBe(892);
  const prop = page.getByTestId("viaje-propuestos");
  await expect(prop.locator(".vj-row")).toHaveCount(2);          // Tesco y la devolución; ni el Bizum ni Mercadona
  await expect(prop).toContainText(/18,50\s?£/);                 // la libra, solo informativa: cuenta lo que cobró el banco
  // Quitar uno: el botón cuenta lo marcado.
  await prop.locator(".vj-row").filter({ hasText: "Oyster" }).click();
  await expect(page.locator('[data-act="viaje-anadir"]')).toContainText("1");
  await page.locator('[data-act="viaje-anadir"]').click();
  expect(euros(await total.textContent())).toBeCloseTo(913.46, 2);
  await expect(page.getByTestId("viaje-gastos").locator(".vj-row")).toHaveCount(3);
  // La devolución sigue propuesta: no se ha perdido por desmarcarla.
  await expect(page.getByTestId("viaje-propuestos").locator(".vj-row")).toHaveCount(1);
});

test("Viaje › Saldos y Cierre dicen lo mismo, también tras el Bizum", async ({ page }) => {
  await abreViaje(page);
  await page.locator('[data-tab="viaje-saldos"]').click();
  // 892 entre 4 = 223 cada uno; pusiste 412 → te deben 189.
  expect(euros(await page.getByTestId("viaje-tu-parte").textContent())).toBe(223);
  const filas = page.getByTestId("viaje-saldos").locator(".vj-row");
  await expect(filas).toHaveCount(4);
  await expect(page.getByTestId("viaje-saldos").locator(".vj-row").first()).toContainText("+189");

  await page.locator('[data-tab="viaje-cierre"]').click();
  expect(euros(await page.getByTestId("viaje-pendiente").textContent())).toBe(189);
  await expect(page.getByTestId("viaje-cobro")).toHaveCount(1);
  await page.locator('[data-act="viaje-cobro-si"]').click();
  await expect(page.getByTestId("viaje-cobro")).toHaveCount(0);
  // Te debían 189 y Marta mandó 200: ahora eres tú quien debe 11, y la cifra grande lo dice así.
  await expect(page.locator(".vj-hero .v4-micro")).toContainText(/pagar/i);
  expect(euros(await page.getByTestId("viaje-pendiente").textContent())).toBe(11);
  await page.locator('[data-tab="viaje-saldos"]').click();
  await expect(page.getByTestId("viaje-saldos").locator(".vj-row").first()).toContainText("-11");
});

test("Viaje › crear uno nuevo desde Compartido", async ({ page }) => {
  await seedLoggedInDashboard(page, { shared: [], expenses: [] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await page.locator('[data-act="viaje-nuevo"]').click();
  const f = page.getByTestId("viaje-crear");
  await f.locator('[data-vj="name"]').fill("Roma");
  // Fechas con el calendario de la app (#754): hoy de ida y, en la vuelta que se abre sola, el día siguiente.
  await f.locator('[data-vj="desde"]').click();
  // El calendario entra moviéndose .3 s: el toque empezaba en «Hoy» y se soltaba sobre el día 28, que
  // acababa de llegar a ese sitio, y se perdía (1 de 120 pasadas, 24/12/2026). Se toca ya quieto.
  await f.getByTestId("mc-cal").evaluate((e) => Promise.all(e.closest(".ae-fold").getAnimations().map((a) => a.finished.catch(() => {}))));
  await f.getByTestId("mc-cal").getByRole("button", { name: /^(Hoy|Today|Avui)$/ }).click();
  await expect(f.locator('[data-vj="hasta"]')).toHaveAttribute("aria-expanded", "true");
  await f.locator('[data-vj="con"]').fill("Ana, Leo");
  await f.locator('[data-act="viaje-crear"]').click();
  await expect(page.getByTestId("viaje")).toContainText("Roma");
  await expect(page.getByTestId("viaje")).toContainText("3");
  expect(euros(await page.getByTestId("viaje-total").textContent())).toBe(0);
});
