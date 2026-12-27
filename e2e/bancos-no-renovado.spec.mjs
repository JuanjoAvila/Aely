import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* RENOVAR UN BANCO QUE FUNCIONA Y NO LLEGAR AL FINAL (23/12/2026). La app decía «se quedó a medio
   conectar» a un banco que podía seguir leyendo. Manda su fila: si sigue activa, se dice hasta cuándo
   vale; si se cortó, que está desconectado; «a medio conectar», solo al que nunca llegó a estarlo. */
const en = (d) => new Date(Date.now() + d * 86400000).toISOString();
const VU = en(30);
const DIA = new Date(VU).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
const CAIXA = { user_id: "e2e-user", aspsp_name: "CaixaBank", aspsp_country: "ES", status: "active", valid_until: VU, last_sync: en(-0.1), accounts: [{ uid: "c1", iban: "ES01" }] };
const REVOLUT = Object.assign({}, CAIXA, { aspsp_name: "Revolut", accounts: [{ uid: "r1", iban: "ES02" }] });
const SIGUE = "No se ha renovado. Sigue funcionando hasta el día ";

// La cartera compartida: la misma sesión, con los datos de otro.
const OTRA = "33333333-3333-4333-8333-333333333333";

async function abre(page, { fila, marca, url, fns, issues, dos, pend, dueno }) {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedLoggedInDashboard(page, {
    __cloudRows: { bank_links: [Object.assign({}, CAIXA, fila)].concat(dos ? [REVOLUT] : [], Object.assign({}, CAIXA, { user_id: OTRA })) }, __cloudFns: fns || {},
    ...(dueno ? { __cloudRpc: { datos_mi_dueno: { data: dueno, error: null } } } : {}),
    hasBankLink: true, obAccounts: [], bankTx: [], bankIssues: issues || [],
    accounts: [{ id: "cx", ent: "caixabank", name: "Nómina", value: 900, cur: "EUR", bankIban: "ES01", bankUid: "c1" }].concat(dos ? [{ id: "rv", ent: "revolut", name: "Diario", value: 50, cur: "EUR", bankIban: "ES02", bankUid: "r1" }] : []),
    settings: { autoPrices: false },
  });
  await page.addInitScript(({ m, pend, dueno }) => {
    // Quien ya usaba la app lo tiene apuntado; sin ello, al arrancar aún no se sabe de quién es la cartera.
    if (!localStorage.getItem("mc_datos_dueno")) localStorage.setItem("mc_datos_dueno", JSON.stringify({ "e2e-user": dueno }));
    if (pend) localStorage.setItem("mc_bk_pend", JSON.stringify({ u: "e2e-user", t: Date.now() }));
    window.__avisos = [];
    new MutationObserver(() => document.querySelectorAll(".toast").forEach((e) => {
      if (window.__avisos[window.__avisos.length - 1] !== e.textContent) window.__avisos.push(e.textContent);
    })).observe(document, { childList: true, subtree: true, characterData: true });
    if (m && !sessionStorage.getItem("_e2eMarca")) { sessionStorage.setItem("_e2eMarca", "1"); localStorage.setItem("mc_bk_renueva", JSON.stringify(m)); }
  }, { m: marca || null, pend: !!pend, dueno: dueno || "e2e-user" });
  await page.goto(url || "/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
}
const salio = (v) => ({ i: "a", n: "CaixaBank", u: "e2e-user", o: "e2e-user", v, t: Date.now() - 60_000, r: 1, x: 1 });
const cartera = async (page) => { await dismissNews(page); await page.locator('.botnav-tab[data-tour="cartera"]').click(); };
const avisos = (page) => page.evaluate(() => window.__avisos.join("|"));
// Con CaixaBank, en un móvil salen antes sus pasos (26/12/2026): el permiso se pide al tocar «Abrir el banco».
const abreElBanco = async (page) => { await expect(page.getByTestId("banco-pasos")).toBeVisible(); await page.locator(".askback .btn-primary").click(); };
const foto = async (page, n) => { if (process.env.MC_SHOT) { await page.waitForTimeout(600); await page.screenshot({ path: process.env.MC_SHOT + "-" + n + ".png" }); } };

test("★ vuelve con error y la conexión sigue viva: hasta qué día, y Reintentar", async ({ page }) => {
  await abre(page, { marca: salio(VU), url: "/?bank=error&msg=error" });
  await expect.poll(() => avisos(page)).toContain("CaixaBank: " + SIGUE + DIA);
  expect(await avisos(page)).not.toMatch(/No se pudo conectar|a medio/);
  await cartera(page);
  const fila = page.locator(".v4-bank-issues.soon .v4-bank-issue");
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText(SIGUE + DIA);
  await expect(fila.locator(".v4-bank-issue-cta")).toHaveText("Reintentar");
  // La fecha va al final de la frase: recortada, el aviso no dice nada.
  expect(await fila.locator(".v4-bank-issue-t").evaluate((e) => e.scrollHeight <= e.clientHeight + 1)).toBe(true);
  await foto(page, "viva");
});

test("sin fecha de permiso se enseña «—»", async ({ page }) => {
  await abre(page, { fila: { valid_until: null }, marca: salio(null), url: "/?bank=error&msg=error" });
  await expect.poll(() => avisos(page)).toContain(SIGUE + "—");
});

test("★ «Renovar» que falla antes de salir de la app: el banco no se da por perdido", async ({ page }) => {
  await abre(page, { fila: { valid_until: en(4) }, fns: { "bank-connect": { data: { error: "error" }, error: null } } });
  await cartera(page);
  await page.locator(".v4-bank-issues.soon .v4-bank-issue-cta").click();
  await abreElBanco(page);
  await expect.poll(() => avisos(page)).toContain(SIGUE);
  const fila = page.locator(".v4-bank-issues.soon .v4-bank-issue");
  await expect(fila).toHaveCount(1);
  await expect(fila.locator(".v4-bank-issue-cta")).toHaveText("Reintentar");
});

test("★ la fila se cortó al intentarlo: nunca «sigue funcionando», y Mis bancos deja reconectar", async ({ page }) => {
  await abre(page, { fila: { status: "pending", valid_until: en(90) }, marca: salio(VU), url: "/?bank=error&msg=error",
    issues: [{ aspsp: "CaixaBank", ent: "caixabank", kind: "pending", corto: true }] });
  await expect.poll(() => avisos(page)).toContain("No se pudo conectar el banco");
  await cartera(page);
  const caja = page.locator(".v4-bank-issues");
  await expect(caja).toHaveCount(1);
  await expect(caja).toContainText("CaixaBank se ha desconectado");
  await expect(caja).not.toContainText("medio conectar");
  await foto(page, "cortada");
  expect(await avisos(page)).not.toContain("Sigue funcionando");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: "CaixaBank" } })));
  const banco = page.locator('.v4-banks .bk-row[data-aspsp="CaixaBank"]');
  await expect(banco.locator('[data-act="bk-renovar"]')).toHaveText("Reconectar", { timeout: 10_000 });
  await foto(page, "misbancos");
  await banco.locator(".bk-nm").click();
  await expect(page.locator('.bk-ficha [data-act="bk-renovar"]')).toHaveText("Reconectar");
  await expect(page.locator('.bk-ficha [data-act="bk-quitar"]')).toBeVisible();
  // La fecha guardada es la que se pidió, no la de un permiso que valga.
  await expect(page.locator(".bk-ficha .bk-life")).toHaveCount(0);
  await foto(page, "ficha");
});

