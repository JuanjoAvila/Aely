import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, installFixtureClock } from "./fixtures.mjs";

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

// Táctil real (CDP): el sheet del «+» debe poder cerrarse tirando hacia abajo, igual que la
// ficha de editar gasto (petición 2026-07-18). Y desde 4.2.0 lleva chips de banco.
test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

test("Apuntar (+): banco en pastilla que se despliega y cierre tirando hacia abajo", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  const dismissNews = page.getByRole("button", { name: /Entendido|Got it/i });
  if (await dismissNews.count()) await dismissNews.first().click();

  await page.locator(".botnav-fab").click();
  const sheet = page.locator(".v4-sheet");
  await expect(sheet).toBeVisible();
  const ritmo=await sheet.evaluate(el=>{ const s=getComputedStyle(el); return {entrada:parseFloat(s.animationDuration)*1000,salida:parseFloat(s.transitionDuration)*1000}; });
  expect(ritmo.entrada).toBeGreaterThanOrEqual(400);
  expect(ritmo.salida).toBeGreaterThanOrEqual(300);
  // Esperar sheetup (.42s): si mides/arrastras a mitad de animación el gesto no cierra (flaky).
  await page.waitForTimeout(560);

  // Banco del apunte: una pastilla (como filtros en Gastos). Al tocarla salen
  // «Sin banco» y los bancos de las cuentas (Sabadell en el seed).
  await expect(sheet.locator('[data-testid="ap-bank"]')).toBeVisible();
  await expect(sheet.locator('[data-testid="ap-bank-list"]')).toHaveCount(0);
  await sheet.locator('[data-testid="ap-bank"]').click();
  const bankList = sheet.locator('[data-testid="ap-bank-list"]');
  await expect(bankList).toBeVisible();
  await expect(bankList.getByRole("button", { name: /Sabadell/ })).toBeVisible();
  await expect(bankList.getByRole("button", { name: /Sin banco|No bank|Sense banc/ })).toBeVisible();

  // Tirar hacia abajo desde la zona del importe → el sheet se va (mismo gesto que editar gasto).
  const bb = await sheet.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const x = Math.round(bb.x + bb.width / 2);
  const y0 = Math.round(bb.y + 24);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y0 + i * 48 }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(sheet).toHaveCount(0, { timeout: 3_000 });

  // También debe cerrar arrastrando desde el TECLADO numérico (la zona que más se toca).
  await page.locator(".botnav-fab").click();
  await expect(sheet).toBeVisible();
  // Esperar el fin de la animación de entrada (420 ms): medir el teclado a mitad de sheetup
  // da coordenadas fuera del viewport y los toques no llegan (falso negativo del test).
  await page.waitForTimeout(560);
  const keys = await page.locator(".v4-keys").boundingBox();
  const kx = Math.round(keys.x + keys.width / 2);
  const ky = Math.round(keys.y + 10);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: kx, y: ky }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: kx, y: ky + i * 40 }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(sheet).toHaveCount(0, { timeout: 3_000 });
});

