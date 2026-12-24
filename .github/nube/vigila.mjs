/* f211: tras CADA prueba, ¿contesta la página? En cada fallo, además, captura y pila. El depurador solo va puesto en las vueltas pares: así se ve si altera algo. */
import fs from "node:fs"; import { test as base, expect } from "@playwright/test";
const S = process.env.F211_SAL, tope = (p, ms, v) => Promise.race([Promise.resolve(p).catch((e) => ({ error: String(e.message || e).slice(0, 200) })), new Promise((r) => setTimeout(() => r(v), ms))]);
export { expect };
export const test = base.extend({
  vigila: [async ({ page }, use, info) => {
    const cons = [], pasos = []; page.on("pageerror", (e) => cons.push("pageerror " + String(e.message).slice(0, 200))); page.on("console", (m) => { if (m.type() === "error" && cons.length < 20) cons.push("console " + m.text().slice(0, 200)); });
    page.on("crash", () => cons.push("CRASH")); page.on("load", () => pasos.push("load " + (Date.now() - t0)));
    const t0 = Date.now(), conDep = info.repeatEachIndex % 2 === 0; let cdp = null, pila = [];
    if (conDep) { cdp = await page.context().newCDPSession(page); await cdp.send("Debugger.enable", { maxScriptsCacheSize: 0 }); }
    if (process.env.F211_FRENO) await (cdp || (cdp = await page.context().newCDPSession(page))).send("Emulation.setCPUThrottlingRate", { rate: +process.env.F211_FRENO });
    await use();
    const dur = Date.now() - t0, mal = info.status !== "passed", t = Date.now();
    const viva = await tope(page.evaluate(() => ({ viva: 1, splash: !!document.getElementById("mc-load"), botnav: !!document.querySelector(".botnav"), pestana: (document.querySelector(".botnav-tab.active") || { dataset: {} }).dataset.tour || null, ficha: !!document.querySelector(".v4-exp-sheet"), hojaCat: !!document.querySelector(".v4-ficha-cat-sheet"), filas: document.querySelectorAll("[data-expense-id]").length, guardado: (localStorage.getItem("micartera_v3_exp") || "").slice(0, 400), reloj: new Date().toString() })), 5000, "NO RESPONDE EN 5 s");
    const ms = Date.now() - t, colgada = typeof viva === "string"; let foto = null;
    if (mal || colgada) {
      foto = `fallo-${info.workerIndex}-${info.repeatEachIndex}-${info.title.replace(/[^a-z0-9]+/gi, "-").slice(-40)}.png`;
      if (!cdp) { cdp = await tope(page.context().newCDPSession(page), 3000, null); if (cdp && cdp.send) await tope(cdp.send("Debugger.enable"), 3000, null); }
      if (cdp && cdp.send) for (let i = 0; i < 4; i++) {
        const p = new Promise((r) => cdp.once("Debugger.paused", (e) => r(e.callFrames.slice(0, 14).map((f) => `${f.functionName || "(anon)"}@${f.location.lineNumber + 1}:${f.location.columnNumber}`))));
        cdp.send("Debugger.pause").catch(() => {}); const v = await tope(p, 2000, "sin JS en marcha en 2 s"); pila.push(v); await tope(cdp.send("Debugger.resume"), 1000, null); await new Promise((r) => setTimeout(r, 150)); }
      const f = await tope(page.screenshot({ path: S + "/" + foto, timeout: 5000 }).then(() => "ok"), 6000, "sin captura"); if (f !== "ok") foto = "sin captura: " + JSON.stringify(f);
    }
    fs.appendFileSync(S + "/vueltas.jsonl", JSON.stringify({ caso: info.title, vuelta: info.repeatEachIndex, dep: conDep, estado: info.status, dur, ms, colgada, viva: mal || colgada || info.repeatEachIndex === 0 ? viva : 1, pasos, cons, foto, pila, errores: info.errors.map((e) => String(e.stack || e.message || e.value).replace(/\u001b\[[0-9;]*m/g, "").slice(0, 1500)) }) + "\n");
  }, { auto: true, timeout: 60000 }],
});
