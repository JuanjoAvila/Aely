import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

/* #796 (PROD 4.26.281, 05/12/2026): EL RECIBO ENLAZADO ANTES DE LA 281 SEGUÍA COMIÉNDOSE EL CICLO.
   Forma de los datos reales (importes redondeados, sin nombres ni ids suyos): en su cuenta de TR
   «para todo» el cargo del recibo es una fila del banco (`ob:trade_republic#acc…`, sin `~recibo.`),
   y en su estado el recibo tiene la prueba de pago del mes (`kind:"expense"`, `expenseId` = esa fila),
   hecha con una versión anterior. La 281 solo ponía la marca al enlazar o con la respuesta del sync
   del banco, y su banco llevaba dos días sin leerse: Inicio decía 200 % con el alquiler dentro.
   Aquí no hay sync: la app arranca con el enlace ya hecho y la fila tiene que ganar su marca sola.
   Reloj del fixture: 26/9/2026. */

const source = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const order = JSON.parse(source("src/build-order.json"));
const c = loadPureLogic(source("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => order.map((f) => source("src/modules/" + f)).join("\n")));

const PAGO = { id: "00000000-0000-4000-8000-000000000796", date: "2026-09-01T11:00:00.000Z", amount: 600, merchant: "Lloguer", obName: "Movimiento",
  category: "recibos", source: "ob", ent: "trade_republic", obAcc: "ES00TR", status: "BOOK" };
const CAFE = { id: "00000000-0000-4000-8000-000000000797", date: "2026-09-02T11:00:00.000Z", amount: 3.2, merchant: "Panaderia Ejemplo",
  category: "super", source: "ob", ent: "trade_republic", obAcc: "ES00TR", status: "BOOK" };
const LLOGUER = { id: "llog", day: 1, freq: "mes", name: "Lloguer", amount: 600, account: "trade_republic", category: "hogar" };
const base = {
  _historyOwner: "e2e-user", budget: 350,
  accounts: [{ id: "tr", ent: "trade_republic", name: "Trade Republic", role: "ambos", spendFrom: true, value: 3000 }],
  settings: { autoPrices: false, theme: "green", lang: "ca", expenseBanks: ["trade_republic"] },
  fixed: [LLOGUER], debts: [], oneoffs: [], flows: [], goals: [], bankTx: [], deleted: [], expenses: [PAGO, CAFE],
};
// El enlace se hace con la misma función que usó su móvil: la prueba sale igual que la suya.
const enlazado = c.linkFixedPayment(JSON.parse(JSON.stringify(base)), PAGO.id, "llog", 2026, 9, 26);

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

test("#796: con el recibo ya enlazado y sin leer el banco, el ciclo de Inicio no cuenta el alquiler", async ({ page }) => {
  expect(enlazado, "el enlace se ha hecho").not.toBe(base);
  const prueba = enlazado.fixed[0].paymentProofs[2026 * 12 + 9];
  expect([prueba.kind, prueba.expenseId]).toEqual(["expense", PAGO.id]);
  expect(enlazado.expenses.find((x) => x.id === PAGO.id).reciboId, "como ella: enlazado y sin marca").toBeUndefined();

  await seedLoggedInDashboard(page, Object.assign({ __seedOnce: true, hasBankLink: false }, enlazado));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);

  // La fila gana la marca de su recibo sin sync de por medio…
  await expect.poll(() => page.evaluate((id) => (mcLoadRaw(mcStateKey()).expenses || []).find((x) => x.id === id).reciboId, PAGO.id)).toBe("llog");
  // …el recibo sigue pagado y el gastado es solo la panadería (antes 603,20 de un límite de 350).
  const cifras = await page.evaluate(() => { const s = mcLoadRaw(mcStateKey());
    return { spent: monthBudgetStats(s, Date.now()).spent, pagado: fixedPaymentState(s, s.fixed[0], 2026, 9, 26).paid }; });
  expect(cifras.spent).toBeCloseTo(3.2, 2);
  expect(cifras.pagado).toBe(true);

  const card = page.locator(".v42-cycle");
  await expect(card).not.toHaveAttribute("data-state", "over");
  await expect(card.locator(".v42-cycle-percent")).toHaveText("1%");
});