test("Apuntar usa la ficha v4.1: cabecera compacta, forma de pago en una fila, una fila de categorías con «Todas ›» y CTA con importe", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  const dismissNews = page.getByRole("button", { name: /Entendido|Got it/i });
  if (await dismissNews.count()) await dismissNews.first().click();

  await page.locator(".botnav-fab").click();
  const sheet = page.locator(".v4-exp-sheet");
  await expect(sheet.locator(".v4-ficha-head .v4-seg")).toBeVisible();
  // Forma de pago (DIS-03): un segmentado Tarjeta · Efectivo · Bizum/transf. y la píldora del banco;
  // la fecha se cambia desde la cabecera, sin píldora 📅 repetida.
  await expect(sheet.locator(".v4-ficha-pay .v4-seg-btn")).toHaveCount(3);
  await expect(sheet.locator(".v4-ficha-pay .v4-ficha-meta-pill")).toHaveCount(1);
  await expect(sheet.locator(".v4-ficha-head [data-testid=\"ap-date\"]")).toBeVisible();
  await expect(sheet.locator('[data-testid="ap-efectivo"]')).toBeDisabled();
  // Una sola fila (DIS-01, 15/11): las tres más usadas (a 12 px no caben cuatro en un móvil) y,
  // desde el remate de la 235, «Todas ›» en la cabecera, que abre el catálogo entero.
  await expect(sheet.locator(".v4-ficha-cats .v4-ficha-cat")).toHaveCount(3);
  // «Todas ›» va en la cabecera, como en la ficha (ya no es la última baldosa).
  await expect(sheet.locator(".v4-ficha-cat-title [data-testid=ap-cat-more]")).toBeVisible();
  await expect(sheet.locator(".v4-ficha-cats [data-testid=ap-cat-more]")).toHaveCount(0);
  await expect(sheet.locator(".v4-keys")).toBeVisible();
  await expect(sheet.locator('[data-testid="ap-pay-card"]')).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.locator('[data-testid="ap-pay-card"]')).toContainText(/Tarjeta/);
  await expect(sheet.locator('[data-testid="ap-cat-bizum"]')).toHaveCount(0);

  // Al cerrar la hoja hija de categorías, Apuntar sigue vivo debajo: el fondo no puede
  // desbloquearse durante los 300 ms de salida ni al desmontarse solo la hija.
  await sheet.locator('[data-testid="ap-cat-more"]').click();
  const categorySheet = page.locator(".v4-ficha-cat-sheet");
  await expect(categorySheet).toBeVisible();
  // La hija es un portal hermano: el candado táctil de Apuntar no puede cancelar su touchmove.
  // El scroll nativo de CDP no es estable en headless; `defaultPrevented` prueba la causa exacta.
  const childMoveBlocked = await categorySheet.locator("button").first().evaluate((el) => {
    const ev = new Event("touchmove", { bubbles: true, cancelable: true });
    Object.defineProperty(ev, "touches", { value: [{ clientX: 10, clientY: 10 }] });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  expect(childMoveBlocked).toBe(false);
  const duringClose = await categorySheet.locator('[data-testid="expense-all-cat-ocio"]').evaluate((el) => {
    el.click();
    return {
      sheetOpen: document.documentElement.classList.contains("sheet-open"),
      overflow: document.body.style.overflow,
    };
  });
  expect(duringClose).toEqual({ sheetOpen: true, overflow: "hidden" });
  await expect(categorySheet).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await expect.poll(() => page.evaluate(() => ({
    sheetOpen: document.documentElement.classList.contains("sheet-open"),
    overflow: document.body.style.overflow,
  }))).toEqual({ sheetOpen: true, overflow: "hidden" });

  await sheet.locator(".v4-keys").getByRole("button", { name: "2", exact: true }).click();
  await sheet.locator(".v4-keys").getByRole("button", { name: "3", exact: true }).click();
  await expect(sheet.locator(".v4-cta")).toContainText(/23/);
});

test("Bizum es forma de pago: el gasto conserva Salud como categoría real", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  const dismissNews = page.getByRole("button", { name: /Entendido|Got it/i });
  if (await dismissNews.count()) await dismissNews.first().click();

  await page.locator(".botnav-fab").click();
  const sheet = page.locator(".v4-exp-sheet");
  await sheet.locator(".v4-exp-name").fill("Fisio"); await sheet.locator(".v4-exp-name").press("Enter"); // «Listo»: el numérico vuelve (DIS-05)
  await sheet.locator('[data-testid="ap-pay-transfer"]').click();
  await expect(sheet.locator('[data-testid="ap-pay-transfer"]')).toHaveAttribute("aria-pressed", "true");

  await sheet.locator('[data-testid="ap-cat-more"]').click();
  const categorySheet = page.locator(".v4-ficha-cat-sheet");
  await expect(categorySheet.locator('[data-testid="expense-all-cat-bizum"]')).toHaveCount(0);
  await categorySheet.locator('[data-testid="expense-all-cat-salud"]').click();
  await expect(categorySheet).toHaveCount(0);

  for (const d of ["4", "7"]) {
    await sheet.locator(".v4-keys").getByRole("button", { name: d, exact: true }).click();
  }
  await sheet.locator(".v4-cta").click();
  await expect(sheet).toHaveCount(0, { timeout: 3_000 });

  await expect.poll(() => page.evaluate(() => {
    const xs=JSON.parse(localStorage.getItem("micartera_v3_exp")||"[]");
    const e=xs.find((x) => x.merchant==="Fisio");
    return e && { category:e.category, noCard:e.noCard, amount:e.amount };
  })).toEqual({ category:"salud", noCard:true, amount:47 });
});

