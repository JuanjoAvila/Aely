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
  await f.getByTestId("mc-cal").getByRole("button", { name: /^(Hoy|Today|Avui)$/ }).click();
  await expect(f.locator('[data-vj="hasta"]')).toHaveAttribute("aria-expanded", "true");
  await f.locator('[data-vj="con"]').fill("Ana, Leo");
  await f.locator('[data-act="viaje-crear"]').click();
  await expect(page.getByTestId("viaje")).toContainText("Roma");
  await expect(page.getByTestId("viaje")).toContainText("3");
  expect(euros(await page.getByTestId("viaje-total").textContent())).toBe(0);
});

test("Viaje › Bizum de salida con nombre y genérico sin nombre desde el banco", async ({ page }) => {
  const v2 = {
    id: "vj2", name: "Oporto", emoji: "✈️", people: ["Yo", "Ana", "Marta"],
    expenses: [
      { id: "x1", desc: "Cena", amount: 60, payer: "Ana", parts: ["Yo", "Ana"], date: "2026-11-15T20:00:00" },
    ],
    viaje: { desde: "2026-11-14", hasta: "2026-11-17", yo: "Yo", pagos: [], descartados: [], cerrado: null },
  };
  const ex2 = [
    { id: "p_dur", date: "2026-11-16T10:00:00+01:00", amount: 10, merchant: "Bizum a Ana", category: "otros", source: "manual", ent: "Banco Demo" },
    { id: "p_gen", date: "2026-11-22T12:00:00+01:00", amount: 30, merchant: "Movimiento", category: "otros", source: "manual", ent: "Banco Demo" },
  ];
  await seedLoggedInDashboard(page, { shared: [v2], expenses: ex2 });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await page.locator(".sh-card").filter({ hasText: "Oporto" }).click();
  await expect(page.getByTestId("viaje")).toBeVisible();
  // Ninguno de los dos entra en «Del banco» (gastos).
  await expect(page.getByTestId("viaje-propuestos")).toHaveCount(0);

  await page.locator('[data-tab="viaje-cierre"]').click();
  expect(euros(await page.getByTestId("viaje-pendiente").textContent())).toBe(30);
  const pagos = page.getByTestId("viaje-pago");
  await expect(pagos).toHaveCount(2);
  await expect(pagos.nth(0)).toContainText(/Le has pagado a Ana/i);
  // El título dice «Le has pagado a Ana»: los botones preguntan por ese pago, no «¿es del viaje?».
  await expect(pagos.nth(0).locator('[data-act="viaje-pago-si"]')).toHaveText("Sí, es eso");
  await expect(pagos.nth(0).locator('[data-act="viaje-pago-no"]')).toHaveText("No");
  await expect(pagos.nth(0)).not.toContainText(/del viaje/i);
  await expect(pagos.nth(1)).toContainText(/Han salido.*30.*Banco Demo.*Ana/i);
  // Confirmar el genérico de 30 € deja 0 € y quita esa propuesta.
  await pagos.nth(1).locator('[data-act="viaje-pago-si"]').click();
  expect(euros(await page.getByTestId("viaje-pendiente").textContent())).toBe(0);
  // Descartar el otro lo quita también.
  await page.getByTestId("viaje-pago").first().locator('[data-act="viaje-pago-no"]').click();
  await expect(page.getByTestId("viaje-pago")).toHaveCount(0);
});

test("Deudas › propuesta de pago genérico sin nombre deja la deuda en 0", async ({ page }) => {
  const ym = new Date().getFullYear() * 12 + new Date().getMonth();
  const debts = [
    { id: "d_ana", ent: "familia", name: "Ana", value: 30, original: 30, monthly: 30, asOf: ym, startDay: "2026-11-01", account: "banco_a", day: 25 },
  ];
  const ex = [
    { id: "dm1", date: "2026-11-20T12:00:00+01:00", amount: 30, merchant: "Movimiento", category: "otros", source: "manual", ent: "Banco Demo" },
  ];
  await seedLoggedInDashboard(page, { debts, expenses: ex });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn').filter({ hasText: /Deudas|Debts|Deutes/i }).click();
  const card = page.getByTestId("deuda-pago");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(/Han salido.*30.*Banco Demo.*Ana/i);
  await card.locator('[data-act="deuda-pago-si"]').click();
  await expect(page.getByTestId("deuda-pago")).toHaveCount(0);
  await expect(page.getByTestId("debts-debes")).toContainText("0");
});

