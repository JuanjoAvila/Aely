import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosAbreGasto } from "./fixtures.mjs";

/* «Contar un problema» (orden 69): los dos botones, la cola sin red y que nadie más lo vea. Datos inventados. */
const GASTO = { id: "e2e-aviso", date: "2026-09-26T09:00:00Z", amount: 12.4, category: "restaurante", ent: "sabadell", merchant: "Bar inventado" };
async function abre(page, { admin = true, canal = "beta", cache = "e2e-user" } = {}) {
  await seedLoggedInDashboard(page, { settings: { lang: "es", autoPrices: false }, expenses: [GASTO], __cloudRows: { profiles: [{ is_admin: admin }] } });
  await page.addInitScript(({ canal, cache }) => {
    if (localStorage._e2eAvisos) return;
    localStorage._e2eAvisos = "1"; localStorage._mcChannel = canal;
    if (cache) localStorage._mcAdminProfile = JSON.stringify({ uid: cache, isAdmin: true });
  }, { canal, cache });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
const avisos = (page) => page.evaluate(() => (window.__e2eCloudRows.app_events || []).filter((f) => f.kind === "aviso"));
async function abreFicha(page) {
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page, "Bar inventado");
  await expect(page.locator(".v4-exp-sheet")).toBeVisible();
}
async function abreAjustes(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".settings-push.open .set-card").first()).toBeVisible();
}

test("desde la ficha: se elige, se escribe y sale una fila con el movimiento", async ({ page }) => {
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  await abre(page); await abreFicha(page);
  await page.getByTestId("exp-aviso").click();
  const hoja = page.getByTestId("avisos");
  await expect(hoja).toContainText("Bar inventado");
  await expect(page.getByTestId("aviso-enviar")).toBeDisabled();
  await page.getByTestId("aviso-importe").click();
  await hoja.locator("textarea").fill("Pone 12,40 y eran 2,40");
  await page.getByTestId("aviso-enviar").click();
  await expect(page.getByTestId("aviso-estado")).toHaveText("Enviado");
  const filas = await avisos(page), d = JSON.parse(filas[0].detail);
  expect(filas).toHaveLength(1);
  expect([d.tipo, d.texto, d.mov.id, d.mov.amount]).toEqual(["importe", "Pone 12,40 y eran 2,40", "e2e-aviso", 12.4]);
  // Atrás cierra la hoja y deja la ficha donde estaba.
  await page.evaluate(() => history.back());
  await expect(hoja).toHaveCount(0);
  await expect(page.locator(".v4-exp-sheet")).toBeVisible();
  expect(errores).toEqual([]);
});

test("desde Ajustes sin red: se guarda, sobrevive a recargar y al volver sale una sola vez", async ({ page }) => {
  await abre(page);
  await page.evaluate(() => { window.__avisoReal = cloud.aviso; cloud.aviso = () => Promise.reject(new Error("sin red")); });
  await abreAjustes(page);
  await page.locator(".settings-push.open .set-row", { hasText: "Contar un problema" }).click();
  await page.getByTestId("aviso-idea").click();
  await page.getByTestId("aviso-enviar").click();
  await expect(page.getByTestId("aviso-estado")).toHaveText("Por enviar");
  expect(await avisos(page)).toHaveLength(0);
  await page.reload();
  await expect.poll(async () => (await avisos(page)).length, { timeout: 30_000 }).toBe(1);
  await page.evaluate(() => { window.dispatchEvent(new Event("offline")); window.dispatchEvent(new Event("online")); });
  await page.waitForTimeout(1500);
  expect(await avisos(page)).toHaveLength(1);
});

