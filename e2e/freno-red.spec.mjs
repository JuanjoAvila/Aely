/* El freno de red (scripts/freno-red.mjs): con service worker o sin él, nada sale de este PC y lo que
   lo intenta queda apuntado. Todo inventado y en este equipo: hace de «fuera» un servidor en 127.0.0.2,
   que para el freno no es este PC. También vale en WebKit:
   MC_IOS_TESTDIR=e2e npx playwright test --config=playwright.ios.config.mjs freno-red */
import http from "node:http";
import { test, expect } from "@playwright/test";
import { escuchaFreno } from "../scripts/freno-red.mjs";

test.skip(process.platform === "darwin", "en macOS 127.0.0.2 no existe de serie");

const SW = `self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => e.respondWith(fetch(e.request)));`;
const sirve = (host, f) => new Promise((ok) => { const s = http.createServer(f); s.listen(0, host, () => ok(s)); });
const de = (s) => "http://" + s.address().address + ":" + s.address().port;
let app, fuera, llegadas = [];
test.beforeAll(async () => {
  app = await sirve("127.0.0.1", (q, r) => {
    r.writeHead(200, { "content-type": q.url === "/sw.js" ? "text/javascript" : "text/html" });
    r.end(q.url === "/sw.js" ? SW : "<!doctype html><title>freno</title>");
  });
  fuera = await sirve("127.0.0.2", (q, r) => { llegadas.push(q.url); r.writeHead(200, { "access-control-allow-origin": "*" }); r.end("fuera"); });
});
test.afterAll(() => { for (const s of [app, fuera]) { s.closeAllConnections(); s.close(); } });

const pide = (page, url) => page.evaluate((u) => fetch(u, { mode: "no-cors" }).then(() => "respondido", () => "cortado"), url);

for (const conSW of [false, true]) {
  test("nada sale de este PC " + (conSW ? "con" : "sin") + " service worker", async ({ page }) => {
    llegadas = [];
    const freno = escuchaFreno();
    try {
      await page.goto(de(app) + "/");
      if (conSW) await page.evaluate(async () => {
        await navigator.serviceWorker.register("/sw.js");
        if (!navigator.serviceWorker.controller) await new Promise((ok) => navigator.serviceWorker.addEventListener("controllerchange", ok, { once: true }));
      });
      await pide(page, de(fuera) + "/dato?pase=inventado");
      await pide(page, "https://nube-inventada.invalid/rest/v1/gastos?apikey=inventada");
      // Las peticiones que hace Playwright por el contexto tampoco salen (van por túnel: solo se ve el destino).
      expect((await page.request.get(de(fuera) + "/desde-request?pase=inventado")).status()).toBe(403);
      await expect.poll(() => freno.salidas.join("\n")).toContain("nube-inventada.invalid");
      expect(freno.salidas).toContain("GET " + de(fuera) + "/dato");
      expect(freno.salidas).toContain("CONNECT " + de(fuera).slice(7));
      expect(freno.salidas.join("\n")).not.toContain("inventado");
      expect(freno.salidas.join("\n")).not.toContain("apikey");
      expect(llegadas, "peticiones que han llegado fuera").toEqual([]);
    } finally { freno.cierra(); }
  });
}

test("lo que context.route simula sigue igual", async ({ page, context }) => {
  llegadas = [];
  const freno = escuchaFreno();
  try {
    await context.route(de(fuera) + "/**", (r) => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, body: "simulado" }));
    await page.goto(de(app) + "/");
    expect(await page.evaluate((u) => fetch(u).then((r) => r.text()), de(fuera) + "/simulado")).toBe("simulado");
    expect(freno.salidas).toEqual([]);
    expect(llegadas).toEqual([]);
  } finally { freno.cierra(); }
});
