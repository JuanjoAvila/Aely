import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* ÓRDENES EN «PREGÚNTAME» (#938, fase 1). El intérprete y su ejecutor ya se prueban en Node; aquí va
   lo que solo se ve en la app: que public/asistente.js se carga, que la tarjeta cabe en un móvil y
   que sin «Sí» no cambia ni un byte de la cartera. Datos inventados. */
test.use({ viewport: { width: 390, height: 844 }, timezoneId: "Europe/Madrid" });

const PISCINA = "MAN. COM. SINTETICA (PISCINA)";
const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const fila = (n, dia, amount, merchant, category) => ({ id: uuid(n), extId: "r" + n, date: dia + "T10:00:00.000Z", amount, merchant, obName: merchant,
  category: category || "otros", ent: "sabadell", source: "ob", status: "BOOK" });
const CARGO = uuid(1), TIENDA = uuid(2), TIENDA_VIEJA = uuid(3), COCHE = uuid(4);
const cartera = (lang) => ({
  lastBackup: "2026-12-08", bankTx: [], flows: [], oneoffs: [], budget: 900,
  settings: { autoPrices: false, theme: "green", lang, simpleMode: false, expenseBanks: ["sabadell"] },
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "ambos", spendFrom: true }],
  debts: [{ id: "dc", name: "Coche sintetico", value: 3000, monthly: 158.53, months: 19, day: 5, account: "sabadell", asOf: 2026 * 12 + 11 }],
  fixed: [{ id: "p25", name: PISCINA, amount: 25, freq: "mes", day: 7, account: "sabadell" },
    { id: "p40", name: PISCINA, amount: 40, freq: "mes", day: 20, account: "sabadell" }],
  expenses: [fila(1, "2026-12-07", 25, "ADEUDO COMUNIDAD 0001"), fila(2, "2026-12-05", 60, "TIENDA EJEMPLO"), fila(3, "2026-11-05", 18, "TIENDA EJEMPLO"),
    fila(4, "2026-12-05", 150, "PRESTAMOS EJEMPLO"), fila(5, "2026-12-03", 3.2, "CAFETERIA EJEMPLO", "bares"), fila(6, "2026-12-04", 3.9, "CAFETERIA EJEMPLO", "bares")],
});

const hoja = (page) => page.locator('[data-sheet="help"]');
const frase = (page) => hoja(page).locator(".aely-help-phrase");
const tarjeta = (page) => page.locator(".askback .tabsheet");
const si = (page) => page.locator(".askback .btn-primary");
const no = (page) => page.locator(".askback .btn-ghost");
const deshacer = (page) => page.getByTestId("asist-deshacer");

/* El arranque sube la cartera DOS veces y la segunda espera 1,2 s en cola. Dos fotos iguales separadas
   500 ms cabían en esa espera, y con la máquina cargada la subida caía después de la foto: parecía que
   preguntar escribía (13/12; sin preguntar nada sale igual). Asentado = la nube tiene la cartera, el
   móvil su último acuse, y ni el estado ni las subidas cambian en un tramo mayor que esa espera. El
   tramo lo mide un temporizador de la PROPIA página: vence detrás de lo que ya estuviera en cola, por
   lento que vaya el hilo. */
const arranqueAsentado = (page) => page.evaluate(async () => {
  const mira = () => ({ vivo: MC_ASIST.st.current, subidas: window.__e2eStateWrites || 0 });
  const a = mira();
  await new Promise((ok) => setTimeout(ok, 2000));
  const b = mira(), nube = (window.__e2eCloudRows?.app_state || [])[0];
  return !!nube && a.vivo === b.vivo && a.subidas === b.subidas && b.vivo._goalSync?.revision === nube.updated_at;
});

