import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* EL TOTAL CUANDO FALTA UN SALDO, FUERA DE INICIO (22/12/2026). Una cuenta conectada cuyo banco aún no
   ha dado su saldo no vale cero: Cartera, la imagen de compartir, el hogar y el asistente dicen de qué
   banco falta y, sin ningún saldo conocido, no dan cifra. Con todo leído no hay nada nuevo en pantalla.
   Datos inventados. */
test.use({ viewport: { width: 412, height: 915 }, timezoneId: "Europe/Madrid" });

const leida = (ent, value) => ({ id: "c-" + ent, ent, name: "Cuenta " + ent, value, role: "fijos", bankUid: "uid-" + ent, balSaldo: value });
const muda = (ent) => ({ id: "c-" + ent, ent, name: "Cuenta " + ent, value: 0, role: "fijos", balanceStale: true });
const TODO = [leida("sabadell", 5000), leida("caixabank", 1250.5)];
const UNO = [muda("sabadell"), leida("caixabank", 1250.5)];
const DOS = [muda("sabadell"), muda("caixabank")];
// El ojo que tapa los importes.
const OJO = { autoPrices: false, theme: "green", ocultarImportes: true };
const cartera = (accounts, mas = {}) => ({ __seedOnce: true, accounts, obAccounts: [], investments: [], debts: [], fixed: [], flows: [], oneoffs: [],
  expenses: [], bankTx: [], assets: [{ id: "b1", name: "Coche inventado", value: 8000 }], ...mas });

async function abre(page, overrides) {
  await seedLoggedInDashboard(page, overrides);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}

/* ---------- Cartera ---------- */
const cifra = (page) => page.locator(".cartera-hero-amt");
const falta = (page) => page.getByTestId("cartera-falta");
async function abreCartera(page, accounts, mas) {
  await abre(page, cartera(accounts, mas));
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await expect(cifra(page)).toBeVisible();
}
const parte = (page, nombre) => page.locator(".v4-legend-btn", { hasText: nombre });
const fila = (page, ent) => page.locator('[data-account-id="c-' + ent + '"]');
async function saldos(page, liquidez, porBanco) {
  await expect(parte(page, "Liquidez")).toHaveText("Liquidez " + liquidez);
  for (const [ent, saldo] of Object.entries(porBanco)) {
    await expect(fila(page, ent).locator(".am")).toHaveText(saldo);
    // El lector de pantalla oye lo mismo que se ve.
    await expect(fila(page, ent)).toHaveAttribute("aria-label", new RegExp("· " + saldo.replace(".", "\\.").replace(" ", "\\s") + "$"));
  }
}

test("Cartera, un banco sin leer: la cifra lleva debajo de qué banco falta, y sin la liquidez no", async ({ page }) => {
  await abreCartera(page, UNO);
  await expect(cifra(page)).toHaveText("9.250,50 €");
  await expect(falta(page)).toHaveText("Falta el saldo de Sabadell.");
  await parte(page, "Liquidez").click();
  await expect(cifra(page)).toHaveText("8.000,00 €");
  await expect(falta(page)).toHaveCount(0);
  // La liquidez con otra parte: la suma vuelve a llevar ese hueco.
  await parte(page, "Liquidez").click();
  await parte(page, "Inversiones").click();
  await expect(cifra(page)).toHaveText("9.250,50 €");
  await expect(falta(page)).toHaveText("Falta el saldo de Sabadell.");
});

test("Cartera, los dos sin leer: «—», aunque haya bienes", async ({ page }) => {
  await abreCartera(page, DOS);
  await expect(cifra(page)).toHaveText("—");
  await expect(falta(page)).toHaveText("Falta el saldo de Sabadell y CaixaBank.");
  await parte(page, "Liquidez").click();
  await expect(cifra(page)).toHaveText("8.000,00 €");
  await expect(falta(page)).toHaveCount(0);
});

test("Cartera con todo leído: la cifra y nada más", async ({ page }) => {
  await abreCartera(page, TODO);
  await expect(cifra(page)).toHaveText("14.250,50 €");
  await expect(falta(page)).toHaveCount(0);
});

