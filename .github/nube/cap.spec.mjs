import { test, expect } from "@playwright/test";
import fs from "node:fs";
const src = fs.readFileSync("e2e/tr-caducada-cual.spec.mjs", "utf8");
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
const OUT = process.env.CAP_OUT;
const cuerpo = src.slice(src.indexOf("const SYNC_TR"), src.indexOf("const sincroniza"));
const { abre } = new Function("seedLoggedInDashboard", "dismissNews", cuerpo + ";return {abre};")(seedLoggedInDashboard, dismissNews);
test.use({ viewport: { width: 360, height: 640 } });
for (const lang of ["es", "en", "ca"]) {
  test("cap " + lang, async ({ page }) => {
    const st = { settings: { autoPrices: false, theme: "green", brokersOn: ["trade_republic"], lang } };
    await page.addInitScript((l) => { try { localStorage.setItem("mc_lang", l); } catch (e) {} }, lang);
    await abre(page, "/", st);
    await page.locator('.botnav-tab[data-tour="cartera"]').click();
    await page.locator(".v4-ic-mini").first().click();
    await page.locator(".sync-report-row").first().waitFor();
    await page.waitForTimeout(700);
    await page.screenshot({ path: OUT + "/3-a-mano-" + lang + ".png" });
  });
  test("cap vuelta " + lang, async ({ page }) => {
    const st = { settings: { autoPrices: false, theme: "green", brokersOn: ["trade_republic"], lang } };
    await page.addInitScript((l) => {
      localStorage.setItem("mc_lang", l);
      if (sessionStorage.getItem("_m")) return; sessionStorage.setItem("_m", "1");
      localStorage.setItem("mc_bk_pend", JSON.stringify({ u: "e2e-user", t: Date.now() }));
    }, lang);
    await abre(page, "/?bank=ok", st);
    await page.locator(".toast .bk-renew").waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: OUT + "/3-vuelta-" + lang + ".png" });
  });
}

// Punto 2: con las dos entradas caídas.
const src2 = fs.readFileSync("e2e/tr-entrada-avisos.spec.mjs", "utf8");
const cuerpo2 = src2.slice(src2.indexOf("function puente()"), src2.indexOf('test("inversiones:'));
const dos = new Function("seedLoggedInDashboard", "dismissNews", "expect", cuerpo2 + ";return {abre,misBancos};")((p, o) => seedLoggedInDashboard(p, Object.assign({}, o, { settings: Object.assign({}, o.settings, { lang: p.__lang }) })), dismissNews, expect);
for (const lang of ["es", "en", "ca"]) {
  test("cap dos " + lang, async ({ page }) => {
    page.__lang = lang;
    await page.addInitScript((l) => { try { localStorage.setItem("mc_lang", l); } catch (e) {} }, lang);
    await dos.abre(page, true);
    await dos.misBancos(page);
    const foto = async (n) => { await page.waitForTimeout(700); await page.screenshot({ path: OUT + "/2-" + n + "-" + lang + ".png" }); };
    await foto("mis-bancos");
    await page.locator('.v4-banks-push .bk-row[data-broker="trade_republic"]').click();
    await page.locator(".bk-ficha .tr-va").waitFor();
    await foto("inversiones");
    await page.locator(".bk-ficha .bk-x").click();
    await expect(page.locator(".bk-ficha")).toHaveCount(0);
    await page.locator(".v4-banks-push .bk-row:not([data-broker])").filter({ hasText: "Trade Republic" }).click();
    await page.locator('.bk-ficha [data-act="bk-renovar"]').waitFor();
    await foto("banco");
    await page.evaluate(() => { cloud.bankConnect = () => new Promise(() => {}); });
    await page.locator('.bk-ficha [data-act="bk-renovar"]').click();
    await page.locator(".toast").filter({ hasText: "Trade Republic" }).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: OUT + "/2-banco-toast-" + lang + ".png" });
  });
}