/* La hoja «¿Para qué fue este Bizum?» sale sola con uno reciente sin concepto y tapa la barra: es a propósito.
   Se cierra como haría una persona antes de seguir. */
async function cierraPreguntaBizum(page) {
  const hoja=page.getByTestId("bizum-concepto");
  await expect(hoja).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("bizum-concepto-no").click();
  await expect(hoja).toHaveCount(0);
}

test("un Bizum antiguo no cambia solo y se puede pasar a su categoría real", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses:[{
    id:"bizum-antiguo", date:"2026-09-24", amount:47, merchant:"Bizum a Ana",
    category:"bizum", source:"macrodroid", noCard:true
  }] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  const dismissNews = page.getByRole("button", { name: /Entendido|Got it/i });
  if (await dismissNews.count()) await dismissNews.first().click();
  await cierraPreguntaBizum(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  const row=page.locator('[data-expense-id="bizum-antiguo"]');
  await expect(row).toBeVisible();
  // La pestaña termina de asentarse con transform; click crudo evita que Playwright confunda esa
  // animación legítima con una fila inestable durante toda la espera de actionability.
  await row.evaluate((el) => el.click());

  const sheet=page.locator('.v4-exp-sheet');
  await expect(sheet.locator('[data-testid="exp-cat-bizum"]')).toHaveClass(/on/);
  await expect(sheet.locator('[data-testid="exp-pay-transfer"]')).toHaveAttribute("aria-pressed", "true");
  await sheet.locator(".v4-ficha-cat-title .v4-ficha-todas").click();
  const categorySheet=page.locator(".v4-ficha-cat-sheet");
  await expect(categorySheet.locator('[data-testid="expense-all-cat-bizum"]')).toHaveClass(/on/);
  await categorySheet.locator('[data-testid="expense-all-cat-bares"]').click();

  await expect.poll(() => page.evaluate(() => {
    const xs=JSON.parse(localStorage.getItem("micartera_v3_exp")||"[]");
    const e=xs.find((x) => x.id==="bizum-antiguo");
    return e && { category:e.category, noCard:e.noCard };
  })).toEqual({ category:"bares", noCard:true });
});

/* No era solo ese Bizum: con la despensa pintada aparte, cualquier cambio desde la ficha de un gasto dejaba la app repintándose
   sin fin y el cambio se perdía (23/12/2026). Cada caso cambia algo y comprueba que se guarda y que la app sigue contestando. */
