import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, installFixtureClock, dismissNews, esperaNubeQuieta } from "./fixtures.mjs";

/* LA DESPENSA DE LA ARDILLA (orden 33, 22/12/2026): con el presupuesto agotado, Inicio ofrece meter en él lo que de verdad sobra.
   Es dinero: se mira lo que pone la tarjeta y lo que queda guardado, nunca la animación por sí sola. Cifras inventadas: entran
   930 € y el límite es de 900 €, así que hay 30 € guardados sea cual sea lo gastado. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid" });

const AHORA = Date.parse("2026-11-21T11:00:00Z");
const uuid = (n) => `550e8400-e29b-41d4-a716-4466554499${String(n).padStart(2, "0")}`;
const mov = (n, dia, amount, extra) => ({ id: uuid(n), date: `2026-11-${dia}T10:00:00.000Z`, amount, ent: "sabadell", source: "manual", merchant: "Comercio inventado", ...extra });
const cartera = (gastado, extra = {}) => ({
  budget: 900, accounts: [{ id: "c1", ent: "sabadell", name: "Cuenta sintética", role: "diario", spendFrom: true, value: 2380 }],
  expenses: [mov(1, "03", -930, { category: "ingreso", merchant: "Nómina Empresa SL" }), mov(2, "05", gastado, { category: "super" })],
  ...extra, settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["sabadell"], ...(extra.settings || {}) },
});
const franja = (page) => page.locator(".page-live").getByTestId("despensa-franja");
const usar = (page) => franja(page).locator(".btn");
const tarjeta = (page) => page.locator(".page-live .v4-card.desp:not([data-despensa])");
const cifra = (page) => tarjeta(page).locator(".serif");
const aviso = (page) => page.getByTestId("despensa-deshacer");
const guardado = (page) => page.evaluate(() => (mcLoadRaw(mcStateKey()).reservaLog || []).filter(esDespensa).map((x) => Math.round(-x.amount * 100)));
const suma = async (page) => (await guardado(page)).reduce((a, x) => a + x, 0);
// Ni copia, ni figura suelta, ni huecos: la tarjeta queda como si nada se hubiera movido.
const recogido = (page) => page.evaluate(() => { const s = document.querySelector(".page-live .v42-cycle-section");
  return !s.querySelector("[data-despensa]") && !s.style.paddingBottom && !s.querySelector(".desp").style.visibility; });

async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function abre(page, estado) {
  const fallos = []; page.on("pageerror", (e) => fallos.push(String(e)));
  await installFixtureClock(page, AHORA);
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await lista(page);
  return fallos;
}

// La cifra de la franja es la que queda después: lo guardado entero, con algo de más, no era lo que se podía gastar.
for (const [nombre, gastado, sigue, dice, titulo, debajo, hecho] of [
  ["justo en el límite: quedan los 30", 900, "Te quedan", /^30\s€$/, /^Te he guardado 30\s€$/, /^Te sobran con recibos/, /^30\s€ más para gastar/],
  ["10 de más: quedan 20", 910, "Te quedan", /^20\s€$/, /^Te he guardado 20\s€$/, /^Ya descontados los 10\s€ de más$/, /^20\s€ más para gastar/],
  ["30 de más: quedan 0", 930, "Te quedan", /^0\s€$/, /^Puedo tapar 30\s€$/, /^Te quedas justo en el límite$/, /^30\s€ tapados/],
  ["un céntimo que no llega: se dice el céntimo", 930.01, "de más", /^0,01\s€$/, /^Puedo tapar 30\s€$/, /^Seguirás 0,01\s€ por encima$/, /^30\s€ tapados/],
  ["50 de más: pone los 30 y siguen 20 de más", 950, "de más", /^20\s€$/, /^Puedo tapar 30\s€$/, /^Seguirás 20\s€ por encima$/, /^30\s€ tapados/],
]) test(nombre, async ({ page }) => {
  const fallos = await abre(page, cartera(gastado));
  await expect(franja(page).locator(".desp-t")).toHaveText(titulo);
  await expect(franja(page).locator(".desp-s")).toHaveText(debajo);
  await usar(page).tap();
  // El dinero no espera a la animación.
  await expect.poll(() => guardado(page), { timeout: 1500 }).toEqual([3000]);
  await expect(aviso(page)).toContainText(hecho, { timeout: 6000 });
  await expect.poll(() => recogido(page)).toBe(true);
  await expect(cifra(page)).toHaveText(dice);
  await expect(tarjeta(page).locator(".v4-budget-txt")).toContainText(sigue);
  await expect(tarjeta(page).getByTestId("inicio-despensa")).toHaveText("Con lo de la despensa");
  await expect(franja(page)).toHaveCount(0);
  expect(fallos).toEqual([]);
});

test("Sin límite agotado, o sin nada guardado, no se ofrece nada", async ({ page, browser }) => {
  for (const estado of [cartera(899.99), cartera(930, { budget: 930 })]) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid", locale: "es-ES", baseURL: test.info().project.use.baseURL });
    const p = await ctx.newPage();
    await abre(p, estado);
    await expect(cifra(p)).toBeVisible();
    await p.waitForTimeout(1500);
    await expect(p.getByTestId("despensa-franja")).toHaveCount(0);
    await ctx.close();
  }
});

test("Si luego se baja el límite por debajo de lo añadido, la tarjeta no enseña una parte en negativo", async ({ page, browser }) => {
  // Con 80 € de la despensa y 100 € apartados para una meta: 120 € dejan 20 + 80; 50 € dejan un límite de 30.
  for (const [budget, linea] of [[120, "Con lo de la despensa"], [50, null]]) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid", locale: "es-ES", baseURL: test.info().project.use.baseURL });
    const p = await ctx.newPage(), estado = cartera(880, { budget, reservaLog: [{ id: "meta1", amount: 100, date: "2026-11-04T11:00:00.000Z" },
      { id: "despensa|1793487600000|1", amount: -80, date: "2026-11-21T10:00:00.000Z", despensa: 1793487600000, n: 1 }] });
    estado.expenses[0].amount = -980;
    const fallos = await abre(p, estado);
    await expect(cifra(p)).toBeVisible();
    expect(await guardado(p)).toEqual([8000]);
    if (linea) await expect(tarjeta(p).getByTestId("inicio-despensa")).toHaveText(linea);
    else { await expect(tarjeta(p).getByTestId("inicio-despensa")).toHaveCount(0); await expect(tarjeta(p)).not.toContainText("despensa"); await expect(tarjeta(p)).not.toContainText("-"); }
    expect(fallos).toEqual([]);
    await ctx.close();
  }
});

/* Su captura del 22/12/2026: Inicio ofrecía una cifra y Plan decía que sobraba otra. Con ingresos de más en el mes, la franja,
   «Te sobran» de Plan antes y después, y «Te quedan» tienen que decir lo mismo al céntimo. */
