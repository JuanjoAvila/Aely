/* DOS CORREOS, UNA CARTERA (R11, docs/ios/CARTERA-COMPARTIDA.md §8-§9 P6; 05/12/2026).
 * A es la titular (uid X); B entra con OTRO correo (uid Y) y `datos_mi_dueno` le devuelve X, asi que
 * su app manda `x-aely-datos: X` y lee/escribe la cartera de X. La nube es de este fichero (en memoria,
 * compartida por los dos contextos, con el CAS por `updated_at` y una RLS de juguete: solo ve la fila
 * de X quien lleva la cabecera, o X mismo). Nunca la BD real. Distinto de e2e/dos-moviles-convergen
 * (mismo uid en los dos moviles): aqui la identidad cambia. Cae si B deja de delegar en X (`mcDataUid`,
 * cabecera `x-aely-datos`) y escribe en su cartera, y vigila que nadie pise ni duplique lo del otro. El
 * `!sinBase` de localNewer NO lo cubre este (con la delegacion bien, B nunca llega a ganar): es de
 * e2e/invitada-base-de-x.
 * Corre en iPhone y, con MC_IOS_IPAD=1, en iPad (`--project=webkit-ipad`). */
import { test, expect } from "@playwright/test";
import { dismissNews } from "../e2e/fixtures.mjs";
import { writeFile } from "node:fs/promises";
const X = "33333333-3333-4333-8333-333333333333", Y = "44444444-4444-4444-8444-444444444444";
const PEEK_MS = 45000, PEEK_TEST_MS = 1500;
const copy = (o) => JSON.parse(JSON.stringify(o));
function seed(owner, extra) {
  const now = new Date();
  return Object.assign({ fx: 1, budget: 500, monthStartNet: 3000,
    accounts: [{ id: "x", name: "Cuenta X", ent: "sabadell", value: 1000, role: "diario", spendFrom: true }],
    investments: [], assets: [], debts: [], fixed: [], flows: [], oneoffs: [], aportaciones: [], goals: [], shared: [], expenses: [], history: [], catOverrides: {}, obAccounts: [], obLabels: {}, verNotes: [],
    settings: { autoPrices: false, theme: "green", lang: "es", reservaRules: [] }, onboarded: true, tourSeen: true, setupHint: false, _dataVer: 6,
    _savedAt: Date.now() - 600000, lastBackup: Date.now(), trAnchor: now.toISOString().slice(0, 7), reservaLog: [], _historyOwner: owner }, extra || {});
}
async function dosCorreos(browser, baseURL, info) {
  const nube = { row: { user_id: X, data: seed(X), updated_at: "2026-12-05T09:00:00.000Z" }, gastos: [] };
  const requests = [], errors = [], contexts = [];
  const uidDe = { A: X, B: Y };
  async function answer(route, actor) {
    const req = route.request(), url = new URL(req.url()), method = req.method(), table = url.pathname.split("/").at(-1);
    const body = req.postData() ? req.postDataJSON() : null, cab = req.headers()["x-aely-datos"] || "";
    const efectivo = cab || uidDe[actor];
    const entry = { actor, table, method, select: url.searchParams.get("select"), cab, at: Date.now() }; requests.push(entry);
    let data = [], status = 200;
    const param = url.searchParams.get("user_id"), param_ok = !param || param === "eq." + efectivo;
    if (table === "app_state") {
      const row = nube.row, mia = efectivo === X;
      if (method === "GET") { const sel = entry.select || ""; data = row && mia && param_ok ? [Object.fromEntries(sel.split(",").map((k) => [k, copy(row[k])]))] : []; }
      else if (method === "POST") { if (row && mia) { status = 409; data = { code: "23505", message: "dup" }; } else if (mia) { nube.row = copy(body); data = [{ updated_at: body.updated_at }]; } else { status = 403; data = { message: "rls" }; entry.rls = true; } }
      else if (method === "PATCH") {
        if (row && mia && param === "eq." + row.user_id && url.searchParams.get("updated_at") === "eq." + row.updated_at) { /* Que claves de `data` cambia cada subida: sin esto un fallo de quietud no dice quien rebota ni por que. */ entry.cambia = Object.keys(Object.assign({}, row.data, body.data)).filter((k) => JSON.stringify(row.data[k]) !== JSON.stringify(body.data && body.data[k])); nube.row = copy(body); data = [{ updated_at: body.updated_at }]; entry.ok = true; }
        else entry.conflict = true;
      } else throw Error("app_state " + method);
    } else if (table === "expenses") {
      /* Cada gasto es de su `user_id` y solo lo ve quien actúa como él, como la RLS de verdad. Antes se le
         daban TODOS a quien actuaba como X, y un gasto que B escribía en SU cartera (sin la delegación) le
         llegaba igual a A: el test seguía verde con la delegación quitada (2.ª pasada de P6, 05/12). */
      if (method === "GET") { const lt = (url.searchParams.get("id") || "").replace(/^lt./, ""); data = copy(nube.gastos).filter((g) => g.user_id === efectivo && (!lt || g.id < lt)).sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, Number(url.searchParams.get("limit")) || 1000); }
      else if (method === "POST" || method === "PATCH") {
        const filas = Array.isArray(body) ? body : [body];
        if (filas.some((f) => f.user_id && f.user_id !== efectivo)) { status = 403; data = { message: "rls" }; entry.rls = true; }
        else {
          for (const f of filas) { const g = Object.assign({}, f, { user_id: efectivo }); const i = nube.gastos.findIndex((q) => q.id === g.id); if (i >= 0) nube.gastos[i] = Object.assign(nube.gastos[i], g); else nube.gastos.push(g); }
          data = copy(filas); entry.escribe = filas.length;
        }
      } else if (method === "DELETE") { entry.borra = true; data = []; }
    }
    entry.status = status;
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
  }
  async function movil(actor, local) {
    const uso = info.project.use;
    const ctx = await browser.newContext({ viewport: uso.viewport, userAgent: uso.userAgent, isMobile: uso.isMobile, hasTouch: uso.hasTouch, deviceScaleFactor: uso.deviceScaleFactor, timezoneId: "Europe/Madrid", serviceWorkers: "block" }); contexts.push(ctx);
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url()); if (url.origin === baseURL) return route.continue();
      if (url.hostname.endsWith(".supabase.co") && url.pathname.startsWith("/rest/v1/")) {
        if (url.pathname.startsWith("/rest/v1/rpc/")) {
          const nombre = url.pathname.split("/").at(-1); requests.push({ actor, table: "rpc:" + nombre, method: "RPC", cab: "", at: Date.now() });
          if (nombre === "datos_mi_dueno") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(actor === "B" ? X : X) });
          return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ code: "PGRST202", message: "no" }) });
        }
        return answer(route, actor);
      }
      if (url.hostname.endsWith(".supabase.co") && url.pathname.startsWith("/functions/v1/")) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      return route.abort();
    });
    await ctx.addInitScript(({ local, uid, PEEK_MS, PEEK_TEST_MS }) => {
      const b64 = (o) => btoa(JSON.stringify(o)).split("=")[0].split("+").join("-").split("/").join("_");
      let lib, session = { access_token: b64({ alg: "none" }) + "." + b64({ sub: uid, exp: 4102444800 }) + ".sig", expires_at: 4102444800, user: { id: uid, email: uid.slice(0, 4) + "@example.test" } };
      Object.defineProperty(window, "supabase", { configurable: true, get: () => lib, set: (value) => { if (!value?.createClient) { lib = value; return; } lib = { ...value, createClient: (url, key, opts) => { const c = value.createClient(url, key, Object.assign({}, opts, { auth: Object.assign({}, opts && opts.auth, { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }) })); c.auth.getSession = async () => ({ data: { session }, error: null }); c.auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() {} } } }); return c; } }; } });
      if (!localStorage.getItem("__dosCorreosSeed")) { localStorage.setItem("micartera_v3", JSON.stringify(local)); localStorage.setItem("__dosCorreosSeed", "1"); }
      localStorage.setItem("_seenVersion", "dev"); ["dash", "metas", "gastos", "fijos", "inv"].forEach((k) => localStorage.setItem("_coach_" + k, "1"));
      const timeout = window.setTimeout.bind(window); window.setTimeout = (fn, delay, ...args) => timeout(fn, delay === PEEK_MS ? PEEK_TEST_MS : delay, ...args);
      window.__sinRecargar = 1;
      let vis = "visible"; Object.defineProperty(document, "visibilityState", { configurable: true, get: () => vis }); Object.defineProperty(document, "hidden", { configurable: true, get: () => vis !== "visible" });
      window.__ponVis = (v) => { vis = v; document.dispatchEvent(new Event("visibilitychange")); };
    }, { local, uid: uidDe[actor], PEEK_MS, PEEK_TEST_MS });
    const page = await ctx.newPage(); page.on("pageerror", (e) => errors.push(actor + ": " + e.message));
    await page.goto(baseURL + "/");
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
    await dismissNews(page);
    await page.waitForFunction(() => localStorage.getItem("mc_datos_dueno"), null, { timeout: 20_000 }).catch(() => {});
    return page;
  }
  async function apuntar(page, tecla) {
    await page.locator(".botnav-fab").click();
    const sheet = page.locator(".v4-sheet"); await expect(sheet).toBeVisible(); await page.waitForTimeout(600);
    await sheet.locator(".v4-keys").getByRole("button", { name: tecla, exact: true }).click();
    await sheet.locator(".v4-cta").click(); await page.waitForTimeout(900);
  }
  const alVolver = async (page) => { await page.evaluate(() => window.__ponVis("hidden")); await page.waitForTimeout(300); await page.evaluate(() => window.__ponVis("visible")); };
  const importes = (page) => page.evaluate(() => (loadState().expenses || []).map((x) => x.amount).sort((a, b) => a - b));
  /* Quietud sin ping-pong. Tras leer, A todavía corre sus arreglos de una vez (`_catRulesSeed`,
     `_fixMovInvasion2`…) y B sube lo que la fusión le cambia: medido, dos o tres subidas que se apagan solas en unos 6 s.
     La ventana fija de antes (6 s) las cazaba. Ahora: 1) asentar, hasta 6 s sin ninguna subida (un rebote
     A↔B de verdad no se apaga y agota los 45 s); 2) 20 s quietos (unas 13 vueltas del sondeo a 1,5 s)
     con como mucho UN PATCH de B, ninguno de A, ningún choque de CAS y ningún gasto nuevo. Y en TODA la prueba,
     ninguna subida de B que solo cambie el sello (`_savedAt`/`lastSync`): era la de después de cada lectura que
     fusionaba, con las confirmadas de X comparadas con la identidad (p-dc-menores, 06/12/2026). */
  const quietud = async (page) => {
    const subidas = () => requests.filter((r) => r.table === "app_state" && r.method === "PATCH");
    await expect.poll(() => Date.now() - Math.max(0, ...subidas().map((r) => r.at)), { timeout: 45_000, intervals: [500] }).toBeGreaterThan(PEEK_TEST_MS * 4);
    const t0 = Date.now(), n = nube.gastos.length; await page.waitForTimeout(20_000);
    const parches = subidas().filter((r) => r.at >= t0), ver = JSON.stringify(parches.map((r) => [r.actor, r.cambia]));
    expect(parches.filter((r) => r.conflict), "ningún choque de CAS " + ver).toHaveLength(0);
    expect(parches.filter((r) => r.actor === "A"), "A no vuelve a subir " + ver).toHaveLength(0);
    expect(parches.filter((r) => r.actor === "B").length, "B sube como mucho una vez " + ver).toBeLessThanOrEqual(1);
    expect(nube.gastos).toHaveLength(n);
    const enBlanco = subidas().filter((r) => r.actor === "B" && Array.isArray(r.cambia) && r.cambia.every((k) => k === "_savedAt" || k === "lastSync"));
    expect(enBlanco, "B no sube sin nada nuevo " + JSON.stringify(subidas().filter((r) => r.actor === "B").map((r) => r.cambia))).toHaveLength(0);
  };
  const cerrar = async () => { const ev = JSON.stringify({ gastos: nube.gastos, requests, errors }, null, 2); await writeFile(info.outputPath("evidencia.json"), ev); for (const c of contexts) await c.close(); };
  return { nube, requests, errors, movil, apuntar, alVolver, importes, quietud, cerrar };
}
test("A apunta un gasto y B (otro correo, misma cartera) lo ve en menos de 60 s; lo de B sigue entero y nadie duplica", async ({ browser, baseURL }, info) => {
  test.setTimeout(220_000);
  const h = await dosCorreos(browser, baseURL, info);
  try {
    const A = await h.movil("A", seed(X, { _stateSync: undefined }));
    const B = await h.movil("B", seed(Y, { accounts: [], _savedAt: Date.now() - 900000 }));
    // B apunta lo suyo primero (5) y espera a que suba a la cartera de X.
    await h.apuntar(B, "5");
    await expect.poll(() => h.nube.gastos.map((g) => g.importe).sort(), { timeout: 20_000 }).toEqual([5]);
    /* Aqui se baja al volver a primer plano (onVis de 11-app-main) y se vigila que convergen y que nadie
       pisa ni duplica; el «sin volver», con las dos apps abiertas, lo vigila el test de abajo. */
    await h.alVolver(A);
    await expect.poll(() => h.importes(A), { timeout: 30_000 }).toEqual([5]);
    // A apunta un 7 y B lo tiene que ver en menos de 60 s.
    const t0 = Date.now();
    await h.apuntar(A, "7");
    await expect.poll(() => h.nube.gastos.map((g) => g.importe).sort(), { timeout: 20_000 }).toEqual([5, 7]);
    await h.alVolver(B);
    await expect.poll(() => h.importes(B), { timeout: 60_000 }).toEqual([5, 7]);
    expect(Date.now() - t0).toBeLessThan(60_000);
    expect(await h.importes(A)).toEqual([5, 7]);
    // La cartera de X: sigue la cuenta de X (B nunca la pisa con su base vacia), un gasto por importe, todo a nombre de X.
    expect(h.nube.row.data.accounts.map((a) => a.id)).toEqual(["x"]);
    expect(h.nube.gastos.every((g) => g.user_id === X)).toBe(true);
    const deB = h.requests.filter((r) => r.actor === "B" && (r.table === "app_state" || r.table === "expenses"));
    expect(deB.length).toBeGreaterThan(0); expect(deB.every((r) => r.cab === X), "B manda siempre x-aely-datos de X").toBe(true);
    expect(h.requests.filter((r) => r.actor === "A" && r.cab)).toHaveLength(0);
    expect(h.requests.filter((r) => r.rls)).toHaveLength(0);
    // Quietud: sin rebotes, nada nuevo se escribe ni se duplica.
    await h.quietud(A);
    expect(await h.importes(B)).toEqual([5, 7]); expect(await h.importes(A)).toEqual([5, 7]);
    expect(await A.evaluate(() => window.__sinRecargar)).toBe(1); expect(await B.evaluate(() => window.__sinRecargar)).toBe(1);
    expect(h.errors).toEqual([]);
  } finally { await h.cerrar(); }
});
/* R11 al pie de la letra: las dos apps abiertas, sin volver a primer plano. No pasaba hasta el arreglo de
   P6 (05/12/2026): la fila de X lleva `obAbsorbedConfirmed` empaquetado a nombre de X (lo sube la app de A)
   y `syncFromCloud` lo desempaquetaba con el uid de la IDENTIDAD de B (`obConfirmedMerge(…,u)`; luego
   `planSyncPull(…,u)` daba el plan por invalido). La lectura nunca quedaba lista: B no adoptaba las cuentas
   de X, su sondeo no miraba y no subia su estado (medido: 90 s sin ver el 7 de A, cero sondeos). Cae si
   `syncFromCloud`/`commitCloudRead` vuelven a usar la identidad (`u`) en vez del dueño de datos (`du`). */
