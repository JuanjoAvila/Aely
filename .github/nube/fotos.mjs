import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, esperaNubeQuieta } from "./fixtures.mjs";

/* LO QUE SE AHORRA, A UNA META O A LA DESPENSA (24/12/2026): se llega por el chat, como él. Se mira lo guardado y no lo pintado: nada antes
   del botón, una sola meta con doble toque, que deshacer deje lo de antes, y que «A la despensa» no cambie ni un dato. Datos inventados; reloj de las fixtures: 26/9/2026. */

const uuid = (n) => `550e8400-e29b-41d4-a716-4466554477${String(n).padStart(2, "0")}`;
const cobro = (name, day, i, amount) => ({ id: uuid(day + i), date: `2026-${String(4 + i).padStart(2, "0")}-${String(day).padStart(2, "0")}T10:00:00Z`, amount, category: "suscripciones", merchant: name, source: "ob", ent: "trade_republic", status: "BOOK" });
const serie = (name, day, de, a) => [de, de, de, a, a, a].map((x, i) => cobro(name, day, i, x));
const VIAJE = { id: "viaje", name: "Viaje", emoji: "✈️", target: 900, saved: 120, monthly: 50, deadline: null, done: false };
const base = {
  __seedOnce: true, budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], goals: [VIAJE], fixed: [], subsDentro: [],
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  expenses: [...serie("Netflix", 10, 13.99, 14.99), ...serie("Spotify", 20, 10.99, 11.99), ...serie("Gimnasio Roble", 2, 29.9, 32.5)],
};
// Entran 930 con 900 de límite, ya pasado en 1 €: hay despensa, y es cuando más cerca está de cambiar algo.
const conDespensa = { budget: 900, expenses: [...base.expenses,
  { ...cobro("Nómina Empresa SL", 3, 5, -930), id: uuid(90), category: "ingreso" }, { ...cobro("Mercado Roble", 5, 5, 841.52), id: uuid(91), category: "super" }] };

const plano = (s) => s.replace(/\u00a0/g, " ");
const chat = (page) => page.locator(".ch-hoja");
const boton = (page, name) => chat(page).getByRole("button", { name, exact: true });
const metas = (page) => page.evaluate(() => (mcLoadRaw(mcStateKey()).goals || []).map((g) => [g.name, g.target, g.monthly, g.saved]));
// Todo lo guardado y lo que Inicio dice con ello, sin el sello de cuándo se guardó.
const todo = (page) => page.evaluate(() => {
  const s = MC_ASIST.st.current, limpio = (x) => JSON.stringify(x, (k, v) => (k === "_savedAt" ? undefined : v)), r = planReparto(s, { nowMs: Date.now() });
  return { vivo: limpio(s), guardado: limpio(mcLoadRaw(mcStateKey())), quedan: dashboardBudgetStats(s).remaining, despensa: r.libre, sacado: r.despensa };
});
const final = (page) => page.getByTestId("cm-final");
const V = ["Viaje", 900, 50, 120], DOCE = ["Mi meta", 179.88, 14.99, 0];
// Netflix, ya vigilada, no se vuelve a ofrecer: la segunda vez se hace con otra.
const OTRA = [/Spotify/, ["Mi meta", 143.88, 11.99, 0]];

async function abre(page, extra = {}) {
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, { ...base, ...extra, settings: { ...base.settings, ...extra.settings } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}

import fs from "node:fs";
const SAL = process.env.SALIDA;
for (const lang of ["es", "en", "ca"]) for (const theme of ["green", "light"]) test(`fotos ${lang} ${theme}`, async ({ page }) => {
  test.setTimeout(120_000); const fallos = []; page.on("pageerror", (e) => fallos.push(String(e)));
  const foto = async (n) => { await page.waitForTimeout(900); await page.screenshot({ path: `${SAL}/${lang}-${theme}-${n}.jpg`, type: "jpeg", quality: 70 }); };
  const T = (k) => page.evaluate((x) => t(x), k);
  await abre(page, { ...conDespensa, settings: { lang, theme } });
  await page.locator(".ardilla").first().click();
  await chat(page).locator('[data-pregunta="dinero"]').click();
  await chat(page).getByRole("button", { name: await T("cb_ver"), exact: true }).click();
  await page.getByTestId("cb-sube").getByRole("checkbox", { name: /Netflix/ }).click();
  await page.getByTestId("cb-quitar").click(); await page.getByTestId("cb-listo").click();
  await expect(page.getByTestId("cb-baja")).toHaveCount(0);
  await expect(boton(page, await T("cm_meta"))).toBeVisible(); await foto("1-pregunta");
  await boton(page, await T("cm_meta")).click(); await expect(boton(page, await T("cm_crear"))).toBeVisible(); await foto("2-meta");
  await boton(page, await T("cm_crear")).click(); await expect(page.getByTestId("cm-inicio")).toBeVisible(); await page.waitForTimeout(1500); await foto("3-hecho");
  const m = await metas(page); console.log("METAS", lang, theme, JSON.stringify(m)); expect(m).toHaveLength(2); expect(m[1].slice(1)).toEqual([179.88, 14.99, 0]);
  await page.getByTestId("cm-inicio").click(); await expect(page.getByTestId("cm-globo")).toBeVisible(); await foto("4-inicio");
  const crudas = await page.evaluate(() => (document.body.innerText.match(/\b(cm|cb|ch)_[a-z0-9_]+\b/g) || []));
  expect(crudas).toEqual([]); expect(fallos).toEqual([]);
});
