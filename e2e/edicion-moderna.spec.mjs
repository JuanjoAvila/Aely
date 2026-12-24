import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* EDICIÓN MODERNA (#754, puntos 1 y 5). Un único criterio de edición para la app: campos, desplegable
   propio en fichas (nada de <select>), botón quitar redondo + deslizar para quitar, y el calendario de
   la casa (nada de <input type="date">, que en Android abre el nativo y en iOS la rueda). Se prueba en
   las dos primeras pantallas que lo llevan: Aportación mensual (Cartera › Inversiones) y Viaje.
   Reloj fijo 26/09/2026; cifras inventadas. CAPTURAS=<carpeta> guarda las fotos. */
test.use({ viewport: { width: 393, height: 852 } });
const foto = async (page, nombre) => { if (process.env.CAPTURAS) { await page.waitForTimeout(600); await page.screenshot({ path: process.env.CAPTURAS + "/" + nombre + ".png" }); } };
const leer = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3") || "{}"));

async function arranca(page, seed) {
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, Object.assign({ __seedOnce: true }, seed));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  const ajustes = page.locator(".settings-push.open").filter({ has: page.getByRole("heading", { name: /Ajustes|Settings|Configuració/i }) });
  if (await ajustes.count()) await ajustes.locator(".settings-push-h .back").click();
}
// Arrastre horizontal con el dedo (pointer): de la mitad de la fila hacia `dx`.
async function desliza(page, loc, dx) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  const x = b.x + b.width / 2, y = b.y + Math.min(b.height / 2, 30);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x + (dx * i) / 12, y + i * 0.3);
  await page.mouse.up();
}

const aportaciones = [
  { id: "ap1", ent: "myinvestor", name: "MSCI World", amount: 500 },
  { id: "ap2", ent: "trade_republic", name: "FTSE All-World", amount: 50 },
];
const investments = [{ id: "i1", ent: "myinvestor", name: "Fondo sintético", shares: 3, value: 2000, cost: 1800, cur: "EUR" }];

test("Aportación mensual: sin <select>, banco con el desplegable de la app y deslizar para quitar", async ({ page }) => {
  await arranca(page, { aportaciones, investments, goals: [] });
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.getByRole("button", { name: /Ver todas tus inversiones/i }).click();
  const card = page.locator("[data-inv-screen] [data-savings-plan]");
  await card.scrollIntoViewIfNeeded();
  await card.locator("[data-savings-edit]").click();
  await expect(card.locator("[data-savings-draft]")).toHaveCount(2);
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await foto(page, "aportacion-editar");
  // Nada nativo: ni <select> ni la ✕ de texto de antes.
  await expect(card.locator("select")).toHaveCount(0);
  await expect(card.locator(".ex-del")).toHaveCount(0);
  // El banco se elige con el desplegable de la app: se abre suave debajo y marca el elegido.
  const fila1 = card.locator('[data-savings-draft="ap1"]');
  const banco = fila1.getByLabel("Banco o bróker");
  await expect(banco).toHaveAttribute("aria-expanded", "false");
  await banco.click();
  await expect(banco).toHaveAttribute("aria-expanded", "true");
  const opts = fila1.locator("[data-ae-opts]");
  await expect(opts.getByRole("option", { name: "MyInvestor" })).toHaveAttribute("aria-selected", "true");
  await foto(page, "aportacion-banco-abierto");
  await opts.getByRole("option", { name: "Trade Republic" }).click();
  await expect(banco).toContainText("Trade Republic");
  await expect(banco).toHaveAttribute("aria-expanded", "false");
  // Deslizar la segunda a la izquierda la quita (el botón redondo sigue ahí para quien no deslice).
  await expect(card.locator('[data-savings-draft="ap2"]').getByLabel("Quitar esta aportación")).toBeVisible();
  await desliza(page, card.locator('[data-savings-draft="ap2"]'), -260);
  await expect(card.locator('.aely-fila-fold:not(.open) [data-savings-draft="ap2"]')).toHaveCount(1);
  await card.locator("[data-savings-save]").click();
  await expect(card.locator("[data-savings-row]")).toHaveCount(1);
  await expect.poll(async () => ((await leer(page)).aportaciones || []).length).toBe(1);
  const s = await leer(page);
  expect(s.aportaciones.map((a) => [a.id, a.ent, a.amount])).toEqual([["ap1", "trade_republic", 500]]);
});

