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

async function arranca(page, settings, extra) {
  const b = { ...estadoHeredado(HOY), ...extra };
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

/* Con otro ancho de letra, desde Ajustes y sin recargar. El evento abre Ajustes desde cualquier pestaña. */
async function cambiaLetra(page, valor) {
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-settings")));
  const aj = page.locator(".settings-push.aj-cajon");
  await expect(aj).toHaveClass(/open/);
  const boton = aj.locator('button[data-ts="' + valor + '"]');
  // Plegado, el grupo sigue montado con alto 0: se mira su clase, no si se ve.
  // `has` busca desde dentro del grupo: con `boton`, que cuelga de Ajustes, no casa nunca y lo plegaba.
  if (!(await aj.locator(".collapsible.open", { has: page.locator('button[data-ts="' + valor + '"]') }).count())) await aj.locator(".set-row", { hasText: "Accesibilidad" }).first().click();
  await boton.click();
  await expect(boton).toHaveAttribute("aria-pressed", "true");
  await aj.locator(".settings-push-h .back").click();
  await expect(aj).not.toHaveClass(/open/);
  await page.waitForTimeout(600);
}

for (const t of TAMANOS) {
  test.describe(t.nombre + " " + t.width + "x" + t.height, () => {
    test.use({ viewport: { width: t.width, height: t.height } });

    test("las cuatro pestañas usan su ancho y nada se sale", async ({ page }) => {
      await arranca(page);
      expect(await esAncho(page)).toBe(t.ancho);
      // El punto de hoy: en tableta la gráfica se estira y el círculo salía ovalado; lo pinta el trazo.
      const grafica = page.locator(".v42-net-chart");
      await expect(grafica.locator(".v42-net-dot")).toHaveCSS("display", t.ancho ? "none" : "inline");
      await expect(grafica.locator(".v42-net-redondo.hoy")).toHaveCount(t.ancho ? 1 : 0);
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
        const pagina = page.locator(".page.page-scroll-host");
        await pagina.evaluate((h) => { (h.hasAttribute("data-raiz") ? h.parentElement : h).scrollTop = 600; });
        await page.waitForTimeout(400);
        expect(await pagina.evaluate((h) => (h.hasAttribute("data-raiz") ? h.parentElement : h).scrollTop)).toBeGreaterThan(100);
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

  // Media pantalla en el iPad: decide el ancho de la ventana, y pasar de una maqueta a la otra no borra nada.
  test("media pantalla y vuelta: cambia la maqueta y no se pierde lo escrito ni la pestaña", async ({ page }) => {
    await arranca(page);
    await ve(page, "gastos");
    await page.locator(".botnav-fab").click();
    const hoja = page.locator(".v4-exp-sheet");
    await expect(hoja).toBeVisible();
    for (const k of ["2", "7"]) await page.locator(".v4-keys button").filter({ hasText: new RegExp("^" + k + "$") }).click();
    const concepto = hoja.locator("textarea").first();
    await concepto.fill("Cena de prueba");
    for (const [width, height, ancho] of [[590, 834, false], [1194, 834, true], [507, 1194, false], [834, 1194, true]]) {
      await page.setViewportSize({ width, height });
      const donde = width + "x" + height;
      await expect.poll(() => esAncho(page), donde).toBe(ancho);
      await page.waitForTimeout(500);
      await expect(concepto, donde).toHaveValue("Cena de prueba");
      await expect(hoja, donde).toContainText("27");
      await expect(page.locator('.botnav [data-tour="gastos"]'), donde).toHaveClass(/active/);
      expect(await seSale(page), donde).toEqual([]);
    }
  });

  test("Plan enseña los recibos por pagar sin plegar ninguno de cinco; en el móvil siguen siendo tres", async ({ page }) => {
    await arranca(page, {}, { fixed: [18, 20, 22, 25, 28].map((day, i) => ({ id: "r" + i, name: "Recibo " + i, amount: 20 + i, day, freq: "mes", account: "sabadell" })) });
    await ve(page, "plan");
    const mas = page.locator('.page-scroll-host [data-testid="plan-due"] .pr6-more');
    await expect(page.locator('.page-scroll-host [data-testid="plan-due"]')).toBeVisible();
    await expect(page.locator('.page-scroll-host [data-testid="plan-due"]')).toContainText("Recibo 4");
    await expect(mas).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(mas).toHaveCount(1);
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

/* La columna izquierda de Gastos acaba en el borde de la pantalla con cualquier letra (22/12/2026).
   iPadOS 26.4 empezó a multiplicar `dvh` por el zoom y 26.3 no lo hace. Aquí no hay ninguno de los dos,
   así que se imitan en el HTML servido: a los dos se les da por buena la condición de iOS, y al viejo
   cada `Ndvh` se le divide por el zoom de su caja, que es lo que vale en un motor que no lo aplica.
   En el HTML solo se tocan los estilos: con los scripts cambiados, la política de seguridad de la página
   publicada los bloquea. La caja con la que la app mide el motor la crea un script, y se imita al ponerle
   el estilo (`cssText`). */
const sinZoom = (css) => css.replace(/(\d+)dvh/g, "calc($1dvh / var(--zoom,1))");
const mideSinZoom = () => {
  const p = CSSStyleDeclaration.prototype, d = Object.getOwnPropertyDescriptor(p, "cssText");
  Object.defineProperty(p, "cssText", { ...d, set(css) {
    d.set.call(this, String(css).replace(/zoom:2$/, "zoom:2;--zoom:2").replace(/(\d+)dvh/g, "calc($1dvh / var(--zoom,1))"));
  } });
};
const MOTORES = {
  "este motor": (h) => h,
  "iPadOS 26.4 o más": (h) => h.replaceAll("@supports (-webkit-touch-callout:none)", "@supports (display:block)"),
  "iPadOS 26.3 o menos": (h) => MOTORES["iPadOS 26.4 o más"](h)
    .replace(/<style\b[\s\S]*?<\/style>/g, sinZoom),
};
for (const [motor, imita] of Object.entries(MOTORES)) {
  test.describe("tableta: columna de Gastos, " + motor, () => {
    test.use({ viewport: { width: 1366, height: 1024 }, serviceWorkers: "block" });
    const viejo = motor === "iPadOS 26.3 o menos";
    const sirve = async (page) => {
      if (viejo) await page.addInitScript(mideSinZoom);
      await page.route((u) => u.pathname === "/", async (ruta) => {
        const r = await ruta.fetch();
        const antes = await r.text(), html = imita(antes);
        if (motor !== "este motor") expect(html).not.toBe(antes);
        await ruta.fulfill({ response: r, body: html });
      });
    };
    // Que la imitación llega: la app tiene que reconocer el motor viejo, y solo a él.
    const reconoce = async (page) => {
      if (motor !== "este motor") expect(await page.evaluate(() => document.documentElement.classList.contains("mc-dvh-fijo"))).toBe(viejo);
    };
    // Abajo, clavada al borde: recién entrado y con la página de movimientos bajada.
    const clavada = async (page, donde) => {
      for (const y of [0, 200]) {
        await page.locator(".page-scroll-host").evaluate((e, y) => {
          (e.hasAttribute("data-raiz") ? e.parentElement : e).scrollTop = y;
        }, y);
        await expect.poll(async () => Math.abs((await caja(page, ".page-scroll-host .gx-izq")).b - page.viewportSize().height), donde + ", bajado " + y).toBeLessThanOrEqual(1);
      }
    };

    for (const textSize of ["small", "normal", "big", "huge"]) {
      test("llega justo al borde con la letra " + textSize + ", también al girar", async ({ page }) => {
        await sirve(page);
        await arranca(page, { textSize });
        await reconoce(page);
        await ve(page, "gastos");
        await clavada(page, "horizontal");
        await page.setViewportSize({ width: 1024, height: 1366 });
        await page.waitForTimeout(500);
        expect(await esAncho(page)).toBe(true);
        await clavada(page, "vertical");
      });
    }

    test("sigue en el borde al cambiar la letra sin recargar", async ({ page }) => {
      await sirve(page);
      await arranca(page, { textSize: "small" });
      await reconoce(page);
      await cambiaLetra(page, "huge");
      await ve(page, "gastos");
      await clavada(page, "enorme");
    });
  });
}

/* El carrusel guarda su ancho al tocar el contenido. La letra lo cambia sin `resize`, y el siguiente
   cambio de pestaña deslizaba hasta el sitio viejo y saltaba al acabar (22/12/2026). */
test.describe("tableta: cambiar la letra y luego de pestaña", () => {
  test.use({ viewport: { width: 1366, height: 1024 } });
  for (const [de, a] of [["small", "huge"], ["huge", "small"]]) {
    test("de " + de + " a " + a + ": el carrusel desliza al ancho nuevo", async ({ page }) => {
      await arranca(page, { textSize: de });
      const toca = async () => {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 683, y: 14 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      };
      // Por dónde pasa el carrusel, en anchos de pestaña: 0 es Inicio y 3 es Cartera.
      const recorrido = (tour) => page.evaluate(async (tour) => {
        const tr = document.querySelector(".track"), xs = [], fin = performance.now() + 900;
        document.querySelector('.botnav-tab[data-tour="' + tour + '"]').click();
        while (performance.now() < fin) {
          await new Promise((r) => requestAnimationFrame(r));
          const tf = getComputedStyle(tr).transform;
          if (tr.classList.contains("track-nativo")) {
            // En Android comprobar el recorrido real del scroll, sin contar como
            // viaje volver a leer el mismo sitio con el carril ya aparcado.
            const x = tr.scrollLeft / parseFloat(getComputedStyle(tr).width);
            if (x !== xs.at(-1)) xs.push(x);
          } else if (tf !== "none") xs.push(-new DOMMatrix(tf).m41 / tr.offsetWidth);
        }
        return { n: xs.length, min: Math.min(...xs), max: Math.max(...xs), fin: xs[xs.length - 1] };
      }, tour);

      await toca();
      await cambiaLetra(page, a);
      const ida = await recorrido("cartera");
      expect(ida.n).toBeGreaterThan(3);
      expect(ida.max, "se pasa de Cartera").toBeLessThan(3.01);
      expect(ida.fin, "no llega a Cartera").toBeGreaterThan(2.97);

      // Con el carrusel aparcado en otra pestaña el sitio de salida también cambia.
      await toca();
      await cambiaLetra(page, de);
      const vuelta = await recorrido("plan");
      expect(vuelta.n).toBeGreaterThan(3);
      expect(vuelta.max, "sale de más allá de Cartera").toBeLessThan(3.01);
      expect(vuelta.max, "no sale de Cartera").toBeGreaterThan(2.5);
      expect(Math.abs(vuelta.fin - 2), "no acaba en Plan").toBeLessThan(0.03);
    });
  }
});

/* Recortar Ajustes repinta el panel en cada movimiento del dedo (22/12/2026). A lo ancho sale del borde
   de la pantalla y no hay nada que tapar; en la columna sí, que si no cruza el margen. */
for (const [donde, width, ancho] of [["a lo ancho", 1194, true], ["en columna", 700, false]]) {
  test("Ajustes " + donde + ": " + (ancho ? "sin recorte y el velo sigue al dedo" : "recortado mientras entra y sale"), async ({ page }) => {
    await page.setViewportSize({ width, height: 834 });
    await arranca(page);
    expect(await esAncho(page)).toBe(ancho);
    const mira = () => page.evaluate(() => {
      const d = document.querySelector(".settings-push.aj-cajon"), v = getComputedStyle(document.querySelector(".aj-velo"));
      return { clip: getComputedStyle(d).clipPath, l: d.getBoundingClientRect().left, velo: v.display === "none" ? null : +v.opacity };
    });
    const cdp = await page.context().newCDPSession(page);
    const t = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: 200 }] });
    const fotos = { cerrado: await mira() };
    await t("touchStart", 200);
    for (let x = 220; x <= 460; x += 20) { await t("touchMove", x); await page.waitForTimeout(16); }
    fotos.arrastre = await mira();
    await t("touchEnd");
    await expect(page.locator(".settings-push.aj-cajon")).toHaveClass(/open/);
    // Hasta que llega, no un tiempo fijo: tras un gesto lo lleva el muelle. Al llegar, el velo ya no se mueve (26/12/2026).
    await page.waitForFunction(() => !document.querySelector(".settings-push.aj-cajon").style.transform, null, { timeout: 1500 });
    await page.waitForTimeout(100);
    fotos.abierto = await mira();
    await page.locator(".settings-push.aj-cajon .settings-push-h .back").click();
    await page.waitForTimeout(90);
    fotos.saliendo = await mira();

    expect(fotos.arrastre.l).toBeLessThan(fotos.abierto.l - 20);
    for (const [k, f] of Object.entries(fotos)) {
      if (ancho) expect(f.clip, k).toBe("none");
      else expect(f.clip, k).toMatch(/^inset\(/);
    }
    if (ancho) {
      expect(fotos.arrastre.velo).toBeGreaterThan(0.1);
      expect(fotos.arrastre.velo).toBeLessThan(0.9);
      expect(fotos.abierto.velo).toBe(1);
    } else expect(fotos.arrastre.velo).toBeNull();
  });
}
