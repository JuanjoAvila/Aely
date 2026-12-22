import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW, installFixtureClock } from "./fixtures.mjs";

test.beforeEach(async ({ page }, testInfo) => {
  if (!testInfo.annotations.some(a => a.type === "own-clock")) await installFixtureClock(page);
});

/* PULIDO v4 — EL PRIMER MINUTO DE ALGUIEN QUE ACABA DE INSTALAR (P1, P2, P3).
 *
 * Los tres se ven solo con la app vacía, que es justo el estado que ningún test cubría:
 *  P1 — con 0 o 1 puntos el sparkline pintaba una recta con puntito: un gráfico que miente.
 *  P2 — «+0 € este mes» ocupaba sitio sin decir nada.
 *  P3 — sin presupuesto, Inicio ESCONDÍA su tarjeta estrella y te quedabas sin media app
 *       sin saber por qué. Ahora la enseña vacía y con salida.
 */

async function inicio(page, estado) {
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
}

test("★ app recién instalada: sin gráfico plano ni pastilla de cero", async ({ page }) => {
  await inicio(page, { history: [], budget: 0, expenses: [], accounts: [] });

  // Sin histórico no se inventa una serie de ceros: quien acaba de llegar lee que empieza hoy.
  await expect(page.locator(".v42-net-chart")).toHaveCount(0);
  await expect(page.getByTestId("inicio-net-now")).toHaveCount(0);
  // Sin ninguna cuenta, ni siquiera «0,00 €»: la salida para añadir la primera (diseño 15/11/2026).
  await expect(page.locator(".v4-hero")).toContainText("Añade tu primera cuenta");
  await expect(page.locator(".v4-hero-amt")).toHaveCount(0);
  await expect(page.getByTestId("inicio-chart-note")).toHaveCount(0);

  // P2: la pastilla del mes no sale con delta 0 y sin histórico.
  await expect(page.getByText(/\+0\s*€\s*este mes/i)).toHaveCount(0);
});

test("★ sin presupuesto, Inicio ofrece ponerlo en vez de esconder la tarjeta", async ({ page }) => {
  await inicio(page, { history: [], budget: 0, expenses: [], accounts: [] });

  const vacia = page.locator(".v4-empty").filter({ hasText: /presupuesto|budget|pressupost/i });
  await expect(vacia).toBeVisible();

  // Y tiene salida de verdad: abre el mismo panel de presupuesto que ya existía.
  await vacia.getByRole("button").click();
  await expect(page.getByText(/presupuesto|budget|pressupost/i).first()).toBeVisible({ timeout: 10_000 });
  const sheet = page.locator(".v4-budget-sheet");
  await expect(sheet).toBeVisible();
  const amount = sheet.locator(".v4-ob-stepper .serif").first();
  expect(parseFloat(await amount.evaluate((el) => getComputedStyle(el).fontSize))).toBeLessThanOrEqual(42);
  expect(parseFloat(await sheet.evaluate((el) => getComputedStyle(el).animationDuration)) * 1000).toBeGreaterThanOrEqual(350);
  await sheet.locator(".v4-cta").click();
  await expect(sheet).toHaveCSS("transform", /matrix|translate3d/);
  await expect(sheet).toHaveCount(0);
});

test("★ P4: Inicio recién instalado ofrece recibos y metas en vez de quedarse desnudo", async ({ page }) => {
  await inicio(page, { history: [], budget: 500, expenses: [], accounts: [], fixed: [], goals: [] });

  // Recibos tampoco: una fila que lleva a Plan › Recibos (app vacía, 08/12/2026).
  const recibos = page.getByTestId("inicio-noup");
  // Metas ya no es una tarjeta punteada: es una fila que es el propio botón (diseño 15/11/2026).
  const metas = page.getByTestId("inicio-nogoal");
  await expect(recibos).toBeVisible();
  await expect(metas).toBeVisible();
  // No son adornos: las dos llevan a algún sitio.
  await expect(recibos).toBeEnabled();
  await expect(metas).toBeEnabled();
});

