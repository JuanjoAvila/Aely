import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* Plan › Recibos: la portada como el prototipo de Claude Design (docs/design/plan-recibos/SPEC.md §2
   y §4; auditoría del 9/11/2026). Lo que se rompió no se ve leyendo el código sino en la pantalla:
   «Ya pagados» partido en dos renglones con la letra del sistema al 110 %, el importe de «¿Y si
   gasto…?» aplastado por los bancos, «¿Cuánto es?» tapado con un nombre largo. Aquí se mide el DOM:
   una fila «de una línea» mide lo que una línea de su texto. Datos inventados. */
const YM = 2026 * 12 + 11;
const r = (id, name, amount, day, extra) => Object.assign({ id, name, amount, freq: "mes", day, account: "sabadell" }, extra || {});
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const fixed = [
  r("coche", "Seguro coche", 41, 2, { category: "coche" }), r("movil", "Móvil", 15, 3, { account: "revolut" }),
  r("agua", "Agua", 28.15, 4, { category: "agua" }), r("gas", "Gas", 32, 1, { category: "gas" }),
  r("digi", "Internet Digi", 30, 12, { category: "recibos" }), r("bas", "Basuras", 90, 14, { category: "tasas" }),
  r("net", "Netflix", 13.99, 15, { category: "ocio", account: "revolut" }),
  r("pepe", "Pepephone", 22, 20, { bankAmount: 32, reparto: [{ id: "pe_pareja", n: "Pareja", via: "bizum", amt: 10 }] }),
  r("cx", "Seguro hogar", 25, 26, { account: "caixabank" }),
  r("alq", "Alquiler", 998, 1, { category: "hogar" }), r("luz", "Luz", 54.26, 8, { category: "luz" }),
];
const cargo = (id, date, amount, merchant) => ({ id, extId: "b-" + id, ent: "sabadell", date: date + "T12:00:00.000Z", amount, merchant, obName: merchant, source: "ob", status: "BOOK", category: "otros" });

async function abre(page, vp, overrides) {
  test.info().annotations.push({ type: "own-clock" });
  await page.setViewportSize(vp);
  await page.clock.install({ time: new Date("2026-11-09T12:00:00+01:00") });
  await page.route("**/*", (x) => new URL(x.request().url()).hostname === "127.0.0.1" ? x.continue() : x.abort());
  await seedLoggedInDashboard(page, Object.assign({ __seedOnce: true, lastBackup: "2026-11-09",
    accounts: [{ id: "s", ent: "sabadell", role: "fijos", value: 1830.45 }, { id: "rv", ent: "revolut", role: "fijos", value: 217 }, { id: "c", ent: "caixabank", role: "fijos", value: 500 }],
    fixed, debts: [], oneoffs: [],
    flows: [{ id: "tr", kind: "transfer", name: "A Revolut", amount: 200, from: "sabadell", to: "revolut", day: 15 }, { id: "nom", kind: "income", name: "Nómina", amount: 1850, to: "sabadell", day: 28 }],
    bankTx: [{ id: "b-alq", ent: "sabadell", date: "2026-11-01", amount: 998, merchant: "ALQUILER SINTETICO", concept: "RECIBO ALQUILER", status: "BOOK" },
      { id: "b-luz", ent: "sabadell", date: "2026-11-08", amount: 54.71, merchant: "IBERDROLA CLIENTES SAU", concept: "RECIBO LUZ", status: "BOOK" }],
    // La luz se cobró 45 céntimos más que lo previsto (él confirma el cargo): así salía «Previsto» y la fila se partía.
    expenses: [cargo("alq", "2026-11-01", 998, "ALQUILER SINTETICO"), cargo("luz", "2026-11-08", 54.71, "IBERDROLA CLIENTES SAU")], settings }, overrides || {}));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  return page.locator('.page-live .v4-screen > [data-seg="recibos"]');
}
// Letra del sistema al 110 %: como el «tamaño de letra» de Android, crece el texto y no los rellenos.
const letraGrande = (page) => page.evaluate(() => {
  const all = Array.from(document.querySelectorAll(".page-live *")), fs = all.map((e) => parseFloat(getComputedStyle(e).fontSize));
  all.forEach((e, i) => { e.style.fontSize = fs[i] * 1.1 + "px"; });
});
// Alto del elemento frente al de UNA línea de su propio texto: si se parte, mide dos.
const renglones = (loc) => loc.evaluate((e) => {
  const cs = getComputedStyle(e), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25;
  return Math.round(e.getBoundingClientRect().height / lh * 10) / 10;
});

