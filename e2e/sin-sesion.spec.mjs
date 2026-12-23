/* LA SESIÓN SE CIERRA DESDE FUERA (22/12/2026). Al cambiar la contraseña en otro aparato, Supabase echa a
 * los demás y el móvil se queda sin sesión sin que nadie toque nada. Aquí se apunta, se corrige y se borra
 * con la sesión cerrada, y al volver a entrar tiene que seguir todo, una sola vez, en el móvil, en la nube
 * y en otro móvil de la misma cuenta. */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { CLAVE, UNO, DOS, ID2, raiz, pestana, idDe, lista, recarga, cierraAvisos, empieza, alta, entrar, cierraDesdeFuera, salir } from "./helpers/sesion.mjs";
import { gastosAbreGasto, padTeclea } from "./fixtures.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
test.describe.configure({ timeout: 180_000 });
test.describe.configure({ mode: "parallel" });

const dia = (d) => String(d).slice(8, 10);
// Cada gasto en una línea: los que cambian de fecha llevan el día detrás, para verlo también.
const linea = (n, x, d, cat) => n + ":" + Number(x) + (/Fecha/.test(n) ? "@" + dia(d) : "") + (/Categoria/.test(n) ? "#" + cat : "");
// Un nombre que espera a la red vive en `renamePending`: es el que enseña la lista.
const estado = async (page) => { const s = await page.evaluate(() => { const x = mcLoadRaw(mcStateKey()) || {}, del = expenseDeletedSet(x);
  return { limite: x.budget, gastos: (x.expenses || []).filter((e) => !expenseIsTombstoned(e, del)).map((e) => [(e.renamePending || e).merchant, e.amount, e.date, e.category]) }; });
  return { limite: s.limite, gastos: s.gastos.map((g) => linea(...g)).sort() }; };
const enNube = (nube, id) => ({ limite: ((nube.tablas.app_state || []).find((r) => r.user_id === id) || { data: {} }).data.budget,
  gastos: (nube.tablas.expenses || []).filter((r) => r.user_id === id).map((r) => linea(r.comercio, r.importe, r.fecha, r.cat)).sort() });

async function apunta(page, n) {
  await cierraAvisos(page);
  await page.locator(".botnav-fab").click();
  for (const k of String(n)) await page.locator('.v4-exp-sheet .v4-keys button[aria-label="' + k + '"]').click();
  await page.locator(".v4-exp-sheet button").last().click();
  await expect(page.locator(".v4-exp-sheet")).toHaveCount(0);
}
const G = (n) => "00000000-0000-4000-8000-00000000a0" + String(n).padStart(2, "0");
const fila = (uid, n, comercio, importe, mas) => Object.assign({ id: G(n), user_id: uid, fecha: new Date(Date.now() - n * 1000).toISOString(), importe, comercio, cat: "salud", source: "manual", no_card: false, created_at: new Date().toISOString() }, mas);
const hoja = (page) => page.locator(".v4-exp-sheet");