test("La franja, «Te sobran» de Plan y «Te quedan» dicen la misma cifra", async ({ page }) => {
  // Con un recibo: sin ninguno, la hoja del sueldo no tiene puerta en Plan.
  const estado = cartera(964.31, { fixed: [{ id: "r1", name: "Seguro sintético", amount: 20, day: 25, freq: "mes", account: "sabadell" }] });
  estado.expenses[0].amount = -950;
  estado.expenses.push(mov(3, "07", -41.2, { category: "ingreso", merchant: "Devolución inventada" }), mov(4, "09", -12.05, { category: "ingreso", merchant: "Venta inventada" }));
  const fallos = await abre(page, estado);
  const cts = (s) => { const m = s.match(/-?[\d.]+(?:,\d{2})?(?=\s*€)/); return m && Math.round(parseFloat(m[0].replace(/\./g, "").replace(",", ".")) * 100); };
  const plan = async () => {
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    await page.locator('.v4-seg-btn[data-seg="recibos"]').click();
    await page.getByTestId("plan-reparto-chip").click();
    await expect(page.getByTestId("plan-reparto-res")).toContainText("Te quedan para gastar");
    const x = cts(await page.getByTestId("plan-reparto-res").innerText());
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("plan-reparto-hoja")).toHaveCount(0);
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
    return x;
  };
  await expect(franja(page)).toBeVisible();
  const ofrece = cts(await franja(page).locator(".desp-t").innerText());
  expect(ofrece).toBeGreaterThan(0);
  expect(await plan()).toBe(ofrece);
  await usar(page).tap();
  await expect(aviso(page)).toBeVisible({ timeout: 6000 });
  expect(cts(await aviso(page).innerText())).toBe(ofrece);
  await expect.poll(() => recogido(page)).toBe(true);
  expect(cts(await cifra(page).innerText())).toBe(ofrece);
  await expect(tarjeta(page).locator(".v42-cycle")).toHaveAttribute("aria-label", /Con lo de la despensa/);
  expect(await plan()).toBe(ofrece);
  expect(fallos).toEqual([]);
});

