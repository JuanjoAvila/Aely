/* OTRA CUENTA EN EL MISMO MÓVIL (13/12/2026). Salir con el botón de Ajustes y entrar con otra cuenta
 * enseñaba en la segunda el dinero de la primera, también tras recargar. Aquí se recorre con los botones
 * de verdad y una nube simulada por red: nada de una cuenta se ve ni sube en otra, y lo que la primera
 * no llegó a subir la espera para cuando vuelva. */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { crea, entra, saltar, yaTengo } from "./helpers/bienvenida.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
test.describe.configure({ timeout: 120_000 });
// En modo parallel (14/12/2026): 23 tests en serie eran 914 s en un solo worker y el trozo 4/6 acababa
// 10 min después que el resto (ver E2E_PARALELOS). Cada test monta su nube y sus contextos.
test.describe.configure({ mode: "parallel" });

const CLAVE = "una-clave-de-prueba-larga", UNO = "uno@example.invalid", DOS = "dos@example.invalid";
const ID2 = "00000000-0000-4000-8000-0000000000e2";
const raiz = (page) => page.locator(".page-scroll-host");
const pestana = (page, tour) => page.locator('.botnav-tab[data-tour="' + tour + '"]').click();
const local = (page) => page.evaluate(() => { const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), g = JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]");
  return { dueno: s._historyOwner || null, cuentas: (s.accounts || []).map((a) => a.ent + ":" + a.value).sort(), gastos: g.map((e) => e.merchant + ":" + e.amount).sort() }; });
const fila = (nube, id) => (nube.tablas.app_state || []).find((r) => r.user_id === id);
const enNube = (nube, id) => { const f = fila(nube, id); return f ? (f.data.accounts || []).map((a) => a.ent + ":" + a.value).sort() : null; };
const gastosNube = (nube, id) => (nube.tablas.expenses || []).filter((r) => r.user_id === id).map((r) => r.comercio + ":" + r.importe).sort();
const idDe = (nube, mail) => nube.usuarios.get(mail).id;

async function lista(page) { await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 }); }
// Al cerrarse, la hoja deshace su entrada del historial con un «atrás» que acaba un poco después: si se recarga en medio,
// ese «atrás» corta la recarga (net::ERR_ABORTED). Falló a la primera en la 357 y dos veces seguidas en la 359.
async function hojaCerrada(page) {
  await expect(page.locator(".v4-exp-sheet")).toHaveCount(0);
  await page.waitForFunction(() => !_mcBackPending && !(history.state && history.state.mcOverlay));
}
async function recarga(page) { await page.waitForTimeout(800); await page.reload(); await lista(page); await page.waitForTimeout(3500); }
async function cierraAvisos(page) { await page.getByRole("button", { name: /^(Entendido|Got it|D'acord)$/i }).first().click({ timeout: 1500 }).catch(() => {}); }
async function alta(page, mail) {
  await page.goto("/"); await lista(page);
  await crea(page, mail, CLAVE);
  await empieza(page);
}
async function empieza(page) {
  await saltar(page).click();
  await page.locator(".tour-btns button").first().click({ timeout: 10_000 });
  await expect(page.locator(".tour-wrap")).toHaveCount(0);
}
async function perfil(page) {
  await cierraAvisos(page); await pestana(page, "inicio");
  await raiz(page).locator(".v4-avatar").first().click();
}
const sesiones = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /auth-token$/.test(k)).length);
// Ajustes recuerda sus apartados abiertos mientras dura la sesión de la app: a la segunda vez «Tu cuenta» ya está
// desplegada y tocarla la pliega. Solo se toca si está plegada (14/12/2026).
async function abreTuCuenta(page) {
  const cuenta = page.locator("button.set-row:visible", { hasText: "Tu cuenta" }).last();
  if (!await cuenta.evaluate((b) => b.nextElementSibling.classList.contains("open"))) await cuenta.click();
}
async function salir(page) { // Perfil → Ajustes → Tu cuenta → Cerrar sesión, y confirmar
  await perfil(page);
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  await abreTuCuenta(page);
  await page.locator("button:visible", { hasText: "Cerrar sesión" }).last().click();
  await page.locator(".tabsheet button", { hasText: "Cerrar sesión" }).click();
  await expect.poll(() => sesiones(page)).toBe(0);
  await page.waitForTimeout(1500); // Ajustes se cierra con un Atrás del historial
}
async function entrar(page, mail) {
  if (await yaTengo(page).count()) await entra(page, mail, CLAVE);
  else {
    await perfil(page); await page.locator('[data-act="perfil-entrar"]').click();
    await page.locator('input[type="email"]').fill(mail);
    await page.locator('input[type="password"]').fill(CLAVE);
    await page.locator('input[type="password"] ~ button').first().click();
  }
  await expect.poll(() => sesiones(page)).toBe(1);
  await page.waitForTimeout(4500); // la mezcla con la nube va después de entrar
}
async function efectivo(page, n, id) { // `id`: en qué sobre, si hay más de uno
  await cierraAvisos(page);
  await pestana(page, "cartera");
  const ya = raiz(page).locator(id ? '[data-account-id="' + id + '"]' : "[data-account-id]").first(); // con efectivo ya creado, entra más dinero por su ficha
  await expect(ya.or(raiz(page).getByTestId("cartera-mas")).first()).toBeVisible();
  if (await ya.count()) { await ya.click(); await page.locator('[data-act="ef-entrada"]').click(); }
  else { await raiz(page).getByTestId("cartera-mas").click(); await raiz(page).getByRole("button", { name: /^\+ (Efectivo|Cash)$/ }).click(); }
  await page.locator(".tabsheet input").last().fill(String(n));
  await page.locator(".tabsheet button").last().click();
  const ficha = page.locator(".v4-sheet-back"); // la ficha sigue abierta debajo de la pregunta
  if (await ficha.count()) { await page.waitForTimeout(500); await ficha.click({ position: { x: 195, y: 8 } }); await expect(ficha).toHaveCount(0); }
}
const sinSubir = async (context) => { const r = (x) => (/PATCH|POST/.test(x.request().method()) ? x.abort() : x.fallback());
  await context.route(/rest\/v1\/(app_state|expenses)/, r); return () => context.unroute(/rest\/v1\/(app_state|expenses)/, r); };
async function apunta(page, n, conEfectivo) { // un gasto por el teclado de la app
  await cierraAvisos(page);
  await page.locator(".botnav-fab").click();
  for (const k of String(n)) await page.locator('.v4-exp-sheet .v4-keys button[aria-label="' + k + '"]').click();
  if (conEfectivo) await page.getByTestId("ap-efectivo").click();
  await page.locator(".v4-exp-sheet button").last().click();
}
const importes = (l) => l.gastos.map((g) => Math.abs(Number(g.split(":").pop())));
async function conUno(page, context, filaDos) {
  const nube = await nubeFalsa(context);
  nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE });
  await alta(page, UNO);
  await expect.poll(() => (nube.tablas.app_state || []).length).toBe(1);
  if (filaDos) { const d = JSON.parse(JSON.stringify(fila(nube, idDe(nube, UNO)).data));
    Object.assign(d, { _historyOwner: ID2, onboarded: true, tourSeen: true, accounts: [{ id: "dos1", ent: "efectivo", name: "Efectivo", value: 25 }] });
    delete d.obAbsorbedConfirmed; // va empaquetado con su dueño: el de la 1 no puede estar en la fila de la 2
    nube.tablas.app_state.push({ user_id: ID2, data: d, updated_at: new Date(Date.now() - 86400000).toISOString() }); }
  await efectivo(page, 80); await apunta(page, 12);
  await expect.poll(() => enNube(nube, idDe(nube, UNO))).toEqual(["efectivo:80"]);
  await expect.poll(() => gastosNube(nube, idDe(nube, UNO)).length).toBe(1);
  return nube;
}
async function limpiaParaDos(page, nube, suyas) {
  const l = await local(page);
  console.log("dos:", JSON.stringify({ l, n1: enNube(nube, idDe(nube, UNO)), n2: enNube(nube, ID2), g2: gastosNube(nube, ID2) }));
  expect(l.cuentas, "la cuenta 2 no ve el dinero de la 1").toEqual(suyas);
  expect(importes(l), "ni sus gastos").toEqual([]);
  expect(enNube(nube, ID2) || [], "ni sube a la nube de la 2").toEqual(suyas);
  expect(gastosNube(nube, ID2), "ni sus gastos a la tabla de la 2").toEqual([]);
  expect(enNube(nube, idDe(nube, UNO)), "y la nube de la 1 sigue igual").toEqual(["efectivo:80"]);
}

