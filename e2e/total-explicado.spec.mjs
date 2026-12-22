import { test, expect } from "@playwright/test";
import crypto from "node:crypto";
import { seedLoggedInDashboard, dismissNews, ponValorBien } from "./fixtures.mjs";

/* EL TOTAL DE INICIO SE EXPLICA (22/12/2026): con una deuda apuntada y un banco que aún no ha dado su saldo, el
   total salía en negativo y nada decía por qué. Se comprueba qué saldo falta, de qué sale un total negativo y que
   a quien lo tiene todo leído no le cambie nada. Todas las cifras son inventadas. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });
const HOY = Date.parse("2026-09-26T12:00:00Z");
const NADA = { accounts: [], obAccounts: [], investments: [], assets: [], debts: [], expenses: [], budget: 0, history: [] };
const cuenta = (value, ent = "bbva") => ({ accounts: [{ id: "c1", ent, name: "Cuenta sintética", value }] });
const conHistorico = (value) => ({ ...cuenta(value), accountBalanceHistory: { "acc:c1": Array.from({ length: 90 }, (_, i) =>
  ({ day: new Date(HOY - (89 - i) * 864e5).toISOString().slice(0, 10), value: value - (89 - i) * 1.11 })) } });
const deuda = (value) => ({ debts: [{ id: "d1", ent: "familia", name: "Préstamo sintético", value, original: value, monthly: 0 }] });
const FONDO = { investments: [{ id: "i1", ent: "trade_republic", name: "Fondo sintético", value: 500.404 }] };
const COCHE = { assets: [{ id: "b1", name: "Coche sintético", kind: "coche", value: 5000 }] };
// Bancos conectados que todavía no han dado el saldo de una cuenta.
const sinSaldo = (...bancos) => ({ obSinSaldo: bancos.map(([ent, aspsp]) => ({ ent, aspsp, key: "k-" + ent })) });
const SABADELL = ["sabadell", "Banco Sabadell"], CAIXABANK = ["caixabank", "CaixaBank"], ING = ["ing", "ING"];

const hero = (page) => page.locator(".page-live").getByTestId("inicio-net-current");
const total = (page) => hero(page).locator(".v4-hero-amt");
const falta = (page) => hero(page).getByTestId("inicio-net-falta");
const suma = (page) => hero(page).getByTestId("inicio-net-suma");
const bien = (page) => hero(page).getByTestId("inicio-net-bien");
const compara = (page) => hero(page).getByTestId("inicio-net-delta");
const pestana = (page, id) => page.locator(`.botnav-tab[data-tour="${id}"]`);

async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function abre(page, estado, settings = {}, antes) {
  await page.clock.install({ time: HOY });
  if (antes) await page.addInitScript(antes);
  await seedLoggedInDashboard(page, { __seedOnce: true, ...NADA, ...estado, settings: { autoPrices: false, theme: "green", lang: "es", ...settings } });
  await page.goto("/");
  await lista(page);
}
// Las cifras que se ven en la suma, en céntimos y con su signo, tienen que dar la del total.
async function cuadra(page) {
  const centimos = (s) => Number(s.replace(/\D/g, "")), dicho = await total(page).innerText();
  const partes = [...(await suma(page).innerText()).matchAll(/([+−]?)[^\d+−]*([\d.]+,\d\d)/g)];
  expect(partes.reduce((a, [, signo, x]) => a + (signo === "−" ? -1 : 1) * centimos(x), 0), `${await suma(page).innerText()} = ${dicho}`)
    .toBe((dicho.startsWith("-") ? -1 : 1) * centimos(dicho));
}
async function anadeBien(page) {
  await bien(page).getByRole("button", { name: "Añade tu piso o tu coche" }).tap();
  const hoja = page.getByRole("dialog", { name: "Añadir bien", exact: true });
  await expect(hoja).toBeVisible();
  await expect(pestana(page, "cartera")).toHaveClass(/active/);
  await hoja.getByPlaceholder("Nombre del bien").fill("Coche sintético");
  await ponValorBien(hoja, "5000");
  await hoja.getByRole("button", { name: "Guardar", exact: true }).tap();
  await expect(hoja).toHaveCount(0);
  await pestana(page, "inicio").tap();
  await expect(pestana(page, "inicio")).toHaveClass(/active/);
}

test("falta el saldo de un banco: se dice cuál, no se compara con el mes pasado y lleva a Cartera", async ({ page }) => {
  await abre(page, { ...conHistorico(1234.56), ...sinSaldo(CAIXABANK) });
  await expect(total(page)).toHaveText("1.234,56 €");
  await expect(total(page)).toHaveAttribute("aria-label", "1.234,56 €. Falta el saldo de CaixaBank. Ocultar importes");
  await expect(falta(page)).toHaveText("Falta el saldo de CaixaBank.");
  await expect(hero(page).locator(".hint, .v42-net-delta"), "una sola línea bajo el total").toHaveCount(1);
  await falta(page).getByRole("button").tap();
  await expect(pestana(page, "cartera")).toHaveClass(/active/);
});

test("falta un saldo: con la franja de aviso arriba, la frase es solo texto", async ({ page }) => {
  await abre(page, { ...cuenta(1234.56), ...sinSaldo(CAIXABANK), bankIssues: [{ aspsp: "CaixaBank", ent: "caixabank", msg: "Aviso sintético" }] });
  await expect(falta(page)).toHaveText("Falta el saldo de CaixaBank.");
  await expect(falta(page).getByRole("button")).toHaveCount(0);
});

test("falta un saldo: aunque la gráfica traiga puntos, no se compara con el mes pasado", async ({ page }) => {
  await abre(page, { ...conHistorico(1234.56), ...deuda(24400), ...sinSaldo(CAIXABANK) });
  // Hoy la serie viene vacía si falta un saldo: aquí no se le cuenta, y añadir un bien la vuelve a calcular.
  await page.evaluate(() => { const serie = window.netWorthSeries; window.netWorthSeries = (s, o) => serie({ ...s, obSinSaldo: [] }, o); });
  await anadeBien(page);
  await expect(hero(page).locator(".v42-net-chart")).toHaveCount(1);
  await expect(falta(page)).toHaveText("Falta el saldo de CaixaBank.");
  await expect(compara(page)).toHaveCount(0);
});

for (const [bancos, frase] of [
  [[SABADELL, CAIXABANK], "Falta el saldo de Sabadell y CaixaBank."],
  [[SABADELL, ING], "Falta el saldo de Sabadell e ING."],
  [[SABADELL, CAIXABANK, ING], "Falta el saldo de 3 bancos."],
]) test(`falta el saldo de ${bancos.length} bancos: ${frase}`, async ({ page }) => {
  await abre(page, { ...cuenta(1234.56), ...sinSaldo(...bancos) });
  await expect(falta(page)).toHaveText(frase);
  await expect(total(page)).toHaveText("1.234,56 €");
});

// Sin nada más apuntado tampoco pide «añade tu primera cuenta»: el banco ya está conectado.
for (const [caso, mas] of [["con una deuda apuntada", deuda(3000)], ["sin nada más apuntado", {}]]) test(`sin ningún saldo conocido el total es «—» · ${caso}`, async ({ page }) => {
  await abre(page, { ...mas, ...sinSaldo(SABADELL) });
  await expect(total(page)).toHaveText("—");
  await expect(total(page)).toHaveAttribute("aria-label", "Falta el saldo de Sabadell. Ocultar importes");
  await expect(falta(page)).toHaveText("Falta el saldo de Sabadell.");
  await expect(hero(page).locator(".hint"), "ni suma ni «El total actual no está disponible»").toHaveCount(1);
});

// A la cuenta ya usada le falta el saldo en `accounts`: ahí la serie vuelve antes de mirar las monedas y lo dice la tarjeta.
for (const [caso, mas] of [["recién conectada", sinSaldo(CAIXABANK)], ["ya usada", { accounts: [...cuenta(1234.56).accounts, { id: "c2", ent: "caixabank", name: "Otra sintética", value: 0, balanceStale: true }] }]])
  test(`falta el saldo de una cuenta ${caso} y otra está en una moneda sin cambio: el total es «—»`, async ({ page }) => {
    await abre(page, { ...cuenta(1234.56), obAccounts: [{ key: "k-x", ent: "revolut", name: "Cuenta sintética", value: 700, cur: "XYZ" }], ...mas });
    await expect(total(page)).toHaveText("—");
    await expect(falta(page)).toHaveText("Falta el saldo de CaixaBank.");
  });

test("total negativo sin ningún bien: dice de qué sale y cuadra al céntimo", async ({ page }) => {
  await abre(page, { ...cuenta(1234.56), ...FONDO, ...deuda(24400) });
  await expect(total(page)).toHaveText("-22.665,04 €");
  await expect(suma(page)).toHaveText("Cuentas 1.234,56 € + inversiones 500,40 € − deudas 24.400,00 €");
  await cuadra(page);
  await expect(bien(page).getByRole("button")).toHaveText(["Añade tu piso o tu coche", "No tengo"]);
  // Lo apuntado se guarda en céntimos justos; con otra moneda las partes traen décimas. Redondeadas suman -22.665,04 y el
  // total es -22.665,03: el céntimo que falta va a la que más perdió.
  const raro = await page.evaluate(() => netWorthSum({ liquid: 1234.564, invested: 500.403, assetsTotal: 0, debtTotal: 24400, netWorth: -22665.033 }));
  expect([raro.total, raro.txt.replace(/\u00a0/g, " ")]).toEqual([-2266503, "Cuentas 1.234,57 € + inversiones 500,40 € − deudas 24.400,00 €"]);
});

test("con un bien apuntado, la suma lo lleva y el enlace no sale", async ({ page }) => {
  await abre(page, { ...cuenta(1234.56), ...FONDO, ...COCHE, ...deuda(24400) });
  await expect(total(page)).toHaveText("-17.665,04 €");
  await expect(suma(page)).toHaveText("Cuentas 1.234,56 € + inversiones 500,40 € + bienes 5.000,00 € − deudas 24.400,00 €");
  await cuadra(page);
  await expect(bien(page)).toHaveCount(0);
});

for (const montada of [true, false]) test(`el enlace abre la hoja de añadir un bien, con Cartera ${montada ? "ya montada" : "sin montar"}`, async ({ page }) => {
  // Va después del reloj de la prueba, que también cambia `requestIdleCallback`.
  await abre(page, { ...cuenta(1234.56), ...deuda(24400) }, {}, montada ? null : () => { window.__mcSplashGone = true; window.requestIdleCallback = () => 0; });
  await expect(page.locator(".cartera-hero-amt")).toHaveCount(montada ? 1 : 0);
  await anadeBien(page);
  await expect(total(page)).toHaveText("-18.165,44 €");
  await expect(suma(page)).toHaveText("Cuentas 1.234,56 € + bienes 5.000,00 € − deudas 24.400,00 €");
  await expect(bien(page)).toHaveCount(0);
  await pestana(page, "cartera").tap();
  await expect(page.getByRole("dialog"), "la hoja se abre una sola vez").toHaveCount(0);
});

test("usado el enlace, la hoja no vuelve a abrirse sola cuando Cartera se monta otro día", async ({ page }) => {
  await abre(page, { ...cuenta(1234.56), ...deuda(24400) });
  await anadeBien(page);
  // Salir de la cuenta y volver a entrar monta Cartera otra vez sin recargar la página: la marca del enlace ya está gastada.
  await page.evaluate(() => {
    const otra = document.body.appendChild(document.createElement("div"));
    otra.id = "otra-cartera";
    ReactDOM.createRoot(otra).render(React.createElement(Wealth, { state: mcLoadRaw(mcStateKey()), set() {}, totals: {}, parte: "bienes", titulo: "Bienes" }));
  });
  await expect(page.locator("#otra-cartera")).toContainText("Coche sintético");
  await expect(page.getByRole("dialog", { name: "Añadir bien", exact: true })).toHaveCount(0);
});

test("total positivo con una deuda y ningún bien: la tarjeta no cambia", async ({ page }) => {
  await abre(page, { ...cuenta(40000), ...deuda(24400) });
  await expect(total(page)).toHaveText("15.600,00 €");
  await expect(suma(page)).toHaveCount(0);
  await expect(bien(page)).toHaveCount(0);
});

test("«No tengo» se recuerda tras recargar y la suma se queda", async ({ page }) => {
  await abre(page, { ...cuenta(1234.56), ...deuda(24400) });
  await expect(suma(page)).toHaveCount(1);
  await bien(page).getByRole("button", { name: "No tengo" }).tap();
  const queda = async () => {
    await expect(total(page)).toHaveText("-23.165,44 €");
    await expect(bien(page)).toHaveCount(0);
    await expect(suma(page)).toHaveCount(1);
  };
  await queda();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")).settings.sinBienes)).toBe(true);
  await page.reload();
  await lista(page);
  await queda();
});

test("con los importes tapados no sale ninguna cifra y al tocar nada salta", async ({ page }) => {
  await abre(page, { ...cuenta(15200.5), ...FONDO, ...deuda(24400), ...sinSaldo(CAIXABANK) });
  const filas = () => hero(page).evaluate((el) => [...el.children].map((n) => { const r = n.getBoundingClientRect(); return [r.top, r.height].map(Math.round); }));
  await expect(total(page)).toHaveText("-8.699,10 €");
  const antes = await filas();
  await total(page).tap();
  await expect(total(page)).toHaveAttribute("aria-label", "Falta el saldo de CaixaBank. Enseñar importes");
  // Con lo que está escondido incluido, y con lo que lee un lector de pantalla.
  expect(await hero(page).evaluate((el) => el.textContent + [...el.querySelectorAll("[aria-label]")].map((n) => n.getAttribute("aria-label")).join())).not.toMatch(/\d/);
  await expect(suma(page)).toBeHidden();
  await expect(hero(page).getByText("Toca para verlos")).toHaveCount(1);
  await expect(bien(page).getByRole("button", { name: "Añade tu piso o tu coche" })).toBeVisible();
  expect(await filas()).toEqual(antes);
});

for (const lang of ["es", "en", "ca"]) test(`a 320 px y con la letra al 130 % no se corta nada · ${lang}`, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abre(page, { ...cuenta(1234.56), ...FONDO, ...deuda(24400), ...sinSaldo(SABADELL, ING) }, { lang });
  await expect(suma(page)).toBeVisible();
  await expect(bien(page).getByRole("button")).toHaveCount(2);
  const mal = await hero(page).evaluate((el, z) => {
    // Primero se leen todos los tamaños y luego se escriben: sobre la marcha, los hijos crecerían dos veces.
    const nodos = [el, ...el.querySelectorAll("*")], tam = nodos.map((n) => parseFloat(getComputedStyle(n).fontSize));
    nodos.forEach((n, i) => { n.style.fontSize = tam[i] * z + "px"; });
    const mal = [], textos = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const cajas = (n, a, b) => { const r = document.createRange(); r.setStart(n, a); r.setEnd(n, b); return [...r.getClientRects()]; };
    while (w.nextNode()) textos.push(w.currentNode);
    textos.forEach((n, i) => cajas(n, 0, n.length).forEach((c) => {
      if (c.left < 0 || c.right > innerWidth) mal.push("fuera: " + n.data);
      textos.slice(i + 1).forEach((o) => cajas(o, 0, o.length).forEach((d) => {
        if (Math.min(c.right, d.right) - Math.max(c.left, d.left) > 1 && Math.min(c.bottom, d.bottom) - Math.max(c.top, d.top) > 1 && n.parentElement.closest(".v42-net>*") !== o.parentElement.closest(".v42-net>*")) mal.push("encima: " + n.data + " / " + o.data);
      }));
      // Cada palabra de la suma va en el mismo renglón que su cifra.
      for (const m of n.data.matchAll(/\p{L}+\s[\d.,]+\s€/gu)) if (new Set(cajas(n, m.index, m.index + m[0].length).map((r) => Math.round(r.top))).size > 1) mal.push("partida: " + m[0]);
    }));
    el.querySelectorAll('[data-testid="inicio-net-falta"] button,[data-testid="inicio-net-bien"] button').forEach((b) => { if (b.getBoundingClientRect().height < 44) mal.push("pequeño: " + b.textContent); });
    return mal;
  }, 1.3);
  expect(mal).toEqual([]);
});

/* Con todo leído y sin deber más de lo que hay, la tarjeta es la de la 4.26.311 (b345289b2), etiqueta a etiqueta. Lo
   único distinto es que desde la 312 el total se toca para tapar los importes, así que era un `div` y ahora es un botón
   con nombre. De la gráfica se guarda una huella de cada trazo. */
