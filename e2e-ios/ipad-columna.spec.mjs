import { test, expect, devices } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "../e2e/fixtures.mjs";

/* Desde 720x600 px la app usa todo el ancho en dos columnas (`mc-ancho`, 22/12/2026); con menos
   (pantalla partida, letra enorme) vive en la columna centrada de 520 px. El iPad se mira de las dos
   formas: entero y en pantalla partida de 700.
   Lo de la columna es del 2026-12-03. En iPad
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
const PARTIDA = { ...IPAD, viewport: { width: 700, height: 1080 } };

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
      ancho: document.documentElement.classList.contains("mc-ancho"),
      host: caja(host),
      botnav: caja(document.querySelector(".botnav")),
      aparcados: [...document.querySelectorAll(".settings-push:not(.open),.settings-slide:not(.open)")].map((e) => ({ cls: e.className, ...caja(e) })),
      texto,
    };
  });
}

function compruebaColumna(m, donde, ancho) {
  expect(m.ancho, donde + ": maqueta equivocada").toBe(ancho);
  const izq = ancho ? 0 : (m.vw - COL) / 2, der = m.vw - izq;
  for (const a of m.aparcados) {
    expect(a.r <= 0.5 || a.l >= m.vw - 0.5, donde + ": cajón cerrado asoma [" + a.l + ".." + a.r + "] " + a.cls).toBe(true);
  }
  expect(m.host, donde + ": sin página activa").not.toBeNull();
  expect(m.host.l, donde + ": la página sale de la columna por la izquierda").toBeGreaterThanOrEqual(izq - 0.5);
  expect(m.host.r, donde + ": la página sale de la columna por la derecha").toBeLessThanOrEqual(der + 0.5);
  expect(Math.abs(m.host.l - m.botnav.l) < 1 && Math.abs(m.host.r - m.botnav.r) < 1,
    donde + ": página [" + m.host.l + ".." + m.host.r + "] y barra [" + m.botnav.l + ".." + m.botnav.r + "] no casan").toBe(true);
  if (ancho) expect(m.host.w, donde + ": no usa todo el ancho").toBeGreaterThanOrEqual(m.vw - 0.5);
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

for (const [nombre, disp, ancho] of [["vertical", IPAD, true], ["horizontal", IPAD_H, true], ["pantalla partida", PARTIDA, false]]) {
  test.describe("iPad " + nombre + (ancho ? " · a todo el ancho" : " · columna de 520 px"), () => {
    test.use(disp);

    test("pestañas: cajón fuera, página y barra casan, título sin tapar", async ({ page }) => {
      await arranca(page);
      compruebaColumna(await mide(page), "Inicio", ancho);
      for (const tour of ["gastos", "plan", "cartera"]) {
        await page.locator('.botnav [data-tour="' + tour + '"]').click();
        await expect(page.locator('.botnav [data-tour="' + tour + '"]')).toHaveClass(/active/);
        // Con la máquina cargada el host de la pestaña nueva tarda más de 500 ms en montarse
        // («plan: sin página activa», 1 de 42 en el humo con tres dispositivos a la vez).
        await page.waitForFunction(() => !!document.querySelector(".page.page-scroll-host"), null, { timeout: 10_000 });
        await page.waitForTimeout(500);
        compruebaColumna(await mide(page), tour, ancho);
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

/* EL GESTO DE AJUSTES SIGUE AL DEDO A CUALQUIER ANCHO (2026-12-03). Al aparcar el cajón a
   `-(50vw + 50%)` en pantalla ancha, el arrastre seguía escribiendo `translate3d(%)` sobre su
   ancho y midiendo el recorrido con `innerWidth`: al primer movimiento reclamado el cajón saltaba
   de golpe a [-375..145] en vertical ([-240..280] en horizontal) y luego iba más lento que el dedo
   (420 px de dedo, 231 de cajón). Se arrastra con toques sintéticos (WebKit no tiene CDP) en pasos
   de 30 px y se exige: nada asomando al reclamar el gesto y que cada paso mueva el cajón lo mismo
   que el dedo, al abrir y al cerrar. El iPhone va también, de control: allí siempre fue 1:1. */
const PASO = 30;
const cajonSel = '.settings-push:not([class*="v4-"])';