const MOVIL = { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "es-ES" };
const alFrente = async (page) => { await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); }); await page.waitForTimeout(3000); };
// Dos días del mes en curso a los que se mueve un gasto; nunca el de hoy, que no sería moverlo.
const [D1, D2] = ["03", "05", "07"].filter((d) => Number(d) !== new Date().getDate());
// Se corrige con la ficha de verdad: el teclado añade detrás de la cifra que hay, así que primero se borra.
async function corrige(page, nombre, { importe, aDia }) {
  await cierraAvisos(page); await pestana(page, "gastos");
  await gastosAbreGasto(page, nombre);
  if (importe != null) {
    await hoja(page).locator(".v4-ficha-amount").click();
    for (let n = 0; n < 5; n++) await hoja(page).locator(".v4-keys button").nth(11).click();
    await padTeclea(hoja(page), String(importe)); await page.waitForTimeout(400);
  }
  if (aDia) { await hoja(page).getByTestId("exp-date").click(); await page.locator(".mc-cal-day").getByText(String(Number(aDia)), { exact: true }).click(); await page.waitForTimeout(400); }
  await hoja(page).locator(".v4-ficha-done").click(); await expect(hoja(page)).toHaveCount(0);
}
async function renombra(page, nombre, nuevo) {
  await pestana(page, "gastos"); await gastosAbreGasto(page, nombre);
  await hoja(page).locator(".v4-ficha-concept").fill(nuevo); await hoja(page).locator(".v4-ficha-concept").press("Enter");
  await hoja(page).locator(".v4-ficha-done").click(); await expect(hoja(page)).toHaveCount(0);
}
async function recategoriza(page, nombre, cat) {
  await pestana(page, "gastos"); await gastosAbreGasto(page, nombre);
  await hoja(page).getByTestId("exp-cat-more").click(); await page.getByTestId("expense-all-cat-" + cat).click();
  await expect(page.locator(".v4-ficha-cat-sheet")).toHaveCount(0);
  await hoja(page).locator(".v4-ficha-done").click(); await expect(hoja(page)).toHaveCount(0);
}
// Todo lo que lleva euros en las cuatro pestañas (Recibos va dentro de Plan): dos móviles de la misma cuenta
// tienen que enseñar lo mismo.
async function cifras(page) {
  const r = {};
  for (const p of ["inicio", "gastos", "plan", "cartera"]) {
    await cierraAvisos(page); await pestana(page, p); await page.waitForTimeout(1500);
    r[p] = await page.locator('[data-pag="' + (p === "inicio" ? "dash" : p) + '"]').evaluate((v) => [...v.querySelectorAll("*")].filter((x) => !x.children.length && x.getClientRects().length)
      .map((x) => x.textContent.trim()).filter((x) => /€/.test(x)));
  }
  return r;
}
async function borra(page, nombre) {
  await pestana(page, "gastos"); await gastosAbreGasto(page, nombre);
  await hoja(page).locator(".v4-ficha-del").click(); await page.locator(".askback .btn-primary").click(); await expect(hoja(page)).toHaveCount(0);
}
async function subeLimite(page) {
  await cierraAvisos(page); await pestana(page, "inicio");
  const cta = raiz(page).locator(".btn.cta"), aro = raiz(page).locator(".v42-cycle").first();
  await expect(cta.or(aro).first()).toBeVisible();
  if (await cta.count()) await cta.first().click(); else await aro.click();
  await page.locator(".v4-budget-sheet button[aria-label='+']").click();
  await page.locator(".v4-budget-sheet .v4-cta").click();
  await expect(page.locator(".v4-budget-sheet")).toHaveCount(0);
}
async function otroMovil(browser, nube) {
  const c = await browser.newContext(Object.assign({ baseURL: test.info().project.use.baseURL }, MOVIL));
  await nubeFalsa(c, nube); const p = await c.newPage();
  await p.goto("/"); await lista(p); await entrar(p, UNO);
  return p;
}
async function conGastos(page, context, filas) {
  const nube = await nubeFalsa(context);
  nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE });
  await alta(page, UNO); const uno = idDe(nube, UNO);
  await expect.poll(() => (nube.tablas.app_state || []).length).toBe(1);
  nube.tablas.expenses = filas.map(([nombre, importe], i) => fila(uno, i + 1, nombre, importe));
  await recarga(page);
  await expect.poll(async () => (await estado(page)).gastos.length, { timeout: 20_000 }).toBe(filas.length);
  return { nube, uno };
}
const manual = (l) => l.gastos.filter((g) => !/^(Importe|Categoria|Borrado|Nombre|Rebautizado|Fecha|Quieto|Aviso|Mismo|MismaFecha|DeOtro|OtroBorra|YoBorro|El)/.test(g));

for (const modo of ["abierta", "recarga", "cerrada"])
  test("lo hecho sin sesión sigue al entrar, una vez, aquí, en la nube y en otro móvil: app " + modo, async ({ page, context, browser }) => {
    const { nube, uno } = await conGastos(page, context, [["Importe", 12], ["Borrado", 20], ["Nombre", 30], ["Fecha", 40], ["Quieto", 50], ["Categoria", 33]]);
    await cierraDesdeFuera(page, nube, modo === "cerrada");
    if (modo === "recarga") await recarga(page);
    await apunta(page, 7);
    nube.tablas.expenses.push(fila(uno, 0, "Aviso", 9, { source: "macrodroid" })); // el aviso lo apunta el servidor con el token del móvil
    await subeLimite(page);
    await corrige(page, "Importe", { importe: 15 });
    await corrige(page, "Fecha", { aDia: D1 });
    await renombra(page, "Nombre", "Rebautizado");
    await recategoriza(page, "Categoria", "ocio");
    await borra(page, "Borrado");
    await page.waitForTimeout(1500);
    const aqui = await estado(page), aMano = manual(aqui);
    expect(aMano.length, JSON.stringify(aqui)).toBe(1);
    if (modo === "recarga") await recarga(page);
    nube.cerrada = false;
    await entrar(page, UNO); await alFrente(page);
    const quiere = { limite: aqui.limite, gastos: ["Aviso:9", "Categoria:33#ocio", "Fecha:40@" + D1, "Importe:15", "Quieto:50", "Rebautizado:30", ...aMano].sort() };
    expect.soft(await estado(page), "este móvil").toEqual(quiere);
    expect.soft(enNube(nube, uno), "la nube").toEqual(quiere);
    await recarga(page);
    expect.soft(await estado(page), "este móvil, recargado").toEqual(quiere);
    const otro = await otroMovil(browser, nube);
    expect.soft(await estado(otro), "otro móvil").toEqual(quiere);
    const c = await cifras(page);
    for (const p of ["inicio", "gastos"]) expect(c[p].length, p).toBeGreaterThan(0);
    expect.soft(await cifras(otro), "las cifras de cada pestaña").toEqual(c);
  });