test("«>100 %» cabe dentro del anillo", async ({ page }) => {
  await abre(page, cartera(904));
  const n = tarjeta(page).locator(".v42-cycle-percent");
  await expect(n).toHaveText(">100%");
  // Hueco del anillo a la altura del texto, medido con el texto y no con su caja.
  const ancho = await n.evaluate((el) => { const g = document.createRange(); g.selectNodeContents(el); return g.getBoundingClientRect().width / (el.getBoundingClientRect().width / el.offsetWidth); });
  expect(ancho).toBeLessThan(54);
});

test("Dos toques seguidos lo añaden una sola vez", async ({ page }) => {
  await abre(page, cartera(910));
  await usar(page).evaluate((b) => { b.click(); b.click(); });
  await expect(aviso(page)).toBeVisible({ timeout: 6000 });
  expect(await guardado(page)).toEqual([3000]);
  await expect(cifra(page)).toHaveText(/^20\s€$/);
});

test("Deshacer lo quita, se puede volver a usar y recargar lo conserva", async ({ page }) => {
  await abre(page, { ...cartera(910), __seedOnce: true, __cloudPersist: true });
  await usar(page).tap();
  await aviso(page).getByRole("button", { name: "Deshacer" }).tap({ timeout: 6000 });
  await expect(aviso(page)).toHaveCount(0);
  await expect(cifra(page)).toHaveText(/^10\s€$/);
  await expect(tarjeta(page).locator(".v4-budget-txt")).toContainText("de más");
  await expect.poll(() => suma(page)).toBe(0);
  await usar(page).tap();
  await expect(aviso(page)).toBeVisible({ timeout: 6000 });
  // Cinco segundos y se va solo; lo añadido se queda.
  await expect(aviso(page)).toHaveCount(0, { timeout: 7000 });
  expect(await suma(page)).toBe(3000);
  await esperaNubeQuieta(page);
  await page.reload();
  await lista(page);
  await expect(cifra(page)).toHaveText(/^20\s€$/);
  await expect(page.getByTestId("despensa-franja")).toHaveCount(0);
  expect(await suma(page)).toBe(3000);
});

test("Un segundo móvil lo ve, y si lo toca a la vez no lo suma dos veces", async ({ page, browser }) => {
  await abre(page, cartera(910));
  await usar(page).tap();
  await expect(aviso(page)).toBeVisible({ timeout: 6000 });
  await expect.poll(() => page.evaluate(() => { const f = (window.__e2eCloudRows.app_state || [])[0]; return !!f && (f.data.reservaLog || []).some(esDespensa); }), { timeout: 15_000 }).toBe(true);
  await esperaNubeQuieta(page);
  const nube = await page.evaluate(() => JSON.parse(JSON.stringify(window.__e2eCloudRows)));
  // Uno la recibe al abrir. El otro toca con la nube todavía en camino: la suma llega después y son los mismos 30 €.
  for (const tarde of [false, true]) {
    const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid", locale: "es-ES", baseURL: test.info().project.use.baseURL });
    const p = await ctx.newPage();
    await abre(p, { ...cartera(910), __cloudRows: JSON.parse(JSON.stringify(nube)), ...(tarde ? { __cloudDelays: { app_state: 9000 } } : {}) });
    if (tarde) { await usar(p).tap(); await expect.poll(() => suma(p)).toBe(3000); }
    await expect(cifra(p)).toHaveText(/^20\s€$/, { timeout: 15_000 });
    await expect(p.getByTestId("despensa-franja")).toHaveCount(0);
    await esperaNubeQuieta(p, { timeout: 40_000 });
    expect(await suma(p)).toBe(3000);
    await expect(cifra(p)).toHaveText(/^20\s€$/);
    await ctx.close();
  }
});