test("el que nunca llegó a conectarse sigue siendo «a medio conectar»", async ({ page }) => {
  await abre(page, { fila: { status: "pending", last_sync: null }, url: "/?bank=error&msg=error",
    issues: [{ aspsp: "CaixaBank", ent: "caixabank", kind: "pending" }] });
  await expect.poll(() => avisos(page)).toContain("No se pudo conectar el banco");
  await cartera(page);
  await expect(page.locator(".v4-bank-issues")).toContainText("CaixaBank se quedó a medio conectar");
});

test("renovado de verdad (la fila trae otra fecha): sin aviso", async ({ page }) => {
  await abre(page, { fila: { valid_until: en(90) }, marca: Object.assign(salio(VU), { f: 1 }) });
  await cartera(page);
  await expect(page.locator(".v4-cartera, .page").first()).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.locator(".v4-bank-issues")).toHaveCount(0);
});

test("★ sale al banco y vuelve por su cuenta, sin respuesta: al volver a la app se mira cómo quedó", async ({ page }) => {
  await abre(page, {});
  await cartera(page);
  await page.waitForTimeout(1200);
  await expect(page.locator(".v4-bank-issues")).toHaveCount(0);
  // Se va a renovar con la fila viva ya leída, y vuelve a los once minutos (el reloj de la app, adelantado).
  await page.evaluate((v) => {
    const real = Date.now;
    localStorage.setItem("mc_bk_renueva", JSON.stringify({ i: "a", n: "CaixaBank", u: "e2e-user", o: "e2e-user", v, t: real(), r: 1, x: 1 }));
    Date.now = () => real() + 11 * 60_000;
    window.__lee = cloud.bankLinks;
  }, VU);
  const vuelve = (status) => page.evaluate((status) => {
    window.__e2eCloudRows.bank_links = [Object.assign({}, window.__e2eCloudRows.bank_links[0], { status: status || "active" })];
    cloud.bankLinks = status ? window.__lee : () => Promise.reject(new Error("sin red"));
    document.dispatchEvent(new Event("visibilitychange"));
  }, status);
  // Tocar la leyenda vuelve a pintar Cartera sin leer nada: con cambiar de pestaña no bastaba.
  const repinta = async () => {
    await page.waitForTimeout(1200);
    for (let i = 0; i < 2; i++) await page.locator(".page-live .v4-legend-btn").first().click();
    await page.waitForTimeout(300);
  };
  // Sin poder mirar, lo que recordaba de antes de irse no vale: pudo cortarse al intentarlo.
  await vuelve(null);
  await repinta();
  await expect(page.locator(".v4-bank-issues.soon")).toHaveCount(0);
  await vuelve("pending");
  await repinta();
  await expect(page.locator(".v4-bank-issues.soon")).toHaveCount(0);
  await vuelve("active");
  await expect(page.locator(".v4-bank-issues.soon .v4-bank-issue")).toContainText(SIGUE + DIA);
});