// Sin red la corrección espera en memoria: si la app se cierra antes de que vuelva, esa espera se pierde.
for (const reinicia of [false, true])
  test("lo corregido sin red llega cuando la red vuelve tarde, una vez" + (reinicia ? ", aunque se cierre la app antes" : ""), async ({ page, context, browser }) => {
    const { nube, uno } = await conGastos(page, context, [["Importe", 12], ["Borrado", 20], ["Nombre", 30], ["Fecha", 40], ["Quieto", 50], ["Categoria", 33]]);
    const que = /rest\/v1\//, corta = (r) => r.abort(), tarda = async (r) => { await new Promise((f) => setTimeout(f, 1200)); await r.fallback().catch(() => {}); };
    await context.route(que, corta);
    await apunta(page, 7); await corrige(page, "Importe", { importe: 15 }); await corrige(page, "Importe", { importe: 16 });
    await corrige(page, "Fecha", { aDia: D1 }); await renombra(page, "Nombre", "Rebautizado");
    await recategoriza(page, "Categoria", "ocio"); await borra(page, "Borrado");
    await page.waitForTimeout(1000);
    if (reinicia) await recarga(page);
    const aqui = await estado(page), quiere = ["Categoria:33#ocio", "Fecha:40@" + D1, "Importe:16", "Quieto:50", "Rebautizado:30", ...manual(aqui)].sort();
    expect(manual(aqui).length).toBe(1); expect.soft(aqui.gastos, "sin red, aquí ya se ve").toEqual(quiere);
    await context.unroute(que, corta); await context.route(que, tarda);
    await page.evaluate(() => window.dispatchEvent(new Event("online"))); await alFrente(page); await page.waitForTimeout(9000); await alFrente(page); await page.waitForTimeout(5000);
    expect.soft((await estado(page)).gastos, "este móvil").toEqual(quiere);
    expect.soft(enNube(nube, uno).gastos, "la nube").toEqual(quiere);
    await context.unroute(que, tarda); await recarga(page);
    expect.soft((await estado(page)).gastos, "recargado").toEqual(quiere);
    expect.soft((await estado(await otroMovil(browser, nube))).gastos, "otro móvil").toEqual(quiere);
  });

// Al volver a primer plano el SDK estrena objeto de sesión aunque la cuenta sea la misma, y la lectura
// recién lanzada se tiraba sin decir nada: lo del otro móvil o lo de un aviso no salía hasta reabrir.
for (const como of ["vigente", "por renovar"])
  test("al volver a primer plano con la sesión " + como + " se ve lo que entró mientras tanto", async ({ page, context, browser }) => {
    const { nube, uno } = await conGastos(page, context, [["Importe", 12], ["Fecha", 40], ["Quieto", 50]]);
    const antes = await estado(page), otro = await otroMovil(browser, nube);
    await subeLimite(otro); await corrige(otro, "Importe", { importe: 15 }); await corrige(otro, "Fecha", { aDia: D1 });
    nube.tablas.expenses.push(fila(uno, 0, "Aviso", 9, { source: "macrodroid" }));
    await expect.poll(() => enNube(nube, uno), { timeout: 10_000 }).toEqual({ limite: (await estado(otro)).limite, gastos: ["Aviso:9", "Fecha:40@" + D1, "Importe:15", "Quieto:50"] });
    if (como === "por renovar") await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token$/.test(x)), s = JSON.parse(localStorage.getItem(k));
      s.expires_at = Math.floor(Date.now() / 1000) - 60; localStorage.setItem(k, JSON.stringify(s)); });
    expect((await estado(page)).limite).toBe(antes.limite);
    await alFrente(page); // 3 s: mucho antes de que vuelva a tocar el sondeo
    expect.soft(await estado(page)).toEqual(enNube(nube, uno));
    // El del día cambiado tapaba al bueno con la versión retirada de aquí, y así seguía en cada arranque.
    await recarga(page); await alFrente(page);
    expect.soft(await estado(page), "recargado").toEqual(enNube(nube, uno));
    // Un pago que solo entra en la tabla no mueve el estado, así que el sondeo no lo ve: lo trae la lectura
    // de la vuelta, y si la sesión se renueva a mitad hay que repetirla.
    nube.tablas.expenses.push(fila(uno, 90, "Luego", 8, { source: "macrodroid" }));
    await alFrente(page);
    expect.soft(await estado(page), "lo que entra solo en la tabla").toEqual(enNube(nube, uno));
  });