for (const filaDos of [false, true]) for (const recargas of [false, true])
  test("la cuenta 2 " + (filaDos ? "con" : "sin") + " fila en la nube no ve ni sube lo de la 1" + (recargas ? ", recargando en cada paso" : ""), async ({ page, context }) => {
    const nube = await conUno(page, context, filaDos), suyas = filaDos ? ["efectivo:25"] : [];
    await salir(page); if (recargas) await recarga(page);
    await entrar(page, DOS); if (recargas) await recarga(page);
    await limpiaParaDos(page, nube, suyas);
    await page.waitForTimeout(4000); await recarga(page);
    await limpiaParaDos(page, nube, suyas);
    if (await saltar(page).count()) await empieza(page);
    await cierraAvisos(page); await pestana(page, "cartera");
    await expect(raiz(page)).not.toContainText("80,00");
    // Y la 1, al volver, encuentra lo suyo y nada de la 2.
    await salir(page); if (recargas) await recarga(page);
    await entrar(page, UNO); if (recargas) await recarga(page);
    const l = await local(page);
    expect(l.cuentas).toEqual(["efectivo:80"]); expect(importes(l)).toEqual([12]);
    expect(enNube(nube, idDe(nube, UNO))).toEqual(["efectivo:80"]);
    expect(enNube(nube, ID2) || []).toEqual(suyas);
  });

for (const otra of [true, false]) test("lo que la 1 no llegó a subir la espera: sale sin cobertura, " + (otra ? "entra la 2 " : "") + "y vuelve", async ({ page, context }) => {
  const nube = await conUno(page, context, false), conRed = await sinSubir(context);
  await efectivo(page, 50); await apunta(page, 7);
  const antes = (await expect.poll(async () => (await local(page)).gastos.length).toBe(2), (await local(page)).cuentas);
  expect(antes).not.toEqual(["efectivo:80"]);
  await salir(page); await conRed();
  if (otra) { await entrar(page, DOS); await limpiaParaDos(page, nube, []); await recarga(page);
    if (await saltar(page).count()) await empieza(page); await efectivo(page, 5);
    await expect.poll(() => enNube(nube, ID2)).toEqual(["efectivo:5"]); await salir(page); }
  await entrar(page, UNO);
  const l = await local(page);
  console.log("uno:", JSON.stringify({ l, antes, n1: enNube(nube, idDe(nube, UNO)) }));
  expect(l.cuentas).toEqual(antes); expect(importes(l).sort((a, b) => a - b)).toEqual([7, 12]);
  await expect.poll(() => enNube(nube, idDe(nube, UNO)), { timeout: 15_000 }).toEqual(antes);
  await expect.poll(() => gastosNube(nube, idDe(nube, UNO)).length, { timeout: 15_000 }).toBe(2);
  if (otra) expect(enNube(nube, ID2)).toEqual(["efectivo:5"]);
});