/* Salió a CaixaBank, volvió sin terminar y salió a Revolut; lo de CaixaBank llega ahora. */
const marcaDos = () => ({ i: "b", n: "Revolut", u: "e2e-user", o: "e2e-user", v: VU, t: Date.now() - 60_000, d: Date.now() - 180_000, r: 1, x: 1 });
const marcaDe = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem("mc_bk_renueva")) || {}).n || null);

test("★ el error de un banco llega con otro en marcha: aviso de siempre y no se acusa a ninguno", async ({ page }) => {
  await abre(page, { dos: true, marca: marcaDos(), url: "/?bank=error&msg=error" });
  await expect.poll(() => avisos(page)).toContain("No se pudo conectar el banco");
  await cartera(page);
  await page.waitForTimeout(1200);
  expect(await avisos(page)).not.toMatch(/Revolut|CaixaBank|Sigue funcionando/);
  await expect(page.locator(".v4-bank-issues")).toHaveCount(0);
  expect(await marcaDe(page)).toBe("Revolut");
});

test("★ el éxito de un banco llega con otro en marcha: el otro sigue abierto", async ({ page }) => {
  await abre(page, { dos: true, pend: true, marca: marcaDos(), url: "/?bank=confirm&t=" + "A".repeat(43), fns: { "bank-confirm": { data: { ok: true, aspsp_name: "CaixaBank" }, error: null } } });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("mc_bk_pend"))).toBe(null);   // el servidor la aceptó
  expect(await marcaDe(page)).toBe("Revolut");
});

test("el éxito del banco en marcha cierra su intento", async ({ page }) => {
  await abre(page, { dos: true, pend: true, marca: marcaDos(), url: "/?bank=confirm&t=" + "B".repeat(43), fns: { "bank-confirm": { data: { ok: true, aspsp_name: "Revolut" }, error: null } } });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("mc_bk_pend"))).toBe(null);   // el servidor la aceptó
  expect(await marcaDe(page)).toBe(null);
});

test("★ el intento se hizo en la cartera propia y la que se ve es la compartida: aviso de siempre", async ({ page }) => {
  await abre(page, { dueno: OTRA, marca: salio(VU), url: "/?bank=error&msg=error" });
  await expect.poll(() => avisos(page)).toContain("No se pudo conectar el banco");
  await cartera(page);
  await page.waitForTimeout(1200);
  expect(await avisos(page)).not.toMatch(/CaixaBank|Sigue funcionando/);
  await expect(page.locator(".v4-bank-issues.soon")).toHaveCount(0);
});

test("★ una salida apuntada por la versión de antes, sin cartera: aviso de siempre", async ({ page }) => {
  await abre(page, { marca: Object.assign(salio(VU), { o: undefined }), url: "/?bank=error&msg=error" });
  await expect.poll(() => avisos(page)).toContain("No se pudo conectar el banco");
  expect(await avisos(page)).not.toContain("Sigue funcionando");
});

