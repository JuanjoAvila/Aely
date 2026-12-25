import { test, expect } from "@playwright/test";
import { dismissNews } from "./fixtures.mjs";

/* «TU PRESUPUESTO DEL MES», ABIERTA MIENTRAS LLEGA UNA LECTURA (23/12/2026). En la 4.26.337 y la 338 el botón «Usar» seguía a los
   datos, pero el contador se quedaba en la cifra de al abrir, y «Guardar» la guardaba: un límite que la app acababa de retirar.
   Nada entra a mano en el estado: la app y supabase-js son los de verdad, y lo inventado es la sesión y lo que contesta la red. La
   lectura entra por los dos caminos que tiene: el banco (`bank-sync`, la que sale sola al volver tras 6 h) y la tabla de gastos (lo
   que ya leyó otro móvil, al volver a primer plano). Primero se compara con lo que enseña la propia hoja y al final con la cifra
   exacta, para que una cuenta distinta no se confunda con este fallo. Personas, empresas e importes inventados. */
const OWNER = "33333333-3333-4333-8333-333333333333";
const AHORA = Date.parse("2026-11-21T11:00:00Z"), H = 3600e3;
const ANA = "ANA EJEMPLO PRUEBA";
const copia = (x) => JSON.parse(JSON.stringify(x));
const uid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const fila = (n, ent, ymd, importe, comercio, cat, nota = null) => ({ id: uid(n), user_id: OWNER, fecha: ymd + "T12:00:00+00:00", importe, comercio, cat,
  source: `ob:${ent}#refS${n}#acc${ent === "caixabank" ? "CX-1" : "TR-1"}`, nota, nota_edit: false, no_card: false, importe_orig: null, divisa: null, ob_name: comercio, ingest_event_id: null });
const nomina = (n, ymd, importe = -2100) => fila(n, "caixabank", ymd, importe, "NOMINA ACME SL", "ingreso");
const SEP = nomina(1, "2026-09-12"), OCT = nomina(2, "2026-10-12"), NOV = nomina(3, "2026-11-12");
const LLEGA = fila(4, "trade_republic", "2026-11-13", -1500, ANA, "ingreso", "NOMINA");
const SALE = fila(5, "caixabank", "2026-11-13", 1500, "TRANSFERENCIA A TRADE REPUBLIC", "otros");
const tx = (r) => ({ ext_id: "S" + Number(r.id.slice(-12)), date: r.fecha.slice(0, 10), amount: r.importe, merchant: r.comercio, note: r.nota || "", status: "BOOK" });
const banco = (cx, tr) => ({ ok: true, links: [["CaixaBank", "CX-1", cx], ["Trade Republic", "TR-1", tr]].map(([aspsp, cuenta, filas]) => ({ aspsp, ok: true,
  accounts: [{ uid: cuenta, ok: true, balances: [], transactions: filas.map(tx) }] })) });
const estado = (budget) => ({ fx: 1, budget, monthStartNet: 2000, hasBankLink: true, lastBankSync: AHORA - H,
  accounts: [{ id: "cx", ent: "caixabank", name: "Cuenta nómina", value: 1000, role: "ambos", spendFrom: true }, { id: "tr", ent: "trade_republic", name: "Efectivo", value: 1000, role: "diario", spendFrom: true }],
  fixed: [{ id: "r1", name: "Alquiler sintético", amount: 640, day: 25, freq: "mes", account: "caixabank" }],
  investments: [], assets: [], debts: [], flows: [], oneoffs: [], aportaciones: [], reservaLog: [], goals: [], shared: [], expenses: [], history: [], catOverrides: {}, obAccounts: [], obLabels: {}, verNotes: [], bankTx: [], deleted: [],
  settings: { autoPrices: false, theme: "green", lang: "es", globito: true, reservaRules: [], expenseBanks: ["caixabank", "trade_republic"], profile: { fullName: "Ana Ejemplo Prueba" } },
  onboarded: true, tourSeen: true, setupHint: false, _dataVer: 6, _savedAt: AHORA - 600e3, lastBackup: AHORA, trAnchor: "2026-11" });

