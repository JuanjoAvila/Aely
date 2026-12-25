/* Los gestos de Ajustes → Tutoriales (26/12/2026): la hoja de cada tutorial se va tirando hacia abajo y la página
 * deslizando a la derecha. Con toques de verdad: el dedo manda, a medias no pasa nada y no se mueve lo de debajo. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";

test.use({ hasTouch: true, isMobile: true, serviceWorkers: "block", locale: "es-ES" });

const tarjeta = (page, id) => page.locator('.tt [data-tu="' + id + '"]');
const puesta = (page) => page.locator('.tt .capa[data-c="ficha"].on');
const datos = (page) => page.evaluate(() => { const s = JSON.parse(localStorage.getItem("micartera_v3")); for (const k of ["_savedAt", "lastSync", "lastBackup", "_stateSync", "_goalSync", "_planSync"]) delete s[k];
  return JSON.stringify([s, localStorage.getItem("micartera_v3_exp"), localStorage.getItem("micartera_tut_hechos")]); });
const medida = (page) => page.evaluate(() => { const r = (s) => { const e = document.querySelector(s); return e && e.getBoundingClientRect(); };
  const p = r(".tt"), f = r(".tt .fic"), a = r(".tt .ella .ard");
  return { x: p.left, hoja: f.top, lista: document.querySelector(".tt .fic").scrollTop, ella: a.top + a.height / 2, pag: document.querySelector('.tt [data-p="Tut"]').scrollTop }; });
const sello = (page) => page.evaluate(() => document.querySelector(".botnav-tab.active,.botnav-tab[aria-current]")?.dataset.tour + "|" + window.scrollY);

// Con el dedo puesto se devuelve lo que se ve a medio camino; `suelta` lo levanta.
async function dedo(page, de, a, { pasos = 12, ms = 25 } = {}) {
  const cdp = page._cdp || (page._cdp = await page.context().newCDPSession(page));
  const p = (x, y) => [{ x: Math.round(x), y: Math.round(y) }], recorrido = [];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: p(...de) });
  for (let i = 1; i <= pasos; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: p(de[0] + (a[0] - de[0]) * i / pasos, de[1] + (a[1] - de[1]) * i / pasos) });
    if (ms) { await page.waitForTimeout(ms); recorrido.push(await medida(page)); }
  }
  return { recorrido, suelta: () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }) };
}
const arrastra = async (page, de, a, o) => { const d = await dedo(page, de, a, o); await d.suelta(); return d.recorrido; };
// Sin saltos: cada foto va por delante de la anterior.
const sube = (l) => l.every((v, i) => !i || v >= l[i - 1] - 1);

async function entra(page, hechos) {
  await page.addInitScript((h) => { if (!localStorage.getItem("micartera_tut_hechos")) localStorage.setItem("micartera_tut_hechos", JSON.stringify(h)); }, hechos);
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await page.locator(".v4-avatar:visible").first().click();
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  await page.locator(".settings-push.open input").first().fill("tutoriales");
  await page.locator(".settings-push.open").getByText("Tutoriales", { exact: true }).click();
  await expect(tarjeta(page, "banco")).toBeVisible();
  await page.waitForTimeout(1500);
}
async function abreHoja(page, id) {
  await tarjeta(page, id).click();
  await expect(puesta(page)).toHaveCount(1);
  await page.waitForTimeout(1500); // la hoja arriba y ella sentada
}

for (const [width, height] of [[412, 755], [360, 640]]) test.describe(width + "x" + height, () => {
  test.use({ viewport: { width, height } });

  test("la hoja se cierra tirando hacia abajo: sigue al dedo, a medias vuelve y la lista va primero", async ({ page }) => {
    test.setTimeout(120_000);
    const errores = []; page.on("pageerror", (e) => errores.push(e.message));
    await entra(page, ["conoce", "recibos", "banco"]);
    const antes = await datos(page), app = await sello(page);
    await abreHoja(page, "recibos");
    let m = await medida(page);
    const x = width / 2, y = m.hoja + 60, quieta = m;

    // A medias: baja con el dedo, con ella encima, y vuelve.
    let r = await arrastra(page, [x, y], [x, y + 70], { ms: 30 });
    expect(r.at(-1).hoja - quieta.hoja, "sigue al dedo").toBeGreaterThan(50);
    expect(sube(r.map((v) => v.hoja)), "sin saltos").toBe(true);
    expect(Math.abs((r.at(-1).ella - quieta.ella) - (r.at(-1).hoja - quieta.hoja)), "ella va sentada en la hoja").toBeLessThan(8);
    await page.waitForTimeout(500);
    await expect(puesta(page)).toHaveCount(1);
    m = await medida(page);
    expect(Math.abs(m.hoja - quieta.hoja)).toBeLessThan(2);
    expect(Math.abs(m.ella - quieta.ella)).toBeLessThan(8);

    // De lado, con la hoja puesta, no se mueve nada.
    r = await arrastra(page, [40, y + 40], [width - 40, y + 45]);
    expect(Math.max(...r.map((v) => Math.abs(v.x)))).toBeLessThan(1);
    await expect(puesta(page)).toHaveCount(1);

    // Con la lista bajada, tirar hacia abajo es de la lista. Solo donde no cabe entera.
    const cabe = await page.locator(".tt .fic").evaluate((f) => { f.scrollTop = 0; return f.scrollHeight - f.clientHeight; });
    if (cabe > 20) {
      await page.locator(".tt .fic").evaluate((f) => { f.scrollTop = 9999; });
      r = await arrastra(page, [x, y], [x, y + 300], { ms: 30 });
      expect(Math.max(...r.map((v) => v.hoja)) - quieta.hoja, "la hoja no se mueve").toBeLessThan(2);
      await expect(puesta(page)).toHaveCount(1);
      await page.waitForTimeout(900);
      await page.locator(".tt .fic").evaluate((f) => { f.scrollTop = 0; });
    }

    // Despacio, del todo.
    r = await arrastra(page, [x, y], [x, y + 180], { ms: 40 });
    expect(sube(r.map((v) => v.hoja)), "sin saltos").toBe(true);
    await expect(puesta(page)).toHaveCount(0);
    await page.waitForTimeout(1600);
    expect((await medida(page)).hoja, "no vuelve a asomar").toBeGreaterThanOrEqual(height - 1);
    await expect(page.locator(".tt .ap .ella"), "ella vuelve a su sitio").toHaveCount(1);
    expect((await medida(page)).pag, "la lista de debajo no se ha movido").toBe(quieta.pag);

    // De un tirón, y otra vez: la hoja vuelve a salir entera después de irse con el dedo.
    await abreHoja(page, "banco");
    m = await medida(page);
    expect(m.hoja).toBeLessThan(height - 100);
    await arrastra(page, [x, m.hoja + 30], [x, m.hoja + 260], { pasos: 5, ms: 0 });
    await expect(puesta(page)).toHaveCount(0);
    await page.waitForTimeout(600);
    await abreHoja(page, "conoce");
    expect((await medida(page)).hoja).toBeLessThan(height - 100);
    // Y Atrás cierra solo la hoja.
    await page.goBack();
    await expect(puesta(page)).toHaveCount(0);
    await expect(tarjeta(page, "banco")).toBeVisible();
    expect(await sello(page)).toBe(app);
    expect(await datos(page)).toBe(antes);
    expect(errores).toEqual([]);
  });

  test("la página se cierra deslizando a la derecha desde cualquier punto y vuelve a Ajustes", async ({ page }) => {
    test.setTimeout(120_000);
    const errores = []; page.on("pageerror", (e) => errores.push(e.message));
    await entra(page, []);
    const antes = await datos(page), app = await sello(page), ajustes = page.locator(".settings-push.aj-cajon");
    await expect(ajustes).toBeHidden();
    const y = height * .6;

    // Hacia arriba es la lista; hacia la izquierda, nada.
    let r = await arrastra(page, [width / 2, y], [width / 2 + 10, y - 200]);
    expect(Math.max(...r.map((v) => Math.abs(v.x)))).toBeLessThan(1);
    r = await arrastra(page, [width - 40, y], [60, y]);
    expect(Math.max(...r.map((v) => Math.abs(v.x)))).toBeLessThan(1);

    // A medias, despacio: sigue al dedo, con Ajustes debajo, y vuelve.
    await page.waitForTimeout(500);
    const d = await dedo(page, [width / 2, y], [width / 2 + width * .22, y + 6], { ms: 40 });
    expect(d.recorrido.at(-1).x, "sigue al dedo").toBeGreaterThan(width * .18);
    expect(sube(d.recorrido.map((v) => v.x)), "sin saltos").toBe(true);
    await expect(ajustes).toBeVisible();
    expect(await page.evaluate(() => { const e = document.elementsFromPoint(12, innerHeight / 2); return !!e.find((x) => x.closest(".aj-cajon")); }), "lo que asoma es Ajustes").toBe(true);
    await d.suelta();
    await page.waitForTimeout(600);
    expect((await medida(page)).x).toBe(0);
    await expect(ajustes).toBeHidden();
    await expect(tarjeta(page, "banco")).toBeVisible();

    // En mitad de una guía el gesto no hace nada.
    await tarjeta(page, "conoce").click();
    await expect(page.locator(".tt .boc")).toContainText("todo tu dinero junto", { timeout: 10_000 });
    await page.waitForTimeout(900);
    r = await arrastra(page, [30, y], [width - 30, y]);
    r = r.concat(await arrastra(page, [width / 2, height * .3], [width / 2, height * .8]));
    expect(Math.max(...r.map((v) => Math.abs(v.x)))).toBeLessThan(1);
    await expect(page.locator(".tt .boc")).toContainText("todo tu dinero junto");
    await expect(ajustes).toBeHidden();
    await page.locator(".tt.guia .sal").click();
    await expect(puesta(page)).toHaveCount(1, { timeout: 10_000 });
    await page.waitForTimeout(1500);
    await page.locator(".tt .fic [data-no]").click();
    await expect(puesta(page)).toHaveCount(0);
    await page.waitForTimeout(1200);

    // Del todo: rápido la primera vez, despacio la segunda. Ajustes está donde estaba, sin cambiar de pestaña.
    for (const o of [{ pasos: 5, ms: 0 }, { pasos: 12, ms: 40 }]) {
      await arrastra(page, [30, y], [width * .8, y + 4], o);
      await expect(page.locator(".tt")).toHaveCount(0);
      await expect(ajustes).toBeVisible();
      await page.waitForTimeout(300);
      expect(await ajustes.evaluate((e) => e.getBoundingClientRect().left)).toBe(0);
      await page.locator(".settings-push.open").getByText("Tutoriales", { exact: true }).click();
      await expect(tarjeta(page, "banco")).toBeVisible();
      await page.waitForTimeout(1200);
    }
    // Atrás: primero Tutoriales, luego Ajustes. Ni una entrada de más.
    await page.goBack();
    await expect(page.locator(".tt")).toHaveCount(0);
    await expect(ajustes).toBeVisible();
    await page.waitForTimeout(500);
    await page.goBack();
    await expect(page.locator(".settings-push.open")).toHaveCount(0);
    await expect(page.locator(".botnav")).toBeVisible();
    expect(await sello(page), "sin pasar de pestaña").toBe(app);
    expect(await datos(page)).toBe(antes);
    expect(errores).toEqual([]);
  });
});
