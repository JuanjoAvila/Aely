import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosCifra, gastosSeccion, gastosTocaMes } from "./fixtures.mjs";

/* GASTOS SE QUEDA EN LA SECCIÓN QUE SE DEJÓ (23/12/2026). Quien estaba en el calendario de Suscripciones y pasaba un
   momento por Plan o Inicio volvía a Movimientos: la sección se reiniciaba al SALIR. Ahora se queda, y a Movimientos
   lleva la puerta que viene a verlos. Por eso hay dos mitades: volver por la barra o deslizando no mueve nada, y cada
   puerta acaba en la lista, viniendo del calendario y de Categorías. Reloj de las fixtures: 26/9/2026. */

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

const FUERA = 2_500;   // más que el hueco libre (1,5 s) en el que Gastos suelta lo que tenía al salir
const cargo = (id, ymd, amount, merchant, category, mas) =>
  ({ id, date: ymd + "T12:00:00Z", amount, category, merchant, source: "ob", ent: "trade_republic", ...mas });
const banco = [{ aspsp_name: "Trade Republic", aspsp_country: "ES", status: "active",
  valid_until: "2026-12-01T00:00:00Z", last_sync: "2026-09-26T09:00:00Z", accounts: [{ uid: "a1" }] }];
const estado = {
  budget: 1000, hasBankLink: true, __seedOnce: true,
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true, bankIban: "ES00" }],
  __cloudRows: { bank_links: banco },
  __cloudFns: { "bank-sync": { data: { ok: true, links: [] }, error: null } },
  expenses: [
    ...[["n6", "2026-06-14"], ["n7", "2026-07-14"], ["n8", "2026-08-14"], ["n9", "2026-09-14"]].map(([id, d]) => cargo(id, d, 12.99, "Netflix", "suscripciones")),
    cargo("s8", "2026-08-20", 40, "Super Uno", "super"),
    cargo("s9", "2026-09-24", 21.5, "Super Dos", "super", { extId: "tr-ya", card: true }),
    cargo("b9", "2026-09-25", 9, "Bar Tres", "bares"),
  ],
};

async function abre(page, conAviso) {
  // Un aviso tocado llega a la app como `goto` al volver a primer plano.
  if (conAviso) await page.addInitScript(() => {
    window.__gotos = [];
    window.Capacitor = { isNativePlatform: () => false, Plugins: { MiCartera: new Proxy({
      consumeGoto: async () => ({ goto: window.__gotos.shift() }),
      addListener: async () => ({ remove() {} }),
    }, { get: (t, k) => t[k] || (() => Promise.resolve({})) }) } };
  });
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await lista(page);
}
async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
const barra = (page, id) => page.locator(`.botnav-tab[data-tour="${id}"]`).click();
const enPestana = (page, id) => expect(page.locator(".botnav-tab.active")).toHaveAttribute("data-tour", id, { timeout: 10_000 });
const panel = (page, id) => gastosRoot(page).locator(`[data-gx-secc="${id}"]`);
const mesCal = (page) => panel(page, "subs").getByTestId("sub-lista").locator("h2");
const mesCats = (page, ym) => gastosRoot(page).locator(`.gx-mes[data-ym="${ym}"]`);

/** Deja Gastos en Suscripciones o en Categorías, en agosto. */
async function dejaEn(page, secc) {
  await barra(page, "gastos");
  await expect(gastosCifra(page)).toBeVisible();
  await gastosSeccion(page, secc);
  if (secc === "subs") {
    await expect(panel(page, "subs").locator('[data-cal][data-listo="1"]')).toBeVisible();
    await panel(page, "subs").getByTestId("sub-cal").getByRole("button", { name: "Mes anterior" }).click();
    await expect(mesCal(page)).toHaveText("Agosto");
  } else {
    await gastosTocaMes(mesCats(page, "2026-08"));
    await expect(mesCats(page, "2026-08")).toHaveAttribute("aria-pressed", "true");
  }
}

/** Arrastre de lado de verdad (CDP), a la altura de la cifra: el calendario se queda los suyos. */
async function desliza(page, sentido) {
  const y = await page.evaluate(() => {
    const c = document.querySelector('.page-scroll-host [data-testid="gastos-cifra"]');
    if (!c) return 200;
    const r = c.getBoundingClientRect(); return Math.round(r.top + r.height / 2);
  });
  const cdp = await page.context().newCDPSession(page), W = 412;
  const [a, b] = sentido === "siguiente" ? [W - 40, 40] : [80, W - 40];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: a, y }] });
  for (let i = 1; i <= 16; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: a + ((b - a) * i) / 16, y }] });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}