test("dos gastos iguales llevados al mismo día siguen siendo dos, aquí, en la nube y en otro móvil", async ({ page, context, browser }) => {
  test.skip(new Date().getDate() < 4, "a primeros de mes no hay un día anterior al que llevarlos");
  const { nube, uno } = await conGastos(page, context, [["FechaIgual", 11], ["FechaIgual", 11], ["Quieto", 50]]);
  await corrige(page, "FechaIgual", { aDia: D1 }); await corrige(page, "FechaIgual", { aDia: D1 });
  await alFrente(page);
  const quiere = ["FechaIgual:11@" + D1, "FechaIgual:11@" + D1, "Quieto:50"];
  expect.soft((await estado(page)).gastos, "este móvil").toEqual(quiere);
  expect.soft(enNube(nube, uno).gastos, "la nube").toEqual(quiere);
  expect.soft((await estado(await otroMovil(browser, nube))).gastos, "otro móvil").toEqual(quiere);
});

// Cada móvil corrige sin red la suya y las dos quedan iguales: la nube no admite dos filas idénticas (23/12/2026).
test("dos compras corregidas a lo mismo en dos móviles sin red siguen siendo dos en los tres sitios", async ({ page, context, browser }) => {
  const { nube, uno } = await conGastos(page, context, [["Igual", 12], ["Igual", 13], ["Quieto", 50]]);
  nube.tablas.expenses[1].fecha = nube.tablas.expenses[0].fecha; await recarga(page); await alFrente(page);
  const otro = await otroMovil(browser, nube), que = /rest\/v1\//, corta = (r) => r.abort();
  await context.route(que, corta); await otro.context().route(que, corta);
  await corrige(page, /Igual[\s\S]*12/, { importe: 15 }); await corrige(otro, /Igual[\s\S]*13/, { importe: 15 });
  for (const [p, c] of [[page, context], [otro, otro.context()]]) {
    await c.unroute(que, corta); await p.evaluate(() => window.dispatchEvent(new Event("online"))); await alFrente(p); await p.waitForTimeout(3000);
  }
  await alFrente(page); await alFrente(otro);
  const quiere = ["Igual:15", "Igual:15", "Quieto:50"];
  expect.soft(enNube(nube, uno).gastos, "la nube").toEqual(quiere);
  expect.soft((await estado(page)).gastos, "este móvil").toEqual(quiere);
  expect.soft((await estado(otro)).gastos, "el otro").toEqual(quiere);
  await recarga(page); await recarga(otro);
  expect.soft((await estado(page)).gastos, "este, recargado").toEqual(quiere);
  expect.soft((await estado(otro)).gastos, "el otro, recargado").toEqual(quiere);
});