test("sin cobertura al entrar la 2 tampoco se ve lo de la 1, y al volver la red no pisa la nube de la 2", async ({ page, context }) => {
  const nube = await conUno(page, context, true);
  await salir(page);
  await context.route(/rest\/v1\//, (r) => r.abort());
  await entrar(page, DOS);
  const l = await local(page);
  expect(l.cuentas).toEqual([]); expect(importes(l)).toEqual([]);
  await context.unroute(/rest\/v1\//);
  await recarga(page); await page.waitForTimeout(3000);
  await limpiaParaDos(page, nube, ["efectivo:25"]);
});

test("una invitada que luego entra se lleva lo suyo", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE });
  await page.goto("/"); await lista(page); await empieza(page); await efectivo(page, 30);
  await expect.poll(async () => (await local(page)).cuentas).toEqual(["efectivo:30"]);
  await entrar(page, DOS);
  expect((await local(page)).cuentas).toEqual(["efectivo:30"]);
  await expect.poll(() => enNube(nube, ID2)).toEqual(["efectivo:30"]);
});

/* Con la nube frenada la app no llega a leer nada, y era esa primera lectura la que ponía el dueño: hasta
 * entonces lo de aquí iba sin marca y se lo quedaba la siguiente cuenta que entrara (14/12/2026). */
test("nube frenada y varias cuentas seguidas: lo apuntado sin cuenta es de la primera que entra", async ({ page, context }) => { test.setTimeout(240_000); // siete entradas y salidas: 80 s con la máquina libre
  const nube = await nubeFalsa(context), TRES = "tres@example.invalid", ID3 = "00000000-0000-4000-8000-0000000000e3";
  nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE }); nube.usuarios.set(TRES, { id: ID3, email: TRES, clave: CLAVE });
  await page.goto("/"); await lista(page); await empieza(page); await efectivo(page, 30); await apunta(page, 9);
  await expect.poll(async () => importes(await local(page))).toEqual([9]);
  const frenadas = [], frena = (r) => new Promise((ya) => frenadas.push(() => { ya(); return r.abort().catch(() => {}); }));
  await context.route(/rest\/v1\//, frena);
  for (const [mail, suyo] of [[DOS, true], [TRES, false], [DOS, true], [TRES, false]]) {
    await entrar(page, mail);
    const l = await local(page);
    expect(l.cuentas, mail).toEqual(suyo ? ["efectivo:30"] : []); expect(importes(l), mail).toEqual(suyo ? [9] : []);
    if (mail === TRES && await saltar(page).count()) await empieza(page);
    await salir(page);
  }
  await context.unroute(/rest\/v1\//, frena); await Promise.all(frenadas.map((f) => f()));
  await entrar(page, TRES);
  expect((await local(page)).cuentas).toEqual([]);
  expect(enNube(nube, ID3) || []).toEqual([]); expect(gastosNube(nube, ID3)).toEqual([]);
  await salir(page); await entrar(page, DOS);
  await expect.poll(() => enNube(nube, ID2), { timeout: 15_000 }).toEqual(["efectivo:30"]);
  await expect.poll(() => gastosNube(nube, ID2).length, { timeout: 15_000 }).toBe(1);
  expect(enNube(nube, ID3) || []).toEqual([]);
});

/* Cuenta nueva: se lee que no hay fila, se va la cobertura antes de crearla y la crea OTRO móvil. Sin base
 * con que comparar, al reabrir ganaba la nube entera y al reintentar el envío, este móvil (14/12/2026). */
for (const [caso, reabre, horas] of [["al reabrir", true, -1], ["al reabrir, con el otro más reciente", true, 1], ["sin cerrar la app", false, -1]])
  test("cuenta nueva sin cobertura y la fila la crea otro móvil: están las dos partes, una vez, " + caso, async ({ page, context }) => {
    const nube = await nubeFalsa(context), conRed = await sinSubir(context);
    await alta(page, UNO); const uno = idDe(nube, UNO);
    await efectivo(page, 30); await apunta(page, 7);
    await expect.poll(async () => importes(await local(page))).toEqual([7]);
    expect(nube.tablas.app_state || []).toEqual([]);
    const data = await page.evaluate(() => slimForCloud(loadState())), hora = new Date(Date.now() + horas * 3600000);
    Object.assign(data, { _savedAt: +hora, _historyOwner: uno, goals: [{ id: "m-otro", name: "Viaje", target: 500, saved: 100 }],
      accounts: [{ id: "otro1", ent: "efectivo", name: "Efectivo", value: 50 }, { id: "otro2", ent: "bbva", name: "BBVA", value: 200 }] });
    delete data.obAbsorbedConfirmed;
    nube.tablas.app_state = [{ user_id: uno, data, updated_at: hora.toISOString() }];
    const mio = await page.evaluate(() => loadState().accounts[0].id); // la nube puede bajar antes de tocar: se elige el sobre
    await conRed();
    if (reabre) await recarga(page); else await efectivo(page, 5, mio);
    const suyas = ["bbva:200", reabre ? "efectivo:30" : "efectivo:35", "efectivo:50"]; // los dos sobres: ni se juntan ni suben los dos
    const metas = () => page.evaluate(() => (loadState().goals || []).map((g) => g.id + ":" + g.saved));
    for (let i = 0; i < 2; i++) {
      await expect.poll(async () => (await local(page)).cuentas, { timeout: 15_000 }).toEqual(suyas);
      await expect.poll(() => enNube(nube, uno), { timeout: 15_000 }).toEqual(suyas);
      expect(importes(await local(page))).toEqual([7]); expect(await metas()).toEqual(["m-otro:100"]);
      await expect.poll(() => gastosNube(nube, uno).length, { timeout: 15_000 }).toBe(1);
      await recarga(page); // y otra vuelta no duplica nada
    }
  });