const ORDEN = ["inicio", "gastos", "plan", "cartera"];
const VIAS = {
  "por la barra": (page, _de, a) => barra(page, a),
  "deslizando": async (page, de, a) => {
    for (let i = ORDEN.indexOf(de), fin = ORDEN.indexOf(a); i !== fin;) {
      const paso = fin > i ? 1 : -1;
      await desliza(page, paso > 0 ? "siguiente" : "anterior");
      i += paso;
      await enPestana(page, ORDEN[i]);
    }
  },
};

for (const [via, ve] of Object.entries(VIAS)) {
  test(`el calendario sigue en su mes al volver ${via} de Inicio, Plan y Cartera`, async ({ page }) => {
    await abre(page);
    await dejaEn(page, "subs");
    const cifra = await gastosCifra(page).textContent();
    expect(cifra).toBe("12,99 €");
    for (const otra of ["inicio", "plan", "cartera"]) {
      await ve(page, "gastos", otra);
      await enPestana(page, otra);
      await page.waitForTimeout(FUERA);
      await ve(page, otra, "gastos");
      await enPestana(page, "gastos");
      await expect(gastosRoot(page), `de vuelta de ${otra}`).toHaveAttribute("data-secc", "subs");
      await expect(mesCal(page)).toHaveText("Agosto");
      await expect(mesCal(page)).toBeVisible();
      await expect(gastosCifra(page)).toHaveText(cifra);
    }
  });

  test(`Categorías sigue ahí al volver ${via}, ya en el mes en curso`, async ({ page }) => {
    await abre(page);
    for (const otra of ["inicio", "plan", "cartera"]) {
      await dejaEn(page, "cats");
      await ve(page, "gastos", otra);
      await enPestana(page, otra);
      await page.waitForTimeout(FUERA);
      await ve(page, otra, "gastos");
      await enPestana(page, "gastos");
      await expect(gastosRoot(page), `de vuelta de ${otra}`).toHaveAttribute("data-secc", "cats");
      await expect(mesCats(page, "2026-09")).toHaveAttribute("aria-pressed", "true");
      await expect(panel(page, "cats").locator('.v4-gastos-cat[data-cat="super"]')).toContainText("21,50");
    }
  });
}

test("cerrar y volver a abrir la app empieza en Movimientos", async ({ page }) => {
  await abre(page);
  await dejaEn(page, "subs");
  await page.reload();
  await lista(page);
  await barra(page, "gastos");
  await expect(gastosRoot(page)).toHaveAttribute("data-secc", "movs");
  await expect(panel(page, "movs").locator("button.v4-mov").first()).toBeVisible();
});

const ajustes = async (page) => {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
};
const filaAjustes = (page, clave) => page.evaluate((k) => t(k), clave).then((txt) => page.locator("button.set-row").filter({ hasText: txt }).first());
// Una fila de un grupo plegado tiene caja y pasa por «visible», pero el dedo cae en lo de debajo: antes se abre su grupo.
async function tocaAjuste(page, grupo, clave) {
  await ajustes(page);
  const f = await filaAjustes(page, clave);
  const plegada = () => f.evaluate((el) => !!el.closest(".collapsible:not(.open)")).catch(() => true);
  if (await plegada()) { await (await filaAjustes(page, grupo)).click(); await expect.poll(plegada).toBe(false); }
  await f.click();
}
const importacion = (page, clave) => tocaAjuste(page, "st_imports", clave);
const aviso = (page, g) => page.evaluate((x) => { window.__gotos.push(x); document.dispatchEvent(new Event("visibilitychange")); }, g);
// El comercio va en un campo editable: es su valor, no texto de la hoja.
async function ficha(page, nombre) {
  const hoja = page.locator(".v4-exp-sheet:visible");
  await expect(hoja).toHaveCount(1);
  await expect(hoja.getByRole("textbox", { name: "Añade el concepto" })).toHaveValue(nombre);
}