/* Las cuatro lecturas. `antes` es lo que hay en la nube al abrir; `si`, que ya contestó «es la misma nómina» del traspaso. `llega`
   cambia lo que contestará la red, y `banco` dice por qué camino se lee. `propone` y `queda` son las cifras exactas, al final. */
const SUBE = nomina(3, "2026-11-12", -2200);
const LECTURAS = {
  "el banco trae la nómina de este mes, más alta": { banco: true, antes: [SEP, OCT], llega: (n) => { n.banco = banco([SUBE], []); }, propone: 1040, queda: 1120, cambia: true },
  "otro móvil corrigió la nómina": { antes: [SEP, OCT, NOV], llega: (n) => { n.gastos.find((r) => r.id === NOV.id).importe = -2200; }, propone: 1040, queda: 1120, cambia: true },
  "el banco trae un traspaso que puede ser la nómina": { banco: true, antes: [SEP, OCT, NOV], llega: (n) => { n.banco = banco([SALE], [LLEGA]); }, propone: 1040, queda: 700 },
  "cambia el importe del traspaso ya contestado": { si: true, antes: [SEP, OCT, NOV, LLEGA, SALE], llega: (n) => { n.gastos.find((r) => r.id === LLEGA.id).importe = -1800; }, propone: 1040, queda: 700 },
};

// Los filtros de PostgREST que usa la app en estas tablas. Uno que no conozca es un error, no «todas las filas».
const casa = (url, r) => [...url.searchParams].every(([k, v]) => {
  if (["select", "order", "limit", "on_conflict", "columns", "offset"].includes(k)) return true;
  const [, op, val] = /^(\w+)\.(.*)$/s.exec(v) || [], x = r[k];
  if (op === "eq") return k === "fecha" ? Date.parse(x) === Date.parse(val) : String(x) === val;
  if (op === "lt") return x < val;
  if (op === "is") return x == null;
  if (op === "in") return val.slice(1, -1).split(",").map((y) => y.replace(/^"|"$/g, "")).includes(String(x));
  throw new Error("filtro sin simular: " + k + "=" + v);
});
const TERNA = (r) => [Date.parse(r.fecha), Number(r.importe), r.comercio].join("|");
function contesta(nube, req) {
  const url = new URL(req.url()), tabla = url.pathname.split("/").at(-1), m = req.method(), body = req.postData() ? req.postDataJSON() : null;
  if (url.pathname.startsWith("/functions/v1/")) {
    if (tabla !== "bank-sync") return [200, {}];
    nube.leido++;
    return [200, nube.banco];
  }
  if (url.pathname.includes("/rpc/")) return [404, { code: "PGRST202", message: "Could not find the function" }];
  if (tabla === "app_state") {
    if (m === "GET") return [200, [copia(nube.estado)]];
    if (m === "PATCH" && casa(url, nube.estado)) { Object.assign(nube.estado, copia(body)); return [200, [{ updated_at: nube.estado.updated_at }]]; }
    return m === "PATCH" ? [200, []] : [409, { code: "23505", message: "Synthetic unique user_id" }];
  }
  if (tabla === "expenses") {
    if (m === "GET") return [200, nube.gastos.filter((r) => casa(url, r)).sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, Number(url.searchParams.get("limit") || 1000))];
    if (m === "POST") {
      const altas = [].concat(body).filter((r) => !nube.gastos.some((x) => TERNA(x) === TERNA(r)));
      // Lo que se perdona es repetir la terna; un id repetido con otra terna lo rechaza la clave primaria, como en Postgres.
      if (altas.some((r) => nube.gastos.some((x) => x.id === r.id))) return [409, { code: "23505", message: "Synthetic duplicate key expenses_pkey" }];
      altas.forEach((r) => nube.gastos.push(copia(r)));
      return [201, altas.map((r) => ({ id: r.id }))];
    }
    const suyas = nube.gastos.filter((r) => casa(url, r));
    if (m === "PATCH") suyas.forEach((r) => Object.assign(r, copia(body)));
    else nube.gastos = nube.gastos.filter((r) => !suyas.includes(r));
    return [200, copia(suyas)];
  }
  return [200, []];
}