for (const vp of [{ width: 412, height: 915 }, { width: 360, height: 780 }]) {
  test("«Ya pagados» en una línea a " + vp.width + " px, también con la letra al 110 %", async ({ page }) => {
    const recibos = await abre(page, vp);
    // Con otro nombre y 45 céntimos de más sale en «Para revisar» y se confirma desde la ficha (P1-11).
    const review = recibos.getByTestId("plan-review");
    await review.getByRole("button", { name: /Ver los/ }).click();
    await review.locator('[data-recibo="fixed_luz"]').click();
    const ficha = page.locator('.v4-sheet[data-sheet="recibo"]');
    await ficha.locator('[data-act="es-este"]').click();
    await expect(ficha).toHaveCount(0);
    const paid = recibos.getByTestId("plan-paid"), h = paid.locator(".pr6-paid-h");
    // La fila dice lo que se cobró de verdad; la cabecera, solo la suma.
    await expect(paid.locator('[data-recibo="fixed_luz"]')).toContainText("54,71");
    await expect(h).toContainText("Ya pagados");
    await expect(h).toContainText("· 2");
    // La suma lleva lo que cobró el banco (54,71), no lo previsto (54,26): auditoría 226, P2-8.
    await expect(h).toContainText("1.052,71 €");
    await expect(h).not.toContainText("Previsto");
    for (const grande of [false, true]) {
      if (grande) await letraGrande(page);
      expect(await renglones(paid.locator(".pr6-paid-t"))).toBeLessThan(1.5);
      expect(await renglones(paid.locator(".pr6-paid-amt"))).toBeLessThan(1.5);
      // Nada se corta: ni el número de pagados ni el importe.
      for (const sel of [".pr6-n", ".pr6-paid-amt"]) {
        const [cw, sw] = await paid.locator(sel).evaluate((e) => [e.clientWidth, e.scrollWidth]);
        expect(sw).toBeLessThanOrEqual(cw + 1);
      }
      // Solo la flecha, en todos los tamaños: «Ver» se comía el sitio y cortaba «Ya ha entra…» (237).
      await expect(paid.locator(".pr6-paid-h .pr6-chev")).toBeVisible();
      await expect(h).not.toContainText(/Ver|Ocultar/);
    }
    await h.click();
    await expect(h).toHaveAttribute("aria-expanded", "true");
  });
}

/* La cabecera de «Ya pagados» dice qué hay dentro con la frase de la «i»: «2 recibos · 1 deuda» (dueño,
   21/12/2026 y 24/12/2026). Decía «· 3» a secas y no cuadraba con los 2 recibos de la hoja. La cuota que enlazó la persona
   (`debtManual`) cuenta lo que cobró el banco, 84,25, aunque la prevista fuera 120,50. Sin cuotas, la línea de siempre. */
