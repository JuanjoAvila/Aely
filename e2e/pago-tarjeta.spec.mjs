import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosCifra, gastosRoot, gastosGrisFila, gastosPeriodo } from "./fixtures.mjs";

/* EL PAGO DE LA TARJETA DE CRÉDITO, EN LA PANTALLA (22/12/2026): el banco apunta cada compra el día que se hace y, al
   mes siguiente, el cargo con la suma de todas, que en Gastos contaba otra vez. Importes y nombres inventados. */
const now = new Date("2026-12-20T12:00:00Z");
const fila = (id, day, amount, texto, category) => ({ id, ent: "sabadell", date: `2026-${day}T12:00:00.000Z`, amount, merchant: texto,
  obName: texto, category: category || "otros", source: "ob", status: "BOOK", extId: id });
const compra = (id, day, amount) => fila(id, day, amount, "COMPRA TARJ. 0000XXXXXXXX0000 TIENDA " + id, "compras");
const COMPRAS = [compra("t1", "11-05", 120), compra("t2", "11-14", 60.5), compra("t3", "11-25", 49.5), compra("t4", "12-03", 40)];
const CAFE = fila("cafe", "12-05", 3.2, "Panaderia Ejemplo", "super");
// Las compras de noviembre suman 230: con ese importe el pago es seguro; con 245 solo lo parece.
const pago = (importe, category) => fila("liq", "12-05", importe, "LIQUIDACION CONTRATO TARJETA", category);
const limpio = (s) => String(s || "").replace(/\s+/g, " ").trim();
const gris = (page) => gastosRoot(page).locator('.gx-gris[data-gris="tarjeta"]');
const suelta = (page) => gastosRoot(page).locator("button.v4-mov").filter({ hasText: "LIQUIDACION CONTRATO TARJETA" });
const dia5 = (page) => gastosRoot(page).locator('.gx-dia[data-gx-ym="2026-12"]').filter({ hasText: "Panaderia Ejemplo" }).getByTestId("gastos-dia-total");
const ficha = (page) => page.locator(".v4-exp-sheet");
const total = (page, cifra) => expect.poll(async () => limpio(await gastosCifra(page).textContent())).toBe(cifra);
const respuestas = (page) => page.evaluate(() => (loadState().reciboNo || []).map((k) => k.split("|")[0]).filter((k) => /^tarjeta/.test(k)));

async function aGastos(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
}
async function abreGastos(page, importe, { settings, otras, category } = {}) {
  await page.clock.install({ time: now });
  await seedLoggedInDashboard(page, { __seedOnce: true, budget: 0, fixed: [], debts: [], goals: [], oneoffs: [], flows: [], bankTx: [],
    accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "ambos", spendFrom: true }],
    settings: Object.assign({ autoPrices: false, theme: "green", lang: "es", expenseBanks: ["sabadell"] }, settings),
    expenses: COMPRAS.concat(pago(importe, category), CAFE, otras || []) });
  await page.goto("/");
  await aGastos(page);
}
const cierra = async (page) => { await page.locator(".v4-sheet-back").click({ position: { x: 5, y: 5 } }); await expect(ficha(page)).toHaveCount(0); };

test("★ el pago que cuadra es una fila gris y no entra ni en el total del día ni en el del mes", async ({ page }) => {
  await abreGastos(page, 230);
  await expect(gris(page).locator(".gx-gris-t")).toHaveText("Pago de tarjeta · no cuenta");
  await expect(suelta(page)).toHaveCount(0);
  await expect(dia5(page)).toHaveText("3,20 €");
  await total(page, "43,20 €");
  // Buscando no hay filas grises: sale suelta, atenuada y diciendo por qué.
  await gastosRoot(page).locator(".searchbar-in").fill("liquidacion");
  await expect(suelta(page)).toHaveClass(/v4-mov-skip/);
  await expect(suelta(page)).toContainText("Pago de tarjeta");
});