async function movil(browser, baseURL, nube) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, timezoneId: "Europe/Madrid", locale: "es-ES", serviceWorkers: "block" });
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (!url.hostname.endsWith(".supabase.co")) return route.abort();
    let r;
    try { r = contesta(nube, route.request()); } catch (e) { nube.errores.push(e.message); r = [500, { message: e.message }]; }
    await route.fulfill({ status: r[0], contentType: "application/json", body: JSON.stringify(r[1]) });
  });
  await ctx.addInitScript(({ local, owner }) => {
    let lib; const session = { access_token: "synthetic-only", expires_at: 4102444800, user: { id: owner } };
    Object.defineProperty(window, "supabase", { configurable: true, get: () => lib, set: (v) => {
      lib = !v?.createClient ? v : { ...v, createClient: (url, key) => {
        const c = v.createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
        c.auth.getSession = async () => ({ data: { session }, error: null });
        c.auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() {} } } });
        return c;
      } };
    } });
    if (!localStorage.getItem("__sembrado")) { localStorage.setItem("micartera_v3", JSON.stringify(local)); localStorage.setItem("__sembrado", "1"); }
    localStorage.setItem("_seenVersion", "dev");
    ["dash", "metas", "gastos", "fijos", "inv"].forEach((k) => localStorage.setItem("_coach_" + k, "1"));
  }, { local: copia(nube.estado.data), owner: OWNER });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => nube.errores.push(e.message));
  await page.clock.install({ time: new Date(nube.ahora) });
  await page.goto(baseURL + "/");
  await lista(page, nube.gastos.length);
  return page;
}
const guardados = (page) => page.evaluate(() => (loadState().expenses || []).length);
async function lista(page, gastos) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await expect.poll(() => guardados(page), { timeout: 15_000 }).toBe(gastos);
}

const hoja = (page) => page.locator(".v4-budget-sheet");
const chip = (page) => hoja(page).getByTestId("budget-sheet-sugerido");
const euros = (s) => Number(String(s).replace(/\D/g, ""));
const contador = async (page) => euros(await hoja(page).locator(".v4-ob-stepper .serif").textContent());
const abreHoja = async (page) => {
  // Con la máquina lenta, el clic desplaza Inicio y la barra se esconde, como al bajar: se vuelve arriba (24/12).
  await page.evaluate(() => document.querySelectorAll(".page").forEach((p) => { p.scrollTop = 0; }));
  await expect(page.locator(".botnav")).not.toHaveClass(/botnav-hidden/);
  await page.locator('.botnav-tab[data-tour="inicio"]').click();
  await page.getByRole("button", { name: "Ponle un presupuesto" }).or(page.locator(".v4-budget")).first().click();
  await expect(hoja(page)).toBeVisible();
};
const presupuesto = (page) => page.evaluate(() => loadState().budget);