const deuda = (id, name, monthly, day) => ({ id, name, value: 3000, monthly, months: 30, day, asOf: YM - 3, account: "sabadell" });
const cuotaDe = (debtId, date, amount) => Object.assign(cargo("q-" + debtId, date, amount, "FINANCIERA SINTETICA"), { category: "deudas", debtId, debtManual: true });
const conCuotas = (n, lang) => ({
  fixed: fixed.filter((f) => f.id === "alq" || f.id === "agua"), flows: [], bankTx: [],
  debts: [deuda("d1", "Préstamo sintético", 120.50, 5), deuda("d2", "Moto sintética", 60, 6)].slice(0, n),
  expenses: [cargo("alq", "2026-11-01", 998, "ALQUILER SINTETICO"), cargo("agua", "2026-11-04", 28.15, "AGUA SINTETICA"),
    ...[cuotaDe("d1", "2026-11-05", 84.25), cuotaDe("d2", "2026-11-06", 60)].slice(0, n)],
  settings: Object.assign({}, settings, { lang: lang || "es" }),
});
for (const [n, lang, texto, total] of [
  [0, "es", "Ya pagados · 2", 1026.15],
  [1, "es", "Ya pagados 2 recibos · 1 deuda", 1110.40],
  [2, "es", "Ya pagados 2 recibos · 2 deudas", 1170.40],
  [2, "en", "Already paid 2 bills · 2 debts", 1170.40],
  [2, "ca", "Ja pagats 2 rebuts · 2 deutes", 1170.40],
]) {
  test("«Ya pagados» con " + n + " cuotas (" + lang + "): dice qué cuenta y el importe es el de sus filas, a 360 px", async ({ page }) => {
    const recibos = await abre(page, { width: 360, height: 780 }, conCuotas(n, lang));
    const paid = recibos.getByTestId("plan-paid"), h = paid.locator(".pr6-paid-h");
    const plano = (s) => s.replace(/\s+/g, " ").trim();
    const cts = (s) => Math.round(Number(plano(s).match(/[\d.,]*\d/)[0].replace(/[.,](?=\d{3})/g, "").replace(",", ".")) * 100);
    await expect(h).toBeVisible();
    const importe = await h.locator(".pr6-paid-amt").innerText();
    expect(plano(await h.innerText())).toBe(texto + " " + plano(importe));
    expect(cts(importe)).toBe(Math.round(total * 100));
    for (const grande of [false, true]) {
      if (grande) await letraGrande(page);
      const m = await h.evaluate((e) => {
        const caja = (s) => { const b = e.querySelector(s).getBoundingClientRect(); return { x: b.left, r: b.right, c: (b.top + b.bottom) / 2 }; };
        const cortado = [".pr6-paid-l", ".pr6-n", ".pr6-paid-amt"].filter((s) => { const x = e.querySelector(s); return x.scrollWidth > x.clientWidth + 1; });
        return { l: caja(".pr6-paid-l"), n: caja(".pr6-n"), a: caja(".pr6-paid-amt"), v: caja(".pr6-chev"), h: caja("*"), r: e.getBoundingClientRect().right, cortado };
      });
      expect(m.cortado, "nada cortado").toEqual([]);
      // El importe no se mueve: en el renglón del título y pegado a la flecha, con cuotas y sin ellas.
      expect(Math.abs(m.a.c - m.l.c), "importe en el renglón del título").toBeLessThanOrEqual(2);
      expect(Math.abs(m.v.x - m.a.r - 12), "importe junto a la flecha").toBeLessThanOrEqual(1);
      expect(m.l.r, "título e importe no se pisan").toBeLessThan(m.a.x);
      expect(m.n.r, "la cuenta no se sale").toBeLessThanOrEqual(m.r - 15);
      expect(await renglones(h.locator(".pr6-n"))).toBeLessThan(1.5);
    }
    // Lo que dice la cabecera son sus filas: tantos recibos, tantas cuotas y la suma de lo cobrado (si no fue lo
    // previsto, la fila lo dice en su línea de abajo: «Cargo 84,25 €»).
    await h.click();
    const filas = await paid.locator(".pr6-prow").evaluateAll((els) => els.map((e) => {
      const imp = /\d[\d.,]*[.,]\d{2}(?!\d)/;
      return { id: e.dataset.recibo, am: (e.querySelector(".sub").textContent.match(imp) || e.querySelector(".am").textContent.match(imp))[0] };
    }));
    expect(filas.map((f) => f.id).sort()).toEqual(["debt_d1", "debt_d2"].slice(0, n).concat(["fixed_agua", "fixed_alq"]));
    expect(filas.reduce((s, f) => s + cts(f.am), 0)).toBe(Math.round(total * 100));
  });
}

/* Dos pagos de la misma deuda (la cuota y el pago final) son UNA deuda, en la cabecera y en la hoja de la «i»
   (dueño, 24/12/2026). Sin ningún recibo, solo «1 deuda». */