async function abre(page, lang = "es") {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date("2026-12-08T12:00:00+01:00") });
  // Nada de fuera: el tipo de cambio del día llegaba a mitad y parecía un cambio de la cartera.
  await page.route((u) => u.hostname !== "127.0.0.1", (r) => r.abort());
  await seedLoggedInDashboard(page, cartera(lang));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await abreHoja(page);
  await expect.poll(() => arranqueAsentado(page), { message: "arranque asentado: subido, con acuse y sin nada en cola", timeout: 15_000 }).toBe(true);
}
async function abreHoja(page) {
  await page.locator(".page-live .ardilla").click();
  await expect(hoja(page)).toBeVisible();
}
async function pide(page, texto) {
  await page.locator("#help-question").fill(texto);
  await page.locator(".aely-help-send").click();
}
/* Lo vivo, los saldos que se pintan, lo guardado en el móvil y lo subido. */
const foto = (page) => page.evaluate(() => ({
  vivo: JSON.parse(JSON.stringify(MC_ASIST.st.current)),
  saldos: MC_ASIST.st.current.accounts.map((a) => eur(saldoCuentaMostrada(a, insumosSaldoGasto(MC_ASIST.st.current)))),
  movil: [localStorage.getItem("micartera_v3"), localStorage.getItem("micartera_v3_exp")],
  subidas: (window.__e2eUpdates || []).length,
  // El estado entero sube por otro camino que las filas: sin contarlo, una subida al preguntar salía verde.
  subidasEstado: window.__e2eStateWrites || 0,
}));
/* Qué ha cambiado: «lista/id» en gastos, recibos y deudas, y el nombre a secas en lo demás. Lo que
   empieza por «_» son los sellos que pone cada guardado, no contenido de la cartera; `pr6Fotos` es la
   foto del mes que la app se saca sola de los recibos. El `value` de una cuenta sin banco conectado
   es un ancla: al dejar de contar el cargo se ajusta para que el saldo pintado NO se mueva
   (`conSaldoMostrado`), así que de las cuentas se comprueba aparte ese saldo. */
function cambios(a, b) {
  const out = [], eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const limpio = (v) => ({ ...v, settings: { ...v.settings, pr6Fotos: 0 }, accounts: v.accounts.map((c) => ({ ...c, value: 0 })) });
  a = limpio(a); b = limpio(b);
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k[0] === "_" || eq(a[k], b[k])) continue;
    if (!["expenses", "fixed", "debts"].includes(k)) { out.push(k); continue; }
    const de = (l) => new Map(l.map((x) => [x.id, x])), x = de(a[k]), y = de(b[k]);
    for (const id of new Set([...x.keys(), ...y.keys()])) if (!eq(x.get(id), y.get(id))) out.push(k + "/" + id);
  }
  return out.sort();
}
const gasto = (f, id) => f.vivo.expenses.find((e) => e.id === id);
// «Pagado» con la misma función que usa Plan, no por cómo se guarda el enlace.
const pagado = (page, id) => page.evaluate((id) => { const s = MC_ASIST.st.current; return fixedPaymentState(s, s.fixed.find((f) => f.id === id), 2026, 12, 8).paid; }, id);

const ORDENES = [
  { que: "recibo", lang: "es", pide: "el cargo de 25 es la piscina", puntos: ["ADEUDO COMUNIDAD 0001", PISCINA, "25,00 €", "deja"], toca: ["expenses/" + CARGO, "fixed/p25"] },
  { que: "categoría", lang: "es", pide: "pon el cargo de 60 en ropa", puntos: ["TIENDA EJEMPLO", "60,00 €", "Otros", "Ropa", "Se recuerda", "1 cargo más"], toca: ["catOverrides", "catRules", "expenses/" + TIENDA, "expenses/" + TIENDA_VIEJA] },
  { que: "cuota", lang: "es", pide: "el cargo de 150 es la cuota del coche", puntos: ["PRESTAMOS EJEMPLO", "150,00 €", "Coche sintetico", "158,53 €", "Se recuerda"], toca: ["cuotaAlias", "debts/dc", "expenses/" + COCHE] },
  { que: "recibo", lang: "en", pide: "The 25 charge is the pool", puntos: ["Charge", "ADEUDO COMUNIDAD 0001", "Bill", PISCINA], toca: ["expenses/" + CARGO, "fixed/p25"] },
  { que: "categoría", lang: "ca", pide: "posa el càrrec de 60 a roba", puntos: ["Càrrec", "TIENDA EJEMPLO", "Categoria", "Roba", "Es recorda"], toca: ["catOverrides", "catRules", "expenses/" + TIENDA, "expenses/" + TIENDA_VIEJA] },
];
const T = {
  es: { hago: "¿Hago esto?", si: "Sí", no: "No", nada: "Vale, no toco nada.", hecho: "Hecho." },
  en: { hago: "Shall I do this?", si: "Yes", no: "No", nada: "OK, nothing changed.", hecho: "Done." },
  ca: { hago: "Faig això?", si: "Sí", no: "No", nada: "D'acord, no toco res.", hecho: "Fet." },
};