/* Abre la app con lo de antes y la hoja, hace `toca`, y trae la lectura volviendo a primer plano. Devuelve lo que se veía antes. */
async function conHojaAbierta(browser, baseURL, L, budget, toca) {
  const nube = { ahora: AHORA, estado: { user_id: OWNER, data: estado(budget), updated_at: "2026-11-21T10:00:00.000Z" }, gastos: copia(L.antes), banco: banco([], []), leido: 0, errores: [] };
  const page = await movil(browser, baseURL, nube);
  if (L.si) {
    await page.locator('.botnav-tab[data-tour="gastos"]').click();
    await page.getByTestId("nomina-si").click();
    await expect(page.getByTestId("nomina-pregunta")).toHaveCount(0);
  }
  await abreHoja(page);
  await expect(chip(page)).toBeVisible();
  const propuesta = euros(await chip(page).textContent());
  if (toca) await toca(page);
  const antes = await contador(page), leido = nube.leido;
  await page.evaluate(() => { window.__sinRecargar = 1; });
  L.llega(nube);
  if (L.banco) { nube.ahora = AHORA + 6 * H; await page.clock.setSystemTime(new Date(nube.ahora)); }
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  // La lectura ha llegado cuando el botón «Usar» cambia o se va: en la 338 eso ya pasaba.
  if (L.cambia) await expect.poll(async () => euros(await chip(page).textContent()), { timeout: 20_000 }).not.toBe(propuesta);
  else await expect(chip(page)).toHaveCount(0, { timeout: 20_000 });
  expect(nube.leido - leido, "solo una lectura del banco, y solo por ese camino").toBe(L.banco ? 1 : 0);
  return { nube, page, propuesta, antes };
}
// «Guardar», y la misma cifra en el móvil, en la nube, al reabrir la hoja y al reabrir la app.
async function guardaYReabre({ nube, page }, cifra) {
  expect(await page.evaluate(() => window.__sinRecargar), "sin recargar").toBe(1);
  await hoja(page).getByRole("button", { name: "Guardar" }).click();
  await expect(hoja(page)).toHaveCount(0);
  await expect.poll(() => presupuesto(page)).toBe(cifra);
  await expect.poll(() => nube.estado.data.budget, { timeout: 15_000 }).toBe(cifra);
  await abreHoja(page);
  await expect.poll(() => contador(page)).toBe(cifra);
  await page.reload();
  await lista(page, nube.gastos.length);
  await abreHoja(page);
  await expect.poll(() => contador(page)).toBe(cifra);
  expect(nube.errores).toEqual([]);
}
// Otro móvil que entra ahora, con lo mismo en la nube, y abre la hoja por primera vez.
async function hojaNueva(browser, baseURL, nube, gastos) {
  await expect.poll(() => nube.gastos.length, { timeout: 15_000 }).toBe(gastos);
  const page = await movil(browser, baseURL, nube);
  await abreHoja(page);
  const sale = { chip: await chip(page).count(), cifra: await contador(page) };
  await page.context().close();
  return sale;
}

for (const [caso, L] of Object.entries(LECTURAS)) test(`★ sin tocar nada, ${caso}: ${L.cambia ? "se ve y se guarda la propuesta nueva" : "sin propuesta, se ve y se guarda lo de una hoja recién abierta"}`, async ({ browser, baseURL }) => {
  const x = await conHojaAbierta(browser, baseURL, L, 0);
  expect(x.antes).toBe(x.propuesta);
  const debe = L.cambia ? euros(await chip(x.page).textContent()) : null;
  const nueva = debe == null ? await hojaNueva(browser, baseURL, x.nube, 5) : { chip: 1, cifra: debe };
  expect(nueva.chip).toBe(L.cambia ? 1 : 0);
  // `soft`: si el contador se queda viejo, que se vea también qué se guarda.
  expect.soft(await contador(x.page), "el contador, tras la lectura").toBe(nueva.cifra);
  if (L.cambia) await expect.soft(chip(x.page)).toHaveAttribute("aria-pressed", "true");
  await guardaYReabre(x, nueva.cifra);
  expect([x.propuesta, nueva.cifra]).toEqual([L.propone, L.queda]);
});

const [CAMBIA, , , RETIRA] = Object.keys(LECTURAS);
const TOQUES = {
  "+": [50, (page) => hoja(page).getByRole("button", { name: "+", exact: true }).click()],
  "−": [-50, (page) => hoja(page).getByRole("button", { name: "−", exact: true }).click()],
  "«Usar»": [0, (page) => chip(page).click()],
};
for (const caso of [CAMBIA, RETIRA]) for (const [toque, [mas, toca]] of Object.entries(TOQUES)) test(`con ${toque} ya tocado se respeta lo elegido: ${caso}`, async ({ browser, baseURL }) => {
  const x = await conHojaAbierta(browser, baseURL, LECTURAS[caso], 0, toca);
  expect(x.antes).toBe(x.propuesta + mas);
  expect(await contador(x.page), "el contador, tras la lectura").toBe(x.antes);
  await guardaYReabre(x, x.antes);
});

for (const caso of [CAMBIA, RETIRA]) test(`con presupuesto guardado, la lectura no lo mueve: ${caso}`, async ({ browser, baseURL }) => {
  const x = await conHojaAbierta(browser, baseURL, LECTURAS[caso], 900);
  expect(x.antes).toBe(900);
  expect(await contador(x.page), "el contador, tras la lectura").toBe(900);
  expect(await presupuesto(x.page)).toBe(900);
  await guardaYReabre(x, 900);
});