/* Un sobre que creó la persona no se junta ni se borra aunque haya otro, se llame como se llame, y lo que
 * entra va solo al de la ficha abierta: con dos, entrar 5 sumaba 10 (14/12/2026). */
for (const nombre of ["Hucha", "Efectivo"]) test("cuenta ya hecha con dos sobres, el segundo «" + nombre + "»: siguen los dos y lo que entra va a uno", async ({ page, context }) => {
  const nube = await nubeFalsa(context); await alta(page, UNO); const uno = idDe(nube, UNO);
  await efectivo(page, 20);
  await expect.poll(() => enNube(nube, uno), { timeout: 15_000 }).toEqual(["efectivo:20"]);
  const conRed = await sinSubir(context);
  await page.waitForTimeout(800);
  await page.evaluate((name) => { const s = JSON.parse(localStorage.getItem("micartera_v3")); s.accounts.push({ id: "hucha", ent: "efectivo", name, value: 30, role: "fijos" }); s._savedAt = Date.now(); localStorage.setItem("micartera_v3", JSON.stringify(s)); }, nombre);
  await page.reload(); await lista(page); await conRed();
  // La nube cambia por su lado: hay que fusionar, no basta con quedarse lo de aquí.
  const f = fila(nube, uno); f.data = { ...f.data, budget: 777, _savedAt: Date.now() + 1000 }; f.updated_at = new Date(Date.now() + 1000).toISOString();
  for (let i = 0; i < 3; i++) {
    await recarga(page);
    await expect.poll(async () => (await local(page)).cuentas, { timeout: 15_000 }).toEqual(["efectivo:20", "efectivo:30"]);
    await expect.poll(() => enNube(nube, uno), { timeout: 15_000 }).toEqual(["efectivo:20", "efectivo:30"]);
  }
  await cierraAvisos(page); await pestana(page, "cartera");
  await raiz(page).locator('[data-account-id="hucha"]').click(); await page.locator('[data-act="ef-entrada"]').click();
  await page.locator(".tabsheet input").last().fill("5"); await page.locator(".tabsheet button").last().click();
  await expect.poll(() => enNube(nube, uno), { timeout: 15_000 }).toEqual(["efectivo:20", "efectivo:35"]);
  expect(fila(nube, uno).data.accounts.find((a) => a.id === "hucha").value).toBe(35);
});

/* Con sobres de 20 y 30, un gasto de 7 en efectivo son 43: cada sobre se lo restaba entero y salían 36
 * (14/12/2026). En pantalla, en los dos móviles y con los sobres en otro orden en el segundo. */
test("dos sobres y un gasto de 7: el total es 43 y solo baja uno, el mismo en los dos móviles", async ({ page, context, browser }) => {
  const nube = await nubeFalsa(context); await alta(page, UNO); const uno = idDe(nube, UNO); await efectivo(page, 20);
  await expect.poll(() => enNube(nube, uno), { timeout: 15_000 }).toEqual(["efectivo:20"]); await page.waitForTimeout(800);
  const f = fila(nube, uno), h = new Date(Date.now() + 1000), suyo = f.data.accounts[0];
  f.data = { ...f.data, _savedAt: +h, accounts: [{ ...suyo, id: "b-hucha", name: "Hucha", value: 30 }, { ...suyo, id: "a-cartera", name: "Cartera" }] }; f.updated_at = h.toISOString();
  await recarga(page); await apunta(page, 7, true);
  await expect.poll(() => gastosNube(nube, uno).length, { timeout: 15_000 }).toBe(1);
  const pantalla = async (p) => {
    await cierraAvisos(p); await pestana(p, "cartera");
    const num = async (l) => Number((await l.innerText()).replace(/[^\d,-]/g, "").replace(",", "."));
    const out = { total: await p.evaluate(() => { const s = loadState(), i = insumosSaldoGasto(s); return s.accounts.reduce((n, a) => n + saldoCuentaMostrada(a, i), 0); }) };
    for (const id of ["a-cartera", "b-hucha"]) {
      const fila = raiz(p).locator('[data-account-id="' + id + '"]'); out[id] = await num(fila.locator(".am"));
    }
    return out;
  };
  const bien = { total: 43, "a-cartera": 13, "b-hucha": 30 };
  await expect.poll(() => pantalla(page), { timeout: 15_000 }).toEqual(bien);
  for (const [id, n] of [["a-cartera", "13"], ["b-hucha", "30"]]) {
    await raiz(page).locator('[data-account-id="' + id + '"]').click(); const ficha = page.locator(".v4-sheet-back");
    await expect(ficha).toContainText(new RegExp("(^|\\D)" + n + ",00"));
    await page.waitForTimeout(500); await ficha.click({ position: { x: 195, y: 8 } }); await expect(ficha).toHaveCount(0);
  }
  await pestana(page, "inicio"); await expect(raiz(page).getByText(/(^|\D)43,00/).first()).toBeVisible();
  const c2 = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", baseURL: test.info().project.use.baseURL });
  await nubeFalsa(c2, nube); const p2 = await c2.newPage(); await p2.goto("/"); await lista(p2); await entrar(p2, UNO);
  await p2.evaluate(() => { const s = JSON.parse(localStorage.getItem("micartera_v3")); s.accounts.reverse(); localStorage.setItem("micartera_v3", JSON.stringify(s)); });
  await recarga(p2); await expect.poll(() => pantalla(p2), { timeout: 15_000 }).toEqual(bien); await c2.close();
});

