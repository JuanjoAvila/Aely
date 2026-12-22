import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "./fixtures.mjs";

/* TABLETA A LO ANCHO (22/12/2026, «no es lo mismo que iphone, se ve un poco cutron en todo el
   medio»). Desde 720x600 px, ya descontada la letra, la app usa toda la pantalla y reparte cada
   pestaña en dos columnas (`mc-ancho`); por debajo sigue la columna de siempre. Se mira el DOM:
   ancho usado, qué va a cada lado, que nada se salga y que gestos, Ajustes y hojas funcionen. */

const HOY = "2026-10-14";
const TAMANOS = [
  { nombre: "tableta vertical", width: 834, height: 1194, ancho: true },
  { nombre: "tableta horizontal", width: 1194, height: 834, ancho: true },
  { nombre: "móvil", width: 390, height: 844, ancho: false },
];
const PESTANAS = ["inicio", "gastos", "plan", "cartera"];

async function arranca(page, settings) {
  const b = estadoHeredado(HOY);
  await page.clock.install({ time: new Date(HOY + "T12:00:00Z") });
  await seedLoggedInDashboard(page, { __seedOnce: true, ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })),
    settings: { lang: "es", autoPrices: false, theme: "green", ...settings } });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
}

async function ve(page, tour) {
  const tab = page.locator('.botnav [data-tour="' + tour + '"]');
  await tab.click();
  await expect(tab).toHaveClass(/active/);
  await page.waitForFunction(() => !!document.querySelector(".page.page-scroll-host"));
  await page.waitForTimeout(600);
}

const esAncho = (page) => page.evaluate(() => document.documentElement.classList.contains("mc-ancho"));
const caja = (page, sel) => page.locator(sel).first().evaluate((e) => {
  const r = e.getBoundingClientRect();
  return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width };
});

/* Lo que pinta la pestaña activa y se sale por los lados. Lo que va dentro de una tira que se
   desplaza en horizontal (chips, carrusel de metas del móvil) no cuenta: está para eso. */
const seSale = (page) => page.evaluate(() => {
  const host = document.querySelector(".page.page-scroll-host"), out = [];
  if (host.scrollWidth > host.clientWidth + 1) out.push("la página se desplaza " + (host.scrollWidth - host.clientWidth) + " px");
  for (const e of host.querySelectorAll("*")) {
    if (e.childElementCount || !(e.textContent || "").trim()) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || (r.left >= -1 && r.right <= innerWidth + 1)) continue;
    let tira = false;
    for (let p = e.parentElement; p && p !== host; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") { tira = true; break; }
    if (!tira) out.push(e.textContent.trim().slice(0, 30) + " [" + Math.round(r.left) + ".." + Math.round(r.right) + "]");
  }
  return out;
});

/* Deslizar con el dedo de verdad (CDP). */
async function desliza(page, x0, x1, y, paso = 12) {
  const cdp = await page.context().newCDPSession(page);
  const t = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  await t("touchStart", x0);
  for (let i = 1; i <= 14; i++) { await t("touchMove", x0 + ((x1 - x0) * i) / 14); await page.waitForTimeout(paso); }
  await t("touchEnd");
  await page.waitForTimeout(900);
}

