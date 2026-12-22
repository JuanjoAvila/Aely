// Lo que cuesta de verdad la vuelta de mas de la carga: la misma web con y sin esa linea, alternadas, con el reloj real.
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawn } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true }); const D = path.resolve("..", "versiones"); fs.mkdirSync(D);
fs.cpSync("public", D + "/con", { recursive: true });
const p = "src/shell.html", a = fs.readFileSync(p, "utf8"), b = a.replace("if(!window.__mcVuelo){ window.__mcVuelo=1; return; }", ""); if (a === b) throw new Error("linea"); fs.writeFileSync(p, b);
execFileSync("node", ["scripts/build-app.mjs"], { stdio: "inherit" }); fs.cpSync("public", D + "/sin", { recursive: true });
const S = ["con", "sin"].map((v, i) => [v, 5601 + i, spawn("npx", ["--yes", "serve", D + "/" + v, "-l", String(5601 + i)], { stdio: "ignore", detached: true })]); await new Promise((r) => setTimeout(r, 9000));
const { chromium, devices } = await import("@playwright/test").then((m) => m.default ? { ...m, ...m.default } : m), { seedLoggedInDashboard } = await import(path.resolve("e2e/fixtures.mjs"));
const br = await chromium.launch(), T = { con: [], sin: [] };
for (let n = 0; n < 20; n++) for (const [v, port] of n % 2 ? S : [...S].reverse()) {
  const { defaultBrowserType, ...d } = devices["Pixel 5"], c = await br.newContext({ ...d, serviceWorkers: "block" }), g = await c.newPage();
  await g.addInitScript(() => { const mira = () => { const l = document.querySelector(".mcl-name"), r = document.querySelector("#root"); if (!window.__m && r && r.firstChild) window.__m = performance.now(); if (l && l.style.opacity === "0") { window.__v = [Math.round(window.__m), Math.round(performance.now())]; return; } requestAnimationFrame(mira); }; requestAnimationFrame(mira); });
  await seedLoggedInDashboard(g, { __seenVersion: "dev", settings: { autoPrices: false, theme: "green", lang: "es", globito: true } });
  await g.goto(`http://127.0.0.1:${port}/`, { waitUntil: "commit" }); await g.waitForFunction(() => window.__v, null, { timeout: 30000 }); T[v].push(await g.evaluate(() => window.__v)); await c.close();
}
const med = (L) => [...L].sort((x, y) => x - y)[L.length >> 1], out = Object.entries(T).map(([v, L]) => `${v}: se va a los ${med(L.map((x) => x[1]))} ms (${Math.min(...L.map((x) => x[1]))} a ${Math.max(...L.map((x) => x[1]))}); desde que monta React ${med(L.map((x) => x[1] - x[0]))} ms`).join("\n");
console.log(out); fs.writeFileSync(sal + "/vuelta.txt", out + "\n" + JSON.stringify(T)); await br.close(); for (const [, , h] of S) try { process.kill(-h.pid); } catch {} process.exit(0);