/* Aquí 30 sin subir y la nube con 50; antes de que suba, el otro móvil deja lo suyo en 60. Son 90 en los dos. */
for (const horas of [-1, 1]) test("cuenta nueva y el otro móvil cambia lo suyo antes de que este suba: 90 en los dos, con el reloj de aquí " + (horas < 0 ? "adelantado" : "atrasado"), async ({ page, context, browser }) => {
  const nube = await nubeFalsa(context), conRed = await sinSubir(context);
  await alta(page, UNO); const uno = idDe(nube, UNO); await efectivo(page, 30);
  const base = await page.evaluate(() => slimForCloud(loadState())); delete base.obAbsorbedConfirmed;
  const pon = (valor, mas) => { const h = new Date(Date.now() + horas * 3600000 + mas);
    nube.tablas.app_state = [{ user_id: uno, updated_at: h.toISOString(), data: { ...base, _savedAt: +h, _historyOwner: uno, accounts: [{ id: "otro1", ent: "efectivo", name: "Efectivo", value: valor, role: "fijos" }] } }]; };
  pon(50, 0); await recarga(page); await expect.poll(async () => (await local(page)).cuentas, { timeout: 15_000 }).toEqual(["efectivo:30", "efectivo:50"]);
  expect(enNube(nube, uno)).toEqual(["efectivo:50"]);
  pon(60, 1000); await recarga(page); const suyas = ["efectivo:30", "efectivo:60"];
  await expect.poll(async () => (await local(page)).cuentas, { timeout: 15_000 }).toEqual(suyas);
  await conRed(); await recarga(page);
  await expect.poll(() => enNube(nube, uno), { timeout: 15_000 }).toEqual(suyas);
  const c2 = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", baseURL: test.info().project.use.baseURL });
  await nubeFalsa(c2, nube); const p2 = await c2.newPage(); await p2.goto("/"); await lista(p2); await entrar(p2, UNO);
  await expect.poll(async () => (await local(p2)).cuentas, { timeout: 15_000 }).toEqual(suyas);
  expect((await local(page)).cuentas).toEqual(suyas); await c2.close();
});

/* La base de la última lectura es de quien la leyó. Una invitada que miraba esta cartera deja la suya con los
 * datos de la dueña: si luego entra la dueña y ya no hay fila, esa base ajena no vale y se guarda la propia. */
test("cuenta sin fila con la base de otra persona: la fila la crea otro móvil y están las dos partes", async ({ page, context }) => {
  const nube = await nubeFalsa(context), conRed = await sinSubir(context);
  await alta(page, UNO); const uno = idDe(nube, UNO); await efectivo(page, 30);
  await expect.poll(async () => (await local(page)).cuentas).toEqual(["efectivo:30"]); await page.waitForTimeout(1500);
  await page.evaluate((otra) => { const s = JSON.parse(localStorage.getItem("micartera_v3")); s._stateSync = { ...s._stateSync, owner: otra }; localStorage.setItem("micartera_v3", JSON.stringify(s)); }, ID2);
  await page.reload(); await lista(page); await page.waitForTimeout(3500); // se vuelve a leer que no hay fila
  const data = await page.evaluate(() => slimForCloud(loadState())), h = new Date(Date.now() + 3600000); delete data.obAbsorbedConfirmed;
  Object.assign(data, { _savedAt: +h, _historyOwner: uno, accounts: [{ id: "otro1", ent: "efectivo", name: "Efectivo", value: 50, role: "fijos" }] });
  nube.tablas.app_state = [{ user_id: uno, data, updated_at: h.toISOString() }];
  await conRed(); await recarga(page);
  await expect.poll(async () => (await local(page)).cuentas, { timeout: 15_000 }).toEqual(["efectivo:30", "efectivo:50"]);
  await expect.poll(() => enNube(nube, uno), { timeout: 15_000 }).toEqual(["efectivo:30", "efectivo:50"]);
});