/* TODAS las puertas que vienen a ver movimientos. Una nueva que lleve a Gastos se apunta aquí. */
const PUERTAS = {
  "Inicio, «Ver todo» del ciclo": async (page) => page.locator(".v42-cycle-head .link").click(),
  "Inicio, «Ver todo» de los últimos": async (page) => page.getByTestId("inicio-recent").locator(".v4-section-h .link").click(),
  "Inicio, tocar un movimiento": async (page) => {
    await page.locator('[data-inicio-gasto="b9"]').click();
    await ficha(page, "Bar Tres");
  },
  "el aviso de un gasto": async (page) => {
    await aviso(page, "exp|21.50|Super Dos");
    await ficha(page, "Super Dos");
  },
  "un aviso que solo lleva a Gastos": async (page) => aviso(page, "gastos"),
  "la ficha de una cuenta, «Ver todo»": async (page) => {
    await barra(page, "cartera");
    await page.locator(".v4-card-list button.v4-mov").first().click();
    await page.locator(".v4-account-latest-head button").click();
  },
  "importar una hoja": async (page) => {
    await importacion(page, "ih_title");
    const hoja = page.locator(".hoja-import");
    await hoja.locator('input[type="file"]').setInputFiles({ name: "casa.csv", mimeType: "text/csv",
      buffer: Buffer.from("Fecha;Concepto;Importe\n03/09/2026;Bar Cuatro;8,10\n") });
    await hoja.locator(".v4-cta").click();
    await expect(hoja.locator(".hoja-marc-ok b")).toHaveText("1");
    await hoja.locator(".v4-cta").click();
    await expect(hoja.locator(".hoja-fin")).toBeVisible();
    await hoja.locator(".hoja-fin .v4-cta").click();
  },
  "importar el histórico, ver lo ya apuntado": async (page) => {
    await importacion(page, "bp_hist_title");
    const h = page.locator(".hist-import");
    await expect(h).toBeVisible();
    await page.evaluate(() => {
      cloud.bankSyncHistory = () => Promise.resolve({ ok: true, links: [{ aspsp: "Trade Republic", accounts: [{ transactions: [
        { date: "2026-09-24", amount: 21.5, merchant: "Super Dos", card: true, ext_id: "tr-ya" }] }] }] });
    });
    await h.getByRole("button", { name: /Buscar movimientos/i }).click();
    await h.getByRole("button", { name: await page.evaluate(() => t("bp_hist_view_logged")) }).click();
  },
  "Apuntar desde otra pestaña": async (page) => {
    await page.locator(".botnav-fab").click();
    const hoja = page.locator(".v4-sheet");
    await expect(hoja).toBeVisible();
    await page.waitForTimeout(450);
    await hoja.locator(".v4-keys").getByRole("button", { name: "7", exact: true }).click();
    await hoja.locator(".v4-cta").click();
    await expect(hoja).toHaveCount(0, { timeout: 5_000 });
  },
  "la ayuda, «Abrir Gastos»": async (page) => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-help", { detail: {} })));
    const hoja = page.locator(".aely-help-sheet");
    // Los temas de ayuda van tras «Más ayuda» desde el chat de la ardilla.
    await hoja.locator(".ch-mas").click();
    await hoja.locator(".aely-help-topic").filter({ hasText: await page.evaluate(() => t("help_categories")) }).click();
    await hoja.getByTestId("help-cta").click();
  },
  "el tutorial": async (page) => {
    await tocaAjuste(page, "v4_set_easy", "v4_set_tour");
    await expect(page.locator(".tour-wrap")).toBeVisible();
    for (let i = 0; i < 2; i++) { await page.waitForTimeout(1_100); await page.locator(".tour-btns button.btn-primary").click(); }
  },
};

for (const [puerta, entra] of Object.entries(PUERTAS)) for (const [secc, nombre] of [["subs", "el calendario"], ["cats", "Categorías"]]) {
  test(`${puerta}: a Movimientos, viniendo de ${nombre}`, async ({ page }) => {
    await abre(page, puerta.includes("aviso"));
    await dejaEn(page, secc);
    await barra(page, "inicio");
    await enPestana(page, "inicio");
    await page.waitForTimeout(FUERA);
    // La sección sigue puesta: quien lleva a Movimientos es la puerta, no el haber salido.
    await expect(page.locator(".gx-root")).toHaveAttribute("data-secc", secc);
    await entra(page);
    await enPestana(page, "gastos");
    await expect(gastosRoot(page)).toHaveAttribute("data-secc", "movs");
    await expect(gastosRoot(page).locator('[role="tab"][data-gx-tab="movs"]')).toHaveAttribute("aria-selected", "true");
    await expect(panel(page, "movs").locator("button.v4-mov").first()).toBeVisible();
  });
}