test("★ el que solo lo parece suma y pregunta; con «Sí» baja el total y sigue así al recargar", async ({ page }) => {
  await abreGastos(page, 245);
  await expect(suelta(page)).toContainText("¿Pago de tarjeta?");
  await expect(dia5(page)).toHaveText("248,20 €");
  await total(page, "288,20 €");
  await suelta(page).click();
  const aviso = ficha(page).getByTestId("exp-tarjeta");
  await expect(aviso).toContainText("¿Es el pago de tu tarjeta?");
  await aviso.getByTestId("exp-tarjeta-si").click();
  // La misma ficha pasa a decir por qué ya no suma, con su vuelta atrás.
  await expect(aviso).toContainText("no suma, porque sus compras ya cuentan");
  await expect(aviso.getByTestId("exp-tarjeta-si")).toHaveCount(0);
  await cierra(page);
  await total(page, "43,20 €");
  await expect(dia5(page)).toHaveText("3,20 €");
  await expect(gris(page)).toHaveCount(1);
  await expect.poll(() => respuestas(page)).toEqual(["tarjetaSi"]);
  await page.reload();
  await aGastos(page);
  await total(page, "43,20 €");
  await expect(gris(page)).toHaveCount(1);
});

test("★ «No es esto» en el que no sumaba lo vuelve a sumar, también al recargar, y ya no pregunta", async ({ page }) => {
  await abreGastos(page, 230);
  await total(page, "43,20 €");
  await (await gastosGrisFila(page, "LIQUIDACION CONTRATO TARJETA")).click();
  await ficha(page).getByTestId("exp-tarjeta-no").click();
  await expect(ficha(page).getByTestId("exp-tarjeta")).toHaveCount(0);
  await cierra(page);
  await total(page, "273,20 €");
  await expect(dia5(page)).toHaveText("233,20 €");
  await expect(gris(page)).toHaveCount(0);
  await page.reload();
  await aGastos(page);
  await total(page, "273,20 €");
  await expect(suelta(page)).not.toContainText("tarjeta?");
});

test("★ «No» en la duda: sigue sumando y no vuelve a preguntar", async ({ page }) => {
  await abreGastos(page, 245);
  await suelta(page).click();
  await ficha(page).getByTestId("exp-tarjeta-no").click();
  await expect(ficha(page).getByTestId("exp-tarjeta")).toHaveCount(0);
  await cierra(page);
  await total(page, "288,20 €");
  await expect(suelta(page)).toHaveCount(1);
  await expect(suelta(page)).not.toContainText("¿Pago de tarjeta?");
  await expect.poll(() => respuestas(page)).toEqual(["tarjetaNo"]);
});

test("★ si la persona ya lo tenía como traspaso no suma, y la ficha no pregunta nada", async ({ page }) => {
  await abreGastos(page, 245, { category: "traspaso" });
  await total(page, "43,20 €");
  await (await gastosGrisFila(page, "LIQUIDACION CONTRATO TARJETA")).click();
  await expect(ficha(page)).toBeVisible();
  await expect(ficha(page).getByTestId("exp-tarjeta")).toHaveCount(0);
});

// La cuenta de la tarjeta apunta el mismo pago como abono: hasta el «Sí» parecía un cobro y abría el ciclo ese día.
test("★ en Mi ciclo, el «Sí» quita también su abono y el ciclo vuelve a empezar en la nómina, sin recargar", async ({ page }) => {
  await abreGastos(page, 245, { otras: [fila("nom", "11-28", -1500, "NOMINA SINTETICA", "ingreso"), fila("abo", "12-05", -245, "LIQUIDACION CONTRATO TARJETA", "ingreso")] });
  await gastosPeriodo(page, "cycle");
  await total(page, "248,20 €");
  await suelta(page).filter({ hasText: "¿Pago de tarjeta?" }).click();
  await ficha(page).getByTestId("exp-tarjeta-si").click();
  await cierra(page);
  await total(page, "43,20 €");
});