test("dos pestañas: ninguna pisa el aviso de la otra y cada uno sale una sola vez", async ({ page, context }) => {
  const otra = await context.newPage();
  await abre(page); await abre(otra);
  for (const p of [page, otra]) await p.evaluate(() => { window.__avisoReal = cloud.aviso; cloud.aviso = () => Promise.reject(new Error("sin red")); });
  await abreAjustes(page);
  await page.locator(".settings-push.open .set-row", { hasText: "Contar un problema" }).click();
  await page.getByTestId("aviso-idea").click();
  // Con el formulario ya abierto, la otra pestaña guarda el suyo.
  await otra.evaluate(() => mcAvisoGuarda("e2e-user", { id: "av-otra", tipo: "falta", texto: "", at: "2026-09-20T10:00:00Z", ver: "4.0.0" }));
  await page.getByTestId("aviso-enviar").click();
  await expect(page.getByTestId("aviso-estado")).toHaveText(["Por enviar", "Por enviar"]);
  await otra.evaluate(() => trozoCarga("paneles.js", "AvisosHoja"));
  for (const p of [page, otra]) await p.evaluate(() => { cloud.aviso = window.__avisoReal; });
  await expect.poll(async () => { await Promise.all([page, otra].map((p) => p.evaluate(() => avisosVacia()))); return page.evaluate(() => mcAvisosLee("e2e-user").some(mcAvisoPendiente)); }).toBe(false);
  const ids = (await avisos(page)).concat(await avisos(otra)).map((f) => f.message);
  expect(ids).toHaveLength(2); expect(new Set(ids).size).toBe(2);
  await expect(page.getByTestId("aviso-estado")).toHaveText(["Enviado", "Enviado"]);
});

test.describe("con un arreglo publicado", () => {
// El service worker responde con su copia de avisos-resueltos.json y se salta el page.route.
test.use({ serviceWorkers: "block" });
test("arreglado: dice la versión, pregunta y manda la respuesta", async ({ page }) => {
  await page.route("**/avisos-resueltos.json", (r) => r.fulfill({ json: [{ id: "av-e2e", v: "4.0.0" }] }));
  await abre(page);
  // El build sin sellar es "dev", que no se compara con ninguna versión.
  await page.evaluate(() => { CONFIG.APP_VERSION = "4.1.0"; });
  await page.evaluate(() => mcAvisoGuarda("e2e-user", { id: "av-e2e", tipo: "falta", texto: "", at: "2026-09-20T10:00:00Z", ver: "3.0.0", ok: true }));
  await abreAjustes(page);
  await page.locator(".settings-push.open .set-row", { hasText: "Contar un problema" }).click();
  await expect(page.getByTestId("aviso-estado")).toHaveText("Arreglado en la versión 4.0.0");
  await page.getByTestId("aviso-no").click();
  await expect(page.getByTestId("aviso-estado")).toHaveText("Arreglado en la versión 4.0.0 · Te sigue fallando");
  await expect.poll(async () => (await avisos(page)).map((f) => JSON.parse(f.detail)).map((d) => [d.re, d.va])).toEqual([["av-e2e", false]]);
});
});

for (const [quien, op] of [["la beta de un familiar", { admin: false, cache: null }], ["la seña de otra cuenta", { admin: false, cache: "otra" }], ["el canal estable", { canal: "stable" }]])
  test("no se ve ni se envía con " + quien, async ({ page }) => {
    await abre(page, op);
    await abreAjustes(page);
    await expect(page.locator(".settings-push.open .set-row", { hasText: "Contar un problema" })).toHaveCount(0);
    await page.evaluate(() => history.back());
    await expect(page.locator(".settings-push.open")).toHaveCount(0);
    await abreFicha(page);
    await expect(page.locator(".v4-exp-sheet .v4-ficha-adjust")).toBeVisible();
    await expect(page.getByTestId("exp-aviso")).toHaveCount(0);
    expect(await avisos(page)).toHaveLength(0);
  });