test("★ pasa a la compartida con el viaje al banco abierto: allí no sale, y al volver a la suya sí", async ({ page }) => {
  await abre(page, {});
  await cartera(page);
  await page.waitForTimeout(1200);
  await page.evaluate((v) => {
    const real = Date.now;
    localStorage.setItem("mc_bk_renueva", JSON.stringify({ i: "a", n: "CaixaBank", u: "e2e-user", o: "e2e-user", v, t: real(), r: 1, x: 1 }));
    Date.now = () => real() + 11 * 60_000;
  }, VU);
  // Las dos carteras tienen CaixaBank activo y con la misma fecha: solo el dueño las distingue.
  const pasaA = async (du) => {
    await page.evaluate((du) => { mcDatosRecordar("e2e-user", du); window.dispatchEvent(new CustomEvent("mc-bank-links-changed")); }, du);
    await page.waitForTimeout(1200);
    for (let i = 0; i < 2; i++) await page.locator(".page-live .v4-legend-btn").first().click();
    await page.waitForTimeout(300);
  };
  await pasaA(OTRA);
  await expect(page.locator(".v4-bank-issues.soon")).toHaveCount(0);
  await pasaA("e2e-user");
  await expect(page.locator(".v4-bank-issues.soon .v4-bank-issue")).toContainText(SIGUE + DIA);
});

/* EL CAMBIO DE VERDAD, sin tocar el mapa a mano: al arrancar la nube contesta que la cartera es otra
   (unirse, salir, expulsada), o entra otra persona, con la pantalla puesta o el permiso en el aire. */
const NADIE = "44444444-4444-4444-8444-444444444444";
async function enVuelo(page, { banco, quien, fila }) {
  await page.route("https://bank.invalid/**", (r) => r.fulfill({ contentType: "text/html", body: "BANCO" }));
  const cta = { id: "cx", ent: "caixabank", name: "Nómina", value: 900, cur: "EUR", bankIban: "ES01", bankUid: "c1" };
  await page.setViewportSize({ width: 390, height: 844 });
  await seedLoggedInDashboard(page, {
    __cloudRows: { bank_links: [Object.assign({}, CAIXA, { valid_until: en(4) }), Object.assign({}, CAIXA, { user_id: OTRA }, fila)] },
    __cloudRpc: { datos_mi_dueno: { delayMs: "suelta", data: OTRA, error: null } },
    __cloudDelays: { "fn:bank-connect": "suelta" }, __cloudFns: { "bank-connect": { data: banco, error: null } },
    ...(quien ? { __authEvent: "SIGNED_IN", __authEventUserId: quien, __authEventDelayMs: "suelta" } : {}),
    hasBankLink: true, obAccounts: [], bankTx: [], bankIssues: [], accounts: [cta], settings: { autoPrices: false },
  });
  await page.addInitScript(({ OTRA, cta }) => {
    localStorage.setItem("mc_datos_dueno", JSON.stringify({ "e2e-user": "e2e-user" }));
    window.__avisos = [];
    new MutationObserver(() => document.querySelectorAll(".toast").forEach((e) => {
      if (window.__avisos[window.__avisos.length - 1] !== e.textContent) window.__avisos.push(e.textContent);
    })).observe(document, { childList: true, subtree: true, characterData: true });
    const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), at = Date.now() - 86400000;
    window.__e2eCloudRows.app_state = [{ user_id: OTRA, updated_at: new Date(at).toISOString(),
      data: Object.assign({}, s, { _historyOwner: OTRA, _savedAt: at, accounts: [Object.assign({}, cta, { name: "La compartida" })] }) }];
  }, { OTRA, cta });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await cartera(page);
}
const suelta = async (page, n) => { await page.waitForFunction((n) => window.__e2eSuelta[n], n); await page.evaluate((n) => window.__e2eSuelta[n](), n); };
const duenos = (page) => page.evaluate(() => [mcDatosSeguro("e2e-user"), (mcLoadRaw(mcStateKey()) || {})._historyOwner]);
const caduca = (page) => page.locator(".v4-bank-issues.soon .v4-bank-issue");
const marcas = (page) => page.evaluate(() => [localStorage.getItem("mc_bk_pend"), (window.__e2eInvokes || []).filter((i) => i.name === "bank-connect").length]);

test("★ cambia la cartera con la pantalla puesta: el aviso de la anterior se va, y lo que se ve es de la nueva", async ({ page }) => {
  await enVuelo(page, { banco: { error: "error" } });
  await expect(caduca(page)).toContainText("caduca en 4 días");
  await suelta(page, "datos_mi_dueno");
  await expect(caduca(page)).toHaveCount(0);
  await expect.poll(() => duenos(page)).toEqual([OTRA, OTRA]);
  await expect(page.locator('.page-live[data-pag="cartera"]')).toContainText("La compartida");
});

