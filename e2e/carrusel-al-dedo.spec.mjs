import { test, expect, chromium, devices } from "@playwright/test";
import { conFreno } from "../scripts/freno-red.mjs";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, FIXTURE_NOW } from "./fixtures.mjs";

// Laboratorio local: ralentizar el gesto, no el arranque de la aplicación.
async function ralentizaGesto(page) {
  const rate = Number(process.env.MC_CHATIN_THROTTLE || 0);
  if (!rate) return;
  const slow = await page.context().newCDPSession(page);
  await slow.send('Emulation.setCPUThrottlingRate', { rate });
}

/* LA PÁGINA VA PEGADA AL DEDO (26/12/2026). En Android esperaba a 36 px para moverse: un gesto rápido se soltaba antes de
   que se moviera nada, y tocar el carrusel en marcha no lo paraba. En iOS no cambia, y se comprueba aquí mismo. */
const Y = 200;   // libre de zonas que se tragan el gesto, en Inicio y en Gastos
const DEDO = { touchStart: 1, touchMove: 1 };

async function abre(page, datos = {}) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, datos);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await aGastos(page);
  const cdp = await page.context().newCDPSession(page);
  return (type, x, y = Y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: DEDO[type] ? [{ x, y }] : [] });
}
/** Dónde está pintada la página de Gastos: 0 es quieta en su sitio. */
const donde = (page) => page.evaluate(() => new Promise((k) => requestAnimationFrame(() => requestAnimationFrame(() =>
  k(Math.round(document.querySelectorAll(".track > .page")[1].getBoundingClientRect().left))))));
const quieto = (page) => expect(page.locator(".track.scroll-host-park")).toHaveCount(1);
const activa = (page, id) => expect(page.locator(`.botnav-tab.active[data-tour="${id}"]`)).toHaveCount(1);
// Recién pulsada la barra el carrusel sigue «quieto» en la pestaña de antes: se espera a que Gastos llegue.
async function aGastos(page) {
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await activa(page, "gastos");
  await expect.poll(() => donde(page)).toBe(0);
  await quieto(page);
}

test("la página se mueve con el dedo puesto, antes de soltar", async ({ page }) => {
  const dedo = await abre(page);
  await dedo("touchStart", 330);
  for (const x of [322, 314, 306]) await dedo("touchMove", x);
  const antes = await donde(page);
  await dedo("touchEnd");
  expect(antes, "24 px de lado y la página sigue clavada").toBeLessThanOrEqual(-6);
  expect(antes, "no se adelanta al dedo").toBeGreaterThanOrEqual(-24);
  await quieto(page);
  await activa(page, "gastos");   // 24 px no bastan para cambiar de pestaña: vuelve
  expect(await donde(page)).toBe(0);
});

async function diagonalCorta(page) {
  const dedo = await abre(page);
  await dedo("touchStart", 330, 400);
  for (const [x, y] of [[320, 396], [310, 391], [300, 387]]) await dedo("touchMove", x, y);
  const dx = await donde(page);
  if (await page.locator(".track-nativo").count()) {
    // 30×13 es horizontal para Chromium. Puede acompañar al dedo, nunca
    // adelantarlo ni pasar de pestaña. La diagonal vertical se prueba abajo.
    // Chromium midió 16 px tras el umbral táctil: no basta un píxel.
    expect(dx).toBeLessThanOrEqual(-8);
    await activa(page, "gastos");
    expect(dx).toBeGreaterThanOrEqual(-30);
  } else expect(dx).toBe(0);
  await dedo("touchEnd");
  await quieto(page);
  await activa(page, "gastos");
  expect(await donde(page)).toBe(0);
}
test("en diagonal espera como siempre, y hacia abajo no se mueve de lado", async ({ page }) => diagonalCorta(page));

test("tocar el carrusel en marcha lo para, y al levantar el dedo acaba en su sitio", async ({ page }) => {
  const dedo = await abre(page);
  const pasa = async () => { await dedo("touchStart", 330); for (const x of [310, 280, 250, 230]) await dedo("touchMove", x); await dedo("touchEnd"); };
  await pasa();
  await dedo("touchStart", 200);
  const a = await donde(page); await page.waitForTimeout(150); const b = await donde(page);
  expect(a, "no se ha cogido a medias: la prueba no miraría nada").toBeGreaterThan(-390);
  expect(b, "sigue solo con el dedo encima").toBe(a);
  await dedo("touchEnd");
  await activa(page, "plan");
  await quieto(page);
  await expect(page.locator(".track > .page").nth(2)).toHaveClass(/page-scroll-host/);   // la que se ve es Plan

  // Cogido a medias y devuelto: vuelve a la pestaña de la que salía.
  await aGastos(page);
  await pasa();
  await dedo("touchStart", 120);
  for (const x of [130, 170, 220, 260]) await dedo("touchMove", x);
  await dedo("touchEnd");
  await quieto(page);
  await activa(page, "gastos");
  expect(await donde(page)).toBe(0);
});

test.describe("en iPhone", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
  test("el umbral sigue en 36 px", async ({ page }) => {
    const dedo = await abre(page);
    expect(await page.evaluate(() => mcIsIOS())).toBe(true);
    await dedo("touchStart", 330);
    for (const x of [322, 314, 306, 296]) await dedo("touchMove", x);
    expect(await donde(page)).toBe(0);
    for (const x of [290, 270]) await dedo("touchMove", x);
    expect(await donde(page)).toBe(-20);   // desde donde se reclama, a 40 px
    await dedo("touchEnd");
  });
});

/* En Android hay que enviar entrada al navegador. Un TouchEvent despachado por
   la propia página no puede desplazar un contenedor nativo. Las pruebas de arriba
   siguen cubriendo el camino web y el umbral de iOS, sin simular Capacitor. */