/* Dos móviles de verdad estrenan la misma cuenta sin cobertura: 5 en uno y 10 en otro son 15, una vez. */
for (const primero of [0, 1]) test("5 y 10 en dos móviles que estrenan la cuenta son 15, abra antes el " + (primero + 1), async ({ browser }) => {
  const ops = { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", baseURL: test.info().project.use.baseURL };
  const cs = [await browser.newContext(ops), await browser.newContext(ops)], nube = await nubeFalsa(cs[0]); await nubeFalsa(cs[1], nube);
  const ps = [await cs[0].newPage(), await cs[1].newPage()], redes = [await sinSubir(cs[0]), await sinSubir(cs[1])];
  await alta(ps[0], UNO); const uno = idDe(nube, UNO);
  await ps[1].goto("/"); await lista(ps[1]); await entrar(ps[1], UNO);
  if (await saltar(ps[1]).count()) await empieza(ps[1]);
  await efectivo(ps[0], 5); await efectivo(ps[1], 10);
  await expect.poll(async () => (await local(ps[0])).cuentas).toEqual(["efectivo:5"]);
  await expect.poll(async () => (await local(ps[1])).cuentas).toEqual(["efectivo:10"]);
  expect(nube.tablas.app_state || []).toEqual([]);
  const orden = [primero, 1 - primero], suyas = ["efectivo:10", "efectivo:5"];
  await redes[0](); await redes[1]();
  for (let i = 0; i < 3; i++) for (const k of orden) await recarga(ps[k]);
  for (const p of ps) await expect.poll(async () => (await local(p)).cuentas, { timeout: 15_000 }).toEqual(suyas);
  expect(enNube(nube, uno)).toEqual(suyas);
  for (const c of cs) await c.close();
});

/* Brókers: la sesión vive en el móvil y no en la cuenta. Con otra cuenta dentro ni se usa ni se enseña, y
 * tampoco se cierra ni se borra: al volver su dueño sigue donde estaba (13/12/2026). */
const TEL1 = "+34600000000", DISP1 = "disp-de-la-uno";
async function conBrokers(page, context, conectado) {
  await context.addInitScript((conectado) => {
    const pide = (k, r) => async (a) => { const l = JSON.parse(localStorage.getItem("_e2e_puente") || "[]"); l.push(k); localStorage.setItem("_e2e_puente", JSON.stringify(l)); return typeof r === "function" ? r(a) : r; };
    window.Capacitor = { isNativePlatform: () => false, Plugins: {
      TradeRepublic: { status: async () => ({ connected: conectado }), login: pide("tr.login", { ok: true, api: "v1", flow: "code", processId: "p" }), verify: pide("tr.verify", { ok: true }),
        sync: pide("tr.sync", { ok: true, cash: 777, positions: [{ isin: "IE00SECRETO", name: "Fondo de la uno", shares: 3, value: 345, cost: 300 }] }), logout: pide("tr.logout", { ok: true }) },
      MyInvestorCreds: { status: async () => ({ saved: true }), save: pide("mi.save", { ok: true }), clear: pide("mi.clear", { ok: true }),
        login: pide("mi.login", { status: 200, data: { payload: { data: { accessToken: "token-de-la-uno", refreshToken: "r" } } } }) } } };
  }, conectado);
  const nube = await conUno(page, context, true);
  nube.edge = [];
  await context.route(/functions\/v1\//, (r) => { if (r.request().method() === "OPTIONS") return r.fallback();
    nube.edge.push(r.request().url().split("/functions/v1/")[1] + " " + r.request().postData());
    return r.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" }, body: "{}" }); });
  nube.tablas.myinvestor_links = [{ user_id: ID2, status: "expired", device_id: "disp-dos" }];
  await page.evaluate(([tel, disp]) => { const p = { mc_tr_phone: tel, _trAuthExpired: "1", _miExpired: "1", _miDeviceId: disp, _miLoginAt: "1" };
    Object.keys(p).forEach((k) => localStorage.setItem(k, p[k])); }, [TEL1, DISP1]);
  return nube;
}
const marcas = (page) => page.evaluate(() => ["mc_tr_phone", "_trAuthExpired", "_miDeviceId", "_miLoginAt"].map((k) => localStorage.getItem(k)));
const puente = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("_e2e_puente") || "[]"));
async function fichaTR(page) { // Mis bancos → Trade Republic
  await cierraAvisos(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: "trade_republic" } })));
  const f = page.locator('.bk-ficha [data-broker-flow="trade_republic"]');
  await expect(f).toBeVisible();
  return f;
}

test("las sesiones de bróker y el teléfono de la 1 no pasan a la 2, y al volver la 1 siguen", async ({ page, context }) => {
  await conBrokers(page, context, false); // con el puente conectado, la app quita sola la marca de caducada
  const suyas = [TEL1, "1", DISP1, "1"];
  await salir(page); await entrar(page, UNO);
  expect(await marcas(page), "la misma cuenta conserva las suyas").toEqual(suyas);
  await salir(page); await entrar(page, DOS);
  const dos = await marcas(page);
  expect([dos[0], dos[1], dos[3]], "la 2 no hereda ninguna").toEqual([null, null, null]);
  expect(dos[2]).not.toBe(DISP1);
  await recarga(page);
  expect((await marcas(page))[0]).toBe(null);
  await salir(page); await entrar(page, UNO);
  expect(await marcas(page), "al volver la 1 siguen").toEqual(suyas);
  expect((await puente(page)).filter((x) => /logout|clear/.test(x)), "y nadie las cerró").toEqual([]);
});

test("con la 2 dentro, nada del bróker de la 1 llega a su pantalla ni a su nube", async ({ page, context }) => {
  const nube = await conBrokers(page, context, true);
  await salir(page);
  const antes = (await puente(page)).length; nube.edge.length = 0;
  await entrar(page, DOS); await recarga(page); await page.waitForTimeout(4000);
  await cierraAvisos(page); await pestana(page, "cartera");
  await expect(page.locator('[data-bs-chip="trade_republic"]'), "ni el aviso de sesión caducada").toHaveCount(0);
  const tr = await fichaTR(page);
  await expect(tr.locator('input[type="tel"]'), "la ficha está sin conectar y sin teléfono").toHaveValue("");
  await expect(page.locator("body")).not.toContainText("Fondo de la uno");
  expect((await puente(page)).slice(antes), "no se usa ninguna sesión guardada").toEqual([]);
  const suyo = JSON.stringify([nube.edge, Object.values(nube.tablas).flat().filter((f) => f.user_id === ID2)]);
  for (const x of [TEL1.slice(3), DISP1, "token-de-la-uno", "SECRETO", "777"]) expect(suyo, x).not.toContain(x);
  // Si la 2 conecta su propio Trade Republic, la sesión del móvil pasa a ser suya y la 1 no la usa al volver.
  await tr.locator('input[type="tel"]').fill("600000001"); await tr.locator('input[type="password"]').fill("1234");
  await tr.getByRole("button", { name: "Conectar", exact: true }).click();
  await tr.locator("input").last().fill("1234"); await tr.locator("button.btn-primary").first().click();
  await expect.poll(async () => (await puente(page)).slice(antes)).toEqual(["tr.login", "tr.verify", "tr.sync"]);
  await recarga(page); await salir(page); await entrar(page, UNO);
  expect((await marcas(page))[0]).toBe(TEL1);
  await expect((await fichaTR(page)).locator('input[type="tel"]'), "la 1 ve la suya sin conectar").toHaveValue(TEL1);
});