/* ---------- La imagen de compartir ---------- */
test("la imagen de compartir: la frase si cabe; si no cabe o no hay ningún saldo, «—»", async ({ page }) => {
  await page.addInitScript(() => {
    window.__textos = [];
    const pinta = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...a) {
      if (this.canvas.height === 1350) window.__textos.push(String(a[0]).replace(/\s/g, " "));
      return pinta.apply(this, a);
    };
  });
  await abre(page, cartera(TODO));
  // El informe va aparte del index y se queda leído en reposo: con él ya leído, dibuja en el mismo toque.
  await page.waitForFunction(() => typeof informeMes === "function");
  const textos = (tt) => page.evaluate((tt) => {
    window.__textos = [];
    shareMonthReport(mcLoadRaw(mcStateKey()), tt, (m) => window.__textos.push("AVISO " + m));
    // La tarjeta del patrimonio es lo último de la imagen, antes del pie.
    const rotulo = t("rp_networth").toUpperCase(), frase = window.__textos.filter((x) => /^Falta /.test(x));
    return frase.concat(window.__textos.slice(window.__textos.indexOf(rotulo) + 1, -1));
  }, tt);
  const sabadell = { ent: "sabadell", aspsp: null, n: 1 };
  expect(await textos({ netWorth: 9250.5 })).toEqual(["9.251 €"]);
  expect(await textos({ netWorth: 9250.5, sinLeer: [], ningunSaldo: false })).toEqual(["9.251 €"]);
  expect(await textos({ netWorth: 9250.5, sinLeer: [sabadell] })).toEqual(["Falta el saldo de Sabadell.", "9.251 €"]);
  expect(await textos({ netWorth: 8000, sinLeer: [sabadell], ningunSaldo: true })).toEqual(["Falta el saldo de Sabadell.", "—"]);
  const largo = { ent: null, aspsp: "Caja Inventada de Ahorros y Crédito Cooperativo de la Comarca del Norte", n: 1 };
  expect(await textos({ netWorth: 9250.5, sinLeer: [largo] })).toEqual(["—"]);
});

/* La fila y la leyenda dicen lo mismo que el total: sin leer es «—», y un cero leído sigue siendo un cero. */
test("Cartera, la fila sin leer es «—» y la leyenda suma la liquidez conocida", async ({ page }) => {
  await abreCartera(page, UNO);
  await saldos(page, "1.251 €", { sabadell: "—", caixabank: "1.250,50 €" });
});

test("Cartera, los dos sin leer: «—» en las filas y en la leyenda, también con la liquidez apagada", async ({ page }) => {
  await abreCartera(page, DOS);
  await saldos(page, "—", { sabadell: "—", caixabank: "—" });
  await expect(parte(page, "Bienes")).toHaveText("Bienes 8.000 €");
  await parte(page, "Liquidez").click();
  await expect(cifra(page)).toHaveText("8.000,00 €");
  await saldos(page, "—", { sabadell: "—", caixabank: "—" });
});

test("Cartera, un cero leído sigue siendo cero, en su fila y en la leyenda", async ({ page }) => {
  await abreCartera(page, [muda("sabadell"), leida("caixabank", 0)]);
  await saldos(page, "0 €", { sabadell: "—", caixabank: "0,00 €" });
});

test("Cartera con todo leído: filas y leyenda, las de siempre", async ({ page }) => {
  await abreCartera(page, TODO);
  await saldos(page, "6.251 €", { sabadell: "5.000,00 €", caixabank: "1.250,50 €" });
});

test("Cartera con los importes tapados: una cuenta sin leer se tapa como las demás", async ({ page }) => {
  await abreCartera(page, DOS, { settings: OJO });
  await saldos(page, "•••• €", { sabadell: "•••• €", caixabank: "•••• €" });
});

/* ---------- El hogar ---------- */
const HID = "h-e2e", YO = "e2e-user", OTRO = "u-otra";
const foto = (user_id, displayName, netWorth, mas) => ({ household_id: HID, user_id, published_at: "2026-12-20T10:00:00Z",
  payload: { displayName, netWorth, accounts: [], fixedTop: [], expensesByCat: [], ...mas } });