test.describe("WebView Android", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.Capacitor = { getPlatform: () => "android", isNativePlatform: () => true, Plugins: {} };
    });
  });
  const llega = async (page, id) => {
    await activa(page, id);
    await quieto(page);
    const host = page.locator('.track > .page-scroll-host[data-pag="' + (id === "inicio" ? "dash" : id) + '"]');
    await expect(host).toHaveCount(1);
    // Al girar queda una columna centrada si el ancho supera el máximo de la app.
    await expect.poll(() => host.evaluate(p => {
      const r = p.getBoundingClientRect();
      return !p.inert && p.childElementCount > 0 && Math.abs(r.left+r.width/2-innerWidth/2) < .5;
    })).toBe(true);
  };
  const pasa = async (dedo, x0, x1, y = Y, y1 = y, n = 8) => {
    await dedo("touchStart", x0, y);
    for (let i=1; i<=n; ++i) await dedo("touchMove", x0+(x1-x0)*i/n, y+(y1-y)*i/n);
    await dedo("touchEnd");
  };

  // Mismo recorrido temporal que en la reproducción con el compositor real.
  // Los eventos sintéticos del DOM no dejan inercia pendiente en Chromium.
  const recorre = async (dedo,x0,x1,y,ms,y1=y) => {
    const n=Math.max(5,Math.round(ms/18));
    await dedo("touchStart",x0,y);
    for(let i=1;i<=n;i++){
      await dedo("touchMove",x0+(x1-x0)*i/n,y+(y1-y)*i/n);
      await new Promise(resolve=>setTimeout(resolve,ms/n));
    }
    await dedo("touchEnd");
  };

  const bajaYVuelveInicio = async (page, exigeFinNativo=false) => {
    const dedo=await abre(page);
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
    await llega(page,"inicio");
    const carril=page.locator(".track");
    await carril.evaluate(t=>{
      const relleno=document.createElement("div");
      relleno.style.height="1800px";
      t.children[0].appendChild(relleno);
      // El touchend no acaba necesariamente la inercia del navegador. Antes
      // el scrollTo sintético podía ser pisado por un avance de 44-95 px.
      window.__finBajada={y:null};
      const baja=()=>{ if(window.__finBajada.y!==t.scrollTop) window.__finBajada.y=null; };
      const termina=()=>{ if(t.scrollTop>110) window.__finBajada.y=t.scrollTop; };
      t.addEventListener("scroll",baja,{passive:true});
      t.addEventListener("scrollend",termina,{passive:true});
      window.__finBajada.quita=()=>{
        t.removeEventListener("scroll",baja); t.removeEventListener("scrollend",termina);
      };
    });
    const y=()=>carril.evaluate(t=>t.scrollTop);
    await ralentizaGesto(page);
    await pasa(dedo,183,181,465,285);
    await expect.poll(y).toBeGreaterThan(110);
    // Esperar al evento natural de fin de la bajada y comprobar que la última Y
    // sigue ahí en el siguiente dibujo, sin aumentar ningún plazo ni tolerancia.
    await expect.poll(()=>carril.evaluate((t, exigeFinNativo)=>new Promise(fin=>{
      let y=t.scrollTop, desde=performance.now(), quietos=0, cuadros=0;
      const mira=ahora=>{
        cuadros++;
        if(t.scrollTop!==y){ y=t.scrollTop; desde=ahora; quietos=0; } else quietos++;
        const finReal=window.__finBajada.y===y&&quietos>=2;
        // El headless shell de escritorio no siempre entrega scrollend. Exigir
        // estabilidad observada en seis dibujos consecutivos (no una espera fija).
        // Chromium completo sí exige el fin nativo, con inercia real.
        if(y>110&&(finReal||!exigeFinNativo&&quietos>=6&&ahora-desde>=90)) return fin(true);
        if(cuadros>=14) return fin(false);
        requestAnimationFrame(mira);
      };
      requestAnimationFrame(mira);
    }),exigeFinNativo)).toBe(true);
    await carril.evaluate(t=>{window.__finBajada.quita();t.scrollTo({top:350,behavior:"instant"});});
    await expect.poll(y).toBe(350);
    await pasa(dedo,181,190,275,463);
    await expect.poll(y).toBeLessThan(214);
    await expect(page.locator(".profile-pull.open")).toHaveCount(0);
    await llega(page,"inicio");
  };

  test.describe("Inercia de Chromium",()=>{
    // Chromium completo conserva la inercia táctil y el historial también sin ventana.
    test.use({page:async({baseURL},usar)=>{
      const navegador=await chromium.launch(await conFreno({
        headless:true,channel:"chromium",args:["--mute-audio","--disable-gpu",
          "--enable-blink-features=ImplicitRootScroller","--disable-gcm","--gaia-url="+baseURL,
          "--gcm-checkin-url="+baseURL+"/checkin","--gcm-registration-url="+baseURL+"/register",
          "--disable-features=NetworkTimeServiceQuerying,AimEnabled,AutofillServerCommunication,CaptivePortalDetection,OptimizationHints,PreconnectToSearch,NetworkPrediction"]
      }));
      try{
        const page=await navegador.newPage({...devices["Pixel 5"],baseURL,locale:"es-ES",
          viewport:{width:393,height:873},deviceScaleFactor:2.75,serviceWorkers:"block"});
        await usar(page);
      }finally{ await navegador.close(); }
    }});
    test("en Inicio baja y vuelve tras finalizar la inercia nativa", async ({page}) => bajaYVuelveInicio(page,true));

    for(const origen of ["app","sistema"]) test("un solo vecino con movimiento reducido por "+origen, async ({page})=>{
      await page.emulateMedia({reducedMotion:origen==="sistema"?"reduce":"no-preference"});
      const dedo=await abre(page,{settings:{reduceMotion:origen==="app"}});
      expect(await page.evaluate(()=>[document.documentElement.classList.contains("reduce-motion"),
        matchMedia("(prefers-reduced-motion: reduce)").matches])).toEqual([origen==="app",origen==="sistema"]);
      const pista=page.locator(".track.track-nativo");
      await expect(pista).toHaveCount(1);
      // El primer snap acertaba. El impulso sobrevivía y sacaba al usuario de
      // Plan hacia Cartera o de Gastos hacia Inicio después de haber llegado.
      for(const [x0,x1,id,i] of [[340,48,"plan",2],[50,345,"gastos",1]]){
        await pista.evaluate((el,i)=>{
          const objetivo=i*el.clientWidth;
          window.medidaReducida={llego:false,desvio:0};
          el.onscroll=()=>{
            const d=Math.abs(el.scrollLeft-objetivo), m=window.medidaReducida;
            if(d<1) m.llego=true;
            if(m.llego) m.desvio=Math.max(m.desvio,d);
          };
        },i);
        await recorre(dedo,x0,x1,201,210,202);
        await page.waitForTimeout(850);
        const estado=await pista.evaluate(el=>{
          el.onscroll=null;
          return [el.scrollLeft,window.medidaReducida.llego,window.medidaReducida.desvio];
        });
        expect(estado).toEqual([i*393,true,0]);
        await llega(page,id);
      }
    });
    // Apoyar en pleno viaje no es un toque en una pestaña ya quieta.
    // Verificar la X tanto al esperar como ANTES de soltar el segundo gesto.
    for(const origen of [2,1]) for(const vuelve of [true,false]){
      const tabs=["inicio","gastos","plan","cartera"];
      const signo=origen===2?-1:1, sentido=vuelve?-signo:signo;
      const espera=vuelve?95:150;
      test("agarre desde "+tabs[origen]+" durante "+espera+" ms y "+(vuelve?"vuelta":"continuación"), async ({page})=>{
        const dedo=await abre(page);
        if(origen===2) await page.locator('.botnav-tab[data-tour="plan"]').click();
        await llega(page,tabs[origen]);
        const x=signo>0?337:57;
        const lee=()=>page.evaluate(()=>{
          const el=document.querySelector(".track.track-nativo");
          return el.scrollLeft;
        });
        await page.evaluate(()=>{
          window.pulsaciones=0;
          // Antes del propio carril. El avance podía caber entero en los 22 ms de la primera espera.
          window.addEventListener("touchstart",()=>{
            window.alApoyar=document.querySelector(".track.track-nativo").scrollLeft;
          },{capture:true,passive:true});
          document.querySelector(".track").addEventListener("click",()=>window.pulsaciones++);
        });
        await recorre(dedo,x,x-signo*138,201,72);
        await page.waitForTimeout(40);
        const recorrido=((await lee())-origen*393)*signo;
        expect(recorrido).toBeGreaterThan(3);
        expect(recorrido).toBeLessThan(390);
        await dedo("touchStart",196,201);
        await page.waitForTimeout(22);
        const antes=await lee();
        await page.waitForTimeout(espera);
        const quieta=await lee();
        for(let i=1;i<=9;++i){
          await dedo("touchMove",196-sentido*152*i/9,201);
          await page.waitForTimeout(19);
        }
        const arrastre=(await lee())-quieta;
        await dedo("touchEnd");
        expect(antes-await page.evaluate(()=>window.alApoyar),"avance desde el contacto").toBe(0);
        expect(quieta-antes,"avance sin mover el dedo").toBe(0);
        expect(arrastre*sentido,"segunda pasada con el dedo puesto").toBeGreaterThan(60);
        await llega(page,tabs[origen+signo+sentido]);
        expect(await page.evaluate(()=>window.pulsaciones)).toBe(0);
      });
    }
    test("los extremos de los meses dejan intacto el historial y el centro se desliza en los dos sentidos",async({page})=>{
      const expenses=Array.from({length:260},(_,i)=>({id:"m"+i,merchant:"Prueba "+i,category:"super",
        date:new Date(FIXTURE_NOW-(i<180?i*1800000:(i-179)*15*86400000)).toISOString(),amount:5,source:"manual"}));
      const dedo=await abre(page,{expenses});
      // Dejar disponibles tanto Atrás como Adelante. El mismo documento y la
      // misma pestaña deben seguir activos incluso tras la animación del navegador.
      await page.route("**/posterior.html",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>Otra</title>"}));
      await page.goto("/posterior.html");
      await page.goBack();
      await expect(page.locator(".botnav")).toBeVisible();
      await page.waitForFunction(()=>!document.getElementById("mc-load"));
      await dismissNews(page);
      await aGastos(page);
      const cdp=await page.context().newCDPSession(page);
      const historial=async()=>{
        const {currentIndex:i,entries}=await cdp.send("Page.getNavigationHistory");
        return [i,entries.length,entries[i].id];
      };
      const antes=await historial(), visitas=[];
      expect(antes[0]).toBeGreaterThan(0);
      expect(antes[0]+1).toBeLessThan(antes[1]);
      page.on("framenavigated",f=>{if(f===page.mainFrame()) visitas.push(f.url());});
      await page.locator(".track.track-nativo").evaluate(el=>{el.scrollTop=300;});
      const meses=page.locator('.page[data-pag="gastos"] .gx-meses');
      await expect(meses).toHaveAttribute("aria-hidden","false");
      await page.waitForTimeout(750);
      for(const [p,x0,x1] of [[.5,330,76],[.5,60,330],[1,335,62],[0,60,335]]){
        await meses.evaluate((el,p)=>el.scrollTo({left:p*(el.scrollWidth-el.clientWidth),behavior:"instant"}),p);
        await page.waitForTimeout(300);
        const [y,x,max]=await meses.evaluate(el=>{
          const r=el.getBoundingClientRect();
          return [r.y+r.height/2,el.scrollLeft,el.scrollWidth-el.clientWidth];
        });
        expect(max).toBeGreaterThan(200);
        if(p!==.5) expect(Math.abs(x-p*max)).toBeLessThan(1);
        await recorre(dedo,x0,x1,y,230);
        await page.waitForTimeout(700);
        expect(visitas).toEqual([]);
        expect(await historial()).toEqual(antes);
        const dx=(await meses.evaluate(el=>el.scrollLeft))-x;
        if(p===.5) expect(dx*Math.sign(x0-x1)).toBeGreaterThan(30);
        else expect(dx).toBe(0);
        await llega(page,"gastos");
      }
    });
    test("si la pieza de Android tarda, abre con el gesto web y no lo cambia a mitad",async({page})=>{
      const dedo=await abre(page);
      await expect(page.locator(".track.track-nativo")).toHaveCount(1);
      let entrega;
      const espera=new Promise(resolve=>{ entrega=resolve; });
      const pide=page.waitForRequest("**/carrusel-android.js");
      await page.route("**/carrusel-android.js",async r=>{ await espera; await r.continue(); });
      try{
        await page.reload({waitUntil:"domcontentloaded"});
        await pide;
        await expect(page.locator(".botnav")).toBeVisible();
        await page.waitForFunction(()=>!document.getElementById("mc-load"));
        await dismissNews(page);
        await aGastos(page);
        await expect(page.locator(".track.track-nativo")).toHaveCount(0);
        await dedo("touchStart",330);
        await dedo("touchMove",290);
      }finally{ entrega(); }
      await page.waitForFunction(()=>typeof window.mcCarruselAndroid==="function");
      await dedo("touchMove",110);
      await dedo("touchEnd");
      await llega(page,"plan");
      await expect(page.locator(".track.track-nativo")).toHaveCount(0);
    });
    test("los extremos de la fila de metas de Inicio no abren Ajustes ni pasan de pestaña",async({page})=>{
      const goals=[1,2,3].map(i=>({id:"m"+i,name:"Meta "+i,emoji:"🎯",target:1000,saved:20*i}));
      const dedo=await abre(page,{goals});
      await page.locator('.botnav-tab[data-tour="inicio"]').click();
      await llega(page,"inicio");
      const fila=page.locator(".track .v4-goals");
      await fila.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      await page.waitForTimeout(500);
      const visitas=[];
      page.on("framenavigated",f=>{if(f===page.mainFrame()) visitas.push(f.url());});
      for(const [p,x0,x1] of [[0,60,335],[0,330,76],[1,335,62],[1,60,330]]){
        await fila.evaluate((el,p)=>el.scrollTo({left:el.scrollWidth*p,behavior:"instant"}),p);
        await page.waitForTimeout(160);
        const [y,x,max,acierta]=await fila.evaluate((el,x0)=>{
          const r=el.getBoundingClientRect(), y=r.y+r.height/2;
          return [y,el.scrollLeft,el.scrollWidth-el.clientWidth,el.contains(document.elementFromPoint(x0,y))];
        },x0);
        expect(acierta).toBe(true);
        expect(max).toBeGreaterThan(100);
        expect(Math.abs(x-p*max)).toBeLessThan(1);
        await recorre(dedo,x0,x1,y,230);
        await page.waitForTimeout(700);
        expect(visitas).toEqual([]);
        await expect(page.locator(".aj-cajon.open")).toHaveCount(0);
        await llega(page,"inicio");
        const dx=(await fila.evaluate(el=>el.scrollLeft))-x;
        if((x0<x1)===(p===0)) expect(dx).toBe(0);
        else expect(dx*Math.sign(x0-x1)).toBeGreaterThan(30);
      }
    });
  });

  test("un arco de 30 por 13 no adelanta al dedo y termina en Gastos", async ({ page }) => diagonalCorta(page));

  test("el navegador desplaza la página ya en 24 px y conserva el scroll vertical nativo", async ({ page }) => {
    const dedo = await abre(page);
    await dedo("touchStart", 330);
    for (const x of [322,314,306]) await dedo("touchMove", x);
    const antes = await donde(page);
    expect(antes).toBeLessThanOrEqual(-6);
    expect(antes).toBeGreaterThanOrEqual(-24);
    const rasgos = await page.evaluate(() => {
      const t = document.querySelector(".track"), p = t.children[1], padres = [];
      for (let e = p; e; e = e.parentElement) {
        const c = getComputedStyle(e);
        if (c.transform !== "none" || c.filter !== "none" || c.willChange.includes("transform")) padres.push(e.className);
      }
      return [t.scrollLeft>t.clientWidth, getComputedStyle(t).scrollSnapType, getComputedStyle(p).scrollSnapStop,
        getComputedStyle(t).overscrollBehaviorY, getComputedStyle(t).overflowY, padres];
    });
    expect(rasgos).toEqual([true, "x mandatory", "always", "auto", "auto", []]);
    await dedo("touchEnd");
    await llega(page, "gastos");
    expect(await donde(page)).toBe(0);
  });

  test("agarra en marcha, no pulsa debajo, continúa al soltar y permite volver", async ({ page }) => {
    const dedo = await abre(page);
    await page.evaluate(() => {
      window.clics = 0;
      document.querySelector(".track").addEventListener("click", () => window.clics++);
    });
    await pasa(dedo, 330, 212, Y, Y, 4);
    await dedo("touchStart", 180);
    const a = await donde(page);
    expect(a).toBeLessThan(-5);
    expect(a).toBeGreaterThan(-390);
    await page.waitForTimeout(150);
    expect(await donde(page)).toBe(a);
    await dedo("touchEnd");
    await llega(page, "plan");
    expect(await page.evaluate(() => window.clics)).toBe(0);
    await aGastos(page);
    await pasa(dedo, 330, 212, Y, Y, 4);
    await pasa(dedo, 105, 289, Y, Y, 5);
    await llega(page, "gastos");
  });

  test("si frena antes de soltar también se puede sujetar el anclaje sin perder la altura de Gastos", async ({ page }) => {
    const expenses = Array.from({length: 240}, (_, i) => ({ id:"p"+i, date:new Date(FIXTURE_NOW-i*36e5).toISOString(),
      merchant:"Tienda inventada "+i, category:"super", source:"manual", amount:4+i%7 }));
    const dedo = await abre(page, { expenses });
    const carril = page.locator(".track");
    const y = () => carril.evaluate(t => t.scrollTop);
    await carril.evaluate(t => { t.scrollTop=1800; });
    await expect.poll(y).toBe(1800);
    await dedo("touchStart", 330);
    for (const x of [310, 280, 250, 230]) await dedo("touchMove", x);
    // Sin velocidad final. Chromium puede empezar una segunda animación de
    // anclaje que no cede al siguiente toque aunque se oculte el eje X.
    await page.waitForTimeout(112);
    await dedo("touchEnd");
    await dedo("touchStart", 180);
    const a = await donde(page);
    expect(a).toBeLessThan(-5);
    expect(a).toBeGreaterThan(-390);
    await page.waitForTimeout(150);
    expect(await donde(page)).toBe(a);
    expect(await y()).toBe(1800);
    await dedo("touchEnd");
    await llega(page, "plan");
    await aGastos(page);
    expect(await y()).toBe(1800);
  });

  test("al sujetar un viaje de la barra la página se queda quieta y al soltar llega a Plan", async ({ page }) => {
    const dedo = await abre(page);
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    await page.waitForFunction(() => {
      const t = document.querySelector(".track");
      return t.scrollLeft > t.clientWidth + 30;
    }, null, { timeout: 2000 });
    await dedo("touchStart", 180);
    const a = await donde(page);
    expect(a).toBeLessThan(-5);
    expect(a).toBeGreaterThan(-390);
    await page.waitForTimeout(150);
    expect(await donde(page)).toBe(a);
    await dedo("touchEnd");
    await llega(page, "plan");
  });

  test("en tableta el viaje largo de la barra se deja sujetar y el giro corta el viaje anterior", async ({ page }) => {
    await page.setViewportSize({ width:1194, height:834 });
    const dedo=await abre(page);
    const enMarcha=(ida) => page.waitForFunction(ida => {
      const t=document.querySelector(".track");
      return t.classList.contains("track-nativo") && !t.classList.contains("scroll-host-park") &&
        (ida ? t.scrollLeft>t.clientWidth+30 : t.scrollLeft<t.clientWidth*3-30);
    }, ida, { timeout:2000 });
    await page.locator('.botnav-tab[data-tour="cartera"]').click();
    await enMarcha(true);
    await dedo("touchStart",600,220);
    const a=await donde(page);
    expect(a).toBeLessThan(-5);
    expect(a).toBeGreaterThan(-2*1194+5);
    await page.waitForTimeout(460);
    expect(await donde(page)).toBe(a);
    await dedo("touchEnd");
    await llega(page,"cartera");
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
    await enMarcha(false);
    await page.setViewportSize({ width:834, height:1194 });
    await llega(page,"inicio");
    await page.waitForTimeout(460);
    await llega(page,"inicio");
  });

  test("si baja antes de que acabe la pasada, se mueve la lista de destino y se conserva la de salida", async ({ page }) => {
    const expenses = Array.from({length: 240}, (_, i) => ({ id:"r"+i, date:new Date(FIXTURE_NOW-i*86400000).toISOString(),
      merchant:"Tienda inventada "+i, category:"super", source:"manual", amount:4+i%7 }));
    const dedo=await abre(page, { expenses });
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
    await llega(page, "inicio");
    await pasa(dedo,337,64,200);
    // El segundo gesto empieza de verdad en pleno viaje.
    const x=await donde(page);
    expect(x).toBeGreaterThan(1);
    expect(x).toBeLessThan(page.viewportSize().width/2);
    await dedo("touchStart",161,576);
    for(let i=1;i<=12;++i) await dedo("touchMove",161+i/2,576-i*25);
    const y=()=>page.locator('.page[data-pag="gastos"]').evaluate(p=>(p.hasAttribute("data-raiz")?p.parentElement:p).scrollTop);
    await expect.poll(y).toBeGreaterThan(150);
    await dedo("touchEnd");
    await llega(page, "gastos");
    expect(await y()).toBeGreaterThan(150);
    expect(await page.locator('.page[data-pag="dash"]').evaluate(p=>p.scrollTop)).toBe(0);
  });

  // En Chromium de escritorio no se ve el estiramiento de Android. Sí se ve
  // si el navegador se llevó el puntero para iniciar el desplazamiento nativo.
  test("al tirar del perfil no empieza también el desplazamiento de Inicio", async ({page}) => {
    const dedo=await abre(page);
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
    await llega(page,"inicio");
    await page.evaluate(()=>{
      window.__cedido=false;
      window.addEventListener("pointercancel",()=>{window.__cedido=true;},{capture:true,once:true});
    });
    await pasa(dedo,157,181,417,537);
    await expect(page.locator(".profile-pull")).toHaveClass(/open/);
    expect(await page.evaluate(()=>window.__cedido)).toBe(false);
    expect(await page.locator(".track").evaluate(el=>[el.scrollLeft,el.scrollTop])).toEqual([0,0]);
  });

  test("en Inicio se puede bajar y volver desde mitad de la página sin abrir el perfil", async ({page}) => bajaYVuelveInicio(page));

  test("al salir de Inicio se puede invertir nada más soltar sobre la parte de Inicio aún visible", async ({ page }) => {
    const dedo=await abre(page);
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
    await llega(page, "inicio");
    const carril=page.locator(".track");
    const x=()=>carril.evaluate(t=>t.scrollLeft);
    const permiso=()=>carril.evaluate(t=>getComputedStyle(t.children[0]).touchAction);
    expect(await permiso()).toContain("pan-right");
    await dedo("touchStart",310,500);
    for(const i of [290,270,240,210,180]) await dedo("touchMove",i,500);
    await page.waitForTimeout(112);
    const salida=await x();
    expect(salida).toBeGreaterThan(70);
    expect(salida).toBeLessThan(165);
    // CDP espera una entrega al levantar. Si el dedo llega antes, Chromium
    // decide el eje con la página aún en este estado y la barra sin cambiar.
    const enMarcha=await permiso();
    await dedo("touchEnd");
    await dedo("touchStart",54,500);
    for(const i of [70,90,110,130,150,170,190]) await dedo("touchMove",i,500);
    expect(await x()).toBeLessThan(salida-35);
    await dedo("touchEnd");
    await llega(page,"inicio");
    await expect(page.locator("html")).not.toHaveClass(/settings-open/);
    expect(enMarcha).not.toContain("pan-right");
    expect(await permiso()).toContain("pan-right");
  });

  test("al sujetar la vuelta a Gastos se puede bajar con el mismo dedo", async ({ page }) => {
    const expenses = Array.from({length: 240}, (_, i) => ({ id:"v"+i, date:new Date(FIXTURE_NOW-i*36e5).toISOString(),
      merchant:"Tienda inventada "+i, category:"super", source:"manual", amount:4+i%7 }));
    const dedo=await abre(page, { expenses });
    const t=page.locator(".track");
    await pasa(dedo,48,222,500,500,5);
    await llega(page, "inicio");
    await pasa(dedo,310,178,500,510,5);
    // Ya se ve la mayor parte de la lista, pero el carrusel aún no ha llegado.
    await page.waitForFunction(() => {
      const t=document.querySelector(".track");
      return t.scrollLeft>t.clientWidth*.55 && t.scrollLeft<t.clientWidth-10;
    }, null, { timeout: 2000 });
    await dedo("touchStart",170,500);
    const x=await donde(page);
    expect(x).toBeGreaterThan(1);
    await page.waitForTimeout(70);
    expect(await donde(page)).toBe(x);
    // Al llegar el primer movimiento ya se había pedido parar la inercia.
    for(const [x,y] of [[165,488],[159,470],[153,450],[148,425],[148,400],[152,370],[157,345],[166,315],[177,285]]) {
      await dedo("touchMove",x,y);
    }
    const altura=()=>t.evaluate(t=>t.scrollTop);
    await expect.poll(altura).toBeGreaterThan(100);
    await dedo("touchEnd");
    await llega(page, "gastos");
    expect(await altura()).toBeGreaterThan(100);
    expect(await page.locator('.page[data-pag="dash"]').evaluate(p=>p.scrollTop)).toBe(0);
  });

  test("tres pasadas breves de ida y vuelta cuentan una a una aunque falte la primera parada", async ({ page }) => {
    const dedo=await abre(page);
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
    await llega(page, "inicio");
    const paso=async (id, x, fin) => {
      await pasa(dedo, x, fin, 200, 200, 4);
      await page.waitForTimeout(80);
      expect(await page.locator(".botnav-tab.active").getAttribute("data-tour")).toBe(id);
    };
    await paso("gastos",330,212);
    expect(await donde(page)).toBeGreaterThan(0);
    await paso("plan",330,244);
    await paso("cartera",330,231);
    await llega(page,"cartera");
    await paso("plan",43,171);
    await paso("gastos",43,129);
    await paso("inicio",43,150);
    await llega(page,"inicio");
    await expect(page.locator("html")).not.toHaveClass(/settings-open/);
  });

  test("el final de un viaje anterior no deshace la última pasada confirmada", async ({ page }) => {
    const dedo=await abre(page);
    const carril=page.locator(".track");
    const inicio=await carril.evaluate(t=>t.scrollLeft);
    await pasa(dedo,330,212,Y,Y,4);
    await activa(page,"plan");
    // Al encadenar la tercera pasada puede acabar una orden de scrollTo que se
    // envió justo antes de recibir el nuevo touchstart. Reproducir su llegada
    // a la parada anterior mientras ya está confirmado el último destino.
    const finAnterior=await carril.evaluate((t,x)=>{
      if(t.classList.contains("scroll-host-park")||t.scrollLeft<=x) return false;
      t.style.scrollSnapType="none";
      t.scrollTo({left:x,behavior:"instant"});
      if(t.scrollLeft!==x) return false;
      t.dispatchEvent(new Event("scrollend"));
      return true;
    },inicio);
    expect(finAnterior).toBe(true);
    await llega(page,"plan");
    await expect.poll(()=>carril.evaluate(t=>getComputedStyle(t).scrollSnapType)).toBe("x mandatory");
  });

  test("una pasada breve con pausa final conserva el destino y un intento lento de 45 px vuelve", async ({ page }) => {
    await abre(page);
    const cdp=await page.context().newCDPSession(page);
    // Marcas de entrada expresas para que un PC ocupado no convierta la pasada en un arrastre lento.
    const gesto=async (dx, ms, espera=44, ultima=true, retraso=0) => {
      const inicio=Date.now()/1000-(ms+espera)/1000;
      const toca=(type,x,t)=>cdp.send("Input.dispatchTouchEvent",{
        type,timestamp:inicio+t/1000,touchPoints:DEDO[type]?[{x,y:Y}]:[]
      });
      await toca("touchStart",242,0);
      for(let k=1;k<=5;k++) await toca("touchMove",242+dx*k/5,ms*k/5);
      // El retraso representa eventos ya tomados pero aún en cola. Solo se
      // retrasa su entrega. La duración real del gesto la indican sus marcas.
      await page.waitForTimeout(espera+retraso);
      // Con solo touchEnd Chromium conserva la última velocidad, aunque haya
      // pausa. Un píxel en 42 ms reproduce un final prácticamente detenido.
      if(ultima) await toca("touchMove",242+dx+Math.sign(dx),ms+espera-2);
      await toca("touchEnd",0,ms+espera);
    };
    const anota=()=>page.evaluate(() => {
      const pg=document.querySelector('[data-pag="gastos"]'), xs=[];
      let raf;
      const mide=()=>{ xs.push(pg.getBoundingClientRect().left); raf=requestAnimationFrame(mide); };
      mide();
      window.finViaje=()=>{ cancelAnimationFrame(raf); delete window.finViaje; return xs; };
    });
    // Arrancó deprisa pero se lo pensó. En una versión llegaba al origen,
    // saltaba una página entera y terminaba bien tras corregir una segunda vez.
    // También con impulso, sin la última muestra de parada. Se puede llegar
    // al centro y reanudar después el lanzamiento que se intentaba cancelar.
    for (const args of [[-45,150],[-45,40,80],[-28,24,60],[-65,64,460,false],[-65,64,460,true],
                        [-24,32,2,false],[31,40,2,false],[-45,158,2,false]]) {
      await anota();
      await gesto(...args);
      await llega(page,"gastos");
      await page.waitForTimeout(140);  // incluir el scrollend de la inercia anterior
      const xs=await page.evaluate(()=>window.finViaje());
      expect(Math.max(...xs.map(Math.abs)), "Gesto "+args.join("/")+" → "+xs.join(",")).toBeLessThan(90);
      expect(Math.abs(xs.at(-1))).toBeLessThan(.5);
    }
    // También en un gesto aceptado importa el viaje antes de llegar al destino.
    // El último píxel puede llegar cuando el temporizador ya ha retirado
    // el anclaje. En 42 px el último movimiento agrupado llega a reactivarlo
    // justo en touchend y el navegador aún tiene el destino anterior.
    for (const [d,ms,espera,retraso] of [[65,64,44,0],[65,64,44,130],[42,40,28,125]]) {
      for (const [dx,id] of [[-d,"plan"],[d,"gastos"]]) {
        await anota();
        await gesto(dx,ms,espera,true,retraso);
        await llega(page,id);
        const xs=await page.evaluate(()=>window.finViaje());
        const avance=xs.map(x=>(x-xs[0])*Math.sign(dx));
        const viaje=[dx,ms,espera,retraso].join("/")+" → "+avance.join(",");
        expect(avance.at(-1)).toBeGreaterThan(300);
        expect(avance.some(x=>x>90&&x<300),viaje).toBe(true);
        for(let k=1;k<avance.length;k++) expect(avance[k],viaje).toBeGreaterThanOrEqual(avance[k-1]-1);
      }
    }
    expect(await donde(page)).toBe(0);
  });

  test("una pausa con el dedo puesto permite seguir hasta pasar el umbral de distancia", async ({ page }) => {
    await abre(page);
    const cdp=await page.context().newCDPSession(page);
    const inicio=Date.now()/1000-.45;
    const toca=(type,x,t)=>cdp.send("Input.dispatchTouchEvent",{
      type,timestamp:inicio+t/1000,touchPoints:DEDO[type]?[{x,y:Y}]:[]
    });
    await toca("touchStart",242,0);
    for(let i=1;i<=5;i++) await toca("touchMove",242-i*12,i*12);
    const a=await donde(page);
    expect(a).toBeLessThan(-30);
    await page.waitForTimeout(250);
    expect(await donde(page)).toBe(a);
    for(let i=1;i<=6;i++) await toca("touchMove",182-i*15,310+i*20);
    const b=await donde(page);
    expect(b).toBeLessThan(a-60);
    expect(b).toBeGreaterThanOrEqual(-151);
    await toca("touchEnd",0,450);
    await llega(page,"plan");
    await aGastos(page);
    expect(await donde(page)).toBe(0);
  });

  test("un desliz de borde a borde solo pasa una y la barra puede cruzar varias", async ({ page }) => {
    const dedo = await abre(page);
    const w = page.viewportSize().width;
    await pasa(dedo, w-5, 5);
    await llega(page, "plan");
    await pasa(dedo, 5, w-5);
    await llega(page, "gastos");
    await page.locator('.botnav-tab[data-tour="cartera"]').tap();
    await llega(page, "cartera");
    await page.locator('.botnav-tab[data-tour="inicio"]').tap();
    await llega(page, "inicio");
    await pasa(dedo, 45, 332);
    await expect(page.locator(".settings-push.open")).toHaveCount(1);
  });

  test("un toque en la barra durante el viaje manda una vez, incluso si rectifica el destino", async ({ page }) => {
    const dedo=await abre(page);
    await ralentizaGesto(page);
    await page.evaluate(() => {
      window.pulsaciones=[];
      document.querySelector(".botnav").addEventListener("click", e=>{
        window.pulsaciones.push(e.target.closest(".botnav-tab")?.dataset.tour);
      },true);
    });
    await pasa(dedo,337,110);
    const x=await donde(page);
    expect(x).toBeLessThan(-60);
    expect(x).toBeGreaterThan(-page.viewportSize().width+5);
    await page.locator('.botnav-tab[data-tour="cartera"]').tap();
    await llega(page,"cartera");
    await pasa(dedo,43,278);
    await page.locator('.botnav-tab[data-tour="cartera"]').tap();
    await llega(page,"cartera");
    expect(await page.evaluate(()=>window.pulsaciones)).toEqual(["cartera","cartera"]);
  });

  test("al acabar la entrada solo recibe foco la pestaña visible y no quedan animaciones de entrada retenidas", async ({ page }) => {
    const dedo=await abre(page, { expenses:[{id:"g1", date:new Date(FIXTURE_NOW).toISOString(),
      merchant:"Tienda inventada", category:"super", source:"manual", amount:42}] });
    await pasa(dedo,336,45);
    await llega(page,"plan");
    await pasa(dedo,55,348);
    await llega(page,"gastos");
    const pagina=page.locator(".track");
    await expect.poll(()=>pagina.evaluate(t=>[...t.children].filter(p=>!p.inert).map(p=>p.dataset.pag))).toEqual(["gastos"]);
    // El control de capas se hace en la traza. Aquí se protege la causa observable
    // incluso sin GPU. Con fill-mode both figuran como terminadas para siempre.
    const pendientes=()=>pagina.evaluate(t=>t.getAnimations({subtree:true})
      .filter(a=>["rise","v4bar","v4growup"].includes(a.animationName)).map(a=>a.playState));
    await expect.poll(pendientes).toEqual([]);
    const digitos=pagina.locator(".gx-dig-tira");
    expect(await digitos.count()).toBeGreaterThan(0);
    await expect(digitos.first()).toHaveCSS("will-change","auto");
  });

  test("al abrir Ajustes en el fondo de Inicio la barra permanece oculta",async ({page})=>{
    const dedo=await abre(page);
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
    await llega(page,"inicio");
    const t=page.locator(".track-nativo"), barra=page.locator(".botnav");
    await t.evaluate(t=>{
      const espacio=document.createElement("div");
      espacio.style.height="1850px";
      t.children[0].append(espacio);
      t.scrollTop=12;
    });
    // Dejar vencer la protección de la barra al cambiar de pestaña.
    await page.waitForTimeout(420);
    // El borde respeta la visibilidad que llevaba la barra al alcanzarlo.
    await t.evaluate(t=>{t.scrollTop=395;});
    await expect(barra).toHaveClass(/botnav-hidden/);
    const y=await t.evaluate(t=>{t.scrollTop=t.scrollHeight;return t.scrollTop;});
    expect(y).toBeGreaterThan(800);
    await expect(barra).toHaveClass(/botnav-hidden/);
    await expect.poll(()=>barra.evaluate(n=>n.getBoundingClientRect().height)).toBeLessThan(2);
    await barra.evaluate(n=>{
      window.apariciones=0;
      const mira=new MutationObserver(()=>{
        if(!n.classList.contains("botnav-hidden"))window.apariciones++;
      });
      mira.observe(n,{attributes:true,attributeFilter:["class"]});
      window.dejaDeMirar=()=>{mira.disconnect();return window.apariciones;};
    });
    await pasa(dedo,48,327,320);
    await expect(page.locator(".aj-cajon.open")).toHaveCount(1);
    await expect(barra).toHaveClass(/botnav-hidden/);
    await expect.poll(()=>page.locator(".aj-cajon").evaluate(p=>Math.abs(p.getBoundingClientRect().left))).toBeLessThan(1);
    await pasa(dedo,327,33,320);
    await expect(page.locator(".aj-cajon.open")).toHaveCount(0);
    await llega(page,"inicio");
    expect(await page.evaluate(()=>window.dejaDeMirar())).toBe(0);
    expect(await t.evaluate(t=>t.scrollTop)).toBeCloseTo(y,0);
    await t.evaluate(t=>{t.scrollTop=0;});
    await expect(barra).not.toHaveClass(/botnav-hidden/);
  });

  for(const season of ["invierno","navidad"])test("sin rectángulos sobre el fondo fijo al pasar Gastos y Plan en "+season,async ({page})=>{
    const dedo=await abre(page,{accounts:[],expenses:[],settings:{season,textSize:"small",autoPrices:false}});
    await page.addStyleTag({content:"html:root{--safe-top:34px!important;}"});
    await expect(page.locator(".season-glow")).toBeVisible();
    await dedo("touchStart",324,310);
    for(let x=306;x>=144;x-=18)await dedo("touchMove",x,310);
    const mitad=await donde(page);
    expect(mitad).toBeLessThan(-60);
    expect(mitad).toBeGreaterThan(-page.viewportSize().width+50);
    const tapas=()=>page.evaluate(()=>[".gx-head",".v4-plan-techo"].map(sel=>{
      const c=getComputedStyle(document.querySelector(sel),"::before");
      return c.visibility==="visible"&&c.content!=="none"&&c.backgroundColor!=="rgba(0, 0, 0, 0)";
    }));
    expect(await tapas()).toEqual([false,false]);
    await dedo("touchEnd");
    await llega(page,"plan");
    await page.locator(".track-nativo").evaluate(t=>{
      const espacio=document.createElement("div");
      espacio.style.height="1800px";
      t.children[2].append(espacio);
      t.scrollTop=100;
    });
    await expect.poll(tapas).toEqual([false,true]);
    await page.locator(".track-nativo").evaluate(t=>{t.scrollTop=0;});
    await expect.poll(tapas).toEqual([false,false]);
  });

  test("al cambiar dos veces de pestaña Gastos conserva el fondo de su cabecera bajada",async ({page})=>{
    const dedo=await abre(page,{settings:{season:"invierno",autoPrices:false}});
    const t=page.locator(".track-nativo"),g=t.locator('[data-pag="gastos"]');
    const y=await t.evaluate(t=>{
      const espacio=document.createElement("div");
      espacio.style.height="1950px";
      t.children[1].append(espacio);
      t.scrollTop=835;
      return t.scrollTop;
    });
    expect(y).toBeGreaterThan(800);
    await expect(g).toHaveAttribute("data-bajada","");
    await g.evaluate(p=>{
      window.huecos=0;
      const mira=new MutationObserver(()=>{
        if(!p.hasAttribute("data-bajada"))window.huecos++;
      });
      mira.observe(p,{attributes:true,attributeFilter:["data-bajada"]});
      window.finAltura=()=>{mira.disconnect();return window.huecos;};
    });
    for(const [id,izq] of [["plan",true],["gastos",false],["inicio",false],["gastos",true]]){
      await pasa(dedo,izq?330:44,izq?44:330,320);
      await llega(page,id);
      const estado=await g.evaluate(p=>[(p.hasAttribute("data-raiz")?p.parentElement:p).scrollTop,
        p.hasAttribute("data-bajada"),getComputedStyle(p.querySelector(".gx-head"),"::before").visibility]);
      expect(Math.abs(estado[0]-y)).toBeLessThan(1);
      expect(estado.slice(1)).toEqual([true,"visible"]);
    }
    expect(await page.evaluate(()=>window.finAltura())).toBe(0);
  });

  test("una diagonal vertical baja Gastos, la barra vuelve y los meses se mueven por separado", async ({ page }) => {
    const expenses = Array.from({length: 480}, (_, i) => ({ id:"m"+i, date:new Date(FIXTURE_NOW - i*86400000).toISOString(),
      merchant:"Tienda inventada "+i, category:"super", source:"manual", amount:4+i%7 }));
    const dedo = await abre(page, { expenses });
    const lista = page.locator('.page[data-pag="gastos"]');
    await pasa(dedo, 270, 183, 571, 242, 14);
    await expect.poll(() => lista.evaluate(p => (p.hasAttribute("data-raiz")?p.parentElement:p).scrollTop)).toBeGreaterThan(110);
    await expect(page.locator(".botnav")).toHaveClass(/botnav-hidden/);
    await llega(page, "gastos");
    const meses = lista.locator(".gx-meses");
    await expect(meses).toBeVisible();
    const [y, a, max] = await meses.evaluate(p => {
      const r = p.getBoundingClientRect();
      return [r.y + r.height/2, p.scrollLeft, p.scrollWidth-p.clientWidth];
    });
    expect(max).toBeGreaterThan(50);
    await pasa(dedo, a>max/2?55:335, a>max/2?335:55, y);
    await expect.poll(() => meses.evaluate(p => p.scrollLeft)).not.toBe(a);
    await llega(page, "gastos");
    // Cuando ya no queda tira en esa dirección tampoco se pasa a la página de al lado.
    await meses.evaluate(p => p.scrollTo({ left:0, behavior:"instant" }));
    await expect.poll(() => meses.evaluate(p => p.scrollLeft)).toBe(0);
    await pasa(dedo,55,335,y);
    await llega(page,"gastos");
    expect(await meses.evaluate(p=>p.scrollLeft)).toBe(0);
    await pasa(dedo, 173, 180, 246, 538, 14);
    await expect(page.locator(".botnav")).not.toHaveClass(/botnav-hidden/);
    await llega(page, "gastos");
  });

  test("varias pantallas más abajo se ve la vecina al arrastrar y al volver se conserva la posición", async ({ page }) => {
    const expenses = Array.from({length:400}, (_,i) => ({id:"g"+i,date:new Date(FIXTURE_NOW-i*36e5).toISOString(),
      merchant:"Comercio "+i, category:"super", source:"manual", amount:4+i%7}));
    const dedo=await abre(page,{expenses});
    // Preguntar por la caja que desplaza de verdad, también al contrastar la
    // compilación anterior donde cambia la raíz vertical de un tab al siguiente.
    const raiz=page.locator(".track.track-nativo, .track:not(.track-nativo) > .page-scroll-host");
    const posicion=() => raiz.evaluate(t => Math.round(t.scrollTop));
    await raiz.evaluate(t=>{ t.scrollTop=4000; });
    await expect.poll(posicion).toBe(4000);
    await dedo("touchStart",341,550);
    for (const x of [300,252,205,172,140]) await dedo("touchMove",x,550);
    await expect.poll(() => page.locator('.page[data-pag="plan"]').evaluate(p => {
      const r=p.getBoundingClientRect();
      return r.left>0 && r.left<innerWidth*.7 && Math.abs(r.top)<1 && p.childElementCount>0;
    })).toBe(true);
    await dedo("touchMove",53,550);
    await dedo("touchEnd");
    await llega(page,"plan");
    expect(await posicion()).toBe(0);
    await pasa(dedo,38,343);
    await llega(page,"gastos");
    expect(await posicion()).toBe(4000);
    const {width,height}=page.viewportSize();
    for (const vista of [{width:height,height:width},{width,height}]) {
      await page.setViewportSize(vista);
      await llega(page,"gastos");
      await expect.poll(() => raiz.evaluate(t => Math.round(t.getBoundingClientRect().width))).toBe(vista.width);
      expect(await posicion()).toBe(4000);
    }
    // También cerca de los 45 grados la intención vertical conserva la página.
    await raiz.evaluate(t=>{
      let minimo=t.scrollTop;
      const lee=()=>{ minimo=Math.min(minimo,t.scrollTop); };
      t.addEventListener("scroll",lee);
      window.minimoTrasGiro=()=>{ t.removeEventListener("scroll",lee); return minimo; };
    });
    await pasa(dedo,337,92,582,312,18);
    // El primer toque tras girar reactivaba una inercia antigua de 4000 a 0.
    expect(await page.evaluate(()=>window.minimoTrasGiro())).toBeGreaterThanOrEqual(3999);
    await expect.poll(posicion).toBeGreaterThan(4150);
    await llega(page,"gastos");
    await pasa(dedo,326,59,524,480);
    await llega(page,"plan");
    expect(await page.locator('.page[data-pag="gastos"]').evaluate(p=>p.scrollTop)).toBeGreaterThan(4150);
  });

  test("una cancelación no bloquea la siguiente pasada y el perfil sigue abriendo", async ({ page }) => {
    const dedo = await abre(page);
    await dedo("touchStart", 330);
    await dedo("touchMove", 275);
    await dedo("touchMove", 263);
    await dedo("touchCancel");
    await llega(page, "gastos");
    await pasa(dedo, 49, 339);
    await llega(page, "inicio");
    await pasa(dedo, 175, 181, 181, 508, 14);
    await expect(page.locator(".profile-pull.open")).toHaveCount(1);
    await expect(page.locator(".settings-push.open")).toHaveCount(0);
  });

  test("letra enorme, giro y reducir movimiento conservan el encaje", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const dedo = await abre(page, { settings:{ textSize:"huge" } });
    expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).zoom))).toBeCloseTo(1.26);
    await pasa(dedo, 336, 46);
    expect(await donde(page)).toBe(-page.viewportSize().width);
    await llega(page, "plan");
    const { width, height } = page.viewportSize();
    await page.setViewportSize({ width:height, height:width });
    await llega(page, "plan");
    await page.setViewportSize({ width, height });
    await llega(page, "plan");
  });

  test.describe("ancho fraccionario en el carril del navegador", () => {
    test.use({ viewport:{ width:391, height:792 }, deviceScaleFactor:3.69 });
    test("no se acumula un píxel de error por pestaña", async ({ page }) => {
      const dedo=await abre(page, { settings:{ textSize:"huge" } });
      const ancho=await page.locator(".track").evaluate(t=>parseFloat(getComputedStyle(t).width));
      expect(Math.abs(ancho-Math.round(ancho))).toBeGreaterThan(.1);
      for (const [id,izq] of [["plan",true],["cartera",true],["plan",false],["gastos",false],["inicio",false]]) {
        await pasa(dedo,izq?335:44,izq?44:335);
        await llega(page,id);
        const error=await page.locator(".track > .page-scroll-host").evaluate(p=>Math.abs(p.getBoundingClientRect().left)*devicePixelRatio);
        expect(error,id).toBeLessThan(1);
      }
    });
  });
});