/* 29/12/2026: la cuenta de la tarjeta apunta el abono con otro texto y cinco días después. Salía el cargo y el abono seguía
   restando, así que las compras del mes desaparecían. Y un comercio en el texto es una compra. */
test("★ en Mi ciclo, el pago sale con su abono aunque se llame de otra forma, y el gimnasio sigue contando", async ({ page }) => {
  const en = (f, obAcc) => Object.assign({}, f, { obAcc });
  await page.clock.install({ time: now });
  await seedLoggedInDashboard(page, { __seedOnce: true, budget: 0, fixed: [], debts: [], goals: [], oneoffs: [], flows: [], bankTx: [],
    accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "ambos", spendFrom: true }],
    settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["sabadell"] },
    expenses: COMPRAS.map((f) => en(f, "uid-tarjeta")).concat([pago(230), CAFE, fila("nom", "11-28", -1500, "NOMINA SINTETICA", "ingreso"),
      fila("g0", "11-10", 30, "CARGO TARJETA GIMNASIO"), fila("g1", "12-10", 30, "CARGO TARJETA GIMNASIO")].map((f) => en(f, "uid-corriente")),
      en(fila("abo", "12-10", -230, "ABONO EN CUENTA", "ingreso"), "uid-tarjeta")) });
  await page.goto("/");
  await aGastos(page);
  await gastosPeriodo(page, "cycle");
  await total(page, "73,20 €");
  await gastosRoot(page).locator(".searchbar-in").fill("gimnasio");
  await expect(gastosRoot(page).locator("button.v4-mov").filter({ hasText: "GIMNASIO" }).first()).not.toHaveClass(/v4-mov-skip/);
  await expect(gastosRoot(page)).not.toContainText("¿Pago de tarjeta?");
});

const TEXTOS = {
  es: { fila: "¿Pago de tarjeta?", gris: "Pago de tarjeta · no cuenta", q: "¿Es el pago de tu tarjeta?", sub: "Las compras con tarjeta ya cuentan una a una.", si: "Sí, es el pago", no: "No",
    seguro: "Es el pago de tu tarjeta: no suma, porque sus compras ya cuentan. Si lleva intereses, tampoco se cuentan.", noEs: "No es esto" },
  en: { fila: "Card bill?", gris: "Card bill · doesn't count", q: "Is this your credit card bill?", sub: "Your card purchases already count one by one.", si: "Yes, it’s the bill", no: "No",
    seguro: "This is your credit card bill: it isn’t added, because its purchases already count. If it includes interest, that isn’t counted either.", noEs: "That’s not it" },
  ca: { fila: "Pagament de targeta?", gris: "Pagament de targeta · no compta", q: "És el pagament de la teva targeta?", sub: "Les compres amb targeta ja compten una a una.", si: "Sí, és el pagament", no: "No",
    seguro: "És el pagament de la teva targeta: no suma, perquè les seves compres ja compten. Si porta interessos, tampoc no es compten.", noEs: "No és això" },
};
for (const lang of ["es", "en", "ca"]) {
  test(`★ ${lang}: la pregunta, el porqué y los botones, sin claves sueltas`, async ({ page }) => {
    const x = TEXTOS[lang];
    await abreGastos(page, 245, { settings: { lang } });
    await expect(suelta(page)).toContainText(x.fila);
    await suelta(page).click();
    const aviso = ficha(page).getByTestId("exp-tarjeta");
    await expect(aviso).toHaveText(x.q + x.sub + x.si + x.no);
    await aviso.getByTestId("exp-tarjeta-si").click();
    await expect(aviso).toHaveText(x.seguro + x.noEs);
    await expect(page.locator("body")).not.toContainText(/\b[fg]_(skip_)?tarjeta\w*|gv5_no_cuenta/);
    await cierra(page);
    await expect(gris(page).locator(".gx-gris-t")).toHaveText(x.gris);
  });
}
