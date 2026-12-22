import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW } from "./fixtures.mjs";

/* PULIDO v4 — P9 (mantener ⌫ borra de seguido) y P10 (separador del idioma).
   El teclado está extraído a NumPad: un solo sitio, dos hojas (Apuntar y Aportar). */

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

async function abrirApuntar(page, overrides) {
  await seedLoggedInDashboard(page, Object.assign({ budget: 500 }, overrides || {}));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.locator(".botnav-fab").click();
  const sheet = page.locator(".v4-sheet");
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(450);
  return sheet;
}

async function teclear(sheet, digits) {
  for (const d of digits) {
    await sheet.locator(".v4-keys").getByRole("button", { name: d, exact: true }).click();
  }
}

function cifrasImporte(txt) {
  return String(txt).replace(/[^\d.,]/g, "");
}

async function pointerDownBorrar(page) {
  // React 17+ escucha en el root: el evento tiene que burbujear. dispatchEvent de Playwright
  // por defecto NO burbujea y el hold no arranca (lo vimos: 6 cifras intactas).
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".v4-keys button")]
      .find((b) => b.getAttribute("aria-label") === "Borrar");
    btn.dispatchEvent(new PointerEvent("pointerdown", {
      bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 1, isPrimary: true, pointerType: "touch",
    }));
  });
}
async function pointerUpBorrar(page) {
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".v4-keys button")]
      .find((b) => b.getAttribute("aria-label") === "Borrar");
    if (!btn) throw new Error("Falta Borrar al soltar");
    btn.dispatchEvent(new PointerEvent("pointerup", {
      bubbles: true, cancelable: true, button: 0, buttons: 0, pointerId: 1, isPrimary: true, pointerType: "touch",
    }));
  });
}

test("★ P9: mantener pulsado ⌫ borra varias cifras y al soltar PARA", async ({ page }) => {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date(FIXTURE_NOW) });
  const sheet = await abrirApuntar(page);
  await teclear(sheet, ["1", "2", "3", "4", "5", "6"]);
  await expect(sheet.locator(".v4-apuntar-amt")).toContainText("123456");

  // El viaje al driver entre leer la cifra y soltar podía durar otro intervalo
  // de borrado. El reloj solo avanza dentro del gesto y después de soltar.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await pointerDownBorrar(page);
  await page.clock.runFor(560);
  // Un borrado al pulsar y otros dos a los 470 y 540 ms. Así comprobamos
  // que aún queda algo que borrar si el intervalo sobrevive a pointerup.
  await expect.poll(async () => cifrasImporte(await sheet.locator(".v4-apuntar-amt").innerText())).toBe("123");
  const aMitad = cifrasImporte(await sheet.locator(".v4-apuntar-amt").innerText());
  expect(aMitad.replace(/[.,]/g, "").length).toBeLessThan(6);
  expect(aMitad.replace(/[.,]/g, "").length).toBeGreaterThan(0);

  await pointerUpBorrar(page);
  await page.clock.runFor(400);
  const alSoltar = cifrasImporte(await sheet.locator(".v4-apuntar-amt").innerText());
  expect(alSoltar).toBe(aMitad);
});

test("★ P9: cerrar el sheet a mitad de pulsación no deja el timer vivo", async ({ page }) => {
  const sheet = await abrirApuntar(page);
  await teclear(sheet, ["1", "2", "3", "4", "5"]);
  await pointerDownBorrar(page);
  // El overlay se cierra con history.back (useBackClose), no con Escape. Así el NumPad se
  // desmonta SIN pointerup — justo el caso en el que el timer se comía el siguiente importe.
  await page.goBack();
  await expect(page.locator(".v4-sheet")).toHaveCount(0, { timeout: 3_000 });
  await page.waitForTimeout(800);

  await page.locator(".botnav-fab").click();
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(450);
  await teclear(sheet, ["9", "9"]);
  const antes = cifrasImporte(await sheet.locator(".v4-apuntar-amt").innerText());
  expect(antes).toContain("99");
  await page.waitForTimeout(500);
  const despues = cifrasImporte(await sheet.locator(".v4-apuntar-amt").innerText());
  expect(despues).toBe(antes);
});

test("★ P10: en inglés la tecla pone «.» y escribe «.»", async ({ page }) => {
  const sheet = await abrirApuntar(page, {
    settings: { autoPrices: false, theme: "green", lang: "en" },
  });
  const keys = sheet.locator(".v4-keys");
  await expect(keys.getByRole("button", { name: ".", exact: true })).toBeVisible();
  await expect(keys.getByRole("button", { name: ",", exact: true })).toHaveCount(0);
  await teclear(sheet, ["1", "2"]);
  await keys.getByRole("button", { name: ".", exact: true }).click();
  await teclear(sheet, ["5", "0"]);
  await expect(sheet.locator(".v4-apuntar-amt")).toContainText("12.50");
  await sheet.locator(".v4-input").fill("P10 decimal"); await sheet.locator(".v4-input").press("Enter"); // «Listo»: el numérico vuelve (DIS-05)
  await sheet.locator(".v4-cta").click();
  await expect(page.locator(".v4-sheet")).toHaveCount(0, { timeout: 3_000 });
  const row = page.locator(".page.page-scroll-host .v4-gastos-list-body button[data-expense-id]")
    .filter({ has: page.getByText("P10 decimal", { exact: true }) });
  async function assertSavedExpense(timeout = 5_000) {
    // Inicio conserva un duplicado oculto: comprobar la fila de Gastos activa, no el orden del DOM.
    await expect(page.locator('.botnav-tab[data-tour="gastos"]')).toHaveClass(/active/, { timeout });

    await expect(row).toHaveCount(1, { timeout });
    await expect(row.locator(".nm-title")).toHaveText("P10 decimal", { timeout });
    await expect(row).toBeVisible({ timeout });
    // Si el parseo quitara los puntos (miles ES), DOM y persistencia deben rechazar 1250.
    await expect(row.locator(".am")).toHaveText("12.50 €", { timeout });
    await expect(row.locator(".am")).toBeVisible({ timeout });
    await expect.poll(() => page.evaluate(() => {
      const exps = JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]");
      return exps.filter((e) => e && e.merchant === "P10 decimal").map((e) => ({
        amount: e.amount, ent: e.ent ?? null, source: e.source,
        origAmount: e.origAmount ?? null, origCur: e.origCur ?? null,
      }));
    }), { timeout }).toEqual([
      { amount: 12.5, ent: null, source: "manual", origAmount: null, origCur: null },
    ]);
  }
  await assertSavedExpense();

  // El control altera el DOM real y llama al MISMO oráculo: texto oculto no acredita entrega.
  const rowStyle = await row.getAttribute("style");
  await test.step("oráculo rechaza concepto presente pero fila oculta", async () => {
    try {
      await row.evaluate((el) => { el.style.visibility = "hidden"; });
      await expect(row).toHaveCount(1);
      await expect(row.locator(".nm-title")).toHaveText("P10 decimal");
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
          const exp = exps.find((e) => e && e.merchant === "P10 decimal");
          if (fault === "sin guardar") exps = exps.filter((e) => e !== exp);
          if (fault === "importe incorrecto") exp.amount = 1250.0;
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
