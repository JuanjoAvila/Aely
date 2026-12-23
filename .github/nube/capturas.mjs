/* f198 punto 3: ¿es `setDespVista` quien cuelga? sin = 1176c6203 tal cual; con = lo mismo llamando a setDespVista solo si cambia.
   Las dos pasan la prueba original y otros gestos. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), SP = process.env.SPEC, T = process.env.RUNNER_TEMP; fs.mkdirSync(SAL, { recursive: true });
const out = [], di = (s) => { console.log(s); out.push(s); fs.writeFileSync(SAL + "/salida.txt", out.join("\n") + "\n"); };
if (SP === "con") {
  const f = "src/modules/11-app-main.js"; let s = fs.readFileSync(f, "utf8"); const cambia = (a, b) => { if (s.split(a).length !== 2) { di("NO CASA: " + a); process.exit(1); } s = s.replace(a, () => b); };
  cambia("despensaLectura=useRef(null);", "despensaLectura=useRef(null), despVistaRef=useRef(null);\n  const ponVista=function(v){ if(v===despVistaRef.current) return; despVistaRef.current=v; setDespVista(v); };");
  cambia("{ setDespVista(null); return; }", "{ ponVista(null); return; }");
  cambia("setDespVista(function(v){ return despensaVista(state,v); });", "ponVista(despensaVista(state,despVistaRef.current));");
  fs.writeFileSync(f, s);
}
const b = spawnSync("node", ["scripts/build-app.mjs"], { encoding: "utf8" }); di(`${SP}: build exit ${b.status} · guarda en public ${fs.readFileSync("public/index.html", "utf8").includes("despVistaRef")}`);
fs.writeFileSync("e2e/zz-gestos.spec.mjs", `import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";
test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
const G = (o) => Object.assign({ id: "g1", date: "2026-12-20", amount: 12.5, merchant: "Mercado", category: "super", source: "manual" }, o);
const D = [{ id: "despensa|1793487600000|1", amount: -30, date: "2026-11-21T10:00:00.000Z", despensa: 1793487600000, n: 1 }];
const abre = async (page, est) => { await seedLoggedInDashboard(page, est); await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible({ timeout: 15000 }); const n = page.getByRole("button", { name: /Entendido|Got it/i }); if (await n.count()) await n.first().click(); };
const vive = async (page) => { await page.waitForTimeout(1500); expect(await Promise.race([page.evaluate(() => 1), new Promise((r) => setTimeout(() => r("COLGADA"), 5000))])).toBe(1); };
const ficha = async (page) => { await page.locator('.botnav-tab[data-tour="gastos"]').click(); const f = page.locator('[data-expense-id="g1"]'); await expect(f).toBeVisible(); await f.evaluate((e) => e.click()); await expect(page.locator(".v4-exp-sheet")).toBeVisible(); };
const casos = { "categoria, manual reciente": [G()], "categoria, manual antiguo": [G({ date: "2026-09-24" })], "categoria, Bizum reciente": [G({ category: "bizum", source: "macrodroid", noCard: true, merchant: "Bizum a Ana" })], "categoria, Bizum antiguo con despensa usada": [G({ date: "2026-09-24", category: "bizum", source: "macrodroid", noCard: true, merchant: "Bizum a Ana" }), D] };
for (const [n, [g, log]] of Object.entries(casos)) test(n, async ({ page }) => {
  await abre(page, Object.assign({ expenses: [g] }, log ? { reservaLog: log } : {})); await ficha(page);
  await page.locator(".v4-exp-sheet .v4-ficha-cat-title .v4-ficha-todas").click(); await page.locator('.v4-ficha-cat-sheet [data-testid="expense-all-cat-bares"]').click({ timeout: 8000 }); await vive(page);
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]").find((x) => x.id === "g1") || {}).category)).toBe("bares");
});
test("forma de pago, manual reciente", async ({ page }) => { await abre(page, { expenses: [G()] }); await ficha(page); await page.locator('.v4-exp-sheet [data-testid="exp-pay-transfer"]').click({ timeout: 8000 }); await vive(page); });
`);
const prueba = (que, a) => { const r = spawnSync("npx", ["playwright", "test", ...a, "--project=chromium", "--workers=2", "--retries=0", "--timeout=30000", "--reporter=list", "--output=" + T + "/pw"], { encoding: "utf8", maxBuffer: 1 << 28, timeout: 8 * 60e3 });
  const t = (r.stdout || "") + (r.stderr || ""); di(`== ${SP} · ${que}: exit ${r.status}`); di((t.match(/^\s*(?:[✓✘]|ok|x|-)\s+\d+ .*$|^\s*\d+ (?:passed|failed|did not run).*$|^\s*(?:Error|Expected|Received): ?.*$/gm) || [t.slice(-1500)]).join("\n")); };
prueba("original", ["e2e/apuntar-sheet.spec.mjs", "-g", "un Bizum antiguo", "--repeat-each=6"]);
prueba("otros gestos", ["e2e/zz-gestos.spec.mjs", "--repeat-each=2"]);
prueba("apuntar-sheet entera", ["e2e/apuntar-sheet.spec.mjs"]);
di("fin"); process.exit(0);