for (const o of ORDENES) {
  test(`${o.que} (${o.lang}): «No» no cambia nada y «Sí» cambia solo lo de la tarjeta`, async ({ page }) => {
    const x = T[o.lang];
    await abre(page, o.lang);
    const antes = await foto(page);
    expect(antes.saldos[0]).toMatch(/[1-9]/);
    await pide(page, o.pide);
    await expect(page.locator("#ask-dialog-title")).toHaveText(x.hago);
    for (const p of o.puntos) await expect(page.locator(".askback .ask-points")).toContainText(p);
    await expect(page.locator(".askback .ask-points")).not.toContainText(/as_|undefined|NaN|\{/);
    await expect(si(page)).toHaveText(x.si);
    await expect(no(page)).toHaveText(x.no);
    expect(await foto(page), "pedirlo no escribe").toEqual(antes);
    await no(page).click();
    await expect(frase(page)).toHaveText(x.nada);
    await expect(tarjeta(page)).toHaveCount(0);
    await page.waitForTimeout(700); // el guardado en el móvil va con retardo
    expect(await foto(page), "«No» lo deja idéntico").toEqual(antes);

    await pide(page, o.pide);
    await si(page).click();
    await expect(frase(page)).toHaveText(x.hecho);
    await expect.poll(async () => (await foto(page)).movil[1] !== antes.movil[1], { message: "queda guardado" }).toBe(true);
    const ahora = await foto(page);
    expect(cambios(antes.vivo, ahora.vivo)).toEqual(o.toca);
    expect(ahora.saldos, "ningún saldo a la vista se mueve").toEqual(antes.saldos);
    if (o.que === "recibo") {
      expect(gasto(ahora, CARGO).reciboId).toBe("p25");
      expect([await pagado(page, "p25"), await pagado(page, "p40")]).toEqual([true, false]);
    }
    if (o.que === "categoría") expect([gasto(ahora, TIENDA).category, gasto(ahora, TIENDA_VIEJA).category]).toEqual(["ropa", "ropa"]);
    if (o.que === "cuota") {
      expect(gasto(ahora, COCHE).debtId).toBe("dc");
      // De la deuda solo cambia la marca del enlace: ni lo que debe, ni la cuota, ni los meses.
      const { debtLinkRevision, ...deuda } = ahora.vivo.debts[0];
      expect(deuda).toEqual(antes.vivo.debts[0]);
    }
    // Solo el recibo se deshace desde aquí, como en su ficha.
    await expect(deshacer(page)).toHaveCount(o.que === "recibo" ? 1 : 0);
  });
}

test("«Deshacer» suelta el cargo y Plan vuelve a tener el recibo pendiente", async ({ page }) => {
  await abre(page);
  const antes = await foto(page);
  await pide(page, ORDENES[0].pide);
  await si(page).click();
  await expect.poll(() => pagado(page, "p25")).toBe(true);
  await deshacer(page).click();
  await expect(frase(page)).toHaveText("Deshecho.");
  await expect(deshacer(page)).toHaveCount(0);
  const ahora = await foto(page);
  expect(gasto(ahora, CARGO).reciboId || null).toBe(null);
  expect(ahora.vivo.fixed.map((f) => [f.id, f.amount])).toEqual(antes.vivo.fixed.map((f) => [f.id, f.amount]));
  expect(await pagado(page, "p25")).toBe(false);
  expect(ahora.saldos).toEqual(antes.saldos);
  await hoja(page).locator('[data-act="back"]').click();
  await expect(hoja(page)).toHaveCount(0);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const recibos = page.locator('.page-live .v4-screen > [data-seg="recibos"]');
  await expect(recibos).toContainText(PISCINA);
  await expect(recibos.getByTestId("plan-paid").locator('[data-recibo="fixed_p25"]')).toHaveCount(0);
});

test("con dos cargos posibles los enseña, y el elegido también pasa por la tarjeta", async ({ page }) => {
  await abre(page);
  const antes = await foto(page);
  await pide(page, "pon el cargo de 3 en ocio");
  await expect(frase(page)).toHaveText("¿Cuál de estos?");
  const opciones = page.getByTestId("asist-opciones").locator("button");
  await expect(opciones).toHaveCount(2);
  await expect(tarjeta(page)).toHaveCount(0);
  await opciones.filter({ hasText: "3,20" }).click();
  await expect(page.locator(".askback .ask-points")).toContainText("3,20 €");
  expect(await foto(page)).toEqual(antes);
  await no(page).click();
  await expect(frase(page)).toHaveText(T.es.nada);
  expect(await foto(page)).toEqual(antes);
});

test("lo que no entiende, lo negado y lo que no sabe hacer: lo dice y no toca nada", async ({ page }) => {
  await abre(page);
  const antes = await foto(page);
  for (const [texto, dice] of [
    ["el cargo de 25 es la piscina de Ramona", "No he entendido «ramona». No he tocado nada."],
    ["el cargo de 25 es un unicornio", "No sé a qué recibo, deuda o categoría te refieres. No he tocado nada."],
    ["el cargo de 999 es la piscina", "No encuentro ese cargo. No he tocado nada."],
    ["el cargo de 25 no es la piscina", "Vale, no toco nada."],
    ["borra el cargo de 25", "Aún no sé hacer eso. No he tocado nada."],
  ]) {
    await pide(page, texto);
    await expect(frase(page), texto).toHaveText(dice);
    await expect(tarjeta(page)).toHaveCount(0);
    await expect(deshacer(page)).toHaveCount(0);
  }
  await page.waitForTimeout(700);
  expect(await foto(page)).toEqual(antes);
});

test("preguntar no pide nada a la red: solo su propio fichero, y una vez", async ({ page }) => {
  await abre(page);
  // Dentro de la página, para ver también lo que el doble de la nube contestaría sin salir a la red.
  await page.evaluate(() => {
    window.__salidas = [];
    const f = window.fetch; window.fetch = function (u) { window.__salidas.push("fetch " + (u && u.url || u)); return f.apply(this, arguments); };
    const x = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u) { window.__salidas.push("xhr " + u); return x.apply(this, arguments); };
    navigator.sendBeacon = function (u) { window.__salidas.push("beacon " + u); return true; };
    Object.keys(cloud).forEach((n) => { const g = cloud[n]; if (typeof g === "function" && n !== "enabled") cloud[n] = function () { window.__salidas.push("cloud." + n); return g.apply(this, arguments); }; });
  });
  const pedidas = [];
  page.on("request", (r) => pedidas.push(new URL(r.url()).pathname));
  for (const texto of ["¿Por qué cuenta el cargo de 60?", "busca cafetería ejemplo", "el cargo de 25 es un unicornio"]) {
    await pide(page, texto);
    await expect(hoja(page).locator(".aely-help-answer")).toBeVisible();
    await page.waitForTimeout(300);
  }
  await pide(page, ORDENES[0].pide);
  await expect(tarjeta(page)).toBeVisible();
  await no(page).click();
  await expect(frase(page)).toHaveText(T.es.nada);
  expect([...new Set(pedidas)]).toEqual(["/asistente.js"]);
  expect(await page.evaluate(() => window.__salidas)).toEqual([]);
  expect(await page.locator('script[src="asistente.js"]').count()).toBe(1);
});