for (const [lang, texto, rec, solo] of [["es", "2 recibos · 1 deuda", "2 recibos", "1 deuda"], ["en", "2 bills · 1 debt", "2 bills", "1 debt"], ["ca", "2 rebuts · 1 deute", "2 rebuts", "1 deute"]]) {
  for (const width of [412, 360]) {
    test("dos pagos de la misma deuda son una: cabecera y hoja (" + lang + ", " + width + " px)", async ({ page }) => {
      const estado = conCuotas(1, lang);
      estado.debts = [Object.assign(deuda("d1", "Préstamo sintético", 120.50, 5), { months: 3, asOf: 2026 * 12 + 8, balloon: 200 })];
      const recibos = await abre(page, { width, height: 800 }, estado);
      const paid = recibos.getByTestId("plan-paid"), n = paid.locator(".pr6-paid-h .pr6-n");
      await expect(n).toHaveText(texto);
      expect(await renglones(n)).toBeLessThan(1.5);
      await paid.locator(".pr6-paid-h").click();
      await expect(paid.locator('[data-recibo="debt_d1"]')).toBeVisible();
      await expect(paid.locator('[data-recibo="balloon_d1"]')).toBeVisible();
      await page.getByTestId("plan-reparto-chip").click();
      // Cada fila de la hoja cuenta lo que suma su importe: Recibos sin deudas y Deudas en deudas, no en cuotas.
      await page.getByTestId("plan-reparto-hoja").locator('.cas-row[data-k="recdeu"]').click();
      for (const [k, dice] of [["rec", rec], ["deu", solo]]) {
        const sub = page.getByTestId("plan-reparto-detalle").locator('.cas-row[data-k="' + k + '"] .cas-sub');
        await expect(sub).toHaveText(dice);
        expect(await renglones(sub)).toBeLessThan(1.5);
      }
    });
  }
}

test("portada: tres en «Por revisar», «Todos ›» abre la gestión y «Por pagar» en dos líneas", async ({ page }) => {
  const recibos = await abre(page, { width: 360, height: 780 });
  const review = recibos.getByTestId("plan-review");
  // Cuatro sin cargo y la luz, que cobró distinto con otro nombre (P1-11).
  await expect(review.locator(".v4-charge")).toHaveCount(5);
  await expect(review.locator(".v4-charge:not([inert] *)")).toHaveCount(3);
  await expect(review.getByRole("button", { name: /Ver los 5/ })).toBeVisible();

  const due = recibos.getByTestId("plan-due");
  const basuras = due.locator('[data-recibo="fixed_bas"]');
  // «categoría · banco» a la izquierda y cuándo debajo del importe (auditoría de diseño 237, P1-1):
  // en un renglón con todo, lo de delante se cortaba con «…». A 360 una categoría larga baja de
  // renglón ENTRE trozos (como mucho dos), nunca cortada; a 412 va en uno (`recibos-tres-y-duplicado`).
  await expect(basuras.locator(".pr6-cat")).toHaveText("Impuestos y multas · Sabadell");
  await expect(basuras.locator(".pr6-am .pr6-when")).toHaveText("en 5 días");
  expect(await renglones(basuras.locator(".sub"))).toBeLessThan(2.5);
  const [cw, sw] = await basuras.locator(".sub").evaluate((e) => [e.clientWidth, e.scrollWidth]);
  expect(sw).toBeLessThanOrEqual(cw + 1);
  expect(await basuras.locator(".mc-pt").evaluateAll((ps) => ps.every((p) => p.getClientRects().length === 1))).toBe(true);
  // Con una sola persona no sale «te han pagado 0 de 1».
  await expect(due.locator('[data-recibo="fixed_pepe"] .sub')).toContainText("falta su parte");
  await expect(due).not.toContainText("de 1");

  // Traspasos y entradas con la misma tarjeta, sin «ingreso (entra)».
  await expect(recibos.getByTestId("plan-transfers").locator(".pr6-row")).toHaveCount(1);
  await expect(recibos.getByTestId("plan-income").locator(".pr6-row")).toContainText("Sabadell");
  await expect(recibos.getByTestId("plan-income")).not.toContainText("entra)");

  // Las píldoras no se salen a 360 px, ni con la letra al 110 %, y no pierden la flecha
  // (auditoría 4.26.218: «Te deben 34,95 €» se quedaba sin ella y tocando el borde).
  const pildoras = async () => {
    for (const id of ["plan-llega", "plan-deben"]) {
      const p = await recibos.getByTestId(id).evaluate((e) => {
        const g = e.querySelector(".pr6-pill-go"), b = e.getBoundingClientRect(), gb = g.getBoundingClientRect();
        return { cw: e.clientWidth, sw: e.scrollWidth, go: getComputedStyle(g).display, dentro: gb.width > 0 && gb.right <= b.right - 4 };
      });
      expect(p.sw, id).toBeLessThanOrEqual(p.cw + 1);
      expect(p.go, id + ": la flecha").not.toBe("none");
      expect(p.dentro, id + ": la flecha dentro").toBe(true);
    }
  };
  await pildoras();
  await recibos.locator(".pr6-pills").evaluate((e) => e.querySelectorAll(".pr6-pill").forEach((p) => { p.style.fontSize = "15.4px"; }));
  await pildoras();
  const todos = due.getByTestId("plan-todos");
  await expect(todos).toHaveText("Todos");
  await todos.click();
  await expect(page.locator("[data-bills-manage]")).toBeVisible();
});

