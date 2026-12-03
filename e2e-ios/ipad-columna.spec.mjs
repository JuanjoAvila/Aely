import { test, expect, devices } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "../e2e/fixtures.mjs";

/* En pantalla ancha TODA la app vive en la columna centrada de 520 px (2026-12-03). En iPad
   (y en cualquier navegador de más de 520 px, también Chromium: fallo de pantalla ancha de
   siempre, no solo de Safari) se veía rota:
   - el cajón de Ajustes, aparcado con `translateX(-100%)` sobre una caja centrada, quedaba
     DENTRO de la pantalla (145 px en vertical, 280 en horizontal) y tapaba títulos y filas;
   - la pestaña activa (`.page.page-scroll-host`, fixed) medía el viewport entero porque el
     `min-width:100%` de `.page` le gana al `max-width:520px`;
   - la barra de abajo sí iba en la columna, así que contenido y barra no casaban.
   Este spec mira el DOM, no capturas: caja del cajón cerrado, de la página y de la barra, y que
   lo primero que se lee de cada pestaña no lo tape nada. */

const HOY = "2026-10-14";
const COL = 520;
const { defaultBrowserType, ...IPAD } = devices["iPad (gen 7)"];
const { defaultBrowserType: _b, ...IPAD_H } = devices["iPad (gen 7) landscape"];

async function arranca(page) {
  const b = estadoHeredado(HOY);
  await page.clock.install({ time: new Date(HOY + "T12:00:00Z") });
  await seedLoggedInDashboard(page, { __seedOnce: true, ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })),
    settings: { lang: "es", autoPrices: false, theme: "green" } });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
}

/* Cajas en coordenadas de la página + lo que hay de verdad bajo el primer texto de la pestaña. */
async function mide(page) {
  return page.evaluate(() => {
    const caja = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width }; };
    const host = document.querySelector(".page.page-scroll-host");
    let texto = null;
    if (host) {
      const tw = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
      for (let n = tw.nextNode(); n; n = tw.nextNode()) {
        if (!n.textContent.trim()) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        const r = rg.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight) continue;
        const x = r.left + Math.min(4, r.width / 2), y = r.top + r.height / 2;
        const hit = document.elementFromPoint(x, y);
        texto = { txt: n.textContent.trim().slice(0, 30), l: r.left, encima: hit && !host.contains(hit) ? (hit.className || hit.tagName) + "" : null };
        break;
      }
    }
    return {
      vw: innerWidth,
      host: caja(host),
      botnav: caja(document.querySelector(".botnav")),
      aparcados: [...document.querySelectorAll(".settings-push:not(.open),.settings-slide:not(.open)")].map((e) => ({ cls: e.className, ...caja(e) })),
      texto,
    };
  });
}

function compruebaColumna(m, donde) {
  const izq = (m.vw - COL) / 2, der = izq + COL;
  for (const a of m.aparcados) {
    expect(a.r <= 0.5 || a.l >= m.vw - 0.5, donde + ": cajón cerrado asoma [" + a.l + ".." + a.r + "] " + a.cls).toBe(true);
  }
  expect(m.host, donde + ": sin página activa").not.toBeNull();
  expect(m.host.l, donde + ": la página sale de la columna por la izquierda").toBeGreaterThanOrEqual(izq - 0.5);
  expect(m.host.r, donde + ": la página sale de la columna por la derecha").toBeLessThanOrEqual(der + 0.5);
  expect(Math.abs(m.host.l - m.botnav.l) < 1 && Math.abs(m.host.r - m.botnav.r) < 1,
    donde + ": página [" + m.host.l + ".." + m.host.r + "] y barra [" + m.botnav.l + ".." + m.botnav.r + "] no casan").toBe(true);
  expect(m.texto, donde + ": sin texto visible en la página").not.toBeNull();
  expect(m.texto.l, donde + ": «" + m.texto.txt + "» empieza fuera de la columna").toBeGreaterThanOrEqual(izq - 0.5);
  expect(m.texto.encima, donde + ": «" + m.texto.txt + "» tapado por " + m.texto.encima).toBeNull();
}

/* Con una capa encima (Perfil, Apuntar), a los lados de la columna no puede verse Inicio. */
async function ladosLimpios(page, donde) {
  const fuera = await page.evaluate(() => {
    const out = [];
    for (const x of [8, innerWidth - 8]) for (const y of [innerHeight * 0.3, innerHeight * 0.6]) {
      const hit = document.elementFromPoint(x, y);
      const malo = hit && hit.closest(".page, .settings-push:not(.open), .settings-slide:not(.open)");
      if (malo) out.push(Math.round(x) + "," + Math.round(y) + " " + malo.className);
    }
    return out;
  });
  expect(fuera, donde + ": Inicio asoma a los lados").toEqual([]);
}

for (const [nombre, disp] of [["vertical", IPAD], ["horizontal", IPAD_H]]) {
  test.describe("iPad " + nombre + " · columna de 520 px", () => {
    test.use(disp);

    test("pestañas: cajón fuera, página y barra en la columna, título sin tapar", async ({ page }) => {
      await arranca(page);
      compruebaColumna(await mide(page), "Inicio");
      for (const tour of ["gastos", "plan", "cartera"]) {
        await page.locator('.botnav [data-tour="' + tour + '"]').click();
        await expect(page.locator('.botnav [data-tour="' + tour + '"]')).toHaveClass(/active/);
        await page.waitForTimeout(500);
        compruebaColumna(await mide(page), tour);
      }
    });

    test("Perfil y Apuntar: nada de Inicio a los lados", async ({ page }) => {
      await arranca(page);
      await page.locator(".page .v4-avatar").first().click();
      await page.waitForTimeout(700);
      await ladosLimpios(page, "Perfil");
      await page.keyboard.press("Escape");
      await page.goto("/");
      await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
      await dismissNews(page);
      await page.locator(".botnav-fab").click();
      await expect(page.locator(".v4-keys").first()).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(500);
      await ladosLimpios(page, "Apuntar");
    });
  });
}