test("sin conexión desde antes de la primera orden: entiende, pregunta y escribe", async ({ page, context }) => {
  await abre(page);
  await expect.poll(() => page.evaluate(async () => {
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller) return false;
    for (const k of await caches.keys()) if (await (await caches.open(k)).match("./asistente.js")) return true;
    return false;
  }), { timeout: 30_000 }).toBe(true);
  expect(await page.evaluate(() => !!MC_ASIST.api), "aún no se ha cargado").toBe(false);
  await context.setOffline(true);
  await pide(page, ORDENES[0].pide);
  await expect(page.locator(".askback .ask-points")).toContainText(PISCINA);
  await si(page).click();
  await expect(frase(page)).toHaveText("Hecho.");
  expect(await pagado(page, "p25")).toBe(true);
});

test.describe("si asistente.js no llega", () => {
  // El service worker lo serviría de su caché y aquí se prueba justo que no esté.
  test.use({ serviceWorkers: "block" });
  for (const [como, corta] of [["falla", (r) => r.abort()], ["se queda colgado", () => {}]]) {
    test(`${como}: «Pregúntame» contesta como siempre y la orden no hace nada`, async ({ page }) => {
      await page.route("**/asistente.js", corta);
      await abre(page);
      const antes = await foto(page);
      await pide(page, "¿Cómo apunto una compra en efectivo?");
      await expect(hoja(page).getByTestId("help-cta")).toBeVisible();
      await expect(hoja(page).getByRole("button", { name: /Paso a paso/ })).toBeVisible();
      await pide(page, ORDENES[0].pide);
      await expect(page.locator(".aely-help-send")).toBeEnabled();
      await page.waitForTimeout(1800); // el tope de espera es 1,5 s
      await expect(hoja(page).locator(".aely-help-answer")).toBeVisible();
      await expect(tarjeta(page)).toHaveCount(0);
      expect(await foto(page)).toEqual(antes);
    });
  }
});