/* Las respuestas aprobadas (orden 114), letra por letra, y a dónde lleva cada botón. */
const FRASES = {
  es: { env: "Enviado", dato: "Nos falta un dato. ¿Con qué banco te pasa?", sabido: "Ya lo sabemos: nos lo ha contado más gente.", arreglado: "Arreglado en la versión 4.0.0",
    ayuda: "Esto está explicado en la ayuda.", apuntada: "Apuntada. Si la pide más gente, la estudiamos.", no: "Por ahora no la vamos a hacer.", banco: "Tu banco no responde ahora. Vuelve a intentarlo más tarde.",
    borrar: "Puedes borrar tu cuenta y tus datos desde Ajustes.", fuera: "Aquí solo vemos fallos e ideas de la app.", otro: "Otro", abrir: "Abrir la ayuda", bancos: "Mis bancos", ajustes: "Ir a Ajustes", menu: "Contar un problema" },
  en: { env: "Sent", dato: "We need one detail. Which bank is it?", sabido: "We already know: others have told us too.", arreglado: "Fixed in version 4.0.0",
    ayuda: "This is explained in the help section.", apuntada: "Noted. If more people ask for it, we'll look into it.", no: "We're not going to do it for now.", banco: "Your bank isn't responding right now. Try again later.",
    borrar: "You can delete your account and data in Settings.", fuera: "Here we only handle app problems and ideas.", otro: "Other", abrir: "Open help", bancos: "My banks", ajustes: "Go to Settings", menu: "Report a problem" },
  ca: { env: "Enviat", dato: "Ens falta una dada. Amb quin banc et passa?", sabido: "Ja ho sabem: ens ho ha explicat més gent.", arreglado: "Arreglat a la versió 4.0.0",
    ayuda: "Això està explicat a l'ajuda.", apuntada: "Apuntada. Si la demana més gent, l'estudiarem.", no: "De moment no la farem.", banco: "Ara mateix el teu banc no respon. Torna-ho a provar més tard.",
    borrar: "Pots esborrar el teu compte i les teves dades des de Configuració.", fuera: "Aquí només mirem errors i idees de l'app.", otro: "Altre", abrir: "Obre l'ajuda", bancos: "Els meus bancs", ajustes: "Ves a Configuració", menu: "Explica un problema" },
};
const CASOS = [["01", null], ["02", "dato"], ["2b", "dato"], ["03", "sabido"], ["04", "arreglado"], ["4b", "arreglado"], ["05", "ayuda"], ["06", "apuntada"], ["07", "no"], ["08", "banco"], ["09", "borrar"], ["10", "fuera"], ["99", "del-futuro"]];
const RESUELTOS = CASOS.filter(([, e]) => e).map(([n, e]) => (e === "arreglado" ? { id: "av-" + n, v: "4.0.0" } : { id: "av-" + n, e }));