const casa = (...fotos) => ({
  household_members: fotos.map((f, i) => ({ household_id: HID, user_id: f.user_id, role: i ? "member" : "owner" })),
  households: [{ id: HID, name: "Casa", invite_code: "ABCDEFGHJK", created_by: YO }],
  household_snapshots: fotos,
});
async function abreHogar(page, ...fotos) {
  return abreHogarCon(page, {}, ...fotos);
}
async function abreHogarCon(page, mas, ...fotos) {
  await abre(page, cartera(TODO, { __cloudRows: casa(...fotos), ...mas }));
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-shared")));
  const h = page.locator("[data-hogar]");
  await expect(h).toBeVisible({ timeout: 10_000 });
  return { total: h.locator(".total-bar"), persona: (n) => h.locator("span:text-is(\"" + n + "\") + span.num").locator("xpath=../.."), faltas: h.locator("[data-hogar-falta]") };
}
const FALTA = "Falta algún saldo.";

test("hogar, a una persona le falta un banco: su cifra y el total lo dicen, y la otra fila no", async ({ page }) => {
  const h = await abreHogar(page, foto(YO, "Persona A", 9250.5, { sinLeer: true }), foto(OTRO, "Persona B", 1000));
  await expect(h.total).toContainText("10.250,50 €");
  await expect(h.total).toContainText(FALTA);
  await expect(h.persona("Persona A")).toContainText("9.250,50 €");
  await expect(h.persona("Persona A")).toContainText(FALTA);
  await expect(h.persona("Persona B")).toContainText("1.000,00 €");
  await expect(h.persona("Persona B")).not.toContainText(FALTA);
  await expect(h.faltas).toHaveCount(2);
});

test("hogar, a una persona le faltan los dos: «—» en su fila; el total solo si no hay ningún saldo en casa", async ({ page }) => {
  const h = await abreHogar(page, foto(YO, "Persona A", 8000, { sinLeer: true, ningunSaldo: true }), foto(OTRO, "Persona B", 1000));
  await expect(h.persona("Persona A")).toContainText("—");
  await expect(h.persona("Persona A")).not.toContainText("8.000");
  await expect(h.persona("Persona B")).toContainText("1.000,00 €");
  await expect(h.total).toContainText("9.000,00 €");
  await expect(h.total).toContainText(FALTA);
});

test("hogar sin ningún saldo conocido: tampoco hay total", async ({ page }) => {
  const h = await abreHogar(page, foto(YO, "Persona A", 8000, { sinLeer: true, ningunSaldo: true }));
  await expect(h.total.locator(".tn")).toHaveText("—");
  await expect(h.total).toContainText(FALTA);
  await expect(h.persona("Persona A")).not.toContainText("8.000");
});

test("hogar con todo leído, también con una foto de la versión de antes: ni frase ni «—»", async ({ page }) => {
  const h = await abreHogar(page, foto(YO, "Persona A", 14250.5), foto(OTRO, "Persona B", 1000));
  await expect(h.total.locator(".tn")).toHaveText("15.250,50 €");
  await expect(h.persona("Persona A")).toContainText("14.250,50 €");
  await expect(h.faltas).toHaveCount(0);
});

// Dos cuentas en la foto: la que el banco no ha dado, y otra leída con cero euros.
const CUENTAS = { accounts: [{ name: "Cuenta A", ent: "sabadell", label: "Sabadell", value: 0, sinLeer: true }, { name: "Cuenta B", ent: "caixabank", label: "CaixaBank", value: 0 }] };
test("hogar, la cuenta sin leer es «—» y la que está a cero, cero", async ({ page }) => {
  const h = await abreHogar(page, foto(YO, "Persona A", 8000, { sinLeer: true, ...CUENTAS }));
  await expect(h.persona("Persona A").locator(".liqrow")).toHaveText(["Sabadell—", "CaixaBank0 €"]);
});

test("hogar con los importes tapados: la cuenta sin leer se tapa como las demás", async ({ page }) => {
  const h = await abreHogarCon(page, { settings: OJO }, foto(YO, "Persona A", 8000, { sinLeer: true, ...CUENTAS }));
  await expect(h.persona("Persona A").locator(".liqrow")).toHaveText(["Sabadell•••• €", "CaixaBank•••• €"]);
});