test("★ y si en la nueva también caduca, se ve la fecha de la nueva", async ({ page }) => {
  await enVuelo(page, { banco: { error: "error" }, fila: { valid_until: en(2) } });
  await expect(caduca(page)).toContainText("caduca en 4 días");
  await suelta(page, "datos_mi_dueno");
  await expect(caduca(page)).toContainText("caduca en 2 días");
});

const lento = (page, ms) => page.evaluate((ms) => { window.__e2eCloudDelays.bank_links = ms; }, ms);

test("★ la nube tarda en dar los bancos de la nueva: los de la anterior no esperan en pantalla, tampoco en Mis bancos", async ({ page }) => {
  await enVuelo(page, { banco: { error: "error" }, fila: { valid_until: en(2) } });
  await expect(caduca(page)).toContainText("caduca en 4 días");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: {} })));
  const banco = page.locator('.v4-banks .bk-row[data-aspsp="CaixaBank"]');
  await expect(banco).toHaveCount(1);
  await lento(page, 6000);
  await suelta(page, "datos_mi_dueno");
  await expect(banco).toHaveCount(0, { timeout: 3000 });
  await expect(caduca(page)).toHaveCount(0, { timeout: 1500 });
  await expect(banco).toHaveCount(1, { timeout: 10_000 });
  await expect(caduca(page)).toContainText("caduca en 2 días");
});

test("★ una lectura de la cartera anterior que llega tarde no pisa la de la nueva", async ({ page }) => {
  await enVuelo(page, { banco: { error: "error" }, fila: { valid_until: en(2) } });
  await expect(caduca(page)).toContainText("caduca en 4 días");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: {} })));
  await expect(page.locator('.v4-banks .bk-row[data-aspsp="CaixaBank"]')).toHaveCount(1);
  await lento(page, 4000);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-bank-links-changed")));
  await page.waitForTimeout(400);
  await lento(page, 0);
  await suelta(page, "datos_mi_dueno");
  await expect(caduca(page)).toContainText("caduca en 2 días", { timeout: 2500 });
  await page.waitForTimeout(4500);
  await expect(caduca(page)).toContainText("caduca en 2 días");
});

test("★ cambia la cartera con el permiso en el aire: no sale al banco ni queda como suyo", async ({ page }) => {
  await enVuelo(page, { banco: { ok: true, url: "https://bank.invalid/x" } });
  await caduca(page).locator(".v4-bank-issue-cta").click();
  await abreElBanco(page);
  await page.waitForFunction(() => window.__e2eSuelta["fn:bank-connect"]);
  await suelta(page, "datos_mi_dueno");
  await expect.poll(() => duenos(page)).toEqual([OTRA, OTRA]);
  await suelta(page, "fn:bank-connect");
  await expect.poll(() => avisos(page)).toContain("La cartera ha cambiado");
  expect(await marcas(page)).toEqual([null, 1]);
  expect(page.url()).not.toContain("bank.invalid");
});

for (const ok of [true, false]) test("★ entra otra persona con el permiso en el aire y el banco dice que " + (ok ? "sí" : "no") + ": nada a su nombre", async ({ page }) => {
  await enVuelo(page, { banco: ok ? { ok: true, url: "https://bank.invalid/x" } : { error: "error" }, quien: NADIE });
  await caduca(page).locator(".v4-bank-issue-cta").click();
  await abreElBanco(page);
  await page.waitForFunction(() => window.__e2eSuelta["fn:bank-connect"]);
  await suelta(page, "auth");
  // Aún no se sabe de quién es su cartera, y el banco de la persona de antes ya no se ve.
  await expect(caduca(page)).toHaveCount(0);
  await suelta(page, "fn:bank-connect");
  await expect.poll(() => avisos(page)).toContain(ok ? "La cartera ha cambiado" : "No se pudo conectar el banco");
  expect(await avisos(page)).not.toMatch(/CaixaBank|Sigue funcionando/);
  expect(await marcas(page)).toEqual([null, 1]);
  expect(page.url()).not.toContain("bank.invalid");
});

test("sin ningún cambio, el permiso sale al banco y queda a nombre de quien tocó", async ({ page }) => {
  await enVuelo(page, { banco: { ok: true, url: "https://bank.invalid/x" } });
  await caduca(page).locator(".v4-bank-issue-cta").click();
  await abreElBanco(page);
  await suelta(page, "fn:bank-connect");
  await page.waitForURL(/bank\.invalid/);
});