test("con recibos y metas de verdad, las tarjetas fantasma desaparecen", { annotation: { type: "own-clock", description: "Fecha y avances explícitos del escenario" } }, async ({ page }) => {
  // El recibo del día 28 sigue pendiente en la fecha fija del escenario.
  await page.clock.install({ time: new Date("2026-09-15T12:00:00+02:00") });
  await inicio(page, {
    history: [100, 200], budget: 500,
    fixed: [{ id: "f1", name: "Luz", amount: 40, freq: "mes", day: 28, account: "sabadell" }],
    goals: [{ id: "g1", name: "Viaje", target: 1000, saved: 100, emoji: "✈️" }],
  });
  await expect(page.locator(".v4-empty")).toHaveCount(0);
});

test("★ P5: sin racha histórica, el estado actual se dice en positivo", async ({ page }) => {
  await inicio(page, { history: [], budget: 500, streak: 0 });
  await expect(page.getByText(/0 meses sin pasarte/i)).toHaveCount(0);
  await expect(page.locator(".v42-cycle")).toHaveAttribute("aria-label",/^Vas sobrado\. /);
  // Con los 500 enteros y cinco días hasta el 1/10, el reparto diario se dice tal cual.
  await expect(page.getByTestId("inicio-cycle-pace")).toHaveText("100 € al día durante 5 días");
});

test("la tarjeta del ciclo reemplaza la racha de meses cerrados", async ({ page }) => {
  const now=new Date(FIXTURE_NOW), budgetByMonth={}, expenses=[];
  for(let back=1;back<=3;back++){
    const d=new Date(now.getFullYear(),now.getMonth()-back,1);
    const ym=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
    budgetByMonth[ym]=500;
    expenses.push({id:"daily-"+ym,date:ym+"-10T12:00:00.000Z",amount:300,merchant:"Super",category:"super",ent:"trade_republic"});
    // Un recibo real de otro banco no entra en el presupuesto diario ni puede romper su racha.
    expenses.push({id:"fixed-"+ym,date:ym+"-11T12:00:00.000Z",amount:800,merchant:"Hipoteca",category:"vivienda",ent:"sabadell"});
  }
  await inicio(page, {
    history:[100,200],budget:500,budgetByMonth,expenses,streak:99,
    accounts:[
      {id:"daily",ent:"trade_republic",name:"Diario",value:1000,role:"diario",spendFrom:true},
      {id:"fixed",ent:"sabadell",name:"Recibos",value:1000,role:"fijos",spendFrom:false},
    ],
  });
  const streak=page.getByTestId("dash-budget-streak");
  await expect(streak).toHaveCount(0);
  await expect(page.locator(".v42-cycle")).toHaveAttribute("data-state","comfort");
  await expect(page.locator(".v42-cycle-amount>.serif")).toHaveText("500 €");
});

test("con presupuesto y movimientos cubiertos, Inicio muestra la gráfica por flujos", async ({ page }) => {
  await inicio(page, { history: [100, 200], budget: 500, expenses:[{id:"first",date:"2026-09-25T12:00:00Z",amount:10,category:"super",ent:"sabadell"}] });

  await expect(page.getByTestId("inicio-net-now")).toHaveCount(0);
  await expect(page.locator(".v42-net-chart svg")).toBeVisible();
  await expect(page.locator(".v4-empty").filter({ hasText: /presupuesto|budget|pressupost/i })).toHaveCount(0);
});

/* P6 — el anillo se dibuja al montar tras el splash. La animación CSS conserva el valor
 * real en el DOM; el movimiento reducido debe mostrarlo directamente. */
test("★ P6: el anillo arranca vacío y se llena, no aparece relleno", async ({ page }) => {
  await inicio(page, { history: [100, 200], budget: 500, expenses: [{ id: "e1", date: "2026-09-09T12:00:00.000Z", amount: 100, merchant: "Super", category: "super" }] });
  // ⚠ ACOTADO a la pantalla de Inicio: las pestañas se premontan y un selector global puede
  // acertar contra una copia oculta si otra pantalla reutiliza esta pieza más adelante.
  // La cabecera de Inicio identifica la tarjeta que la prueba quiere vigilar sin depender del
  // orden de pestañas ni de cuántos SVG haya en las demás pantallas (regresión 2026-09-17).
  const anillo = page.locator(".v4-screen:has(.v4-inicio-head) .v4-budget svg circle").last();
  // Gastados 100 de 500, el trazo acaba en el 20 % USADO (desde la 4.26.187 el anillo cuenta lo usado).
  await expect(anillo).toHaveAttribute("pathLength","100");
  await expect(anillo).toHaveAttribute("stroke-dasharray","20 100");
  expect(await anillo.evaluate(el=>el.getAnimations()[0].effect.getKeyframes()[0].strokeDasharray.replace(/px/g,"").split(/[,\s]+/).filter(Boolean).map(Number))).toEqual([0,100]);
  await expect.poll(()=>anillo.evaluate(el=>parseFloat(getComputedStyle(el).strokeDasharray)),{timeout:10000}).toBe(20);
});