const deFicha=(o) => Object.assign({ id:"g1", date:"2026-09-22", amount:12.5, merchant:"Mercado", category:"super", source:"manual" }, o);
const bizumDe=(o) => deFicha(Object.assign({ category:"bizum", source:"macrodroid", noCard:true, merchant:"Bizum a Ana" }, o));
const DESPENSA_USADA=[{ id:"despensa|1788213600000|1", amount:-30, date:"2026-09-10T10:00:00.000Z", despensa:1788213600000, n:1 }];
for (const [nombre, gasto, log, pago] of [
  ["la categoría de uno reciente apuntado a mano", deFicha()],
  ["la categoría de uno antiguo apuntado a mano", deFicha({ date:"2026-06-24" })],
  ["la categoría de un Bizum reciente", bizumDe()],
  ["la categoría de un Bizum antiguo con la despensa usada", bizumDe({ date:"2026-06-24" }), DESPENSA_USADA],
  ["la forma de pago", deFicha(), null, true],
]) test(`Cambiar un gasto no cuelga la app: ${nombre}`, async ({ page }) => {
  await seedLoggedInDashboard(page, Object.assign({ expenses:[gasto] }, log ? { reservaLog:log } : {}));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  const dismissNews = page.getByRole("button", { name: /Entendido|Got it/i });
  if (await dismissNews.count()) await dismissNews.first().click();
  // Solo se pregunta por los de las dos últimas semanas.
  if (gasto.category==="bizum" && gasto.date>="2026-09-12") await cierraPreguntaBizum(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  const row=page.locator('[data-expense-id="g1"]').first();
  await expect(row).toBeVisible();
  await row.evaluate((el) => el.click());
  const sheet=page.locator(".v4-exp-sheet");
  await expect(sheet).toBeVisible();
  if (pago) await sheet.locator('[data-testid="exp-pay-transfer"]').click({ timeout: 8000 });
  else {
    await sheet.locator(".v4-ficha-cat-title .v4-ficha-todas").click();
    await page.locator('.v4-ficha-cat-sheet [data-testid="expense-all-cat-bares"]').click({ timeout: 8000 });
  }
  // Colgada no contesta nunca: sin este tope la prueba esperaría hasta agotar el suyo sin decir por qué.
  await page.waitForTimeout(1500);
  expect(await Promise.race([page.evaluate(() => "viva"), new Promise((ok) => setTimeout(() => ok("colgada"), 5000))])).toBe("viva");
  const guardado=() => page.evaluate(() => { const e=JSON.parse(localStorage.getItem("micartera_v3_exp")||"[]").find((x) => x.id==="g1"); return e && { category:e.category, noCard:!!e.noCard }; });
  await expect.poll(guardado).toEqual(pago ? { category:"super", noCard:true } : { category:"bares", noCard:!!gasto.noCard });
});

// Multidivisa 4.14.0: la moneda del apunte es INDEPENDIENTE de la de visualización.
// Apuntas en ₺ con la app en €; el gasto se guarda convertido a euros.
test("Apuntar en ₺ con la app en €: convierte y guarda en euros", async ({ page }) => {
  // Sin esto, refreshFx (idle o al tocar ₺) pisa el fxRates sembrado con el BCE real
  // → 150 ₺ deja de ser 3,00 € y el assert falla en CI (flaky desde que .dev está en la CSP).
  await page.route(/api\.frankfurter\.(dev|app)/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        amount: 1, base: "EUR", date: "2026-08-04",
        // frankfurter: 1 EUR = N divisa → la app guarda XXX→EUR = 1/N. TRY:50 → 0,02 €/₺.
        rates: { TRY: 50, USD: 1.1, GBP: 0.85, CHF: 0.95, JPY: 160, CAD: 1.5, AUD: 1.6,
          CNY: 7.5, MXN: 20, SEK: 11, NOK: 11, DKK: 7.5, PLN: 4.3, BRL: 6, INR: 90 },
      }),
    });
  });
  await seedLoggedInDashboard(page, {
    settings: { autoPrices: false, theme: "green", currency: "EUR", lang: "es" },
    fxRates: { TRY: 0.02, USD: 0.92, GBP: 1.15, CHF: 1.05 },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  const dismissNews = page.getByRole("button", { name: /Entendido|Got it/i });
  if (await dismissNews.count()) await dismissNews.first().click();

  await page.locator(".botnav-fab").click();
  const sheet = page.locator(".v4-sheet");
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(450);

  await sheet.locator(".v4-ficha-currency").click();
  await sheet.getByRole("button", { name: "₺ TRY", exact: true }).click();
  await expect(sheet.locator(".v4-ficha-currency")).toContainText("₺");
  for (const d of ["1", "5", "0"]) {
    await sheet.locator(".v4-keys").getByRole("button", { name: d, exact: true }).click();
  }
  await sheet.locator(".v4-input").fill("Café Estambul"); await sheet.locator(".v4-input").press("Enter"); // «Listo»: el numérico vuelve (DIS-05)
  await sheet.locator(".v4-cta").click();
  await expect(sheet).toHaveCount(0, { timeout: 3_000 });

  const row = page.locator(".page.page-scroll-host .v4-gastos-list-body button[data-expense-id]")
    .filter({ has: page.getByText("Café Estambul", { exact: true }) });
  async function assertSavedExpense(timeout = 5_000) {
    // Inicio conserva el mismo concepto oculto: exigir la fila única de Gastos activa.
    await expect(page.locator('.botnav-tab[data-tour="gastos"]')).toHaveClass(/active/, { timeout });

    await expect(row).toHaveCount(1, { timeout });
    await expect(row.locator(".nm-title")).toHaveText("Café Estambul", { timeout });
    await expect(row).toBeVisible({ timeout });
    // 150 ₺ × 0,02 = 3 €: verificar tanto lo visible como la divisa original persistida.
    await expect(row.locator(".am")).toHaveText("3,00 €", { timeout });
    await expect(row.locator(".am")).toBeVisible({ timeout });
    await expect.poll(() => page.evaluate(() => {
      const exps = JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]");
      return exps.filter((e) => e && e.merchant === "Café Estambul").map((e) => ({
        amount: e.amount, ent: e.ent ?? null, source: e.source,
        origAmount: e.origAmount ?? null, origCur: e.origCur ?? null,
      }));
    }), { timeout }).toEqual([
      { amount: 3, ent: null, source: "manual", origAmount: 150, origCur: "TRY" },
    ]);
  }
  await assertSavedExpense();

  // El control altera el DOM real y llama al MISMO oráculo: texto oculto no acredita entrega.
  const rowStyle = await row.getAttribute("style");
  await test.step("oráculo rechaza concepto presente pero fila oculta", async () => {
    try {
      await row.evaluate((el) => { el.style.visibility = "hidden"; });
      await expect(row).toHaveCount(1);
      await expect(row.locator(".nm-title")).toHaveText("Café Estambul");
      await expect(assertSavedExpense(200)).rejects.toThrow(/toBeVisible/);
    } finally {
      await row.evaluate((el, style) => {
        if (style === null) el.removeAttribute("style"); else el.setAttribute("style", style);
      }, rowStyle);
    }
  });
  // Corrupciones sintéticas SOLO del almacenamiento de este caso; no cambian la fuente.
  const saved = await page.evaluate(() => localStorage.getItem("micartera_v3_exp"));
  for (const fault of ["sin guardar", "importe incorrecto", "entidad incorrecta", "duplicado", "divisa incorrecta"]) {
    await test.step("oráculo rechaza " + fault, async () => {
      try {
        await page.evaluate(({ saved, fault }) => {
          let exps = JSON.parse(saved);
          const exp = exps.find((e) => e && e.merchant === "Café Estambul");
          if (fault === "sin guardar") exps = exps.filter((e) => e !== exp);
          if (fault === "importe incorrecto") exp.amount = 300;
          if (fault === "entidad incorrecta") exp.ent = "sabadell";
          if (fault === "duplicado") exps.push({ ...exp });
          if (fault === "divisa incorrecta") exp.origCur = "USD";
          localStorage.setItem("micartera_v3_exp", JSON.stringify(exps));
        }, { saved, fault });
        await expect(assertSavedExpense(200)).rejects.toThrow(/toEqual/);
      } finally {
        await page.evaluate((saved) => localStorage.setItem("micartera_v3_exp", saved), saved);
      }
    });
  }
  await assertSavedExpense();
});

