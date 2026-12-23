/* La hoja del presupuesto con su propuesta, a 360 px con letra Enorme, en claro y en oscuro. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process"; import { chromium, devices } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "../../e2e/fixtures.mjs";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
const srv = spawn("npx", ["--yes", "serve", "public", "-l", "4999"], { stdio: "ignore", detached: true }); await new Promise(r => setTimeout(r, 8000));
const nom = m => ({ id: "n" + m, date: "2026-" + m + "-28T10:00:00Z", amount: -2100, merchant: "Nómina Empresa SL", category: "ingreso", ent: "sabadell", source: "ob:sabadell" });
const estado = (settings, over) => Object.assign({ __seedOnce: true, budget: 0,
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta de prueba", value: 3000, role: "diario", spendFrom: true }],
  expenses: [{ id: "v", date: "2026-07-01T10:00:00Z", amount: 20, merchant: "Compra de prueba", category: "super", ent: "sabadell", source: "ob:sabadell" }, nom("08"), nom("09"), nom("10")],
  fixed: [{ id: "r1", name: "Alquiler sintético", amount: 640, day: 10, freq: "mes", account: "sabadell" }],
  debts: [{ id: "d1", name: "Préstamo sintético", value: 12000, monthly: 300, months: 40, day: 25, asOf: 2026 * 12 + 4, account: "sabadell" }],
  goals: [], flows: [], aportaciones: [], reservaLog: [] }, over, { settings: Object.assign({ autoPrices: false, lang: "es", expenseBanks: ["sabadell"] }, settings) });
const CASOS = [["sin-limite", "es", {}], ["con-limite-900", "es", { budget: 900 }], ["con-limite-12340", "es", { budget: 12340 }], ["sin-propuesta-12340", "es", { budget: 12340, fixed: [], debts: [] }], ["sin-propuesta", "es", { fixed: [], debts: [] }], ["ca", "ca", {}], ["en", "en", {}]];
const nav = await chromium.launch(); let mal = 0;
for (const theme of ["light", "dark", "green"]) for (const textSize of ["huge", "normal"]) for (const [n, lang, over] of CASOS) {
  if ((textSize === "normal" || theme === "green") && n !== "sin-limite") continue;
  const nombre = [n, theme, textSize].join("-"), ctx = await nav.newContext({ ...devices["Pixel 5"], viewport: { width: 360, height: 720 }, locale: "es-ES", baseURL: "http://127.0.0.1:4999" }), p = await ctx.newPage();
  try {
    await p.clock.install({ time: new Date("2026-11-21T11:00:00Z") });
    await seedLoggedInDashboard(p, estado({ theme, textSize, lang }, over)); await p.goto("/");
    await p.locator(".botnav").waitFor({ timeout: 30000 }); await p.waitForFunction(() => !document.getElementById("mc-load")); await dismissNews(p);
    if (over.budget) await p.locator(".v4-budget").click(); else await p.getByRole("button", { name: /Ponle un presupuesto|Posa.*pressupost|budget/i }).first().click();
    await p.locator(".v4-budget-sheet").waitFor(); await p.waitForTimeout(900);
    await p.screenshot({ path: path.join(SAL, nombre + ".png") }); console.log("ok", nombre);
  } catch (e) { mal++; console.log("MAL", nombre, String(e.message).slice(0, 300)); await p.screenshot({ path: path.join(SAL, "MAL-" + nombre + ".png") }).catch(() => {}); }
  await ctx.close();
}
await nav.close(); try { process.kill(-srv.pid); } catch {}
process.exit(mal ? 1 : 0);
