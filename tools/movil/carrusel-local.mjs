/* node tools/movil/carrusel-local.mjs --base=1c601ab8b --muestras=7 --series=3
   Chromium sin ventana, sin dispositivo ni cuentas. El mismo binario y las mismas
   entradas para los dos index.html. En vez de guardar las trazas, emite una línea
   JSON por gesto o serie. Ver qué mide y qué no en docs/TESTING.md. */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { setImmediate as cede, setTimeout as pausa } from "node:timers/promises";
import { chromium, devices } from "playwright";
import { conFreno } from "../../scripts/freno-red.mjs";
import { installFixtureClock, seedLoggedInDashboard, dismissNews, FIXTURE_NOW } from "../../e2e/fixtures.mjs";

const opciones = Object.fromEntries(process.argv.slice(2).map(s => s.slice(2).split("=")));
const { base, temporada = "none", muestras = 7, series = 3, perfiles = 0, rachas = 0, bloqueoRacha = 0, privada = 0, gcInicial = 1, dpr = 4, cpu = 1, gastos = 1200,
  intervalo = 550, y = 200, duracion = 340, distancia = 258, pausaFinal = 2, bloqueo = 50 } = opciones;
if (base && !/^[a-f0-9]{7,40}$/.test(base)) throw Error("--base requiere un SHA local");
if (!["none", "navidad", "invierno"].includes(temporada)) throw Error("Usa --temporada=none, navidad o invierno");
if (![0,50].includes(+bloqueo)) throw Error("Usa --bloqueo=50 o --bloqueo=0 para el control en reposo");
if (![0,50].includes(+bloqueoRacha)) throw Error("Usa --bloqueoRacha=50 o --bloqueoRacha=0");
if (![0,1].includes(+gcInicial)) throw Error("Usa --gcInicial=1 o --gcInicial=0");
if (!(distancia>0 && distancia<=320 && duracion>=25 && duracion<=3000 && pausaFinal>=0 && pausaFinal<=1000))
  throw Error("Gesto fuera del área de prueba o sin tiempo suficiente para enviar las muestras");
const raiz = path.resolve("public");
const versiones = [["local", fs.readFileSync(path.join(raiz, "index.html"))]];
// Comparar también las piezas diferidas de cada revisión. Si se comparte el fichero,
// la base también se beneficia del ahorro al consultar pendientes en segundo plano.
const desdeBase = nombre => execFileSync("git", ["show", base + ":public/" + nombre], { maxBuffer: 8e6 });
const htmlBase = base && desdeBase("index.html"), bizumBase = base && desdeBase("bizum-concepto.js");
const carruselBase = htmlBase && htmlBase.includes('"carrusel-android.js"') && desdeBase("carrusel-android.js");
if (base) versiones.unshift([base, htmlBase]);
const emite = o => console.log(JSON.stringify(o));
const red = x => Math.round(x * 100) / 100;
const mediana = a => {
  const b = [...a].sort((x,y) => x-y), n = b.length;
  return (b[(n-1)>>1] + b[n>>1]) / 2;
};

// La versión completa tiene inercia táctil. Sus servicios de arranque, ajenos
// a la app, también se quedan en localhost. El freno normal sigue vigilando.
const local = http.createServer((_, res) => { res.writeHead(404); res.end(); });
await new Promise(ok => local.listen(0, "127.0.0.1", ok));
local.unref();
const origen = "http://127.0.0.1:" + local.address().port;
const browser = await chromium.launch(await conFreno({
  headless: true, channel: "chromium",
  args: ["--mute-audio", "--disable-gpu", "--enable-blink-features=ImplicitRootScroller", "--disable-gcm", "--gaia-url=" + origen,
    "--gcm-checkin-url=" + origen + "/checkin", "--gcm-registration-url=" + origen + "/register",
    "--disable-features=NetworkTimeServiceQuerying,AimEnabled,AutofillServerCommunication,CaptivePortalDetection,OptimizationHints,PreconnectToSearch,NetworkPrediction"]
}));