/* ---------- El asistente ---------- */
// Cada pregunta con la hoja recién abierta: así no se lee la respuesta de la anterior.
async function pregunta(page, texto, respuesta) {
  const hoja = page.locator('[data-sheet="help"]');
  await page.locator(".page-live .ardilla").click();
  await page.locator("#help-question").fill(texto);
  await page.locator(".aely-help-send").click();
  await expect(hoja.locator(".aely-help-phrase")).toHaveText(respuesta);
  await page.keyboard.press("Escape");
  await expect(hoja).toHaveCount(0);
}
const NO_LO_SE = "No lo tengo claro. Elige un tema o explica qué querías hacer.";
for (const [caso, accounts, total, sabadell] of [
  ["un banco sin leer: dice cuál, y de ese banco no dice 0 €", UNO, "Falta el saldo de Sabadell.", "Falta el saldo de Sabadell."],
  ["los dos sin leer: los nombra", DOS, "Falta el saldo de Sabadell y CaixaBank.", "Falta el saldo de Sabadell."],
  ["todo leído: contesta lo de siempre", TODO, NO_LO_SE, /^En Sabadell tienes 5\.000(,00)?\s€\.$/],
]) {
  test("asistente, " + caso, async ({ page }) => {
    await abre(page, cartera(accounts));
    await pregunta(page, "¿Cuál es mi patrimonio?", total);
    await pregunta(page, "¿Cuánto tengo en total?", total);
    await pregunta(page, "¿Cuánto tengo en Sabadell?", sabadell);
  });
}

/* «¿Llego a fin de mes?» sale del saldo de la cuenta de los recibos: sin leer partía de 0 € y avisaba de que
   no llegas. Si la que falta es otra, la previsión vale. */
const LUZ = { id: "luz", name: "Luz inventada", amount: 300, freq: "mensual", day: 28, account: "sabadell", category: "luz" };
const PREVISION = /en Sabadell acabarías el mes con unos 4\.?700\s€\.$/;
for (const [caso, accounts, respuesta] of [
  ["la cuenta de los recibos sin leer: dice qué saldo falta", UNO, "Falta el saldo de Sabadell."],
  ["ninguna leída: el de los recibos", DOS, "Falta el saldo de Sabadell."],
  ["todo leído: la previsión", TODO, PREVISION],
  ["leída y sin dinero para el recibo: el aviso", [leida("sabadell", 100), leida("caixabank", 1250.5)], /^Ojo: .* Sabadell acabaría en -200\s€\.$/],
  ["sin leer otra: la previsión", [leida("sabadell", 5000), muda("caixabank")], PREVISION],
]) {
  test("asistente, fin de mes, " + caso, async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-10T12:00:00+01:00") });
    await abre(page, cartera(accounts, { fixed: [LUZ] }));
    await pregunta(page, "¿Llego a fin de mes?", respuesta);
  });
}

/* ---------- Plan y la ficha de la cuenta ---------- */
/* Sin leer, el banco partía de 0 €: Plan decía «Faltan 300 €» y la ficha «a fin de mes: −300 €», ninguno de los
   dos sabido. Y con ese banco por leer tampoco vale «Te llega» por lo que haya en los demás. */