async function toca(page, h, tipo, x, y) {
  const t = [{ identifier: 0, clientX: x, clientY: y, pageX: x, pageY: y }], fin = tipo === "touchend";
  await h.dispatchEvent(tipo, { touches: fin ? [] : t, targetTouches: fin ? [] : t, changedTouches: t, bubbles: true, cancelable: true });
}

/* Arrastra en horizontal y devuelve la caja del cajón tras cada paso (con si ya es nuestro). */
async function arrastraCajon(page, x0, y, pasos, signo) {
  const h = await page.evaluateHandle(([x, yy]) => document.elementFromPoint(x, yy), [x0, y]);
  const traza = [];
  await toca(page, h, "touchstart", x0, y);
  for (let i = 1; i <= pasos; i++) {
    await toca(page, h, "touchmove", x0 + signo * PASO * i, y);
    await page.waitForTimeout(25);
    traza.push(await page.evaluate((s) => { const d = document.querySelector(s); const r = d.getBoundingClientRect();
      return { l: r.left, r: r.right, drag: d.classList.contains("dragging") }; }, cajonSel));
  }
  await toca(page, h, "touchend", x0 + signo * PASO * pasos, y);
  await page.waitForTimeout(900);
  return traza;
}

function sigueAlDedo(traza, borde, signo, donde) {
  const i0 = traza.findIndex((p) => p.drag);
  expect(i0, donde + ": el gesto no llegó a ser del cajón").toBeGreaterThanOrEqual(0);
  const s = traza.map((p) => Math.round(p[borde]) + (p.drag ? "D" : "")).join(" ");
  // Al reclamarlo, como mucho un paso de dedo a la vista (antes: 145 / 280 px de golpe).
  if (signo > 0) expect(traza[i0].r, donde + ": salto al reclamar el gesto · " + s).toBeLessThanOrEqual(PASO + 1);
  for (let i = i0 + 1; i < traza.length; i++) {
    const d = traza[i][borde] - traza[i - 1][borde];
    if (signo > 0 && traza[i].l >= -0.5) break;   // ya abierto del todo: el cajón se para
    expect(Math.abs(d - signo * PASO), donde + ": paso " + i + " mueve " + Math.round(d) + " px con " + signo * PASO + " de dedo · " + s).toBeLessThanOrEqual(1.5);
  }
}

for (const [nombre, disp] of [["iPad vertical", IPAD], ["iPad horizontal", IPAD_H], ["iPad pantalla partida", PARTIDA], ["iPhone 14 (control)", (({ defaultBrowserType, ...d }) => d)(devices["iPhone 14"])]]) {
  test.describe(nombre + " · gesto de Ajustes", () => {
    test.use(disp);

    test("abre y cierra siguiendo al dedo, sin salto", async ({ page }) => {
      await arranca(page);
      await page.waitForTimeout(600);
      // A lo ancho Ajustes sale pegado a la izquierda; en columna, dentro de ella.
      const vw = page.viewportSize().width, izq = vw >= 720 ? 0 : Math.max(0, (vw - COL) / 2);
      const aparcado = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().right, cajonSel);
      expect(aparcado, nombre + ": cajón aparcado asoma").toBeLessThanOrEqual(0.5);
      sigueAlDedo(await arrastraCajon(page, izq + 30, 200, 12, 1), "r", 1, nombre + " abrir");
      await expect(page.locator(cajonSel)).toHaveClass(/open/);
      // Ajustes abierto: 520 px como mucho, en su sitio.
      const ab = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, r: r.right }; }, cajonSel);
      expect(Math.abs(ab.l - izq) <= 0.5 && Math.abs(ab.r - (izq + Math.min(COL, vw))) <= 0.5, nombre + ": Ajustes abierto fuera de su sitio [" + ab.l + ".." + ab.r + "]").toBe(true);
      sigueAlDedo(await arrastraCajon(page, izq + Math.min(COL, vw) - 40, 300, 8, -1), "l", -1, nombre + " cerrar");
      await expect(page.locator(cajonSel)).not.toHaveClass(/open/);
      const fin = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().right, cajonSel);
      expect(fin, nombre + ": cajón cerrado asoma").toBeLessThanOrEqual(0.5);
    });
  });
}