// El sheet «Más…» de períodos en Gastos era el ÚNICO sin swipe-para-cerrar (feedback 2026-07-18,
// «el más de la foto»). Gastos v5 (20/10/2026): los periodos viven en la hoja de Filtros, y es ella
// la que tiene que cerrarse igual que el resto.
test("Gastos › Filtros (con los periodos): cierra tirando hacia abajo", async ({ page }) => {
  // Con un gasto: sin ninguno, Gastos no ofrece filtros (app vacía, 08/12/2026).
  await seedLoggedInDashboard(page, { expenses: [{ id: "f1", date: new Date().toISOString().slice(0, 10) + "T12:00:00Z", amount: 9, category: "super", ent: "sabadell", merchant: "Súper sintético" }] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  const dismissNews = page.getByRole("button", { name: /Entendido|Got it/i });
  if (await dismissNews.count()) await dismissNews.first().click();

  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await page.locator('.page-scroll-host .gx-root').getByTestId("gastos-filtros").click();
  const sheet = page.locator(".v4-sheet");
  await expect(sheet.locator('[data-periodo="cycle"]')).toBeVisible();
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(450); // fin de la animación de entrada antes de medir

  const bb = await sheet.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const x = Math.round(bb.x + bb.width / 2);
  const y0 = Math.round(bb.y + 30);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y0 + i * 40 }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(sheet).toHaveCount(0, { timeout: 3_000 });
});

test("Apuntar (+): el calendario es de la casa, no el nativo de Android", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  const dismissNews = page.getByRole("button", { name: /Entendido|Got it/i });
  if (await dismissNews.count()) await dismissNews.first().click();

  await page.locator(".botnav-fab").click();
  const sheet = page.locator(".v4-sheet");
  await expect(sheet).toBeVisible();
  await expect(page.locator('input[type="date"]')).toHaveCount(0);
  await page.locator('[data-testid="ap-date"]').click();
  await expect(page.locator('[data-testid="mc-cal"]')).toBeVisible();
  await expect(page.locator('[data-testid="mc-cal"] .mc-cal-day').first()).toBeVisible();
});
