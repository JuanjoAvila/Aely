import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosSeccion } from "./fixtures.mjs";

const names = ["Servicio sintético de contenidos familiares con nombre muy largo", "SuscripcionSinteticaSinEspaciosConNombreExtraordinariamenteLargo"];
const expenses = names.flatMap((merchant, i) => [7, 8, 9].map(month => ({
  id: "sub-" + i + "-" + month, date: "2026-0" + month + "-15T12:00:00Z",
  merchant, amount: i ? 19.99 : 12345.67, category: "otros", source: "manual", ent: "sabadell",
})));

// Medir el DOM pintado: visible para Playwright no basta cuando otro control tapa el botón.
// `cajas`: lo que se mide (filas de la lista o la ficha); dentro, nombre, importe y botones.
async function geometry(cajas) {
  return cajas.evaluateAll(els => els.map(row => {
    const rect = el => { const r = el.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}; };
    const rr = rect(row), amount = rect(row.querySelector(".cs-am"));
    const issues = [];
    if (rr.left < 0 || rr.right > innerWidth + 1) issues.push("caja fuera del viewport");
    const nombre = row.querySelector(".cs-nm,h1"), nm = rect(nombre), estilo = getComputedStyle(nombre);
    const alLado = amount.top < nm.bottom && amount.bottom > nm.top;
    if (alLado && nm.right > amount.left + 1) issues.push("el nombre pisa el importe");
    // La caja encoge aunque el texto se salga de ella: lo que pisa el importe es el texto. Solo vale acabar en «…» si el
    // importe ya ha bajado, o sea, si la palabra no cabe ni con todo el ancho para ella.
    const letras = document.createRange(); letras.selectNodeContents(nombre);
    const puntos = estilo.overflowX === "hidden" && estilo.textOverflow === "ellipsis";
    if (letras.getBoundingClientRect().right > nm.right + 1 && (alLado || !puntos)) issues.push("el nombre se sale de su sitio");
    for (const m of alLado ? nombre.firstChild.data.matchAll(/\S+/g) : []) {
      letras.setStart(nombre.firstChild, m.index); letras.setEnd(nombre.firstChild, m.index + m[0].length);
      if (new Set([...letras.getClientRects()].map(c => Math.round(c.top))).size > 1) issues.push("palabra partida: " + m[0]);
    }
    if (amount.right > rr.right + 1) issues.push("importe recortado");
    const buttons = [...row.querySelectorAll("button")].map(button => {
      const r = rect(button), issues = [];
      if (r.left < rr.left - 1 || r.right > rr.right + 1 || r.left < 0 || r.right > innerWidth) issues.push("fuera de fila/viewport");
      if (r.left < amount.right && r.right > amount.left && r.top < amount.bottom && r.bottom > amount.top) issues.push("solapa importe");
      for (let parent = button.parentElement; parent; parent = parent.parentElement) {
        const s = getComputedStyle(parent), p = rect(parent);
        if (/(hidden|clip|auto|scroll)/.test(s.overflowX) && (r.left < p.left - 1 || r.right > p.right + 1)) issues.push("recorte horizontal");
        if (/(hidden|clip|auto|scroll)/.test(s.overflowY) && (r.top < p.top - 1 || r.bottom > p.bottom + 1)) issues.push("recorte vertical");
      }
      const range = document.createRange(); range.selectNodeContents(button);
      const text = range.getBoundingClientRect();
      if (text.left < r.left - 1 || text.right > r.right + 1 || text.top < r.top - 1 || text.bottom > r.bottom + 1) issues.push("texto fuera de boton");
      const hit = document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
      if (!hit || !button.contains(hit)) issues.push("centro tapado");
      return {text:button.textContent,rect:r,issues};
    });
    return {name:row.querySelector(".cs-nm,h1").textContent,row:rr,amount,issues,buttons};
  }));
}

for (const [width, lang] of [[320,"es"],[360,"en"],[390,"ca"],[414,"es"]]) {
  test("suscripciones completas y acciones conservadas " + width + " " + lang, async ({page}, info) => {
    await page.setViewportSize({width,height:1100});
    await installFixtureClock(page);
    await page.route(/https?:\/\//, route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    await seedLoggedInDashboard(page,{expenses,settings:{autoPrices:false,theme:"green",lang}});
    await page.goto("/");
    await expect(page.locator(".botnav")).toBeVisible();
    await dismissNews(page);
    await page.locator('.botnav-tab[data-tour="gastos"]').click();
    await page.waitForFunction(() => !document.getElementById("mc-load"));
    await gastosSeccion(page, "subs");
    // Las dos se cobran el 15 y septiembre ya está pagado: se miran en octubre, que es cuando preguntan qué son.
    await page.locator('[data-f="1"]').click();
    const rows = page.getByTestId("sub-fila");
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId("sub-lista").locator("h2")).toHaveText(/^Oct/);
    await rows.first().scrollIntoViewIfNeeded();
    const measured = await geometry(rows);
    const ficha = page.locator('[data-sheet="sub-ficha"]');
    await rows.filter({ hasText: names[0] }).click();
    await expect(ficha).toBeVisible();
    await page.waitForTimeout(400);   // la hoja sube con animación: medir con ella quieta
    const medidaFicha = await geometry(ficha);
    await info.attach("geometria",{body:JSON.stringify({width,lang,measured,medidaFicha},null,2),contentType:"application/json"});
    await page.screenshot({path:info.outputPath("suscripciones.png")});
    expect(measured.flatMap(r => r.issues), "filas sin recorte ni solapamiento").toEqual([]);
    expect(medidaFicha.flatMap(r => r.issues.concat(r.buttons.flatMap(b => b.issues))), "ficha: botones sin recorte ni solapamiento").toEqual([]);
    expect(medidaFicha[0].buttons.length, "¿Qué es? (tres) y darla de baja").toBe(4);

    // Ejercitar las acciones y comprobar lo guardado.
    await ficha.locator('[data-sub-accion="recibos"]').click();
    await expect(rows).toHaveCount(1);
    await expect(ficha).toHaveCount(0);
    await rows.first().click();
    await ficha.locator('[data-sub-accion="no"]').click();
    await expect(rows).toHaveCount(0);
    // El guardado está diferido: la desaparición de la fila confirma React, aún no el disco.
    await expect.poll(() => page.evaluate(() => {
      const s = mcLoadRaw(mcStateKey()); return [s.fixed.length,(s.subsDismissed||[]).length];
    })).toEqual([1,2]);
    const saved = await page.evaluate(() => mcLoadRaw(mcStateKey()));
    expect(saved.fixed[0]).toMatchObject({name:names[0],amount:12345.67,freq:"mes",account:"sabadell",day:15});
    expect(saved.subsDentro).toMatchObject([{fijo:saved.fixed[0].id,tipo:"recibo"}]);
    expect(saved.expenses).toHaveLength(6);
  });
}
