import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* PIEZA F (320): cuenta con sesión y cartera vacía — las cuatro pestañas y los tres segmentos de Plan,
 * en es / en / ca. No debe salir NaN, undefined, null, Infinity, claves i18n crudas ni pantalla en blanco;
 * tampoco console.error ni pageerror. Los fallos se documentan con captura en el bot store (sin arreglar la app). */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

const BOT_STORE = "/cursor/stores/bot";
const PACKS = ["es", "en", "ca"].map((lang) => [
  lang,
  JSON.parse(fs.readFileSync(new URL("../public/i18n/" + lang + ".json", import.meta.url), "utf8")),
]);
const CLAVES = new Set(PACKS.flatMap(([, d]) => Object.keys(d)));

/** Como al acabar la bienvenida: sin cuentas ni movimientos; presupuesto sugerido ya puesto. */
const VACIO = {
  accounts: [], obAccounts: [], investments: [], assets: [], debts: [], expenses: [], fixed: [], goals: [],
  oneoffs: [], flows: [], aportaciones: [], bankTx: [], budget: 700, monthStartNet: 0, history: [0], tourSeen: true,
};

const BAD_RE = [
  [/\bNaN\b/, "NaN"],
  [/\bundefined\b/, "undefined"],
  [/\bnull\b/, "null"],
  [/\bInfinity\b/, "Infinity"],
];

function clavesCrudas(texto) {
  const palabras = texto.match(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g) || [];
  return [...new Set(palabras.filter((p) => CLAVES.has(p)))];
}

function fallosTexto(texto) {
  const out = [];
  for (const [re, nombre] of BAD_RE) if (re.test(texto)) out.push(nombre);
  const crudas = clavesCrudas(texto);
  if (crudas.length) out.push("claves i18n: " + crudas.join(", "));
  return out;
}

async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}

async function abre(page, lang) {
  await page.route("**/*", (r) => (new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort()));
  await seedLoggedInDashboard(page, {
    ...VACIO,
    settings: { autoPrices: false, theme: "green", lang, globito: false },
  });
  await page.goto("/");
  await lista(page);
}

const activa = (page) => page.locator(".page-scroll-host");

async function enBlanco(page) {
  return activa(page).evaluate((el) => {
    if (!el) return true;
    const r = el.getBoundingClientRect();
    if (r.height < 40) return true;
    const t = (el.innerText || "").replace(/\s+/g, " ").trim();
    if (t.length > 0) return false;
    return !el.querySelector(".v4-inicio, .gx-root, .v4-screen, .v4-empty, [data-vacia], [data-testid], .botnav");
  });
}

async function captura(page, nombre) {
  fs.mkdirSync(BOT_STORE, { recursive: true });
  const ruta = path.join(BOT_STORE, nombre);
  await activa(page).screenshot({ path: ruta, animations: "disabled" }).catch(() =>
    page.screenshot({ path: ruta, animations: "disabled" }),
  );
  return ruta;
}

const SURFACES = [
  { id: "inicio", ir: async (page) => page.locator('.botnav-tab[data-tour="inicio"]').click() },
  { id: "gastos", ir: async (page) => page.locator('.botnav-tab[data-tour="gastos"]').click() },
  { id: "plan-recibos", ir: async (page) => {
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    await page.locator('.page-scroll-host .v4-seg-btn[data-seg="recibos"]').click();
  } },
  { id: "plan-deudas", ir: async (page) => {
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    await page.locator('.page-scroll-host .v4-seg-btn[data-seg="deudas"]').click();
  } },
  { id: "plan-metas", ir: async (page) => {
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    await page.locator('.page-scroll-host .v4-seg-btn[data-seg="metas"]').click();
  } },
  { id: "cartera", ir: async (page) => page.locator('.botnav-tab[data-tour="cartera"]').click() },
];

for (const lang of ["es", "en", "ca"]) {
  test("cartera vacía recorre todas las pestañas sin basura (" + lang + ")", async ({ page }) => {
    const informe = [];
    const erroresConsola = [];
    const ignoraConsola = (txt) => /Failed to load resource: net::ERR_/i.test(txt);
    page.on("console", (msg) => {
      if (msg.type() === "error" && !ignoraConsola(msg.text())) erroresConsola.push(msg.text());
    });
    page.on("pageerror", (e) => erroresConsola.push("pageerror: " + e.message));

    await abre(page, lang);
    await expect(page.locator('.botnav-tab[data-tour="inicio"]')).toHaveClass(/active/);

    for (const sup of SURFACES) {
      await sup.ir(page);
      await expect(activa(page)).toBeVisible();
      await page.waitForTimeout(350);

      const texto = await activa(page).innerText();
      const problemas = fallosTexto(texto);
      if (await enBlanco(page)) problemas.push("pantalla en blanco");

      if (problemas.length) {
        const shot = await captura(page, "pantallas-vacias-" + lang + "-" + sup.id + ".png");
        informe.push({ lang, superficie: sup.id, problemas, captura: shot });
      }
    }

    if (erroresConsola.length) {
      informe.push({ lang, superficie: "(consola)", problemas: erroresConsola, captura: null });
    }

    expect(informe, "fallos en pantallas vacías:\n" + JSON.stringify(informe, null, 2)).toEqual([]);
  });
}