async function abre(html) {
  const ctx = await browser.newContext({ ...devices["Pixel 5"], locale: "es-ES",
    viewport: { width: 360, height: 792 }, deviceScaleFactor: +dpr, serviceWorkers: "block" });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  page.on("pageerror", e => { throw e; });
  await ctx.route("**/*", r => {
    const url = new URL(r.request().url());
    if (url.origin !== origen) return r.abort();
    if (url.pathname === "/" || url.pathname === "/index.html")
      return r.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    if (html === htmlBase && carruselBase && url.pathname === "/carrusel-android.js")
      return r.fulfill({ contentType:"text/javascript; charset=utf-8", body:carruselBase });
    if (html === htmlBase && url.pathname === "/bizum-concepto.js")
      return r.fulfill({ contentType:"text/javascript; charset=utf-8", body:bizumBase });
    const f = path.resolve(raiz, "." + decodeURIComponent(url.pathname));
    if (f.startsWith(raiz + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
    return r.fulfill({ status: 404, body: "" });
  });
  await page.addInitScript(() => {
    window.Capacitor = { getPlatform: () => "android", isNativePlatform: () => true, Plugins: {} };
  });
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, { settings: { theme: "green", season: temporada, autoPrices: false },
    expenses: Array.from({length: +gastos}, (_, i) => ({ id: "fila-" + i, amount: 5 + i,
      date: new Date(FIXTURE_NOW - i * 36e5).toISOString(), category: "super", source: "manual", merchant: "Ejemplo " + i })) });
  await page.goto(origen + "/");
  // Sin los listeners de entrada de los selectores de Playwright en la medición.
  await page.evaluate(() => new Promise((ok, mal) => {
    let n = 0;
    function mira() {
      if (!document.getElementById("mc-load") && document.querySelector(".botnav")) return ok();
      if (++n > 250) return mal(Error("Sin barra"));
      setTimeout(mira, 80);
    }
    mira();
  }));
  await dismissNews(page);
  if (temporada !== "none") {
    const fondo = await page.evaluate(() => {
      const el = document.querySelector(".season-amb");
      return el && { estilo: el.dataset.season,
        copos: el.getAnimations({subtree:true}).filter(a => a.animationName==="seasonDrift" && a.playState==="running").length };
    });
    if (fondo?.estilo !== temporada || fondo.copos !== 10) throw Error("Sin las diez animaciones de fondo");
  }
  await cdp.send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" });
  const ir = async i => {
    await page.evaluate(i => document.querySelectorAll(".botnav-tab")[i].click(), i);
    await pausa(750);
    const r = await estado(page);
    if (r.tab !== i || r.host !== i || !r.centrada) throw Error("No se pudo preparar " + i + " " + JSON.stringify(r));
  };
  return { ctx, page, cdp, ir };
}

function estado(page) {
  return page.evaluate(() => {
    const t = document.querySelector(".track"), ps = [...t.children];
    const tab = [...document.querySelectorAll(".botnav-tab")].findIndex(x => x.classList.contains("active"));
    return { tab, host: ps.findIndex(p => p.classList.contains("page-scroll-host")),
      centrada: !!ps[tab]?.childElementCount && Math.abs(ps[tab].getBoundingClientRect().left) < .5,
      nativa: t.classList.contains("track-nativo") };
  });
}

// dispatchTouchEvent espera al estado visual del renderer en cada envío. Con el
// hilo principal ocupado frenaría hasta el dedo. Emular tacto en el navegador
// permite verificar en la traza cuándo le llega cada muestra a GestureProvider.
async function gesto(cdp, inicio, fin, ms, puntos, pausaAlSoltar=2) {
  const t = performance.now(), n = Math.round(ms * .12);
  const enviados = [];
  // Ceder E/S una vez por muestra. Miles de promesas por segundo introducían
  // pausas en el emisor. En Windows, pedir 6 ms al temporizador tardó 15,5.
  // La espera activa se limita al intervalo entre dos muestras del dedo.
  const hasta = async limite => {
    await cede();
    while (performance.now()-t < limite) {}
  };
  const envia = (type, x) => {
    enviados.push(performance.now()*1000);
    cdp.send("Input.dispatchMouseEvent", { type, x: Math.round(x), y: +y,
      button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 }).catch(e => {
      // CDP no confirma todos los mouse emulados. Se comprueba su recepción en la
      // traza táctil antes de cerrar cada contexto y descartar esos acuses pendientes.
      if (!/Target page, context or browser has been closed/.test(e.message)) throw e;
    });
  };
  envia("mousePressed", inicio);
  if (puntos) {
    for (const [t,x] of puntos) { await hasta(t); envia("mouseMoved",x); }
  } else {
    for (let i=1; i<=n; ++i) {
      await hasta(i*ms/n);
      envia("mouseMoved", inicio + (fin-inicio)*i/n);
    }
  }
  await hasta(ms+(puntos?.length ? .2 : pausaAlSoltar));
  envia("mouseReleased", fin);
  return { enviados: enviados.length, huecoEnvio: red(Math.max(...huecos(enviados))),
    huecoEntreMovimientos: red(Math.max(...huecos(enviados.slice(0,-1)))) };
}

async function traza(cdp, memoria = false) {
  const datos = [];
  const recibe = lote => {
    for (const e of lote.value) {
      if (memoria && e.args?.dumps?.process_totals) datos.push(e);
      if (/^(inicio|x=|pausa$|PipelineReporter$|GestureProvider::OnTouchEvent$|InputLatency::GestureScrollBegin$|ScrollTree::SetScrollOffset$|Display::DrawAndSwap$|ScrollJankV4$)/.test(e.name)) datos.push(e);
    }
  };
  cdp.on("Tracing.dataCollected", recibe);
  const categories = memoria ? "-*,blink.user_timing,disabled-by-default-memory-infra" : "-*,cc,benchmark,blink.user_timing,input,latencyInfo,viz";
  await cdp.send("Tracing.start", { categories, transferMode: "ReportEvents" });
  return async () => {
    const listo = new Promise(ok => cdp.once("Tracing.tracingComplete", ok));
    await cdp.send("Tracing.end");
    await listo;
    cdp.off("Tracing.dataCollected", recibe);
    return datos.sort((a,b) => a.ts-b.ts);
  };
}

const huecos = tiempos => tiempos.slice(1).map((t,i) => (t - tiempos[i])/1000);
function periodo(eventos) {
  const tiempos = eventos.filter(e => e.name==="PipelineReporter" && e.ph==="b" && /PRESENTED/.test(e.args.frame_reporter?.state)).map(e => e.ts);
  return mediana(huecos(tiempos).filter(v => v>1));
}

function analiza(datos, nativa, perfil) {
  const marca = datos.find(e => e.name==="inicio"), fps = periodo(datos);
  const toques = datos.filter(e => e.name==="GestureProvider::OnTouchEvent" && e.ts>marca.ts);
  const primerMove = toques.find(e => e.args.action==="Action::MOVE")?.ts;
  const umbral = datos.find(e => e.name==="InputLatency::GestureScrollBegin" && e.ts>marca.ts)?.ts;
  const suelta = toques.at(-1)?.ts;
  if (!primerMove || !umbral || !suelta || !fps || toques[0].args.action!=="Action::DOWN" || toques.at(-1).args.action!=="Action::UP")
    throw Error("Faltan muestras de entrada o de presentación");
  // Partimos de Gastos o Plan. Hay registros auxiliares con X igual a 0.
  // Incluir los avances entre Gastos e Inicio. Si la página cruza su destino,
  // omitirlos hace que una ida y vuelta parezca una sola pausa larga.
  const x = nativa
    ? datos.filter(e => e.name==="ScrollTree::SetScrollOffset" && e.pid===marca.pid && e.tid!==marca.tid && e.args.x>0 && e.args.x<=1080).map(e => [e.ts, e.args.x])
    : datos.filter(e => e.name.startsWith("x=")).map(e => [e.ts, Number(e.name.slice(2))]);
  // Contar una sola vez las actualizaciones coalescidas antes de la misma entrega.
  // Una entrega de otro elemento (barra, fondo) sin cambio de X no salva el frame.
  const muestras = [];
  const inicioX = (perfil ? 720 : 360) * dpr;
  let pos = inicioX, i = 0;
  for (const e of datos) {
    if (e.name!=="Display::DrawAndSwap" || e.ts<umbral) continue;
    while (i<x.length && x[i][0]<=e.ts) pos = Math.round(x[i++][1]*dpr);
    if (pos !== (muestras.at(-1)?.[1] ?? inicioX)) muestras.push([e.ts, pos]);
  }
  if (muestras.length < 4) {
    if (!perfil?.vuelve) throw Error("No se ve desplazamiento");
    // El gesto de ida y vuelta mide solo 46 px. Con bloqueo la base puede
    // quedarse en el mismo sitio sin llegar a pintar el arrastre. Conservar
    // el intento y la cinta. Ausencia de traza nunca equivale a cero fallos.
    return { sinTrayectoria: "Menos de cuatro posiciones distintas", periodo:red(fps),
      entradas:toques.length, cambios:muestras.length, bloqueos:datos.filter(e=>e.name==="pausa").length,
      umbralMs:red((umbral-primerMove)/1000), inicioMs:muestras.length?red((muestras[0][0]-umbral)/1000):null,
      repetidos:null, retrocesos:null, cinta:muestras.map(([t,x])=>[red((t-suelta)/1000),x]) };
  }
  const dt = huecos(muestras.map(x => x[0]));
  // Si faltan entradas no descontar repeticiones. Mostrar además dónde faltaron
  // cambios de posición, con las entradas que recibió el navegador en ese hueco.
  const pausas = [];
  dt.forEach((v,i) => {
    if (v<fps*1.5) return;
    const t = muestras[i][0];
    pausas.push({ desdeMs:red((t-umbral)/1000), ms:red(v), conDedo:t<suelta,
      entradas:toques.filter(e=>e.ts>t && e.ts<=muestras[i+1][0]).length });
  });
  const antes = muestras.filter(x => x[0]<=suelta).slice(-4), despues = muestras.filter(x => x[0]>suelta).slice(0,4);
  const vel = a => a.length < 2 ? null : red(1000*(a.at(-1)[1]-a[0][1])/dpr/(a.at(-1)[0]-a[0][0]));
  const inicial = (muestras[0][0]-umbral)/1000;
  const jank = datos.filter(e => e.name==="ScrollJankV4" && e.args.scroll_jank_v4);
  const informes = datos.filter(e => e.name==="PipelineReporter" && e.ph==="b" && e.pid===marca.pid &&
    e.ts>=umbral && e.ts<=muestras.at(-1)[0] && /PRESENTED/.test(e.args.frame_reporter?.state));
  const baches = informes.filter(e => {
    const f = e.args.frame_reporter;
    return f.checkerboarded_needs_raster || f.checkerboarded_needs_record;
  }).length;
  const puente = [antes.at(-1),despues[0]].filter(Boolean);
  const sentido = perfil ? -perfil.dir : 1;
  return { periodo: red(fps), bloqueos: datos.filter(e => e.name==="pausa").length,
    entradas: toques.length, huecoDedo: red(Math.max(...huecos(toques.map(e=>e.ts)))),
    // Separar el reconocimiento del gesto del tiempo hasta ver moverse la página.
    umbralMs: red((umbral-primerMove)/1000), desdeMovimientoMs: red((muestras[0][0]-primerMove)/1000),
    inicioMs: red(inicial), inicioFrames: red(inicial/fps), cambios: muestras.length,
    repetidos: dt.reduce((num, v) => num+Math.max(0,Math.round(v/fps)-1),0),
    peorMs: red(Math.max(...dt)), tironesNativos: jank.length ? jank.filter(e => e.args.scroll_jank_v4.is_janky).length : null,
    informes: informes.length, incompletos: informes.length ? baches : null,
    antes: vel(antes), alSoltar: vel(puente), despues: vel(despues),
    huecoSoltarMs: puente.length===2 ? red((puente[1][0]-puente[0][0])/1000) : null,
    retrocesos: muestras.slice(1).filter((x,i) => (x[1]-muestras[i][1])*sentido<0).length,
    // Tiempo respecto al fin del contacto y posición en puntos físicos.
    cinta: perfil ? muestras.map(([t,x]) => [red((t-suelta)/1000),x]) : undefined,
    finalX: muestras.at(-1)[1]/dpr, finMs: red((muestras.at(-1)[0]-suelta)/1000), pausas };
}

async function individual({page, cdp, ir}, perfil) {
  await ir(perfil ? 2 : 1);
  await pausa(250);
  const x = perfil ? perfil.dir<0 ? 330 : 40 : 320;
  const zona = await page.evaluate(({x,y}) => {
    const el = document.elementFromPoint(x,y);
    return el?.closest(".gx-list") ? "lista" : el?.tagName;
  }, {x,y:+y});
  if (+cpu!==1) await cdp.send("Emulation.setCPUThrottlingRate", {rate:+cpu});
  const fin = await traza(cdp);
  await page.evaluate(bloqueo => {
    const t = document.querySelector(".track");
    // En la base la única fuente de posiciones es lo que JS escribe en style.
    // No leer geometría ni pedir rAF durante la medición.
    const mo = new MutationObserver(() => {
      const x = t.style.transform && t.style.transform!=="none"
        ? -new DOMMatrixReadOnly(t.style.transform).m41 : -parseFloat(t.style.left);
      if (Number.isFinite(x)) performance.mark("x="+x);
    });
    if (!t.classList.contains("track-nativo")) mo.observe(t, { attributes:true, attributeFilter:["style"] });
    performance.mark("inicio");
    let id;
    const ocupa = () => {
      performance.mark("pausa");
      const inicio = performance.now();
      while (performance.now()-inicio<50) {}
    };
    // Misma fase en los dos lados. El cruce del umbral cae dentro de la tarea.
    if (bloqueo) document.addEventListener("touchstart", () => { id = setInterval(ocupa,100); ocupa(); },
      { once:true, capture:true, passive:true });
    window.finGesto = () => { clearInterval(id); mo.disconnect(); };
  }, +bloqueo);
  await pausa(80);
  const emision = perfil ? await daPerfil(cdp,x,perfil) : await gesto(cdp,x,x-distancia,+duracion,null,+pausaFinal);
  await pausa(perfil ? 930 : 840);
  await page.evaluate(() => window.finGesto());
  const datos = await fin(), r = await estado(page);
  const tr = analiza(datos, r.nativa, perfil);
  if (tr.sinTrayectoria) tr.finalX = (await posicion(page)).x;
  return { ...r, zona, ...emision, ...tr };
}

// Recorridos de carrusel-sin-temblor y gestos-sin-temblor. El reloj falso y los
// TouchEvent de esos controles no arrancan el scroll del navegador. Se envían
// estas posiciones al ritmo del dedo (120/s) y se mide el reloj de dibujo real.
const n = (v,k) => Array(k).fill(v);
const formas = {
  rapido: { pasos:[4,9,11,11,11,11,9.5,7], resto:3 },
  lento: { pasos:n(2,55), resto:.8 },
  frena: { pasos:[4,...n(11,9),7,4,2,1], resto:.3 },
  vuelve: { pasos:n(2.5,18), resto:1, vuelve:true },
  despacio: { pasos:n(2.2,70), resto:1 },
  normal: { pasos:[3,6,...n(8,16),7], resto:3 },
  rapidoG: { pasos:[5,12,16,16,16,15,12], resto:5 }
};
async function daPerfil(cdp, x, {pasos, resto, dir}) {
  const inicio = x, f = 1000/120;
  const puntos = pasos.map((v,k) => [(k+.5)*f, x+=dir*v]);
  const t = pasos.length*f+2;
  puntos.push([t,x+dir*resto]);
  return gesto(cdp,inicio,x+dir*resto,t,puntos);
}

async function preparaSerie({ir, cdp}) {
  await ir(2); await ir(1); await ir(0); await pausa(800);
  // El mínimo tras recoger cambia cuánto tarda la siguiente recogida espontánea.
  // Repetir también sin intervenir antes del primer gesto.
  if (+gcInicial) await cdp.send("HeapProfiler.collectGarbage");
}

async function retenido(cdp) {
  await cdp.send("HeapProfiler.collectGarbage");
  const h = await cdp.send("Runtime.getHeapUsage"), d = await cdp.send("Memory.getDOMCounters");
  return { jsKiB: Math.round(h.usedSize/1024), blinkKiB: Math.round(h.embedderHeapUsedSize/1024),
    nodos:d.nodes, listeners:d.jsEventListeners };
}

async function paso(cdp, i) {
  const sentido = i%6 < 3, inicio = performance.now();
  await gesto(cdp, sentido?310:50, sentido?44:316, 182);
  await pausa(Math.max(0,+intervalo-(performance.now()-inicio)));
  return inicio;
}

// Para comparar memoria viva sin parar la racha en el tercer gesto, repetir
// solo el prefijo en un contexto independiente y recoger al final de cada una.
async function prefijo(html) {
  const p = await abre(html);
  try {
    await preparaSerie(p);
    for (let i=0; i<3; ++i) await paso(p.cdp,i);
    await pausa(temporada === "none" ? 900 : 2000);
    return await retenido(p.cdp);
  } finally { await p.ctx.close(); }
}

function posicion(page) {
  return page.evaluate(() => {
    const t = document.querySelector(".track");
    // En la base las páginas en reposo se superponen y solo una es visible.
    const rect = [...t.children].map(p => getComputedStyle(p).visibility==="hidden" ? Infinity : p.getBoundingClientRect().left);
    const tab = [...document.querySelectorAll(".botnav-tab")].findIndex(x => x.classList.contains("active"));
    const dist = rect.map(Math.abs), visible = dist.indexOf(Math.min(...dist));
    return { tab, visible, x:Math.round(visible*360-rect[visible]), ajustes:document.documentElement.classList.contains("settings-open") };
  });
}

// Reproduce el recorrido y la semilla de los 40 gestos de gestos-sin-temblor.
// En esta variante el tiempo y los eventos son del navegador. La pestaña indicada
// puede ir por delante de la que más se ve al agarrar en pleno movimiento.
async function racha({page, cdp, ir}) {
  await preparaSerie({ir, cdp});
  // El compositor puede llevar ventaja. Con el bloqueo, el hilo de la página
  // a veces recibe el final del dedo antes que la primera posición del scroll.
  if (+bloqueoRacha) {
    await page.evaluate(() => {
      let n = 0;
      const id = setInterval(() => {
        n++;
        const t = performance.now();
        while (performance.now()-t<50) {}
      },100);
      window.finRacha = () => { clearInterval(id); return n; };
    });
    await pausa(70);
  }
  let sem = 7, dir = -1, tab = 0;
  const az = () => (sem = sem*16807%2147483647)/2147483647;
  const f = 1000/120, pasos = [];
  for (let i=0; i<40; i++) {
    if (tab===3) dir = 1;
    if (tab===0) dir = -1;
    const n = 7+Math.floor(az()*6), v = 8+az()*14, frena = az();
    const resto = dir*v*.3*az(), alza = 1+az()*7, m = 1+Math.floor(az()*3);
    const sigue = i===39 ? 120 : 9+Math.floor(az()*12);
    const x0 = dir<0 ? 330 : 40, puntos = [];
    let x = x0;
    for (let k=0; k<n; k++) {
      const dx = dir*v*(k===0?.4:k===1?.8:k>=n-2?1-frena*.5:1);
      for (let j=1; j<=m; j++) puntos.push([(k+j/(m+.5))*f, x+dx*j/m]);
      x += dx;
    }
    puntos.push([n*f+alza,x+resto]);
    const r = await gesto(cdp,x0,x+resto,n*f+alza,puntos);
    tab -= dir;
    await pausa(Math.round(sigue*f-4));
    pasos.push({ ...await posicion(page), destino:tab, hueco:r.huecoEnvio });
  }
  const bloqueos = +bloqueoRacha ? await page.evaluate(() => window.finRacha()) : 0;
  return { ...await estado(page), bloqueos, gestos:pasos.length, aciertos:pasos.filter(p => p.tab===p.destino).length,
    ajustes:pasos.filter(p => p.ajustes).length, maxHuecoEnvio:Math.max(...pasos.map(p => p.hueco)),
    esperadas:pasos.map(p => p.destino).join(""), marcadas:pasos.map(p => p.tab).join(""),
    pasos:pasos.map(p => p.visible).join(""), posiciones:pasos.map(p => p.x) };
}

// Medir la memoria privada en otra serie. Pedir el volcado tarda en torno a
// un frame y alteraría precisamente los tiempos que se quieren comprobar.
async function memoria({page, cdp, ir}) {
  await preparaSerie({ir, cdp});
  const fin = await traza(cdp,true), pasos = [], demoraMs = [];
  await page.evaluate(() => performance.mark("inicio"));
  for (let i=0; i<30; ++i) {
    await paso(cdp,i);
    pasos.push(await posicion(page));
    if (i===2 || i===29) {
      const t = performance.now();
      const r = await cdp.send("Tracing.requestMemoryDump", { levelOfDetail:"light", deterministic:false });
      if (!r.success) throw Error("Falta la muestra de memoria del gesto " + (i+1));
      demoraMs.push(red(performance.now()-t));
    }
  }
  await pausa(900);
  const datos = await fin(), pid = datos.find(e => e.name==="inicio").pid;
  const privadaKiB = datos.filter(e => e.pid===pid && e.args?.dumps?.process_totals)
    .map(e => Math.round(parseInt(e.args.dumps.process_totals.private_footprint_bytes,16)/1024));
  if (privadaKiB.length!==2 || !privadaKiB.every(v => v>0)) throw Error("Sin dos medidas del proceso de la página");
  return { ...await estado(page), pasos:pasos.map(p=>p.visible).join(""), demoraMs, privadaKiB,
    cambio:red(100*(privadaKiB[1]/privadaKiB[0]-1)) };
}

async function serie({page, cdp, ir}, tres) {
  await preparaSerie({ir, cdp});
  const cambios = [];
  cdp.on("LayerTree.layerTreeDidChange", e => {
    if (e.layers) cambios.push({ t:performance.now(), n:e.layers.length });
  });
  await cdp.send("LayerTree.enable");
  const fin = await traza(cdp), lecturas = [], pasos = [], inicio = [];
  await page.evaluate(() => performance.mark("inicio"));
  for (let i=0; i<30; ++i) {
    inicio.push(await paso(cdp,i));
    pasos.push(await posicion(page));
    if (i===2 || i===29) {
      const heap = await cdp.send("Runtime.getHeapUsage");
      lecturas.push({ gesto:i+1, capas:cambios.at(-1)?.n ?? -1, heapKiB:Math.round(heap.usedSize/1024),
        reservadoKiB:Math.round(heap.totalSize/1024), blinkKiB:Math.round(heap.embedderHeapUsedSize/1024) });
    }
  }
  // Con la temática dejamos también un segundo completo de fondo animado en reposo.
  await pausa(temporada === "none" ? 900 : 2000);
  const datos = await fin(), f = periodo(datos);
  const dedos = datos.filter(e=>e.name==="GestureProvider::OnTouchEvent" && e.args.action==="Action::DOWN").map(e=>e.ts);
  if (dedos.length!==30) throw Error("Gestos recibidos " + dedos.length);
  let fondo;
  if (temporada !== "none") {
    // Entregas del compositor a la pantalla virtual, sin un rAF que las fuerce.
    // No permiten distinguir cuántos píxeles cambian ni si los presenta un panel.
    const entregas = datos.filter(e => e.name==="Display::DrawAndSwap").map(e=>e.ts);
    const cuenta = t => entregas.filter(x=>x>=t && x<t+1e6).length;
    const n = Math.floor((dedos.at(-1)-dedos[0]+intervalo*1000)/1e6);
    fondo = { porSegundo: Array.from({length:n}, (_,i)=>cuenta(dedos[0]+i*1e6)),
      reposo: cuenta(dedos.at(-1)+intervalo*1000+8e5) };
  }
  for (const m of lecturas) {
    const t = dedos[m.gesto-1], pres = datos.filter(e => e.name==="Display::DrawAndSwap" && e.ts>=t && e.ts<t+330000).map(e => e.ts);
    const dt = huecos(pres);
    if (!dt.length || m.capas<0) throw Error("No se pudo medir " + m.gesto);
    // Al tomar la muestra final, uno de los dos puede estar ya en reposo.
    // Informar también del árbol durante los mismos 330 ms de movimiento.
    const activas = pres.map(p => cambios.findLast(c => c.t <= inicio[m.gesto-1]+(p-t)/1000)?.n);
    if (activas.some(n => !n)) throw Error("Sin muestra de capas en " + m.gesto);
    m.capasEnCurso = mediana(activas);
    m.maxCapas = Math.max(...activas);
    m.ms = red(dt.reduce((a,b)=>a+b)/dt.length);
    m.peorMs = red(Math.max(...dt));
    m.entregas = pres.length;
  }
  const [a,b] = lecturas;
  const treinta = await retenido(cdp);
  const cambio = Object.fromEntries(["ms","capas","capasEnCurso","maxCapas","heapKiB","reservadoKiB","blinkKiB"].map(k=>[k,red(100*(b[k]/a[k]-1))]));
  cambio.instantanea = red(100*((b.heapKiB+b.blinkKiB)/(a.heapKiB+a.blinkKiB)-1));
  cambio.vivo = red(100*((treinta.jsKiB+treinta.blinkKiB)/(tres.jsKiB+tres.blinkKiB)-1));
  return { ...await estado(page), periodo:red(f), gestos:dedos.length, fondo, pasos:pasos.map(p=>p.visible).join(""),
    marcadas:pasos.map(p=>p.tab).join(""), posiciones:pasos.map(p=>p.x), lecturas, tres, treinta, cambio };
}

try {
  emite({ chromium:browser.version(), dpr:+dpr, cpuIndividual:+cpu, gastos:+gastos, intervalo:+intervalo, y:+y, temporada,
    duracion:+duracion, distancia:+distancia, pausaFinal:+pausaFinal, bloqueo:+bloqueo, bloqueoRacha:+bloqueoRacha, gcInicial:+gcInicial });
  for (const [tipo,n,prueba] of [["carga",+muestras,individual],["serie",+series,serie],
    ["racha",+rachas,racha],["privada",+privada,memoria]]) {
    for (let i=0; i<n; i++) {
      for (const [version, html] of i%2?[...versiones].reverse():versiones) {
        const tres = tipo==="serie" ? await prefijo(html) : null;
        const p = await abre(html);
        try { emite({tipo, version, vuelta:i+1, ...await prueba(p,tres)}); }
        finally { await p.ctx.close(); }
      }
    }
  }
  for (let i=0; i<+perfiles; i++) {
    for (const [version, html] of i%2?[...versiones].reverse():versiones) {
      const p = await abre(html);
      try {
        for (const [perfil, forma] of Object.entries(formas)) {
          for (const dir of [-1,1]) {
            const obj = forma.vuelve ? 2 : 2-dir;
            const r = await individual(p, {...forma,dir});
            emite({ tipo:"perfil", version, vuelta:i+1, perfil, dir, obj, ...r });
          }
        }
      } finally { await p.ctx.close(); }
    }
  }
} finally {
  await browser.close();
  local.close();
}