test.describe("respuestas aprobadas", () => {
  test.use({ serviceWorkers: "block", viewport: { width: 393, height: 1900 } });
  async function monta(page, lang, theme) {
    await page.route("**/avisos-resueltos.json", (r) => r.fulfill({ json: RESUELTOS }));
    await seedLoggedInDashboard(page, { settings: { lang, theme, autoPrices: false }, expenses: [GASTO], __cloudRows: { profiles: [{ is_admin: true }] },
      accounts: [{ id: "sab", ent: "sabadell", name: "Cuenta", value: 1000, spendFrom: true }, { id: "cx", ent: "caixabank", name: "Otra", value: 500 }] });
    await page.addInitScript((casos) => {
      if (localStorage._e2eAvisos) return;
      localStorage._e2eAvisos = "1"; localStorage._mcChannel = "beta";
      localStorage._mcAdminProfile = JSON.stringify({ uid: "e2e-user", isAdmin: true });
      casos.forEach(([n], i) => localStorage.setItem("micartera_aviso:e2e-user:av-" + n,
        JSON.stringify({ id: "av-" + n, tipo: "otra", texto: "Caso " + n, at: new Date(Date.UTC(2026, 8, 25 - i)).toISOString(), ver: "3.0.0", ok: true })));
    }, CASOS);
  }
  async function arranca(page) {
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(() => !document.getElementById("mc-load"));
    await dismissNews(page);
    await page.evaluate(() => { CONFIG.APP_VERSION = "4.1.0"; });
  }
  async function abreLista(page, f) {
    await abreAjustes(page);
    await page.locator(".settings-push.open .set-row", { hasText: f.menu }).click();
    await expect(page.getByTestId("avisos")).toBeVisible();
  }
  const fila = (page, n) => page.getByTestId("aviso-fila").filter({ hasText: "Caso " + n });
  const estado = (page, n) => fila(page, n).getByTestId("aviso-estado");
  const respuestas = async (page) => (await avisos(page)).map((x) => JSON.parse(x.detail));
  async function recarga(page, f) { await page.reload(); await arranca(page); await abreLista(page, f); }
  // Lo abierto tiene que seguir ahí cuando History termina de volver.
  async function abierto(page, donde) {
    await expect(page.getByTestId("avisos")).toHaveCount(0);
    await expect(page.locator(donde).first()).toBeVisible();
    await page.waitForTimeout(900);
    await expect(page.locator(donde).first()).toBeVisible();
  }

  for (const lang of ["es", "en", "ca"]) {
    const f = FRASES[lang];
    test("los diez estados y sus botones, en " + lang, async ({ page }, info) => {
      const errores = []; page.on("pageerror", (e) => errores.push(e.message));
      await monta(page, lang, "light");
      await page.goto("/"); await arranca(page); await abreLista(page, f);
      for (const [n, e] of CASOS) await expect(estado(page, n)).toHaveText(n === "01" || n === "99" ? f.env : f[e]);
      for (const n of ["01", "03", "06", "07", "10", "99"]) await expect(fila(page, n).locator("button")).toHaveCount(0);
      await expect(fila(page, "02").locator("button")).toHaveText(["Sabadell", "CaixaBank", f.otro]);
      await expect(fila(page, "05").locator("button")).toHaveText([f.abrir]);
      await expect(fila(page, "08").locator("button")).toHaveText([f.bancos]);
      await expect(fila(page, "09").locator("button")).toHaveText([f.ajustes]);
      await page.screenshot({ path: info.outputPath("claro-" + lang + ".png") });
      await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
      await page.screenshot({ path: info.outputPath("oscuro-" + lang + ".png") });

      await fila(page, "02").getByTestId("aviso-banco-caixabank").click();
      await expect(estado(page, "02")).toHaveText(f.dato + " · CaixaBank");
      await fila(page, "2b").getByTestId("aviso-otro").click();
      await expect(estado(page, "2b")).toHaveText(f.dato + " · " + f.otro);
      await expect(fila(page, "02").locator("button")).toHaveCount(0);
      await fila(page, "04").getByTestId("aviso-si").click();
      await fila(page, "4b").getByTestId("aviso-no").click();
      await expect(fila(page, "04").locator("button")).toHaveCount(0);
      await expect.poll(async () => (await respuestas(page)).map((d) => [d.re, d.banco ?? d.va]).sort()).toEqual([["av-02", "caixabank"], ["av-04", true], ["av-2b", "otro"], ["av-4b", false]]);

      await fila(page, "05").getByTestId("aviso-ayuda").click();
      await abierto(page, ".aely-help-sheet");
      await recarga(page, f);
      await fila(page, "08").getByTestId("aviso-bancos").click();
      await abierto(page, ".v4-banks-push");
      await recarga(page, f);
      await fila(page, "09").getByTestId("aviso-ajustes").click();
      await abierto(page, '.settings-push.open [data-grp="account"] .collapsible.open');
      await expect(page.locator('.settings-push.open [data-grp="account"] > button')).toBeInViewport();
      expect(errores).toEqual([]);
    });
  }

  for (const [boton, donde] of [["aviso-ayuda", ".aely-help-sheet"], ["aviso-bancos", ".v4-banks-push"], ["aviso-ajustes", '.settings-push.open [data-grp="account"] .collapsible.open']])
    test("desde la ficha del movimiento, " + boton + " cierra las dos hojas", async ({ page }) => {
      await monta(page, "es", "dark");
      await page.goto("/"); await arranca(page); await abreFicha(page);
      await page.getByTestId("exp-aviso").click();
      await page.getByTestId(boton).click();
      await abierto(page, donde);
      await expect(page.locator(".v4-exp-sheet")).toHaveCount(0);
    });
});