for (const t of TAMANOS) {
  test.describe(t.nombre + " " + t.width + "x" + t.height, () => {
    test.use({ viewport: { width: t.width, height: t.height } });

    test("las cuatro pestañas usan su ancho y nada se sale", async ({ page }) => {
      await arranca(page);
      expect(await esAncho(page)).toBe(t.ancho);
      for (const tour of PESTANAS) {
        await ve(page, tour);
        const host = await caja(page, ".page.page-scroll-host");
        expect(host.l, tour + ": la página no empieza en el borde").toBeLessThanOrEqual(0.5);
        expect(host.r, tour + ": la página no llega al otro borde").toBeGreaterThanOrEqual(t.width - 0.5);
        expect(await seSale(page), tour).toEqual([]);
      }
    });

    test("cada cosa en su lado: Inicio, Gastos y Cartera", async ({ page }) => {
      await arranca(page);
      const cols = await page.locator(".page-scroll-host .v4-inicio-col").evaluateAll((l) => l.map((e) => {
        const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width, d: getComputedStyle(e).display };
      }));
      expect(cols).toHaveLength(2);
      if (t.ancho) {
        expect(cols[0].r).toBeLessThan(cols[1].l);
        expect(Math.abs(cols[0].w - cols[1].w)).toBeLessThan(1);
        expect(cols[0].w).toBeGreaterThan(330);
      } else expect(cols.map((c) => c.d)).toEqual(["contents", "contents"]);

      await ve(page, "gastos");
      const mov = await caja(page, ".page-scroll-host button.v4-mov");
      const cab = await caja(page, ".page-scroll-host .gx-head");
      if (t.ancho) {
        expect(cab.r, "resumen y movimientos se pisan").toBeLessThan(mov.l);
        // La lista se desplaza y el resumen no se mueve del sitio.
        await page.locator(".page.page-scroll-host").evaluate((h) => { h.scrollTop = 600; });
        await page.waitForTimeout(400);
        expect(await page.locator(".page.page-scroll-host").evaluate((h) => h.scrollTop)).toBeGreaterThan(100);
        expect(Math.abs((await caja(page, ".page-scroll-host .gx-head")).t - cab.t)).toBeLessThan(12);
      } else expect(cab.b).toBeLessThanOrEqual(mov.t);

      await ve(page, "cartera");
      const bl = await page.locator(".page-scroll-host .v4-cartera-cols>[data-bloque]").evaluateAll((l) => l.map((e) => {
        const r = e.getBoundingClientRect(); return { id: e.dataset.bloque, l: r.left, r: r.right, d: getComputedStyle(e).display };
      }));
      const cuentas = bl.find((x) => x.id === "cuentas"), otros = bl.filter((x) => x.id !== "cuentas");
      expect(cuentas).toBeTruthy();
      expect(otros.length).toBeGreaterThan(0);
      if (t.ancho) for (const o of otros) expect(cuentas.r, o.id + " no va a la derecha de las cuentas").toBeLessThan(o.l);
      else for (const x of bl) expect(x.d).toBe("contents");
    });

    // Lento a propósito: por debajo de 0,45 px/ms solo decide la distancia, no el gesto rápido.
    test("un arrastre lento de 130 px cambia de pestaña y uno de 60 no", async ({ page }) => {
      await arranca(page);
      const x = t.width * 0.8, activa = page.locator(".botnav-tab.active");
      const lento = async (px) => {
        const antes = await page.evaluate(() => performance.now());
        await desliza(page, x, x - px, 200, 40);
        expect(px / ((await page.evaluate(() => performance.now())) - antes - 900)).toBeLessThan(0.4);
      };
      await lento(60);
      await expect(activa).toHaveAttribute("data-tour", "inicio");
      await lento(130);
      await expect(activa).toHaveAttribute("data-tour", "gastos");
    });

    test("deslizar cambia de pestaña y Ajustes abre y cierra", async ({ page }) => {
      await arranca(page);
      await desliza(page, t.width * 0.8, t.width * 0.3, 200);
      await expect(page.locator('.botnav [data-tour="gastos"]')).toHaveClass(/active/);
      await ve(page, "inicio");

      await desliza(page, t.width * 0.25, t.width * 0.25 + Math.min(420, t.width * 0.7), 200);
      const cajon = page.locator(".settings-push.aj-cajon");
      await expect(cajon).toHaveClass(/open/);
      await page.waitForTimeout(500);
      const a = await caja(page, ".settings-push.aj-cajon");
      expect(Math.abs(a.l)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(a.w - Math.min(520, t.width))).toBeLessThanOrEqual(0.5);
      // En tableta queda la app a la vista bajo el velo, y tocarla cierra.
      if (t.ancho) await page.mouse.click(t.width - 40, t.height / 2);
      else await cajon.locator(".settings-push-h .back").click();
      await expect(cajon).not.toHaveClass(/open/);
      await page.waitForTimeout(700);
      expect((await caja(page, ".settings-push.aj-cajon")).r).toBeLessThanOrEqual(0.5);
      await expect(page.locator(".aj-velo")).toBeHidden();
    });
  });
}

test.describe("tableta: hojas y letra", () => {
  test.use({ viewport: { width: 834, height: 1194 } });

  test("girar con Apuntar abierto y el teclado puesto no pierde nada", async ({ page }) => {
    await arranca(page);
    await page.locator(".botnav-fab").click();
    const hoja = page.locator(".v4-exp-sheet");
    await expect(hoja).toBeVisible();
    for (const k of ["2", "7"]) await page.locator(".v4-keys button").filter({ hasText: new RegExp("^" + k + "$") }).click();
    const concepto = hoja.locator("textarea").first();
    await concepto.fill("Cena de prueba");
    // El teclado de Android encoge el alto; al girar con él puesto quedan 430 px, por debajo de los
    // 600, y la maqueta se deshacía y volvía detrás de la hoja.
    for (const [width, height] of [[834, 830], [1194, 430], [1194, 834]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);
      const donde = width + "x" + height;
      expect(await esAncho(page), donde + ": pierde la maqueta").toBe(true);
      await expect(concepto, donde).toHaveValue("Cena de prueba");
      await expect(hoja, donde).toContainText("27");
      const r = await caja(page, ".v4-exp-sheet");
      expect(Math.abs(r.w - 520), donde + ": la hoja no mide 520").toBeLessThanOrEqual(0.5);
      expect(Math.abs((r.l + r.r) / 2 - width / 2), donde + ": la hoja no va centrada").toBeLessThanOrEqual(0.5);
    }
  });

  test("con la letra enorme no caben dos columnas: la columna de siempre", async ({ page }) => {
    await arranca(page, { textSize: "huge" });
    expect(await esAncho(page)).toBe(false);
    await page.setViewportSize({ width: 1194, height: 834 });
    await expect.poll(() => esAncho(page)).toBe(true);
  });
});

/* Las columnas de tableta son envoltorios sin caja en el móvil (`display:contents`). La hoja que
   sube su borde para no partir un texto de detrás los tomaba por vacíos, no miraba dentro y volvía
   a dejar el renglón cortado (22/12/2026: la única diferencia con el iPhone de antes). */
for (const [width, height] of [[390, 844], [430, 932], [412, 915]]) {
  test("móvil " + width + "x" + height + ": el borde de Apuntar no parte un texto de Inicio", async ({ page }) => {
    await page.setViewportSize({ width, height });
    await arranca(page);
    await page.locator(".botnav-fab").click();
    await expect(page.locator(".v4-exp-sheet")).toBeVisible();
    await page.waitForTimeout(800);
    const partidos = await page.evaluate(() => {
      const y = document.querySelector(".v4-exp-sheet").getBoundingClientRect().top;
      return [...document.querySelectorAll(".page-scroll-host *")].filter((e) => {
        if (e.childElementCount || !(e.textContent || "").trim()) return false;
        const r = e.getBoundingClientRect();
        return r.height > 0 && r.right > 0 && r.left < innerWidth && y > r.top + 2 && y < r.bottom - 2;
      }).map((e) => e.textContent.trim().slice(0, 40));
    });
    expect(partidos).toEqual([]);
  });
}