test("borrar la cuenta borra también su copia apartada del móvil, y no vuelve a apartarse", async ({ page, context }) => {
  const nube = await conUno(page, context, false), uno = idDe(nube, UNO);
  await context.route(/functions\/v1\/delete-account/, (r) => r.request().method() === "OPTIONS" ? r.fallback()
    : r.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" }, body: '{"ok":true}' }));
  const copia = () => page.evaluate((id) => { const c = (JSON.parse(localStorage.getItem("micartera_v3_apartado") || "{}"))[id];
    return c ? [(c.accounts || []).length, (c.expenses || []).length] : [0, 0]; }, uno);
  await salir(page); await entrar(page, DOS);
  expect(await copia(), "la 1 está apartada con lo suyo").toEqual([1, 1]);
  await salir(page); await entrar(page, UNO);
  await perfil(page);
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  await abreTuCuenta(page);
  await page.locator("button:visible", { hasText: "Borrar mi cuenta" }).last().click();
  await page.getByText("Sí, borrar todo").last().click();
  await page.locator('.tabsheet input[type="password"]').fill(CLAVE);
  await page.locator(".tabsheet button", { hasText: "Sí, borrar todo" }).click();
  await expect.poll(() => sesiones(page)).toBe(0);
  await expect.poll(copia, "su copia se va con la cuenta").toEqual([0, 0]);
  await page.waitForTimeout(1500);
  await entrar(page, DOS);
  expect(await copia(), "ni se vuelve a apartar al entrar otra").toEqual([0, 0]);
  expect((await local(page)).cuentas).toEqual([]);
});

/* Las pestañas que no se ven se ponen al día un poco después (`PaginaAparte`), y al cambiar de cuenta eso no vale: ni un
   instante puede quedar una con el dinero de la anterior cuando otra ya es de quien entra (24/12/2026). Se cambia de
   sesión sin pasar por Ajustes, como desde otra pestaña, con el dedo a medio arrastrar o con una ficha abierta. */
for (const caso of ["a medio arrastrar", "con una ficha abierta"])
  test("al cambiar de cuenta " + caso + " ninguna pestaña se queda con lo de la anterior", async ({ page, context }) => {
    const nube = await conUno(page, context, true), dedo = await context.newCDPSession(page), ficha = caso !== "a medio arrastrar";
    for (const tour of ["plan", "cartera", "gastos"]) { await cierraAvisos(page); await pestana(page, tour); await page.waitForTimeout(800); }
    if (ficha) { await pestana(page, "cartera"); await raiz(page).locator("[data-account-id]").first().click(); await expect(page.locator(".v4-sheet-back")).toBeVisible(); }
    else { // de Gastos hacia Plan, y el dedo se queda puesto
      const toca = (type, x) => dedo.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x, y: 200 }] });
      await toca("touchStart", 320); for (let x = 300; x >= 160; x -= 20) { await toca("touchMove", x); await page.waitForTimeout(16); }
      expect(await page.locator(".track").evaluate((el) => Math.round(new DOMMatrix(getComputedStyle(el).transform).m41 / innerWidth * 10) / 10 % 1), "premisa: a medio camino").not.toBe(0);
    }
    await page.evaluate(() => {
      // De Gastos, el total: su lista de categorías espera a las lápidas unos ms por su cuenta, y eso es de antes.
      const con = window.__con = [], mira = () => { con.push([...document.querySelectorAll(".page[data-pag]")]
        .filter((x) => (x.dataset.pag === "gastos" ? /^Tus gastos12,00/ : /80,00/).test(x.textContent)).map((x) => x.dataset.pag).join()); };
      mira(); new MutationObserver(mira).observe(document.querySelector(".track"), { subtree: true, childList: true, characterData: true });
    });
    await dedo.send("Emulation.setCPUThrottlingRate", { rate: 6 }); // como un móvil: aquí el hueco dura
    await page.evaluate(([mail, clave]) => cloud.signInPassword(mail, clave), [DOS, CLAVE]);
    await expect.poll(async () => (await local(page)).dueno, { timeout: 30_000 }).toBe(ID2);
    await page.waitForTimeout(3000);
    const con = await page.evaluate(() => window.__con);
    expect(con[0], "premisa: el dinero de la 1 estaba delante y detrás").toBe("dash,gastos,cartera");
    expect([...new Set(con)], "o todas o ninguna").toEqual(["dash,gastos,cartera", ""]);
    if (ficha) await expect(page.locator(".v4-sheet-back", { hasText: "80,00" })).toHaveCount(0);
    else await dedo.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    expect(enNube(nube, ID2)).toEqual(["efectivo:25"]); expect(gastosNube(nube, ID2)).toEqual([]);
  });