test("«¿Y si gasto…?»: con tres bancos el importe no se aplasta y «900,00 €» va en una línea", async ({ page }) => {
  const recibos = await abre(page, { width: 393, height: 727 });
  await recibos.getByTestId("plan-llega").click();
  const zona = page.getByTestId("llega-gasto");
  await expect(zona.locator(".chip[data-bank]")).toHaveCount(3);
  await page.getByTestId("llega-gasto-amt").click();
  for (const k of ["9", "0", "0"]) await zona.locator('.v4-keys button[aria-label="' + k + '"]').click();
  const amt = page.getByTestId("llega-gasto-amt");
  await expect(amt).toHaveText("900,00 €");
  const ancho = await amt.evaluate((e) => e.getBoundingClientRect().width);
  expect(ancho).toBeGreaterThan(140);
  const [cw, sw] = await amt.evaluate((e) => [e.clientWidth, e.scrollWidth]);
  expect(sw).toBeLessThanOrEqual(cw + 1);
  // Cada banco sigue entero y tocable.
  for (const c of await zona.locator(".chip[data-bank]").all()) expect((await c.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await zona.locator('.chip[data-bank="revolut"]').click();
  await expect(page.getByTestId("llega-gasto-txt")).toContainText("No llega");
  // Atrás con el teclado abierto lo pliega a él; el segundo atrás ya cierra la hoja.
  await expect(amt).toHaveAttribute("aria-expanded", "true");
  await page.goBack();
  await expect(amt).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("llega-sheet")).toBeVisible();
  await expect(amt).toHaveText("900,00 €");
  await page.goBack();
  await expect(page.getByTestId("llega-sheet")).toHaveCount(0);
});

test("«¿Cuánto es?» con un nombre largo: el nombre en un renglón y el título a la vista", async ({ page }) => {
  const recibos = await abre(page, { width: 393, height: 727 });
  await recibos.getByTestId("plan-todos").click();
  await page.locator('[data-bills-manage] [data-act="bill-add"]').first().click();
  const hoja = page.locator('.v4-sheet[data-sheet="recibo-pasos"]');
  await hoja.locator('[data-rp4-paso="0"] [data-rp4="name"]').fill("Seguro de hogar Mapfre con nombre muy largo de verdad");
  await hoja.locator(".rp4-cta").click();
  await expect(hoja).toHaveAttribute("data-paso", "1");
  // Con el paso aún deslizándose, el clic de Playwright falla, reintenta y desplaza él solo el cuerpo: el título
  // salía a -16 sin que la app moviera nada (CI del 14/12/2026; tocando por coordenadas, 60 de 60 a 0).
  await expect.poll(() => hoja.locator('[data-rp4-paso="1"]').evaluate((p) => !p.style.maxHeight
    && Math.abs(p.getBoundingClientRect().left - p.closest(".rp4-body").getBoundingClientRect().left) < 1)).toBe(true);
  for (const d of "9999999") await hoja.locator('[data-rp4-paso="1"] .v4-keys button[aria-label="' + d + '"]').click();
  const paso = hoja.locator('[data-rp4-paso="1"]');
  expect(await renglones(paso.locator(".rp4-amt > .rp4-dim"))).toBeLessThan(1.5);
  const m = await hoja.evaluate((h) => {
    const b = h.querySelector(".rp4-body"), t = h.querySelector('[data-rp4-paso="1"] .rp4-h').getBoundingClientRect();
    return { top: t.top - b.getBoundingClientRect().top, sobra: b.scrollHeight - b.clientHeight };
  });
  expect(m.top).toBeGreaterThanOrEqual(-1);
  // Las teclas se quedan en 56 px (dueño, D-13, 21/11/2026): en pantalla baja el paso se desplaza en vez de
  // encoger las teclas; lo que importa es que el título se vea y que «Siguiente» no tape una tecla
  // (recibos-escala-inicio.spec.mjs).
});
