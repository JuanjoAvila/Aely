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
    { id: "d_ana", ent: "familia", name: "Ana", value: 30, original: 30, monthly: 0, asOf: ym, startDay: "2026-11-01", account: "banco_a", day: 25 },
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
  const debts = [{ id: "d_ana", ent: "familia", name: "Ana", value: 100, original: 100, monthly: 0, asOf: ym, startDay: "2026-11-01", account: "banco_a", day: 25 }];
  const ex = [{ id: "du1", date: "2026-11-20T12:00:00+01:00", amount: 30, merchant: "Bizum a Ana", category: "otros", source: "manual", ent: "Banco Demo" }];
  await seedLoggedInDashboard(page, { debts, expenses: ex });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn').filter({ hasText: /Deudas|Debts|Deutes/i }).click();
  const card = page.getByTestId("deuda-pago");
  await expect(card).toHaveCount(1);
  // Lo que va a pasar se lee ANTES del toque (encargo 367b).
  await expect(card.getByTestId("deuda-pago-pasa")).toHaveText(/^Debes 100,00\s€ → 70,00\s€$/);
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

test("Deudas › el Bizum genérico que casa con dos deudas dice cómo queda cada una, y con cuota mensual no se propone", async ({ page }) => {
  const ym = new Date().getFullYear() * 12 + new Date().getMonth();
  const deuda = (id, name, o) => Object.assign({ id, ent: "familia", name, value: 30, original: 30, monthly: 0, asOf: ym, startDay: "2026-11-01", account: "banco_a" }, o);
  const debts = [deuda("d_ana", "Ana"), deuda("d_marta", "Marta"), deuda("d_luis", "Luis", { value: 300, original: 300, monthly: 100, day: 25 })];
  const ex = [
    { id: "g1", date: "2026-11-20T12:00:00+01:00", amount: 30, merchant: "Movimiento", category: "otros", source: "manual", ent: "Banco Demo" },
    { id: "g2", date: "2026-11-21T12:00:00+01:00", amount: 100, merchant: "Bizum a Luis", category: "otros", source: "manual", ent: "Banco Demo" },
  ];
  await seedLoggedInDashboard(page, { debts, expenses: ex });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn').filter({ hasText: /Deudas|Debts|Deutes/i }).click();
  const card = page.getByTestId("deuda-pago");
  await expect(card).toHaveCount(1);
  await expect(card).not.toContainText("Luis");
  await expect(card.getByTestId("deuda-pago-pasa")).toHaveText([/^Ana: 30,00\s€ → 0,00\s€$/, /^Marta: 30,00\s€ → 0,00\s€$/]);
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

test("Conflicto sin conciliar: marca en lista y ficha de Deudas y Viaje, abre la hoja de elección con cifras exactas y resuelve", async ({ page }) => {
  const YM = new Date().getFullYear() * 12 + new Date().getMonth();
  const d1 = { id: "d1", name: "Ana", value: 70, original: 100, monthly: 0, asOf: YM, startDay: "2026-11-10", account: "banco_a" };
  const d2 = { id: "d2", name: "Marta", value: 70, original: 100, monthly: 0, asOf: YM, startDay: "2026-11-10", account: "banco_a" };
  const vConf = {
    id: "vjc", name: "Lisboa", emoji: "✈️", people: ["Yo", "Ana"],
    expenses: [{ id: "x1", desc: "Cena", amount: 60, payer: "Ana", parts: ["Yo", "Ana"], date: "2026-11-15T20:00:00" }],
    viaje: { desde: "2026-11-14", hasta: "2026-11-17", yo: "Yo", pagos: [{ id: "p1", de: "Yo", a: "Ana", amount: 30, bankId: "b2", date: "2026-11-20T10:00:00+01:00" }], descartados: [], cerrado: null },
  };
  const ex = [
    { id: "b1", date: "2026-11-20T10:00:00+01:00", amount: 30, merchant: "Bizum a Ana", category: "otros", source: "manual", ent: "Banco Demo" },
    { id: "b2", date: "2026-11-20T11:00:00+01:00", amount: 30, merchant: "Bizum cena", category: "otros", source: "manual", ent: "Banco Demo" },
  ];
  const k1 = 'pagoDec|["b1","c1","d","d1",3000]';
  const k2 = 'pagoDec|["b1","c2","d","d2",3000]';
  const k3 = 'pagoDec|["b2","c3","d","d2",3000]';
  const k4 = 'pagoDec|["b2","c4","v","vjc",3000]';
  await seedLoggedInDashboard(page, {
    debts: [d1, d2],
    shared: [vConf],
    expenses: ex,
    reciboNo: ["deudaPagoOk|b1", "deudaPagoOk|b2", k1, k2, k3, k4],
    reciboNoAt: { "deudaPagoOk|b1": 1000, "deudaPagoOk|b2": 1000, [k1]: 1000, [k2]: 1000, [k3]: 1000, [k4]: 1000 },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);

  // 1) Lista de Deudas: «Sin conciliar» visible antes de abrir la ficha
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn').filter({ hasText: /Deudas|Debts|Deutes/i }).click();
  const marca = page.getByTestId("debt-sin-conciliar").first();
  await expect(marca).toBeVisible();
  // Es un aviso: del mismo color en la lista que en la ficha (salía en verde aquí y en rojo dentro, encargo 367b).
  const color = (el) => getComputedStyle(el).color;
  const enLista = await marca.evaluate(color);

  // 2) Ficha de Ana: aviso con cargo, importe y sitios + abrir hoja de elección
  await page.locator('[data-debt-id="d1"][data-act="debt-open"]').click();
  const aviso = page.getByTestId("pago-conflicto-aviso");
  await expect(aviso).toBeVisible();
  expect(enLista).toBe(await page.getByTestId("plan-deuda-ficha").getByTestId("debt-sin-conciliar").evaluate(color));
  await expect(aviso).toContainText("Bizum a Ana");
  await expect(aviso).toContainText("30");
  await expect(aviso).toContainText("Ana");
  await expect(aviso).toContainText("Marta");
  await aviso.locator('[data-act="pago-conf-elegir"]').click();

  // 3) Hoja de elección: muestra cifra antes -> después y opción «Déjala como está»
  const hoja = page.getByTestId("pago-conflicto-hoja");
  await expect(hoja).toBeVisible();
  await expect(hoja.getByTestId("pago-conf-cifra")).toContainText("Marta");
  await expect(hoja.getByTestId("pago-conf-cifra")).toContainText("70");
  await expect(hoja.getByTestId("pago-conf-cifra")).toContainText("100");
  await expect(hoja.locator('[data-act="pago-conf-dejar"]')).toBeVisible();

  // 4) Guardar eligiendo Ana (d1) y ajustando Marta (70 -> 100)
  await hoja.locator('[data-act="pago-conf-win"][data-dest="d|d1"]').click();
  await hoja.locator('[data-act="pago-conf-guardar"]').click();
  await expect(hoja).toHaveCount(0);
  await expect.poll(async () => {
    const st = await guardado(page);
    return [st.debts.find((x) => x.id === "d1").value, st.debts.find((x) => x.id === "d2").value];
  }).toEqual([70, 100]);

  // 5) Lista de Viajes en Compartido y dentro del viaje: «Sin conciliar» visible
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await expect(page.getByTestId("viaje-sin-conciliar").first()).toBeVisible();
  await page.locator(".sh-card").filter({ hasText: "Lisboa" }).click();
  await expect(page.getByTestId("viaje")).toBeVisible();
  await expect(page.getByTestId("viaje-sin-conciliar")).toBeVisible();
  await expect(page.getByTestId("pago-conflicto-aviso")).toBeVisible();
});