/* 23/12/2026: el PC, con otros datos u otra versión, calculaba menos sobrante, guardaba la rebaja en la nube y se vaciaba para
   todos. Abrir no escribe: el que calcula menos enseña lo suyo, y lo guardado y la nube siguen enteros. */
test("Abrir otro aparato que calcula menos no baja lo guardado ni en la nube", async ({ page, browser }) => {
  await abre(page, cartera(910));
  await usar(page).tap();
  await expect(aviso(page)).toBeVisible({ timeout: 6000 });
  const enNube = (p) => p.evaluate(() => { const f = (window.__e2eCloudRows.app_state || [])[0]; return ((f && f.data.reservaLog) || []).filter(esDespensa).map((x) => Math.round(-x.amount * 100)); });
  await expect.poll(() => enNube(page), { timeout: 15_000 }).toEqual([3000]);
  await esperaNubeQuieta(page);
  const nube = await page.evaluate(() => JSON.parse(JSON.stringify(window.__e2eCloudRows)));
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid", locale: "es-ES", baseURL: test.info().project.use.baseURL });
  const p = await ctx.newPage();
  // Este no ve 20 de los 930 € que entraron: para él sobran 10.
  const menos = cartera(910); menos.expenses[0].amount = -910;
  for (const f of nube.expenses || []) if (f.importe === -930) f.importe = -910;
  await abre(p, { ...menos, __cloudRows: nube });
  await expect(cifra(p)).toHaveText(/^0\s€$/, { timeout: 15_000 });
  await p.waitForTimeout(3000);   // el envío a la nube sale 1,2 s después de un cambio
  await esperaNubeQuieta(p);
  expect(await guardado(p)).toEqual([3000]);
  expect(await enNube(p)).toEqual([3000]);
  // Con la rebaja puesta solo en pantalla, cambiar un gasto de categoría dejaba la app repintando sin fin.
  await p.locator('.botnav-tab[data-tour="gastos"]').click();
  await p.locator(`[data-expense-id="${uuid(2)}"]`).first().evaluate((el) => el.click());
  await p.locator(".v4-exp-sheet .v4-ficha-cat-title .v4-ficha-todas").click();
  await p.locator('.v4-ficha-cat-sheet [data-testid="expense-all-cat-bares"]').click({ timeout: 10_000 });
  await expect.poll(() => p.evaluate((id) => mcLoadRaw(mcStateKey()).expenses.find((e) => e.id === id).category, uuid(2))).toBe("bares");
  expect(await guardado(p)).toEqual([3000]);
  await ctx.close();
});

test("Con «reducir movimiento» la tarjeta no se mueve ni cuenta, y el aviso es el mismo", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abre(page, cartera(910));
  await expect(franja(page).locator(".ard-cuerpo")).toBeAttached();
  await page.evaluate(() => {
    const s = document.querySelector(".page-live .v42-cycle-section"); window.__v = { cifras: [], capa: false, movidas: 0 };
    const anima = Element.prototype.animate;
    Element.prototype.animate = function (k, o) { if (s.contains(this) && JSON.stringify(k).includes("transform")) window.__v.movidas++; return anima.call(this, k, o); };
    new MutationObserver(() => {
      const c = s.querySelector("[data-despensa] .serif"); if (c && window.__v.cifras.at(-1) !== c.textContent) window.__v.cifras.push(c.textContent);
      if (s.querySelector("[data-despensa=figura]")) window.__v.capa = true;
    }).observe(s, { childList: true, subtree: true, characterData: true });
  });
  await usar(page).tap();
  await expect(aviso(page)).toContainText(/^20\s€ más para gastar/, { timeout: 2000 });
  await expect.poll(() => recogido(page)).toBe(true);
  await expect(cifra(page)).toHaveText(/^20\s€$/);
  const v = await page.evaluate(() => window.__v);
  expect(v.movidas).toBe(0); expect(v.capa).toBe(false);
  expect(v.cifras.length).toBeLessThanOrEqual(2);
});

