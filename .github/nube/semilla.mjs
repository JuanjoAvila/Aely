// Abre una vez, deja que la app migre y asiente la cartera, y guarda localStorage y la nube de mentira.
import fs from "node:fs"; import { chromium, seedLoggedInDashboard, sirve, cartera, MOVIL, sinRed } from "./comun.mjs";
const s = await sirve(process.argv[2]), { state, cloud } = cartera(), b = await chromium.launch(), c = await b.newContext(MOVIL), p = await c.newPage();
p.on("pageerror", (e) => console.log("pageerror", e.message));
await sinRed(c, s.url); await seedLoggedInDashboard(p, { ...state, __cloudRows: { expenses: cloud } });
await p.goto(s.url); await p.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 60000 }); await p.waitForTimeout(9000);
const d = await p.evaluate(() => ({ ls: Object.fromEntries(Object.entries(localStorage)), nube: window.__e2eCloudRows, ver: CONFIG.APP_VERSION, gastos: mcLoadRaw(mcStateKey()).expenses.length }));
fs.writeFileSync("semilla.json", JSON.stringify(d)); console.log("ver", d.ver, "gastos", d.gastos, "claves", Object.entries(d.ls).map(([k, v]) => k + ":" + v.length).join(" "), "nube", Object.entries(d.nube).map(([k, v]) => k + ":" + v.length).join(" "));
await b.close(); s.cierra();