const LO_DE_ANTES = {
  "sin histórico": [cuenta(1234.56, "sabadell"), "1.234,56 €", [
    '<div class="v4-hero v42-net" data-tour="hero" data-testid="inicio-net-current" style="--v42-play: running;">',
    '<div class="v4-net-current-head"><div class="v4-micro">Patrimonio neto</div></div>',
    '<div class="v4-hero-amt num" data-tour="hero-amt">1.234<span>,56 €</span></div>',
    '<div class="hint">Tu histórico empieza hoy</div></div>',
  ]],
  "con gráfica, inversiones, un bien y deudas": [{ ...conHistorico(1234.56), investments: [{ ...FONDO.investments[0], value: 500.4 }], ...COCHE, ...deuda(2400) }, "4.334,96 €", [
    '<div class="v4-hero v42-net" data-tour="hero" data-testid="inicio-net-current" style="--v42-play: running;">',
    '<div class="v4-net-current-head"><div class="v4-micro">Patrimonio neto</div><button type="button" class="v42-net-info" aria-label="Cómo se calcula" aria-haspopup="dialog">i</button></div>',
    '<div class="v4-hero-amt num" data-tour="hero-amt">4.334<span>,96 €</span></div>',
    '<div class="v42-net-delta" data-testid="inicio-net-delta" data-verdict="up" style="color: var(--mint);">34 € más que el mes pasado</div>',
    '<div class="v42-net-chart" data-noswipe="1"><svg viewBox="0 0 320 80" preserveAspectRatio="none" role="img" aria-label="Evolución del patrimonio" style="color: var(--mint);"><defs><linearGradient id=":id:" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="currentColor" stop-opacity="0.2"></stop><stop offset="100%" stop-color="currentColor" stop-opacity="0"></stop></linearGradient>',
    '<clipPath id=":id:c"><rect class="v42-net-reveal" x="0" y="-20" width="320" height="120"></rect></clipPath></defs>',
    '<path class="v42-net-fill" d="0895309394" fill="url(#:id:)"></path>',
    '<path class="v42-net-line" d="b5125a04be" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" clip-path="url(#:id:c)"></path>',
    '<circle class="v42-net-dot" cx="316" cy="35.749643043665074" r="4" fill="currentColor"></circle></svg></div>',
    '<div class="v42-net-ranges"><button type="button" aria-pressed="true">1M</button><button type="button" aria-pressed="false">Todo</button></div></div>',
  ]],
};
for (const [caso, [estado, cifra, html]] of Object.entries(LO_DE_ANTES)) test(`todo leído: la tarjeta es la de antes · ${caso}`, async ({ page }) => {
  await abre(page, estado);
  await expect(total(page)).toHaveText(cifra);
  const hoy = (await hero(page).evaluate((el) => el.outerHTML))
    .replace(/<button type="button" (class="v4-hero-amt num" data-tour="hero-amt") aria-label="[^"]*">(.*?)<\/button>/, "<div $1>$2</div>")
    .replace(/:r\w+:/g, ":id:")
    .replace(/ d="([^"]*)"/g, (_, d) => ` d="${crypto.createHash("sha1").update(d).digest("hex").slice(0, 10)}"`);
  expect(hoy.replace(/></g, ">\n<")).toBe(html.join("").replace(/></g, ">\n<"));
});