// La copia que se mueve tapa a la tarjeta: si no mide lo mismo, al tocar todo pega un salto hacia dentro y pisa «Próximos cargos».
for (const [w, h] of [[360, 800], [834, 1194], [1194, 834]]) test(`Al tocar, la tarjeta no salta de sitio (${w}x${h})`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await abre(page, cartera(910));
  await expect(franja(page).locator(".ard-cuerpo")).toBeAttached();
  const [antes, alTocar] = await page.evaluate(async () => {
    const s = document.querySelector(".page-live .v42-cycle-section");
    const mide = (c) => ["", ".v42-cycle-ring", ".desp-franja", ".desp-franja .btn"].map((q) => { const b = (q ? c.querySelector(q) : c).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); });
    const antes = mide(s.querySelector(".desp"));
    s.querySelector(".desp-franja .btn").click();
    while (!s.querySelector("[data-despensa=figura]")) await new Promise(requestAnimationFrame);
    return [antes, mide(s.querySelector("[data-despensa=copia]"))];
  });
  // Un píxel de margen: el botón se hunde al tocarlo.
  alTocar.forEach((caja, i) => caja.forEach((v, j) => expect(Math.abs(v - antes[i][j]), `caja ${i}, lado ${j}`).toBeLessThanOrEqual(i === 3 ? 3 : 1)));
});

test("Si la animación falla, el dinero se guarda igual", async ({ page }) => {
  await abre(page, cartera(910));
  await expect(franja(page)).toBeVisible();
  await page.evaluate(() => { const p = window.mcDespensa.pinta; window.mcDespensa = () => { throw new Error("rota"); }; window.mcDespensa.pinta = p; });
  await usar(page).tap();
  await expect(cifra(page)).toHaveText(/^20\s€$/);
  await expect(aviso(page)).toBeVisible();
  /* Aquí el aviso sale sin esperar a la animación, antes de los 400 ms con que App junta lo que escribe. Lo que no puede pasar es
     perderlo: se cierra la app en ese momento y tiene que estar en el disco. */
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  expect(await guardado(page)).toEqual([3000]);
});

test("Si su fichero no llega, no se ofrece nada y lo ya añadido sigue contando", async ({ page }) => {
  await page.route("**/despensa.js*", (r) => r.abort());
  // 30 € ya añadidos y 940 gastados: el límite es 930, está agotado y se pide el fichero.
  const fallos = await abre(page, cartera(940, { reservaLog: [{ id: "despensa|1793487600000|1", amount: -30, date: "2026-11-21T10:00:00.000Z", despensa: 1793487600000, n: 1 }] }));
  await expect(cifra(page)).toHaveText(/^10\s€$/);
  await expect(tarjeta(page).getByTestId("inicio-despensa")).toHaveText("Con lo de la despensa");
  await page.waitForTimeout(1000);
  await expect(page.getByTestId("despensa-franja")).toHaveCount(0);
  expect(await guardado(page)).toEqual([3000]);
  expect(fallos).toEqual([]);
});

for (const [lang, titulo, boton, linea, hecho] of [
  ["en", /^I've saved you €?20/, "Use it", /^Including the stash$/, /20.* more to spend/],
  ["ca", /^T'he guardat 20\s€$/, "Fes-los servir", /^Amb el del rebost$/, /^20\s€ més per gastar/],
]) test("En " + lang, async ({ page }) => {
  await abre(page, cartera(910, { settings: { lang } }));
  await expect(franja(page).locator(".desp-t")).toHaveText(titulo);
  await expect(usar(page)).toHaveText(boton);
  await usar(page).tap();
  await expect(aviso(page)).toContainText(hecho, { timeout: 6000 });
  await expect(tarjeta(page).getByTestId("inicio-despensa")).toHaveText(linea);
});