/* La tarjeta más larga (categoría: cargo, cambio, lo que se recuerda y los otros cargos) en un móvil
   normal y en uno bajo. Se pulsa con el dedo en el centro del botón: si algo lo tapa, no llega. */
for (const height of [844, 600]) {
  test(`móvil de 390×${height}: la tarjeta se ve entera y sus botones se pulsan`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height });
    await abre(page);
    for (const boton of [no, si]) {
      await pide(page, ORDENES[1].pide);
      await expect(tarjeta(page)).toBeVisible();
      // Con la animación de entrada terminada, no a medio subir.
      await tarjeta(page).evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));
      const m = await tarjeta(page).evaluate((el) => {
        const r = (n) => { const b = n.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
        return { caja: r(el), dentro: [...el.querySelectorAll(".ts-title,.ask-points li,.ask-points span,.btn")].map(r), sobra: [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight],
          altos: [...el.querySelectorAll(".btn")].map((b) => b.getBoundingClientRect().height), vw: innerWidth, vh: innerHeight };
      });
      for (const [l, t, r, b] of [m.caja, ...m.dentro]) {
        expect(l).toBeGreaterThanOrEqual(0); expect(t).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThanOrEqual(m.vw + 0.5); expect(b).toBeLessThanOrEqual(m.vh + 0.5);
      }
      expect(Math.max(...m.sobra), "nada que desplazar para leerla").toBeLessThanOrEqual(1);
      expect(Math.min(...m.altos)).toBeGreaterThanOrEqual(44);
      const c = await boton(page).boundingBox();
      await page.touchscreen.tap(c.x + c.width / 2, c.y + c.height / 2);
      await expect(tarjeta(page)).toHaveCount(0);
      await expect(frase(page)).toHaveText(boton === no ? T.es.nada : "Hecho.");
    }
  });
}

test("crear deuda paso a paso desde «Pregúntame»: tarjeta, Sí, abrir y Deshacer", async ({ page }) => {
  await abre(page);
  const deudasAntes = await page.evaluate(() => MC_ASIST.st.current.debts.length);
  await pide(page, "añádeme una deuda");
  await expect(hoja(page).getByTestId("asist-cancelar")).toBeVisible();
  await pide(page, "Préstamo moto");
  await pide(page, "12.500 €");
  await pide(page, "250 al mes");
  await expect(tarjeta(page)).toBeVisible();
  await expect(page.locator(".askback .ask-points")).toContainText("Préstamo moto");
  await expect(page.locator(".askback .ask-points")).toContainText("12.500");
  await expect(page.locator(".askback .ask-points")).toContainText("250");
  await si(page).click();
  await expect(frase(page)).toHaveText("Hecho.");
  await expect(hoja(page).getByTestId("help-cta")).toBeVisible();
  const creada = await page.evaluate(() => MC_ASIST.st.current.debts.find((d) => d.name === "Préstamo moto"));
  expect(creada).toBeTruthy();
  expect(creada.value).toBe(12500);
  expect(creada.monthly).toBe(250);
  expect(creada.apr).toBeUndefined();
  expect(creada.months).toBeUndefined();
  await deshacer(page).click();
  await expect(frase(page)).toHaveText("Deshecho.");
  expect(await page.evaluate(() => MC_ASIST.st.current.debts.length)).toBe(deudasAntes);
});

test("crear meta en una frase y cancelar sin tocar nada", async ({ page }) => {
  await abre(page);
  // Cancelar en medio del flujo no guarda nada
  await pide(page, "¿Podría añadir una deuda?");
  await expect(hoja(page).getByTestId("asist-cancelar")).toBeVisible();
  await pide(page, "cancelar");
  await expect(frase(page)).toContainText("Cancelado");
  expect(await page.evaluate(() => MC_ASIST.st.current.debts.length)).toBe(1);

  // Crear meta completa
  await pide(page, "quiero ahorrar 1.200 € para un viaje en junio");
  await expect(tarjeta(page)).toBeVisible();
  await expect(page.locator(".askback .ask-points")).toContainText("Viaje");
  await expect(page.locator(".askback .ask-points")).toContainText("1.200");
  await si(page).click();
  await expect(frase(page)).toHaveText("Hecho.");
  await expect(hoja(page).getByTestId("help-cta")).toBeVisible();
  const meta = await page.evaluate(() => MC_ASIST.st.current.goals.find((g) => g.name === "Viaje"));
  expect(meta).toBeTruthy();
  expect(meta.target).toBe(1200);
  expect(meta.deadline).toBe("2027-06");
  // Botón que la abre
  await hoja(page).getByTestId("help-cta").click();
  await expect(hoja(page)).toHaveCount(0);
});