const MOVIL = { id: "movil", name: "Móvil inventado", amount: 100, freq: "mensual", day: 20, account: "caixabank", category: "movil" };
for (const [caso, accounts, fixed, pildora, sabadell] of [
  ["el banco del recibo sin leer: no dice cuánto falta", UNO, [LUZ], "¿Te llega?—", "—"],
  ["el otro banco llega y este no se sabe: no dice que te llega", UNO, [LUZ, MOVIL], "¿Te llega?—", "—"],
  ["el otro banco no llega: lo que falta en él sí se sabe", [muda("sabadell"), leida("caixabank", 50)], [LUZ, MOVIL], "¿Te llega?Faltan 50 €", "—"],
  ["sin leer otro que no paga recibos: lo de siempre", [leida("sabadell", 5000), muda("caixabank")], [LUZ], "¿Te llega?✓ Te llega", "4.700,00 €"],
  ["todo leído: lo de siempre", TODO, [LUZ, MOVIL], "¿Te llega?✓ Te llega", "4.700,00 €"],
]) {
  test("Plan, " + caso, async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-10T12:00:00+01:00") });
    await abre(page, cartera(accounts, { fixed }));
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    const pil = page.locator(".page-live").getByTestId("plan-llega");
    await expect(pil).toHaveText(pildora);
    await pil.click();
    const hoja = page.getByTestId("llega-sheet"), suyo = hoja.locator('[data-bank="sabadell"]'), sinSaldo = sabadell === "—";
    await expect(suyo.getByTestId("llega-cifra").locator(".num")).toHaveText(sabadell);
    await expect(suyo.getByTestId("llega-sin-leer")).toHaveCount(sinSaldo ? 1 : 0);
    if (sinSaldo) await expect(suyo.getByTestId("llega-sin-leer")).toHaveText("Falta el saldo de Sabadell.");
    await expect(suyo.getByTestId("llega-tip")).toHaveCount(0);
  });
}
/* El modo sencillo abre Plan con una frase sobre el banco que peor va: sin leer, ese banco no puede ser «se queda corto». */
for (const [caso, accounts, fixed, estado, dice] of [
  ["el banco del recibo sin leer: solo lo que queda por pagar", UNO, [LUZ], "unknown", /^300\s€Te quedan 300\s€ de recibos\./],
  ["otro banco que no llega: habla de él, que sí se sabe", [muda("sabadell"), leida("caixabank", 50)], [LUZ, MOVIL], "bad", /^Este mes se queda corto400\s€Recibos que salen de CaixaBank: 100\s€\. .*-50\s€/],
  ["todo leído: lo de siempre", TODO, [LUZ], "ok", /300\s€/],
]) {
  test("Plan en modo sencillo, " + caso, async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-10T12:00:00+01:00") });
    await abre(page, cartera(accounts, { fixed, settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: true } }));
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    const portada = page.locator(".page-live [data-plan-state]");
    await expect(portada).toHaveAttribute("data-plan-state", estado);
    await expect(portada).toHaveText(dice);
  });
}
// Al elegir de qué banco sale un recibo, junto al nombre va su saldo: sin leer, ninguno.
test("Plan, elegir el banco de un recibo: el que no se ha leído va sin saldo", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-10T12:00:00+01:00") });
  await abre(page, cartera([muda("sabadell"), leida("caixabank", 1250.5)], { fixed: [LUZ] }));
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator(".page-live").getByTestId("plan-due").getByTestId("plan-todos").click();
  await page.locator('[data-bills-manage] [data-act="bill-add"]').first().click();
  const banco = (b) => page.locator('.v4-sheet[data-sheet="recibo-pasos"] [data-rp4-banco="' + b + '"]');
  await expect(banco("caixabank").locator(".pr6-cand-a")).toHaveText("1.250,50 €");
  await expect(banco("sabadell").locator(".pr6-cand-n")).toHaveText("Sabadell");
  await expect(banco("sabadell").locator(".pr6-cand-a")).toHaveCount(0);
});
for (const [caso, accounts, saldo, previsto] of [
  ["sin leer: ni saldo ni previsión", UNO, "—", null],
  ["leída: su saldo y su previsión", TODO, "5.000,00 €", /4\.700,00\s€/],
  ["leída a cero: cero", [leida("sabadell", 0), leida("caixabank", 1250.5)], "0,00 €", /-300,00\s€/],
]) {
  test("ficha de la cuenta, " + caso, async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-10T12:00:00+01:00") });
    await abreCartera(page, accounts, { fixed: [LUZ] });
    await fila(page, "sabadell").click();
    const ficha = page.locator(".v4-account-balance");
    await expect(ficha.locator(".v4-account-amount")).toHaveText(saldo);
    if (previsto) await expect(ficha).toHaveText(previsto);
    else await expect(ficha).not.toHaveText(/fin de mes|0,00/);
  });
}