const P = ["Yo", "Ana", "Marta"];
const viaje = {
  id: "vj1", name: "Londres", emoji: "✈️", people: P,
  expenses: [
    { id: "x1", desc: "Vuelos", amount: 300, payer: "Yo", parts: P, date: "2026-09-14T08:00:00" },
    { id: "x2", desc: "Museo", amount: 30, payer: "Ana", parts: P, date: "2026-09-15T15:00:00" },
  ],
  viaje: { desde: "2026-09-14", hasta: "2026-09-17", yo: "Yo", pagos: [], descartados: [], cerrado: null },
};
const expenses = [
  { id: "b3", date: "2026-09-20T10:00:00", amount: -100, merchant: "Bizum de Marta", category: "ingreso", source: "manual" },
];
async function abreViaje(page) {
  await arranca(page, { shared: [viaje], expenses });
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await page.locator(".sh-card").filter({ hasText: "Londres" }).click();
  await expect(page.getByTestId("viaje")).toBeVisible();
}

test("Viaje › crear: fechas con el calendario de la app, nunca el nativo", async ({ page }) => {
  await arranca(page, { shared: [], expenses: [] });
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await page.locator('[data-act="viaje-nuevo"]').click();
  const f = page.getByTestId("viaje-crear");
  await foto(page, "viaje-crear");
  await expect(f.locator('input[type="date"]')).toHaveCount(0);
  await f.locator('[data-vj="name"]').fill("Roma");
  await f.locator('[data-vj="desde"]').click();
  const cal = f.getByTestId("mc-cal");
  await expect(cal).toBeVisible();
  await foto(page, "viaje-crear-calendario");
  await cal.getByRole("button", { name: "28", exact: true }).click();
  await expect(f.locator('[data-vj="desde"]')).toHaveAttribute("data-value", "2026-09-28");
  // «Hasta» se abre sola tras elegir «Desde», con el tramo marcado; deslizar el calendario pasa de mes.
  await expect(f.getByTestId("mc-cal")).toBeVisible();
  await expect(f.getByTestId("mc-cal-sale")).toHaveCount(0); // el de «Desde» acaba de plegarse: si no, el de «Hasta» aún se mueve bajo el dedo
  await desliza(page, f.getByTestId("mc-cal").locator(".mc-cal-grid").last(), -200);
  await expect(f.getByTestId("mc-cal").locator(".mc-cal-title")).toContainText(/octubre/i);
  // Toque RÁPIDO tras deslizar (dentro de los 350 ms con que se traga el click del propio gesto): con el click de
  // Playwright caía unas veces dentro y otras fuera, y el día se perdía solo a veces (rojo de beta 307, 20/12).
  await page.waitForTimeout(280); // lo que dura la entrada del mes (.26 s): antes, el botón aún se mueve
  { const d2 = await f.getByTestId("mc-cal").getByRole("button", { name: "2", exact: true }).boundingBox(); await page.mouse.click(d2.x + d2.width / 2, d2.y + d2.height / 2); }
  await expect(f.locator('[data-vj="hasta"]')).toHaveAttribute("data-value", "2026-10-02");
  await expect(f.getByTestId("mc-cal")).toHaveCount(0);
  await f.locator('[data-vj="con"]').fill("Ana, Leo");
  await foto(page, "viaje-crear-listo");
  await f.locator('[data-act="viaje-crear"]').click();
  await expect(page.getByTestId("viaje")).toContainText("Roma");
  await expect.poll(async () => { const g = ((await leer(page)).shared || []).find((x) => x.name === "Roma"); return g ? [g.viaje.desde, g.viaje.hasta] : null; })
    .toEqual(["2026-09-28", "2026-10-02"]);
});