test("P6 con reduced-motion: el valor final, directo y sin animar", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await inicio(page, { history: [100, 200], budget: 500, expenses: [{ id: "e1", date: "2026-09-09T12:00:00.000Z", amount: 100, merchant: "Super", category: "super" }] });
  // Mismo alcance que el caso animado: el selector debe seguir perteneciendo a Inicio.
  const selector = ".v4-screen:has(.v4-inicio-head) .v4-budget svg circle";
  const anillo = page.locator(selector).last();
  await expect(anillo).toHaveAttribute("stroke-dasharray","20 100");
  // El arranque puede sustituir el SVG. Buscar el último círculo y leer los dos
  // estilos en el mismo turno: un círculo retirado devuelve cadenas vacías.
  const compruebaTrazo = async () => {
    const trazo = await page.evaluate((sel) => {
      const circulos = document.querySelectorAll(sel);
      const el = circulos[circulos.length - 1];
      const css = getComputedStyle(el);
      return { atributo: el.getAttribute("stroke-dasharray"), animacion: css.animationName, valor: parseFloat(css.strokeDasharray) };
    }, selector);
    expect(trazo.atributo).toBe("20 100");
    expect(trazo.animacion).toBe("none");
    expect(trazo.valor).toBe(20);
  };
  await compruebaTrazo();
  await expect(page.locator("#mc-load")).toHaveCount(0);
  await compruebaTrazo();
});

/* P14 — NO SE APLICA, y aquí queda por qué, medido (9/9).
 * El brief acierta en el hecho: `.v4-hero-amt` va a 56px fijo y sin `nowrap/overflow`, mientras
 * el de Gastos usa `clamp` y sí se protege. Pero la consecuencia que describe no se reproduce:
 * a 360×667, con el splash ya fuera, «192.148,45 €» mide 248 px de los 324 disponibles, y con
 * siete cifras («9.876.543,21 €») 294. No se aprieta contra los bordes. Y «Letra grande» no lo
 * cambia, porque el tamaño va en px y no escala con el root.
 * Aplicar el `clamp(38px,13.5vw,56px)` en su móvil de 360 px bajaría el hero de 56 a 48,6: haría
 * MÁS PEQUEÑO el número insignia de la app para arreglar algo que no pasa. Por eso se deja sin
 * hacer y se le pregunta, que es la norma que él puso para las tareas que no cuadran. */

/* P14 — el hero encoge cuando hace falta.
 *
 * Mi medida en euros decía que no hacía falta: «192.148,45 €» ocupa 248 px de 324. El caso que se
 * me escapó lo reprodujo Codex: la MONEDA DE VISUALIZACIÓN llega al hero, y con yenes y patrimonio
 * negativo el importe se parte en dos líneas a 56 px. La red que yo proponía (nowrap + overflow
 * hidden) habría RECORTADO el número, que en una app de dinero es peor. De ahí el clamp.
 *
 * Lo que exige este test es lo que pidió Cursor al votar: importe, signo y moneda visibles, y en
 * UNA línea. Los importes son sintéticos; el factor no es un tipo de cambio real.
 */
test("★ P14: con yenes y patrimonio negativo, el importe cabe entero y en una línea", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 667 });
  await inicio(page, {
    history: [100, 200], budget: 500,
    accounts: [{ id: "a1", ent: "sabadell", name: "Banco", value: -192148.45, role: "fijos" }],
    settings: { currency: "JPY" },
    fxRates: { JPY: 0.00625 },
  });
  await page.evaluate(() => { window.__mcSplashGone = true; window.dispatchEvent(new Event("mc-splash-gone")); });
  await page.waitForTimeout(1200);

  const hero = page.locator(".v4-hero-amt");
  const caja = await hero.boundingBox();
  const unaLinea = await hero.evaluate((el) => {
    const linea = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.05;
    return el.getBoundingClientRect().height < linea * 1.6;
  });
  expect(unaLinea).toBe(true);
  expect(caja.x).toBeGreaterThanOrEqual(0);
  expect(caja.x + caja.width).toBeLessThanOrEqual(361);
  // Y el número no puede estar recortado: lo que se ve es lo que hay.
  const recortado = await hero.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(recortado).toBe(false);
});