test("R11 sin volver a primer plano: B adopta la cartera de X y ve el gasto de A con las dos apps abiertas", async ({ browser, baseURL }, info) => {
  test.setTimeout(180_000);
  const h = await dosCorreos(browser, baseURL, info);
  try {
    const A = await h.movil("A", seed(X, { _stateSync: undefined }));
    // La fila como la deja la app de la titular, con su paquete de ACK: sin el, el fallo no aparece.
    await expect.poll(() => !!h.nube.row.data.obAbsorbedConfirmed, { timeout: 20_000 }).toBe(true);
    const B = await h.movil("B", seed(Y, { accounts: [], _savedAt: Date.now() - 900000 }));
    await expect.poll(() => B.evaluate(() => (loadState().accounts || []).map((a) => a.id)), { timeout: 15_000 }).toEqual(["x"]);
    await h.apuntar(A, "7");
    await expect.poll(() => h.nube.gastos.map((g) => g.importe), { timeout: 20_000 }).toEqual([7]);
    // El sondeo va a 1,5 s en el test: 15 s son diez vueltas (con los 45 s reales, menos de 60 s).
    await expect.poll(() => h.importes(B), { timeout: 15_000 }).toEqual([7]);
    expect(h.requests.filter((r) => r.actor === "B" && r.table === "app_state" && r.select === "updated_at").length).toBeGreaterThan(0);
    // B adopta y sube lo fusionado una vez, sin pisar la cartera de X ni rebotar con A.
    await h.quietud(A);
    expect(h.nube.row.data.accounts.map((a) => a.id)).toEqual(["x"]);
    expect(h.nube.gastos.every((g) => g.user_id === X)).toBe(true); expect(h.requests.filter((r) => r.rls)).toHaveLength(0);
    expect(await h.importes(B)).toEqual([7]); expect(await h.importes(A)).toEqual([7]);
    expect(h.errors).toEqual([]);
  } finally { await h.cerrar(); }
});