test("Viaje › gestos: deslizar quita un gasto y dice sí/no a un Bizum; pagador con chips", async ({ page }) => {
  await abreViaje(page);
  const euros = (s) => Number(String(s).replace(/[^\d,-]/g, "").replace(",", "."));
  expect(euros(await page.getByTestId("viaje-total").textContent())).toBe(330);
  await foto(page, "viaje-gastos");
  await desliza(page, page.getByTestId("viaje-gastos").locator(".vj-row").filter({ hasText: "Museo" }), -260);
  await expect(page.getByTestId("viaje-gastos").locator(".vj-row")).toHaveCount(1);
  expect(euros(await page.getByTestId("viaje-total").textContent())).toBe(300);
  // Alta a mano: el pagador se elige con chips, no con <select>.
  await page.getByRole("button", { name: /Añadir gasto/ }).first().click();
  const add = page.locator(".vj-add");
  await expect(add.locator("select")).toHaveCount(0);
  await add.getByRole("button", { name: "Ana", exact: true }).click();
  await expect(add.getByRole("button", { name: "Ana", exact: true })).toHaveAttribute("aria-pressed", "true");
  await foto(page, "viaje-anadir-a-mano");
  await page.keyboard.press("Escape");
  // Cierre: el Bizum de Marta se acepta deslizando a la derecha.
  await page.locator('[data-tab="viaje-cierre"]').click();
  await expect(page.getByTestId("viaje-cobro")).toHaveCount(1);
  await foto(page, "viaje-cierre");
  await desliza(page, page.getByTestId("viaje-cobro"), 260);
  await expect(page.getByTestId("viaje-cobro")).toHaveCount(0);
  await expect.poll(async () => ((await leer(page)).shared[0].viaje.pagos || []).length).toBe(1);
  const s = await leer(page);
  expect(s.shared[0].viaje.pagos.map((p) => [p.de, p.a, p.amount])).toEqual([["Marta", "Yo", 100]]);
});

test("Convivencia: «desde» con el calendario de la app y banco con chips, sin date ni <select>", async ({ page }) => {
  await arranca(page, { shared: [], expenses: [], accounts: [
    { id: "a1", ent: "myinvestor", name: "Cuenta", balance: 1000 },
    { id: "a2", ent: "trade_republic", name: "Cuenta TR", balance: 500 },
  ] });
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await page.getByTestId("cv-activar").click();
  const f = page.getByTestId("cv-form");
  await expect(f).toBeVisible();
  await foto(page, "convivencia-form");
  await expect(f.locator('input[type="date"]')).toHaveCount(0);
  await expect(f.locator("select")).toHaveCount(0);
  await expect(f.locator('[data-cv="desde"]')).toHaveAttribute("data-value", "2026-09-01");
  await f.locator('[data-cv="desde"]').click();
  await expect(f.getByTestId("mc-cal")).toBeVisible();
  await foto(page, "convivencia-calendario");
  await f.getByTestId("mc-cal").getByRole("button", { name: "15", exact: true }).click();
  await expect(f.locator('[data-cv="desde"]')).toHaveAttribute("data-value", "2026-09-15");
  await expect(f.getByTestId("mc-cal")).toHaveCount(0);
  await f.locator('[data-ae-sel="cv-banco"]').click();
  await f.locator('[data-ae-opts="cv-banco"] [role="option"]').nth(1).click();
  await f.getByRole("button", { name: /guardar|save|desa/i }).first().click();
  await expect.poll(async () => { const c = (await leer(page)).convivencia; return c ? [c.desde, c.banco] : null; })
    .toEqual(["2026-09-15", "trade_republic"]);
});