// PR #375, arreglo 3: «Deshacer» en el aviso de abajo quita solo lo de ese cargo y deja volver a aceptarlo.
const guardado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")));

test("Deudas › confirmar un pago enseña «Deshacer», que devuelve la deuda y deja aceptar otra vez", async ({ page }) => {
  const ym = new Date().getFullYear() * 12 + new Date().getMonth();
  const debts = [{ id: "d_ana", ent: "familia", name: "Ana", value: 100, original: 100, monthly: 100, asOf: ym, startDay: "2026-11-01", account: "banco_a", day: 25 }];
  const ex = [{ id: "du1", date: "2026-11-20T12:00:00+01:00", amount: 30, merchant: "Bizum a Ana", category: "otros", source: "manual", ent: "Banco Demo" }];
  await seedLoggedInDashboard(page, { debts, expenses: ex });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn').filter({ hasText: /Deudas|Debts|Deutes/i }).click();
  const card = page.getByTestId("deuda-pago");
  await expect(card).toHaveCount(1);
  await card.locator('[data-act="deuda-pago-si"]').click();
  await expect(card).toHaveCount(0);
  await expect.poll(async () => (await guardado(page)).debts[0].value).toBe(70);
  const aviso = page.getByTestId("pago-deshacer-aviso");
  await expect(aviso).toBeVisible();
  await expect(aviso.locator('[data-act="pago-deshacer"]')).toHaveText("Deshacer");
  await aviso.locator('[data-act="pago-deshacer"]').click();
  await expect(aviso).toHaveCount(0);
  await expect.poll(async () => (await guardado(page)).debts[0].value).toBe(100);
  await expect(card).toHaveCount(1);
  await card.locator('[data-act="deuda-pago-si"]').click();
  await expect.poll(async () => (await guardado(page)).debts[0].value).toBe(70);
});

test("Viaje › confirmar un pago enseña «Deshacer», que quita solo ese pago y deja aceptar otra vez", async ({ page }) => {
  const v3 = {
    id: "vj3", name: "Oporto", emoji: "✈️", people: ["Yo", "Ana", "Marta"],
    expenses: [{ id: "x1", desc: "Cena", amount: 60, payer: "Ana", parts: ["Yo", "Ana"], date: "2026-11-15T20:00:00" }],
    viaje: { desde: "2026-11-14", hasta: "2026-11-17", yo: "Yo", pagos: [], descartados: [], cerrado: null },
  };
  const ex3 = [{ id: "vu1", date: "2026-11-20T10:00:00+01:00", amount: 30, merchant: "Bizum a Ana", category: "otros", source: "manual", ent: "Banco Demo" }];
  await seedLoggedInDashboard(page, { shared: [v3], expenses: ex3 });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await page.locator(".sh-card").filter({ hasText: "Oporto" }).click();
  await expect(page.getByTestId("viaje")).toBeVisible();
  await page.locator('[data-tab="viaje-cierre"]').click();
  const pagos = page.getByTestId("viaje-pago");
  await expect(pagos).toHaveCount(1);
  await pagos.first().locator('[data-act="viaje-pago-si"]').click();
  await expect(pagos).toHaveCount(0);
  const nPagos = async () => ((await guardado(page)).shared.find((g) => g.id === "vj3").viaje.pagos || []).length;
  await expect.poll(nPagos).toBe(1);
  const aviso = page.getByTestId("pago-deshacer-aviso");
  await expect(aviso).toBeVisible();
  await aviso.locator('[data-act="pago-deshacer"]').click();
  await expect(aviso).toHaveCount(0);
  await expect.poll(nPagos).toBe(0);
  await expect(pagos).toHaveCount(1);
  await pagos.first().locator('[data-act="viaje-pago-si"]').click();
  await expect.poll(nPagos).toBe(1);
});