/* B2 — La cifra del hero de Cartera es SIEMPRE una cifra real (contrato desde la 4.26.153).
 *
 * Antes contaba desde 0 al activar la pestaña. Desde fijos-schedule (beta 4.26.153) `useCountUp`
 * pinta la cifra real desde el primer frame: mientras la pestaña entraba deslizándose se veía
 * «0,00 €», y en «Tus recibos» quien tocaba antes de los 950 ms se quedaba con una cifra a medias
 * (vídeo de la beta 4.26.150). Lo que sí se anima es el paso de un valor real a otro con la cifra
 * a la vista, y ahí solo pueden salir valores ENTRE el viejo y el nuevo.
 *
 * Se muestrean valores DENTRO de la página con rAF (innerText desde fuera cuesta ~50 ms y se
 * comen los intermedios).
 */
async function muestreaHero(page) {
  await page.evaluate(() => {
    window.__mcB2 = [];
    window.__mcB2Stop = false;
    const leer = () => {
      const host = document.querySelector(".page-scroll-host");
      const el = host && host.querySelector(".cartera-hero-amt");
      if (!el) return;
      const t = (el.textContent || "").replace(/\s/g, " ").trim();
      const m = t.match(/([\d.]+)/);
      if (!m) return;
      window.__mcB2.push(Number(m[1].replace(/\./g, "")));
    };
    const tick = () => {
      leer();
      if (window.__mcB2Stop) return;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const paraMuestreo = (page) => page.evaluate(() => {
  window.__mcB2Stop = true;
  return (window.__mcB2 || []).slice();
});

test("B2: al entrar en Cartera el hero enseña la cifra real, nunca 0 ni una a medias", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    accounts: [{ id: "e2e", ent: "sabadell", name: "Cuenta", value: 4321 }],
    debts: [],
    investments: [],
    assets: [],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 10_000 }).catch(() => {});

  // Premontar Cartera (vecina de Plan).
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.locator('.botnav-tab[data-tour="plan"].active')).toBeVisible({ timeout: 5_000 });
  await page.waitForTimeout(300);

  // Sembrar el muestreador ANTES del toque: el click de Playwright puede tardar un frame
  // y nos comeríamos un posible 0 del arranque.
  await muestreaHero(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await expect(page.locator(".page-scroll-host .cartera-hero-amt")).toBeVisible({ timeout: 5_000 });
  await page.waitForTimeout(1000);
  const entrada = await paraMuestreo(page);
  expect(entrada.length).toBeGreaterThan(5);
  expect(entrada.filter((v) => v !== 4321)).toEqual([]);

  // Con Cartera a la vista, un saldo nuevo llega por el `set` REAL de la app (como lo haría un
  // sync), sin tocar fórmulas ni el hook: la cifra recorre el camino y acaba en la nueva.
  await muestreaHero(page);
  await page.evaluate(() => {
    const el = document.querySelector(".page-scroll-host .cartera-hero-amt");
    let f = el[Object.keys(el).find((k) => k.startsWith("__reactFiber$"))];
    while (f && !(f.memoizedProps && typeof f.memoizedProps.set === "function" && f.memoizedProps.state)) f = f.return;
    if (!f) throw new Error("No se encontró el set de la app");
    f.memoizedProps.set((s) => Object.assign({}, s, { accounts: s.accounts.map((a) => (a.id === "e2e" ? Object.assign({}, a, { value: 5000 }) : a)) }));
  });
  await page.waitForTimeout(1300);
  const cambio = await paraMuestreo(page);
  expect(cambio[cambio.length - 1]).toBe(5000);
  expect(cambio.filter((v) => v < 4321 || v > 5000)).toEqual([]);
  expect(cambio.some((v) => v > 4321 && v < 5000)).toBe(true);
});