/* «Hecho.» y sus botones nacían ENCIMA de «¿En qué se me va el dinero?» y tardaban 0,2 s en separarse (29/12/2026):
   cada cosa del hilo se deslizaba por su cuenta. Se mira cada fotograma, no el final, que siempre sale bien. */
for (const [width, cpu] of [[320, 1], [320, 6], [393, 1], [393, 6]]) {
  test(`${width} px y CPU ${cpu}x: en ningún fotograma se pisa nada del chat, y las filas de la tarjeta salen en orden`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 844 });
    // El reloj de la prueba cambia requestAnimationFrame por un temporizador; aquí hace falta el de verdad.
    await page.addInitScript(() => { window.__raf = window.requestAnimationFrame.bind(window); });
    await abre(page);
    await page.evaluate(() => {
      const m = (window.__pisa = { paso: "", n: {}, mal: {} });
      const mira = () => {
        const l = document.querySelector(".ch-log");
        if (l && m.paso) {
          m.n[m.paso] = (m.n[m.paso] || 0) + 1;
          const c = [...l.children].map((x) => [x, x.getBoundingClientRect()]).filter((x) => x[1].height > 0);
          for (let i = 1; i < c.length; i++) {
            const px = Math.round(c[i - 1][1].bottom - c[i][1].top);
            if (px > 1 && !(m.mal[m.paso]?.px >= px)) m.mal[m.paso] = { px, arriba: c[i - 1][0].textContent.slice(0, 40), abajo: c[i][0].textContent.slice(0, 40) };
          }
        }
        window.__raf(mira);
      };
      window.__raf(mira);
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    const paso = async (nombre, haz, espera) => {
      await page.evaluate((x) => { window.__pisa.paso = x; }, nombre);
      await haz();
      await espera();
      await page.waitForTimeout(700); // el deslizamiento dura 320 ms
    };
    const sale = (texto) => () => expect(frase(page)).toHaveText(texto);
    const abreTarjeta = () => expect(tarjeta(page)).toBeVisible();
    await paso("pide deuda", () => pide(page, "crea una deuda de 2.400 € del sofá a 24 meses el día 5"), abreTarjeta);
    const filas = await page.locator(".askback .ask-points li").evaluateAll((l) => l.map((x) => parseFloat(getComputedStyle(x).animationDelay)));
    expect(filas.length).toBeGreaterThan(3);
    expect(filas, "cada fila sale después de la de encima").toEqual([...filas].sort((a, b) => a - b));
    expect(new Set(filas.slice(0, 4)).size, "las cuatro primeras, de una en una").toBe(4);
    await paso("sí a la deuda", () => si(page).click(), sale("Hecho."));
    await paso("deshacer", () => deshacer(page).click(), sale("Deshecho."));
    await paso("pide meta", () => pide(page, "crea una meta iPhone 16 de 900 €"), abreTarjeta);
    await paso("no a la meta", () => no(page).click(), sale(T.es.nada));
    await paso("pregunta que falta", () => pide(page, "añádeme una deuda"), () => expect(hoja(page).getByTestId("asist-cancelar")).toBeVisible());
    await paso("cancelar", () => pide(page, "cancelar"), () => expect(frase(page)).toContainText("Cancelado"));
    await paso("pregunta de un toque", () => hoja(page).locator(".ch-chip[data-pregunta]").first().click(), () => expect(hoja(page).locator(".ch-resp").last()).toBeVisible());
    await paso("más", () => hoja(page).locator(".ch-mas").last().click(), () => expect(hoja(page).locator(".aely-help-topic").first()).toBeVisible());
    const r = await page.evaluate(() => window.__pisa);
    expect(Object.keys(r.n).length, "ha mirado los nueve pasos").toBe(9);
    for (const k in r.n) expect(r.n[k], "fotogramas vistos en «" + k + "»").toBeGreaterThan(5);
    expect(r.mal, "cosas que se pisan, en px").toEqual({});
  });
}