for (const ultimo of ["este", "el otro"])
  test("otro aparato toca lo mismo mientras tanto y el último en corregir es " + ultimo, async ({ page, context, browser }) => {
    const { nube, uno } = await conGastos(page, context, [["Importe", 12], ["Mismo", 70], ["MismaFecha", 71], ["DeOtro", 60], ["OtroBorra", 20], ["YoBorro", 21], ["ElBorra", 22], ["Quieto", 50]]);
    const otro = await otroMovil(browser, nube);
    await cierraDesdeFuera(page, nube, false);
    const aqui = async () => {
      await apunta(page, 7); await corrige(page, "Importe", { importe: 15 });
      await corrige(page, "Mismo", { importe: 75 }); await corrige(page, "MismaFecha", { aDia: D1 });
      await borra(page, "YoBorro"); await corrige(page, "ElBorra", { importe: 24 });
    };
    const alli = async () => {
      await apunta(otro, 8); await corrige(otro, "DeOtro", { importe: 65 }); await borra(otro, "OtroBorra");
      await corrige(otro, "Mismo", { importe: 78 }); await corrige(otro, "MismaFecha", { aDia: D2 });
      await corrige(otro, "YoBorro", { importe: 23 }); await borra(otro, "ElBorra");
      await otro.waitForTimeout(2000);
    };
    if (ultimo === "este") { await alli(); await page.waitForTimeout(6000); await aqui(); } else { await aqui(); await page.waitForTimeout(6000); await alli(); }
    nube.cerrada = false;
    await entrar(page, UNO); await alFrente(page); await alFrente(otro); await alFrente(page);
    const mio = ultimo === "este";
    const mira = async (l, donde) => {
      const g = l.gastos, de = (n) => g.filter((x) => x.startsWith(n + ":"));
      expect.soft(de("Mismo"), donde + ": el importe corregido en los dos, una vez y el último").toEqual(["Mismo:" + (mio ? 75 : 78)]);
      expect.soft(de("MismaFecha"), donde + ": y la fecha").toEqual(["MismaFecha:71@" + (mio ? D1 : D2)]);
      expect.soft(de("Importe"), donde).toEqual(["Importe:15"]); expect.soft(de("DeOtro"), donde).toEqual(["DeOtro:65"]);
      expect.soft(de("Quieto"), donde).toEqual(["Quieto:50"]); expect.soft(de("OtroBorra"), donde).toEqual([]);
      expect.soft(manual(l).map((x) => x.split(":").pop()).sort(), donde + ": lo apuntado en cada uno").toEqual(["7", "8"]);
      // Uno borra y el otro corrige: gane quien gane, nunca dos.
      expect.soft(de("YoBorro").length < 2 && de("ElBorra").length < 2, donde + ": " + g.join()).toBe(true);
    };
    const a = await estado(page), n = enNube(nube, uno), b = await estado(otro);
    await mira(a, "este móvil"); await mira(n, "la nube"); await mira(b, "el otro");
    expect.soft(a.gastos, "los tres dicen lo mismo").toEqual(n.gastos); expect.soft(b.gastos).toEqual(n.gastos);
    await recarga(page); await recarga(otro);
    expect.soft((await estado(page)).gastos, "y recargados también").toEqual(enNube(nube, uno).gastos);
    expect.soft((await estado(otro)).gastos).toEqual(enNube(nube, uno).gastos);
  });

for (const como of ["la sesión caída", "sin cobertura"])
  test("con lo corregido sin subir (" + como + ") entra OTRA cuenta: ni lo ve ni se lo lleva, y la primera lo recupera", async ({ page, context }) => {
    const { nube, uno } = await conGastos(page, context, [["Importe", 12], ["Borrado", 20], ["Quieto", 50]]);
    const corta = (r) => (/PATCH|POST|DELETE/.test(r.request().method()) ? r.abort() : r.fallback()), que = /rest\/v1\/(app_state|expenses)/;
    if (como === "sin cobertura") await context.route(que, corta); else await cierraDesdeFuera(page, nube, false);
    await apunta(page, 7);
    const nombre = manual(await estado(page))[0].split(":")[0];
    await corrige(page, nombre, { importe: 9 }); // la fila que la nube no ha visto nunca: nada le impide acabar en otra cuenta
    await corrige(page, "Importe", { importe: 15 }); await borra(page, "Borrado");
    await page.waitForTimeout(1000);
    if (como === "sin cobertura") { await salir(page); await context.unroute(que, corta); }
    nube.cerrada = false;
    await entrar(page, DOS); await alFrente(page);
    expect.soft((await estado(page)).gastos, "la otra cuenta no ve nada").toEqual([]);
    expect.soft(enNube(nube, ID2).gastos, "ni lo tiene en su nube").toEqual([]);
    if (await page.locator(".v4-ob-skip").count()) await empieza(page);
    await cierraAvisos(page); await pestana(page, "gastos"); await alFrente(page);
    expect.soft(enNube(nube, ID2).gastos, "tampoco al pasar por Gastos").toEqual([]);
    await salir(page); await entrar(page, UNO); await alFrente(page);
    const quiere = ["Importe:15", "Quieto:50", nombre + ":9"].sort();
    expect.soft((await estado(page)).gastos, "la primera, al volver").toEqual(quiere);
    expect.soft(enNube(nube, uno).gastos, "y su nube").toEqual(quiere);
    expect.soft(enNube(nube, ID2).gastos).toEqual([]);
  });
