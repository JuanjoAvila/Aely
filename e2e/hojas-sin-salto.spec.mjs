import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, estadoHeredado, dismissNews, installFixtureClock, gastosSeccion, gastosAbreFiltros, gastosAbreGasto } from "./fixtures.mjs";

/* NADA SALTA AL DESPLEGARSE (barrido del 26/12/2026). Abrir la fecha de un gasto, pasar a Ingreso o cambiar de mes en el calendario
   cambiaba el alto de la hoja de un fotograma a otro: hasta 218 px de golpe. Aquí se apunta dónde queda pintado lo que el ojo sigue
   y se exige que vaya de un sitio a otro pasando por el medio y sin volver atrás. Se cuentan posiciones, no fotogramas: una máquina
   cargada pinta menos, pero pinta alguna; en la 389 no había ninguna. */
test.use({ viewport: { width: 412, height: 915 } });

const mov = (id, ymd, amount, merchant, category, extra = {}) => ({ id, date: ymd + "T12:00:00Z", amount, merchant, category, ent: "sabadell", source: "ob", ...extra });
const recibo = (id, name, amount, day, extra = {}) => ({ id, name, amount, freq: "mes", day, account: "sabadell", ...extra });
const cuotas = (id, merchant, dias, amount) => dias.map((d, i) => mov(id + i, d, amount, merchant, "suscripciones"));

