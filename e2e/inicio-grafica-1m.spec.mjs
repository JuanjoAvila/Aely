import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* Captura del dueño (30/11/2026): la gráfica 1M de Inicio plana todo el mes y, el último día, un
   salto vertical con «6.031 € más que el mes pasado». Se siembran las dos causas a la vez, con datos
   inventados: un fondo cuya última foto es del 20/10 (54.000 € y hoy 60.000 €) y un coche de
   6.031 € dado de alta hoy desde Bienes, que ya tenía. Antes salía «12.031 € más» y un escalón
   final; ahora la línea va recta desde la foto, el coche cuenta todo el mes y la «i» lo dice. */
test.use({ viewport: { width: 412, height: 915 } });

const days = (from, to) => { const out = []; for (let ms = Date.parse(from + "T12:00:00Z"); ms <= Date.parse(to + "T12:00:00Z"); ms += 864e5) out.push(new Date(ms).toISOString().slice(0, 10)); return out; };
const estadoGrafica1m = {
  __seedOnce: true,
  settings: { autoPrices: false, theme: "green", lang: "es" }, budget: 0,
  accounts: [{ id: "a", ent: "sabadell", name: "Cuenta inventada", value: 5000, role: "fijos", bankIban: "ES-SYNTHETIC-1M" }],
  expenses: [{ id: "cover", date: "2026-10-01T12:00:00Z", amount: 0, category: "super", ent: "sabadell", merchant: "Movimiento inventado" }],
  investments: [{ id: "f", ent: "myinvestor", name: "Fondo inventado", value: 60000, cur: "EUR" }],
  invHistory: days("2026-10-01", "2026-10-20").map((d) => ({ d, v: 54000 })),
  assets: [{ id: "car", name: "Coche inventado", value: 6031 }],
  assetValueHistory: { car: [{ day: "2026-11-30", value: 6031, born: true }] },
  accountBalanceHistory: {}, debts: [], fixed: [], goals: [], history: [],
};

async function abrirGrafica1m(page) {
  await page.clock.install({ time: new Date("2026-11-30T12:00:00Z") });
  await seedLoggedInDashboard(page, estadoGrafica1m);
  await page.goto("/"); await page.waitForFunction(() => !document.getElementById("mc-load")); await dismissNews(page);
  const hero = page.getByTestId("inicio-net-current");
  await expect(hero.locator(".v42-net-line")).toHaveCount(1);
  return hero;
}

test("1M sin salto el último día: foto atrasada en línea recta y coche dado de alta todo el mes", async ({ page }) => {
  const hero = await abrirGrafica1m(page);
  await expect(hero.locator(".v4-hero-amt")).toContainText("71.031");
  // 71.031 hoy frente al 30/10: 5.000 + 6.031 + (54.000 + 6.000 × 10/41) = 66.494,41.
  await expect(hero.getByTestId("inicio-net-delta")).toHaveText("4.537 € más que el mes pasado");
  // El último tramo de la línea no es un escalón: sube lo de un día, no lo de 41 (ni el coche).
  const tramo = await hero.locator(".v42-net-line").evaluate((el) => {
    const ys = (el.getAttribute("d") || "").match(/-?\d+(?:\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 1);
    return { last: Math.abs(ys.at(-1) - ys.at(-2)), total: Math.abs(ys.at(-1) - ys[0]) };
  });
  expect(tramo.last).toBeLessThan(tramo.total / 10);
  await hero.locator(".v42-net-info").click();
  const filas = await page.locator('[data-sheet="net-info"] .row').evaluateAll((els) => els.map((e) => [e.querySelector(".rname").textContent, e.querySelector(".rval").textContent]));
  expect(filas).toContainEqual(["Desde el 20 oct", "Inversiones: sin datos hasta hoy, la línea va recta"]);
});