// La Ayuda y el informe van en ficheros aparte (23/12/2026): lo que tocó la 1 y llega con la sesión cerrada no se abre.
for (const [que, fichero, listo] of [["la Ayuda", "ayuda", "HelpAssistant"], ["el informe del mes", "informe", "informeMes"]])
  test("tocar " + que + " y cerrar la sesión antes de que llegue: no se abre", async ({ page, context }) => {
    const pedidas = []; let suelto = false;
    await page.route(new RegExp("/" + fichero + "\\.js"), (r) => suelto ? r.continue() : void pedidas.push(r));
    await conUno(page, context, false); await cierraAvisos(page); await pestana(page, "inicio"); await page.waitForTimeout(800);
    if (fichero === "ayuda") await page.locator(".page-live .ardilla").tap();
    let toque = Date.now();
    await raiz(page).locator(".v4-avatar").first().tap();
    await page.getByRole("button", { name: /Ajustes/ }).first().click();
    if (fichero === "informe") { toque = Date.now(); await page.locator(".set-row:visible", { hasText: "Informe del mes" }).tap(); }
    await abreTuCuenta(page);
    await page.locator("button:visible", { hasText: "Cerrar sesión" }).last().click();
    await page.locator(".tabsheet button", { hasText: "Cerrar sesión" }).click();
    await expect.poll(() => sesiones(page)).toBe(0);
    expect(Date.now() - toque, "todavía dentro de los 8 s de espera").toBeLessThan(7500);
    suelto = true; for (const r of pedidas.splice(0)) await r.continue();
    await page.waitForFunction((n) => typeof window[n] === "function", listo); await page.waitForTimeout(1500);
    await expect(page.locator('[data-sheet="help"], .askback.ask-preview')).toHaveCount(0);
  });

/* Los ensayos en seco esperan en cola a que nadie toque, y cada uno lleva dentro la cartera de cuando se pidió. Al salir de
   la cuenta con la cola llena, la ficha del gasto de la 1 se montaba ya fuera de ella (revisión del 24/12/2026). */
test("salir con hojas por ensayar vacía la cola: no se monta nada de la 1, no se escribe y su saldo sigue igual", async ({ page, context }) => {
  const nube = await conUno(page, context, false), nubeAntes = [enNube(nube, idDe(nube, UNO)), gastosNube(nube, idDe(nube, UNO))];
  // Un dedo puesto (solo para la ventana, no mueve nada) deja los ensayos esperando.
  await page.addInitScript(() => {
    window.__dedo = (n) => { const e = new Event(n ? "touchstart" : "touchend"); e.touches = Array(n).fill({}); window.dispatchEvent(e); };
    window.__montados = [];
    document.addEventListener("DOMContentLoaded", () => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.nodeType === 1 && !document.documentElement.classList.contains("sheet-open") && n.querySelector('[data-testid="exp-bank"]')) window.__montados.push("ficha");
    }))).observe(document.body, { childList: true }));
  });
  await page.reload(); await lista(page); await page.evaluate(() => window.__dedo(1));
  await cierraAvisos(page); await pestana(page, "gastos");
  const cola = () => page.evaluate(() => _mcEnsayos.length);
  await expect.poll(cola, { timeout: 20_000 }).toBe(2);
  const antes = await local(page);
  expect([antes.cuentas, importes(antes)]).toEqual([["efectivo:80"], [12]]);
  await salir(page);
  const subidas = []; page.on("request", (r) => { if (/PATCH|POST|DELETE|PUT/.test(r.method()) && /rest\/v1/.test(r.url())) subidas.push(r.url()); });
  expect(await cola(), "la cola seguía con las hojas de la 1").toBe(0);
  await page.evaluate(() => window.__dedo(0));
  await page.waitForTimeout(8000);
  expect(await page.evaluate(() => window.__montados)).toEqual([]);
  expect(subidas).toEqual([]);
  expect([enNube(nube, idDe(nube, UNO)), gastosNube(nube, idDe(nube, UNO))]).toEqual(nubeAntes);
  await entrar(page, UNO);
  const l = await local(page);
  expect([l.cuentas, l.gastos]).toEqual([antes.cuentas, antes.gastos]);
});

// Y al revés: lo que quedó por ensayar sin haber entrado en ninguna cuenta tampoco vale para la que entra.
test("entrar con hojas por ensayar de la cartera sin cuenta las tira, y la cartera pasa entera a la que entra", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE });
  await page.goto("/"); await lista(page); await empieza(page); await efectivo(page, 30); await apunta(page, 12);
  await expect.poll(async () => importes(await local(page))).toEqual([12]);
  await page.addInitScript(() => { window.__dedo = (n) => { const e = new Event(n ? "touchstart" : "touchend"); e.touches = Array(n).fill({}); window.dispatchEvent(e); }; });
  await hojaCerrada(page); await page.reload(); await lista(page); await page.evaluate(() => window.__dedo(1));
  await cierraAvisos(page); await pestana(page, "gastos");
  await expect.poll(() => page.evaluate(() => _mcEnsayos.length), { timeout: 20_000 }).toBeGreaterThan(0);
  await page.evaluate(() => { window.__viejos = _mcEnsayos.slice(); });
  expect((await local(page)).dueno).toBe(null);
  await entrar(page, DOS);
  expect(await page.evaluate(() => _mcEnsayos.filter((x) => window.__viejos.includes(x)).length), "la cola seguía con las hojas de antes de entrar").toBe(0);
  await page.evaluate(() => window.__dedo(0));
  const l = await local(page);
  expect([l.dueno, l.cuentas, importes(l)]).toEqual([ID2, ["efectivo:30"], [12]]);
  await expect.poll(() => [enNube(nube, ID2), gastosNube(nube, ID2).length]).toEqual([["efectivo:30"], 1]);
});