async function abre(page, pestana) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  const h = estadoHeredado("2026-09-26");
  await seedLoggedInDashboard(page, {
    ...h, lastBackup: "2026-09-26", budget: 1400,
    settings: { autoPrices: false, theme: "green", lang: "es", budgetCycle: false, simpleMode: false, expenseBanks: ["sabadell", "revolut", "caixabank"], brokersOn: ["kraken", "bybit"] },
    fixed: [recibo("luz", "Luz", 54.26, 27), recibo("net", "Netflix", 13.99, 28, { category: "suscripciones" }),
      recibo("tel", "Telefono", 22, 28, { bankAmount: 85, reparto: [{ id: "pe1", n: "Ana", via: "bizum", amt: 63 }] })],
    goals: [{ id: "g1", name: "Viaje sintetico", emoji: "✈️", target: 3000, saved: 900, deadline: "2027-08", monthly: 50, createdAt: "2026-06-01T10:00:00.000Z" },
      { id: "g2", kind: "emergencia", name: "Colchon", emoji: "🛟", meses: 6, saved: 400, target: 6000 }],
    expenses: [...h.expenses, mov("roble", "2026-09-25", 23.4, "Mercado Roble", "super"), mov("clases", "2026-09-03", -120, "Clases", "ingreso", { ent: "revolut" }),
      ...cuotas("nf", "Netflix", ["2026-06-14", "2026-07-14", "2026-08-14", "2026-09-14"], 13.99), ...cuotas("dz", "Dazn", ["2026-06-29", "2026-07-29", "2026-08-29"], 30)],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  if (pestana) { await page.locator(`.botnav-tab[data-tour="${pestana}"]`).click(); await page.waitForTimeout(400); }
}

/** Apunta dónde queda pintado `que` (un localizador, o un selector si aún no existe) mientras dura `accion` y hasta que se para.
 *  `desde`: solo cuenta a partir de que exista ese selector. `mira`: otra medida que no sea el borde de arriba. `respecto`: a qué
 *  distancia queda de ese selector, para lo que está dentro de una hoja que ya ha llegado a su alto máximo. */
async function sigue(page, que, accion, { desde = null, mira = "top", respecto = null } = {}) {
  await page.evaluate(([que, desde, mira, respecto]) => {
    const y = window.__y = [], sonda = document.body.appendChild(document.createElement("div"));
    sonda.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    // Se lee en un ResizeObserver creado el último, que corre detrás de los de la app: es lo que se va a pintar. En un
    // `requestAnimationFrame` a secas se vería el alto nuevo antes de que la app arranque su animación.
    const ro = new ResizeObserver(() => {
      const e = typeof que === "string" ? [...document.querySelectorAll(que)].pop() : que;
      const cero = respecto ? document.querySelector(respecto).getBoundingClientRect().top : 0;
      if (e) y.push({ v: mira === "top" ? e.getBoundingClientRect().top - cero : e[mira], ya: !desde || !!document.querySelector(desde) });
    });
    ro.observe(sonda);
    let n = 0;
    const paso = () => { if (sonda.isConnected) { sonda.style.width = (++n % 2 ? 2 : 1) + "px"; requestAnimationFrame(paso); } };
    paso();
    window.__para = () => { ro.disconnect(); sonda.remove(); return y; };
  }, [typeof que === "string" ? que : await que.elementHandle(), desde, mira, respecto]);
  await page.waitForTimeout(60);
  await accion();
  await page.waitForTimeout(450);
  await page.waitForFunction(() => { const y = window.__y, u = y.at(-1); return y.length > 20 && y.slice(-12).every((p) => p.ya && Math.abs(p.v - u.v) < 0.1); });
  const todo = await page.evaluate(() => window.__para());
  const v = todo.slice(Math.max(0, todo.findIndex((p) => p.ya) - 1)).map((p) => p.v), a = v[0], b = v.at(-1);
  const medio = v.filter((x) => (x - a) * (x - b) < 0 && Math.abs(x - a) > 1 && Math.abs(x - b) > 1).map((x) => Math.round(x));
  return { va: Math.round(b - a), medio: new Set(medio).size, vuelve: Math.round(v.slice(1).reduce((s, x, i) => s + Math.abs(x - v[i]), 0) - Math.abs(b - a)), max: Math.max(...v) };
}
/** Ha ido de un sitio a otro pasando por el medio y sin volver atrás. */
function suave(r, que) {
  expect.soft(Math.abs(r.va), que + ": se mueve").toBeGreaterThan(10);
  expect.soft(r.medio, que + ": posiciones por el medio").toBeGreaterThan(0);
  expect.soft(r.vuelve, que + ": no vuelve atrás").toBeLessThanOrEqual(2);
}
const quieto = (r, que) => expect.soft(Math.abs(r.va) + r.vuelve, que + ": no se mueve").toBeLessThanOrEqual(2);
const lista = async (page, hoja) => { await expect(hoja).toBeVisible(); await page.waitForTimeout(700); };

async function apuntar(page) {
  await abre(page);
  await page.locator(".botnav-fab").click();
  const hoja = page.locator(".v4-sheet.v4-exp-sheet");
  await lista(page, hoja);
  return hoja;
}

test("Apuntar: abrir y cerrar la fecha y la moneda", async ({ page }) => {
  const hoja = await apuntar(page), fecha = page.getByTestId("ap-date"), moneda = hoja.locator(".v4-ficha-currency");
  suave(await sigue(page, hoja, () => fecha.click()), "abrir la fecha");
  suave(await sigue(page, hoja, () => fecha.click()), "cerrar la fecha");
  suave(await sigue(page, hoja, () => moneda.click()), "abrir la moneda");
  suave(await sigue(page, hoja, () => moneda.click()), "cerrar la moneda");
});

test("la ficha de un gasto: la fecha y la nota", async ({ page }) => {
  await abre(page, "gastos");
  await gastosAbreGasto(page, "Mercado Roble");
  const hoja = page.locator(".v4-sheet.v4-exp-sheet"), fecha = page.getByTestId("exp-date");
  await lista(page, hoja);
  suave(await sigue(page, hoja, () => fecha.click()), "abrir la fecha");
  suave(await sigue(page, hoja, () => fecha.click()), "cerrar la fecha");
  // El campo toma el foco con la caja aún cerrada: si la caja se puede desplazar, el navegador la desplaza y el campo entra torcido.
  const nota = await sigue(page, ".v4-sheet .v4-ficha-fold-in", () => page.getByTestId("exp-note").click(), { mira: "scrollTop" });
  await expect(hoja.locator(".v4-exp-note-in")).toBeFocused();
  expect.soft(nota.max, "la caja de la nota no se desplaza por dentro").toBe(0);
});

test("Apuntar: pasar a Ingreso y volver, y un mes con más semanas", async ({ page }) => {
  const hoja = await apuntar(page);
  suave(await sigue(page, hoja, () => hoja.getByRole("button", { name: "Ingreso", exact: true }).click()), "pasar a Ingreso");
  suave(await sigue(page, hoja, () => hoja.getByRole("button", { name: "Gasto", exact: true }).click()), "volver a Gasto");
  await page.getByTestId("ap-date").click();
  await page.waitForTimeout(700);
  // Septiembre ocupa cinco semanas y agosto, seis.
  suave(await sigue(page, hoja.locator(".mc-cal > .v4-chip"), () => hoja.locator(".mc-cal-nav button").first().click(), { respecto: ".mc-cal" }), "ir a agosto");
});

test("Filtros: cambiar de periodo", async ({ page }) => {
  await abre(page, "gastos");
  await gastosAbreFiltros(page);
  const hoja = page.locator(".v4-gastos-filter-sheet"), debajo = hoja.locator(".gx-fil-lab", { hasText: "Qué contar" });
  await lista(page, hoja);
  for (const [id, que] of [["cycle", "Mi ciclo"], ["custom", "Rango"], ["all", "Todo"]]) suave(await sigue(page, debajo, () => hoja.locator(`[data-periodo="${id}"]`).click(), { respecto: ".v4-gastos-filter-sheet .gx-periodo" }), que);
});

test("Categorías: al elegir un mes cerrado, la fila de meses no se mueve", async ({ page }) => {
  await abre(page, "gastos");
  await gastosSeccion(page, "cats");
  const root = page.locator(".page-scroll-host .gx-root"), meses = root.getByTestId("gastos-meses");
  await expect(root.getByTestId("gastos-desglose")).toHaveText("Han entrado 120,00 €");
  await page.waitForTimeout(500);
  quieto(await sigue(page, meses, () => meses.locator('[data-ym="2026-08"]').click()), "elegir agosto");
  await expect(root.getByTestId("gastos-desglose")).toHaveText("");
});

test("Te deben: marcar el último pago", async ({ page }) => {
  await abre(page, "plan");
  await page.locator('.page-live [data-testid="plan-deben"]').click();
  const hoja = page.getByTestId("deben-sheet");
  await lista(page, hoja);
  const r = await sigue(page, hoja, () => hoja.locator('[data-act="deben-pagado"]').click());
  await expect(hoja.getByTestId("deben-todos")).toBeVisible();
  expect.soft(r.vuelve, "no baja para volver a subir").toBeLessThanOrEqual(2);
});

test("Metas: el icono de una nueva y las cuentas del colchón", async ({ page }) => {
  await abre(page, "plan");
  await page.locator('.v4-seg-btn[data-seg="metas"]:visible').click();
  await page.locator('[data-act="mb-open"]:visible').first().click();
  const colchon = page.locator(".v4-sheet.rpt-sheet");
  await lista(page, colchon);
  suave(await sigue(page, colchon, () => colchon.locator(".mb-chk", { hasText: "Cuenta corriente" }).click()), "marcar una cuenta");
  await page.goBack();
  await expect(colchon).toHaveCount(0);
  await page.locator('[data-act="goal-new"]:visible').first().click();
  const nueva = page.locator(".v4-sheet.rp4");
  await lista(page, nueva);
  suave(await sigue(page, nueva.locator(".pr6-more"), () => nueva.locator(".rpa-emo").click()), "elegir icono");
});

test("Cartera: esconder la liquidez y renombrar una cuenta", async ({ page }) => {
  await abre(page, "cartera");
  const pag = page.locator(".page-scroll-host");
  suave(await sigue(page, pag.locator(".v4-sec-h", { hasText: "Tus cuentas" }), () => pag.locator(".v4-legend-btn", { hasText: "Liquidez" }).click()), "esconder la liquidez");
  await pag.locator(".v4-card-list button.v4-mov").filter({ hasText: "Cuenta corriente" }).first().click();
  const ficha = page.locator(".v4-sheet");
  await lista(page, ficha);
  suave(await sigue(page, ficha.locator(".v4-account-balance"), () => ficha.locator(".v4-account-rename").click()), "renombrar");
});

test("Inversiones: abrir un bróker", async ({ page }) => {
  await abre(page, "cartera");
  await page.getByRole("button", { name: "Ver todas tus inversiones" }).click();
  const inv = page.locator(".v4-investments-push");
  await lista(page, inv);
  suave(await sigue(page, inv.locator('[data-act="inv-add"]'), () => inv.locator('[data-inv-broker="trade_republic"] button.v4-mov').first().click()), "abrir un bróker");
});

test("Conectar un bróker: «Cómo conseguirlos»", async ({ page }) => {
  await abre(page, "cartera");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  await page.locator('[data-broker-api="kraken"] [data-act="bx-open"]').click();
  const hoja = page.locator(".bx-sheet");
  await lista(page, hoja);
  suave(await sigue(page, hoja, () => hoja.locator('[data-act="bx-steps"]').click()), "abrir los pasos");
});

test("Suscripciones: «Más» y dónde va incluida", async ({ page }) => {
  await abre(page, "gastos");
  await gastosSeccion(page, "subs");
  await page.locator(".cs-nueva:visible").click();
  const nueva = page.locator('[data-sheet="sub-nueva"]');
  await lista(page, nueva);
  await nueva.locator(".cs-pill").first().click();
  await page.waitForTimeout(500);
  expect.soft((await sigue(page, nueva.locator(".cs-me").last(), () => nueva.locator(".cs-pill.otra").click())).vuelve, "«Más»: no vuelve atrás").toBeLessThanOrEqual(2);
  await page.goBack();
  await expect(nueva).toHaveCount(0);
  await page.locator(".cs-fila:visible", { hasText: "Dazn" }).first().click();
  const ficha = page.locator('[data-sheet="sub-ficha"]');
  await lista(page, ficha);
  quieto(await sigue(page, ficha.locator(".cs-hist"), () => ficha.locator(".cs-mas").click()), "los últimos cobros, al abrir dónde va");
  await expect(ficha.locator("[data-sitios]").first()).toBeVisible();
});

test("el chat: lo ya dicho se desliza al llegar la respuesta", async ({ page }) => {
  await abre(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-help", { detail: {} })));
  const chat = page.locator(".aely-help-sheet");
  await lista(page, chat);
  suave(await sigue(page, ".ch-yo", () => chat.locator(".ch-chip[data-pregunta]").first().click(), { desde: ".ch-resp" }), "tu pregunta");
});
