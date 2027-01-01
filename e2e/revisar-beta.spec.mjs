import fs from "node:fs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { betaRevision, betaNotes, betaDelivery } from "../scripts/beta-revisions.mjs";
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import { sellarCsp } from "../scripts/csp-sellar.mjs";
// En modo parallel (CI de beta <15 min, 3/12/2026): cada test monta su propio estado y en modo
// normal el fichero entero iba a un solo worker y era el suelo de su trozo (ver E2E_PARALELOS).
test.describe.configure({mode:"parallel"});
// El arnés corre también contra el bundle SELLADO de la release (`APP_VERSION:"4.26.309.1"`,
// minificado, sin espacio): con el literal 'APP_VERSION: "dev"' el replace no casaba y 15 de 93
// fallaban solo ahí (21/12). Y con versión sellada, sembrar «dev» como vista abría Novedades
// encima del panel; se siembra como vista la base del propio bundle.
const SELLO_RE=/APP_VERSION:\s*"[^"]*"/;
// El sellado también fija la CSP a las huellas de cada <script>: si la prueba reescribe el
// bundle, se vuelve a sellar con la misma regla del CI o el navegador no ejecuta nada.
const resellar=(orig,html)=>/'sha256-/.test(orig)?sellarCsp(html).html:html;
const BUNDLE_VISTA=(()=>{const m=fs.readFileSync(new URL("../public/index.html",import.meta.url),"utf8").match(SELLO_RE);const v=m?m[0].split('"')[1]:"dev";return v==="dev"?"dev":v.split(".").slice(0,3).join(".");})();

test("cola beta: una entrega mal formada permite reintentar sin bloquear la consulta",async({page})=>{
  await abrirRevisionBeta(page);
  await page.evaluate(()=>{
    window._mcProdVersion=window.__e2eRealProdVersion;
    window.__goodProof=betaPruebasEntrega;
    betaPruebasEntrega=function(){throw new Error("recibo sintético inválido");};
  });
  const failed=await page.evaluate(async()=>{await window._mcProdVersion({refresh:true});return _mcProdVerPending;});
  expect(failed).toBe(false);
  await page.evaluate(()=>{betaPruebasEntrega=window.__goodProof;});
  // Sin unroute: la ruta nueva tapa a la de abortar (ver el caso de transporte real).
  await page.route("https://juanjoavila.github.io/Aely/**",route=>{
    const asset=new URL(route.request().url()).pathname.split("/").pop();
    return route.fulfill({json:asset==="version.json"?{version:"9.9.2"}:asset==="apk.json"?{versionCode:48}:{sourceSha:"a".repeat(40),web:{},pruebas:{}}});
  });
  expect(await page.evaluate(()=>window._mcProdVersion({refresh:true}))).toBe("9.9.2");
  expect(await page.evaluate(()=>_mcProdVerPending)).toBe(false);
});

test("cola beta: Ajustes estable consulta una vez y beta refresca al volver",async({page})=>{
  // El canal se fija antes del montaje de App: cambiarlo después deja sus listeners beta vivos.
  await page.route("https://juanjoavila.github.io/Aely/**",route=>route.abort());
  await seedLoggedInDashboard(page);
  await page.addInitScript(()=>localStorage.setItem("_mcChannel","stable"));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible();
  await dismissNews(page);
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await page.evaluate(async()=>{if(_mcProdVerCache)await _mcProdVerCache;});
  await page.evaluate(()=>{
    window.__prodCalls=[];window.__testChannel="stable";
    mcChannel=function(){return window.__testChannel;};
    window._mcProdVersion=function(opts){window.__prodCalls.push(opts);return Promise.resolve("9.9.2");};
    window.__mountProdHook=function(){const host=document.createElement("div");document.body.appendChild(host);window.__prodRoot=ReactDOM.createRoot(host);window.__prodRoot.render(React.createElement(function(){const v=useProdVersion();return React.createElement("span",{"data-prod-hook":"yes"},v);}));};
    window.__mountProdHook();
  });
  await expect(page.locator('[data-prod-hook="yes"]')).toHaveText("9.9.2");
  // App y el montaje aislado comparten transporte: importa que volver no refresque ninguno.
  const stableCalls=await page.evaluate(()=>window.__prodCalls.length);
  expect(await page.evaluate(()=>window.__prodCalls.every(c=>c.refresh===false))).toBe(true);
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  expect(await page.evaluate(()=>window.__prodCalls.length)).toBe(stableCalls);
  await page.evaluate(()=>{window.__prodRoot.unmount();window.__testChannel="beta";window.__mountProdHook();});
  await expect(page.locator('[data-prod-hook="yes"]')).toHaveText("9.9.2");
  await expect.poll(()=>page.evaluate(()=>window.__prodCalls.length)).toBe(stableCalls+1);
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await expect.poll(()=>page.evaluate(()=>window.__prodCalls.length)).toBe(stableCalls+2);
  expect(await page.evaluate(()=>window.__prodCalls.slice(-2))).toEqual([{refresh:true},{refresh:true}]);
});

test("cola beta: transporte real refresca producción, rescata recibo anterior y conserva entrega offline",async({page})=>{
  await abrirRevisionBeta(page);
  const data=await page.evaluate(()=>{
    window._mcProdVersion=window.__e2eRealProdVersion;window._mcProdDeliveryChecked=false;
    const g={id:"entregada",t:{es:"Estrenada"},items:{es:["1. Función estrenada"]},codigo:"beta",web:"beta-web"};
    CONFIG.APP_VERSION="9.9.3.1";RELEASE_NOTES=[{v:"9.9.3",t:{es:"Beta"},tandas:[{id:"nueva",t:{es:"Nueva"},items:{es:["1. Novedad"]},codigo:"nueva",web:"nueva-web"}]},{v:"9.9.1",t:{es:"Anterior"},tandas:[g]}];
    return {notes:[{v:"9.9.2",t:{es:"Producción"},tandas:[g]}],receipt:{sourceSha:"a".repeat(40),web:{entregada:"prod-web"}}};
  });
  let offline=true,version="9.9.2",delivered=false,noteReads=0;
  // Sin unroute: la ruta nueva tapa a la de abortar (Playwright mira la última primero). Con
  // unroute+route quedaba un hueco sin ruta y una consulta en ese hueco traía la producción REAL:
  // entrega comprobada y las dos tandas sintéticas a la vista (rojo intermitente 268, 282 y 290).
  await page.route("https://juanjoavila.github.io/Aely/**",async route=>{
    if(offline)return route.fulfill({status:503,body:"offline"});
    const asset=new URL(route.request().url()).pathname.split("/").pop();
    let body={};
    if(asset==="version.json")body={version};
    if(asset==="apk.json")body={versionCode:48};
    if(asset==="beta-delivery.json")body=delivered?{sourceSha:"b".repeat(40),web:{...data.receipt.web,nueva:"nueva-web"},pruebas:{entregada:{v:"9.9.1",contenido:JSON.stringify(["entregada","Estrenada",["1. Función estrenada"],1])},nueva:{v:"9.9.3",contenido:JSON.stringify(["nueva","Nueva",["1. Novedad"],1])}}}:data.receipt;
    if(asset==="release-notes.json"){body=data.notes;noteReads++;}
    return route.fulfill({json:body});
  });
  await page.evaluate(()=>{const host=document.createElement("div");host.id="e2e-transport";document.body.appendChild(host);ReactDOM.createRoot(host).render(React.createElement(BetaReviewPanel,{onClose:function(){},showToast:function(){}}));});
  const panel=page.locator("#e2e-transport .beta-review");
  await page.waitForFunction(()=>!_mcProdVerPending);
  await expect(panel.locator(".beta-tanda")).toHaveCount(0);
  await expect(panel).toContainText("Comprobaciones sin confirmar");
  await expect(panel).not.toContainText("No queda nada por probar");
  offline=false;await panel.getByRole("button",{name:"Reintentar",exact:true}).click();
  await expect(panel.locator(".beta-tanda")).toHaveCount(1);await expect(panel).toContainText("Novedad");await expect(panel).not.toContainText("Estrenada");
  expect(noteReads).toBeGreaterThan(0);
  const firstReads=noteReads;
  await page.evaluate(()=>{window.__receiptWrites=0;const original=localStorage.setItem.bind(localStorage);localStorage.setItem=function(k,v){if(k==="_betaProdDelivery")window.__receiptWrites++;return original(k,v);};});
  expect(await page.evaluate(()=>window._mcProdVersion({refresh:true}))).toBe("9.9.2");
  expect(await page.evaluate(()=>window.__receiptWrites)).toBe(0,"el recibo idéntico no se reescribe");
  expect(noteReads).toBe(firstReads,"un recibo del mismo SHA reutiliza su guion sin descargar de nuevo todo el histórico");
  offline=true;await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await expect(panel.locator(".beta-tanda")).toHaveCount(1);await expect(panel).not.toContainText("Estrenada");
  delivered=true;version="9.9.3";offline=false;await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await expect(panel.locator(".beta-tanda")).toHaveCount(0);
  offline=true;await page.reload();await page.waitForFunction(()=>typeof window._mcProdVersion==="function");
  expect(await page.evaluate(()=>window._mcProdVersion({refresh:true}))).toBe("9.9.3");
  expect(await page.evaluate(()=>window._mcProdEntregas.web.nueva)).toBe("nueva-web");
});

test("cola beta: Ajustes mantiene la entrada y oculta el contador histórico sin entrega comprobada",async({page})=>{
  await abrirRevisionBeta(page);
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await page.evaluate(()=>{
    window._mcProdDeliveryChecked=false;
    localStorage.setItem("_mcAdminProfile",JSON.stringify({uid:"admin-sintetico",isAdmin:true}));
    cloud.enabled=()=>false;
    const host=document.createElement("div");host.id="e2e-settings-queue";host.style.cssText="position:fixed;inset:0;overflow:auto;z-index:99999;background:var(--surface)";document.body.appendChild(host);
    const noop=function(){};
    ReactDOM.createRoot(host).render(React.createElement(SettingsPanel,{state:mcLoadRaw(mcStateKey()),set:noop,onClose:noop,showToast:noop,uid:"admin-sintetico",onBankSync:noop,totals:{},fetchPrices:noop,refreshFx:noop,goBanks:noop,goBanksFocus:noop,goGastos:noop}));
  });
  const row=page.locator("#e2e-settings-queue .set-row").filter({hasText:"Revisar esta beta"});
  await expect(row).toBeVisible();await expect(row.locator(".sr-val")).toHaveText("—");
  await row.click();
  const panel=page.locator(".beta-review");
  await expect(panel).toContainText("Comprobaciones sin confirmar");
  await expect(panel.locator(".beta-tanda")).toHaveCount(0);
  await expect(panel.getByRole("button",{name:"Reintentar",exact:true})).toBeVisible();
});

for(const lang of ["es","en","ca"])test(`cola beta: solo novedades y entregas pendientes, conserva el historial (${lang})`,async({page})=>{
  await abrirRevisionBeta(page,lang);
  await page.evaluate(()=>{
    const group=(id,t,extra)=>Object.assign({id:id,t:{es:t},items:{es:["1. Probar "+t]},codigo:id,web:id+"-beta"},extra||{});
    const old=group("vieja","Función ya en producción"), fresh=group("nueva","Novedad para probar"), native=group("nativa","APK aún en beta",{apk:51,native:"nativa-beta"});
    RELEASE_NOTES=[{v:"9.9.3",t:{es:"Actual"},tandas:[fresh]},{v:"9.9.1",t:{es:"Anterior"},tandas:[old,native]}];
    CONFIG.APP_VERSION="9.9.3.1";
    const receipt={web:{vieja:"vieja-prod",nativa:"nativa-prod"},pruebas:{}};
    [old,native].forEach(g=>{const row=betaTandas({tandas:[g]})[0];receipt.pruebas[g.id]={v:"9.9.1",contenido:JSON.stringify([row.id,row.t,row.items,row.rev])};});
    window._mcProdEntregas=receipt;window._mcProdApk=48;window._mcProdApkRevisiones={};
    store.set("_betaReview_9.9.1.1_v",{_h:1,"h:historica":{verdict:"approved",at:1}});
    window._mcProdVersion=()=>Promise.resolve("9.9.2");
    cloud.betaReport=()=>Promise.resolve();
    const host=document.createElement("div");host.id="e2e-queue";document.body.appendChild(host);
    window.__queueRoot=ReactDOM.createRoot(host);window.__queueRoot.render(React.createElement(BetaReviewPanel,{onClose:function(){},showToast:function(){}}));
  });
  const panel=page.locator("#e2e-queue .beta-review");
  await expect(panel.locator(".beta-tanda")).toHaveCount(2);
  await expect(panel).not.toContainText("Función ya en producción");
  await expect(panel).toContainText("Novedad para probar");await expect(panel).toContainText("APK aún en beta");
  const nativeRow=panel.locator(".beta-tanda").filter({hasText:"APK aún en beta"});
  await expect(nativeRow.locator(".beta-tanda-entrega")).toContainText(/app Android|Android app/);
  await expect(nativeRow.locator(".beta-tanda-entrega")).not.toContainText("web");
  await expect(panel.getByRole("button",{name:/Aprobar esta tanda/})).toHaveCount(2);
  await expect(panel.getByRole("button",{name:/Falla/})).toHaveCount(2);
  const freshRow=panel.locator(".beta-tanda").filter({hasText:"Novedad para probar"});
  await freshRow.getByRole("button",{name:/Falla/}).click();
  await freshRow.locator("input").fill("Fallo sintético de la novedad");
  await expect(freshRow.getByRole("button",{name:/Reportar/})).toBeEnabled();
  await freshRow.getByRole("button",{name:/Reportar/}).click();
  await expect(freshRow).toContainText(/Rechazada|Falla/);
  expect(await page.evaluate(()=>store.get("_betaReview_9.9.1.1_v"))).toEqual({_h:1,"h:historica":{verdict:"approved",at:1}});
  await page.evaluate(()=>{
    const g=RELEASE_NOTES[0].tandas[0],row=betaTandas({tandas:[g]})[0];
    window._mcProdEntregas.web.nueva=g.web;window._mcProdEntregas.pruebas.nueva={v:"9.9.3",contenido:JSON.stringify([row.id,row.t,row.items,row.rev])};
    window._mcProdVersion=()=>Promise.resolve("9.9.3");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(panel.locator(".beta-tanda")).toHaveCount(1);
  await expect(panel).not.toContainText("Novedad para probar");
  await page.evaluate(()=>{window._mcProdApk=51;window._mcProdApkRevisiones.nativa="nativa-beta";document.dispatchEvent(new Event("visibilitychange"));});
  await expect(panel.locator(".beta-tanda")).toHaveCount(0);
  expect(await page.evaluate(()=>store.get("_betaReview_9.9.1.1_v"))).toEqual({_h:1,"h:historica":{verdict:"approved",at:1}});
});

/* BOTÓN «PASAR A PRODUCCIÓN» (auditoría 11/12, punto 9): lista TODAS las betas por encima de
 * producción y lleva a UN solo promote. Si deja de listar una, él sube sin saber qué sube; si
 * sale con todo ya en producción, invita a un promote vacío que el workflow rechaza. */
test("botón de promote: lista las betas pendientes y desaparece cuando ya están en producción",async({page})=>{
  await abrirRevisionBeta(page);
  await page.evaluate(()=>{
    RELEASE_NOTES=[{v:"9.9.3",t:{es:"Tercera"},tandas:[]},{v:"9.9.2",t:{es:"Segunda"},tandas:[]},{v:"9.9.1",t:{es:"En prod"},tandas:[]}];
    CONFIG.APP_VERSION="9.9.3.4";
    window._mcProdEntregas={web:{},pruebas:{}};window._mcProdApk=48;window._mcProdApkRevisiones={};
    window._mcProdVersion=()=>Promise.resolve("9.9.1");
    cloud.betaReport=()=>Promise.resolve();
    const host=document.createElement("div");host.id="e2e-promote";document.body.appendChild(host);
    window.__promoteRoot=ReactDOM.createRoot(host);window.__promoteRoot.render(React.createElement(BetaReviewPanel,{onClose:function(){},showToast:function(){}}));
  });
  const card=page.locator("#e2e-promote [data-testid=beta-promote]");
  await expect(card).toContainText("v9.9.3 · Tercera");
  await expect(card).toContainText("v9.9.2 · Segunda");
  await expect(card).not.toContainText("En prod");
  const btn=card.locator("a.btn-primary");
  await expect(btn).toHaveText("Pasar las 2 a producción");
  await expect(btn).toHaveAttribute("href",/\/actions\/workflows\/promote-beta\.yml$/);
  await page.evaluate(()=>{window._mcProdVersion=()=>Promise.resolve("9.9.3");document.dispatchEvent(new Event("visibilitychange"));});
  await expect(card).toHaveCount(0);
});

/* «Code review» pero probando la app (petición 2026-07-24).
 *
 * Lo que hay que blindar es la REGLA, no la estética: no se puede aprobar una beta con cosas sin
 * probar o marcadas como que fallan. Si esa puerta se abre, el botón deja de significar nada y
 * acabaría subiendo a producción algo roto — que lo ven el padre y la pareja.
 *
 * La ENTRADA al panel está detrás de `is_admin`, que lo decide el servidor (profiles) y el mock de
 * Supabase de los tests devuelve null → la sección Dev no se pinta. Por eso aquí se monta el panel
 * directamente: lo que hay que probar es la REGLA de aprobación, no el menú que lleva a ella. */

// Las regresiones de tandas ya entregadas usan el catálogo publicado; las pruebas de cola actual
// cargan el JSON servido de verdad, sin este fixture. El código del panel siempre es el actual.
const historicalNotes=JSON.parse(execFileSync("git",["show","2c185104ef7b537e97f9f97a7ecb9113d2aed9de:public/release-notes.json"],{encoding:"utf8",maxBuffer:5e6}));
async function abrirRevisionBeta(page, lang, historical = false) {
  // La producción real no puede pisar los recibos sintéticos de una prueba histórica.
  await page.route("https://juanjoavila.github.io/Aely/**",route=>route.abort());
  await seedLoggedInDashboard(page, Object.assign({__seenVersion:BUNDLE_VISTA},lang?{settings:{autoPrices:false,theme:"green",lang:lang}}:{}));
  await page.addInitScript(() => { localStorage.setItem("_mcChannel", "beta"); });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  // NOTAS-BUNDLE: el histórico ya no va en el index; sin esto betaChecklist sale vacío.
  await page.waitForFunction(() => Array.isArray(window.RELEASE_NOTES) && window.RELEASE_NOTES.length > 0, null, { timeout: 10_000 });
  // Incluso una consulta abortada puede borrar la APK del mock al resolver más tarde.
  await page.evaluate(async()=>{
    if(_mcProdVerCache) await _mcProdVerCache;
    // Estos casos aíslan la UI con transportes sintéticos; el caso de transporte real
    // restaura la función y comprueba explícitamente la entrega sin confirmar.
    window.__e2eRealProdVersion=window._mcProdVersion;
    window._mcProdVersion=()=>Promise.resolve(null);
    delete window._mcProdDeliveryChecked;
  });
  if(historical)await page.evaluate(notes=>{RELEASE_NOTES=notes;},historicalNotes);
}

/* Tras promote a prod con nota única, TODAS las entradas llevan `tandas:[]` → panel a 0
 * (correcto). Los tests de REGLA (aprobar, heredar, progreso…) necesitan puntos: se borra
 * `tandas` de esa versión para recuperar la tanda implícita «todo» (≠ array vacío).
 *
 * ⚠ El bundle de e2e lleva `APP_VERSION:"dev"`. Si el panel llega a leer producción real
 * (Pages), `mcIsNewer(…,"dev")` es NaN y la ronda se llena de notas con `tandas:[]` → vacío.
 * Por eso aquí se sella una versión numérica y se anula prod salvo que el test la fije después. */
async function seedImplicitChecklist(page, opts) {
  const ver = opts && opts.ver;
  const minItems = (opts && opts.minItems) || 3;
  await page.evaluate(({ ver, minItems }) => {
    if (ver) {
      CONFIG.APP_VERSION = ver;
    } else if (!CONFIG.APP_VERSION || CONFIG.APP_VERSION === "dev" || /[^0-9.]/.test(String(CONFIG.APP_VERSION))) {
      CONFIG.APP_VERSION = ((RELEASE_NOTES[0] && RELEASE_NOTES[0].v) || "4.19.106") + ".7";
    }
    const base = mcVerBase(CONFIG.APP_VERSION);
    let notes = (RELEASE_NOTES || []).find((n) => n && n.v === base);
    if (!notes) {
      notes = {
        v: base, d: "e2e",
        t: { es: "e2e", en: "e2e", ca: "e2e" },
        items: { es: [], en: [], ca: [] },
      };
      RELEASE_NOTES.unshift(notes);
    }
    delete notes.tandas;
    if (!notes.items || typeof notes.items !== "object") notes.items = { es: [], en: [], ca: [] };
    ["es", "en", "ca"].forEach(function (lang) {
      const arr = Array.isArray(notes.items[lang]) ? notes.items[lang] : (notes.items[lang] = []);
      while (arr.length < minItems) arr.push("punto sintético e2e " + arr.length);
    });
    window._mcProdVersion = function () { return Promise.resolve(null); };
  }, { ver: ver || null, minItems });
}

test("el panel de revisión saca la checklist de las notas de la versión", async ({ page }) => {
  await abrirRevisionBeta(page);

  // Se abre el panel directamente (la ruta por Ajustes depende del perfil admin del servidor).
  const hayRonda = await page.evaluate(() =>
    (RELEASE_NOTES || []).some((n) => Array.isArray(n.tandas) && n.tandas.length > 0));
  const items = await page.evaluate(() => betaChecklist(CONFIG.APP_VERSION).items.length);
  if (hayRonda) {
    expect(items, "con ronda viva tiene que haber checklist").toBeGreaterThan(0);
  } else {
    // Promote 4.19.106: todo en prod → `tandas:[]` en todas → panel vacío a propósito.
    expect(items, "sin ronda viva el panel tiene que quedar a 0").toBe(0);
  }
});

test("4.26.10 aprobada ya no pide temas ni repite veredictos antiguos", async ({ page }) => {
  await abrirRevisionBeta(page);
  const ronda = await page.evaluate(() => {
    const previas = RELEASE_NOTES.filter(function(n){ return /^4\.26\.(?:[0-9])$/.test(n.v); });
    const pack = betaChecklist("4.26.10.1", "4.25.7");
    return {
      previas: previas.map(function(n){ return {v:n.v, pendientes:(n.tandas||[]).length}; }),
      ids: pack.tandas.map(function(g){ return g.id; }),
      pasos: pack.items.length,
    };
  });
  expect(ronda.previas).toHaveLength(10);
  expect(ronda.previas.every(function(n){ return n.pendientes===0; }),
    "los pasos ya evaluados de la 4.26.9.1 no deben repetirse").toBe(true);
  expect(ronda.ids).toEqual([]);
  expect(ronda.pasos).toBe(0);
});

test("4.26.11 aprobada y publicada ya no vuelve a pedir Ajustes", async ({ page }) => {
  await abrirRevisionBeta(page);
  const ronda = await page.evaluate(() => {
    const pack = betaChecklist("4.26.11.1", "4.25.7");
    return { ids:pack.tandas.map(function(g){ return g.id; }), pasos:pack.items.length };
  });
  expect(ronda.ids).toEqual([]);
  expect(ronda.pasos).toBe(0);
});

test("betaChecklist casa la beta (4.8.0.17) con las notas de su versión base (4.8.0)", async ({ page }) => {
  await abrirRevisionBeta(page);
  const r = await page.evaluate(() => {
    const base = betaChecklist("4.8.0");
    const beta = betaChecklist("4.8.0.17");   // así versiona el workflow beta.yml
    return { base: base.v, beta: beta.v, mismos: base.items.length === beta.items.length };
  });
  expect(r.beta).toBe(r.base);
  expect(r.mismos, "una beta y su versión base deben compartir checklist").toBe(true);
});

test("no se puede aprobar con cosas sin probar ni con fallos marcados", async ({ page }) => {
  await abrirRevisionBeta(page);
  await seedImplicitChecklist(page);

  // Monta el panel a mano: es la unidad que interesa, sin depender del gate de admin del servidor.
  await page.evaluate(() => {
    const host = document.createElement("div");
    host.id = "e2e-beta";
    document.body.appendChild(host);
    ReactDOM.createRoot(host).render(
      React.createElement(BetaReviewPanel, { onClose: () => {}, showToast: () => {} }),
    );
  });
  const panel = page.locator(".beta-review");
  await expect(panel).toBeVisible();

  /* Desde 4.13.0 hay un botón por TANDA, no uno para toda la beta, así que la regla se comprueba
     dentro de una: es la misma puerta, solo que ahora hay varias. Que un fallo en una tanda no
     bloquee a las otras lo prueba el test de más abajo. */
  const tanda = panel.locator(".beta-tanda").first();
  const aprobar = tanda.getByRole("button", { name: /Aprobar esta (beta|tanda)/i });
  const items = tanda.locator(".beta-item");
  const n = await items.count();
  expect(n).toBeGreaterThan(0);

  // 1) Recién abierto: nada probado → aprobar deshabilitado.
  await expect(aprobar).toBeDisabled();
  await expect(tanda).toContainText(/Te quedan .* por probar/i);

  // 2) Todo bien menos uno marcado como que falla → sigue deshabilitado, y sale el aviso.
  for (let i = 0; i < n; i++) await items.nth(i).getByRole("button", { name: /Va bien/i }).click();
  await expect(aprobar).toBeEnabled();                       // todo ok → sí se puede

  /* Desde 2026-09-10 un punto en ✓ se ENCOGE a una línea, así que para cambiarle el veredicto hay
     que volver a abrirlo de un toque. Es un toque de más en el camino raro (rectificar algo que ya
     diste por bueno) a cambio de no bajar media pantalla en el camino normal, que es el que él hace
     cinco veces por tanda. La regla de aprobación no cambia, que es lo que vigila este test. */
  const reabrir = async (i) => {
    if (await items.nth(i).evaluate((el) => el.classList.contains("beta-item-done"))) await items.nth(i).click();
  };
  await reabrir(0);
  await items.nth(0).getByRole("button", { name: /Falla/i }).click();
  await expect(aprobar).toBeDisabled();                      // uno roto → no se puede
  await expect(tanda).toContainText(/arréglalo antes de aprobar/i);

  // Y al marcar que falla aparece el campo para decir QUÉ falla (que es el valor real de esto).
  await expect(items.nth(0).locator("input")).toBeVisible();

  // 3) Desmarcar el fallo lo vuelve a habilitar.
  await items.nth(0).getByRole("button", { name: /Falla/i }).click();
  await items.nth(0).getByRole("button", { name: /Va bien/i }).click();
  await expect(aprobar).toBeEnabled();

  // 4) «No lo puedo probar» NO bloquea (2026-07-26). Hay cosas que no dependen de él —que llegue
  //    la nómina, que el banco mande una notificación, un icono que solo se ve con la APK— y antes
  //    contaban como pendientes: o mentía marcando «va bien» o la beta se quedaba sin veredicto.
  await reabrir(0);
  await items.nth(0).getByRole("button", { name: /No lo puedo probar/i }).click();
  await expect(aprobar).toBeEnabled();
});

/* ¿YA ESTÁ EN PRODUCCIÓN? — y el NaN que casi lo estropea.
 *
 * Petición suya (2026-07-28): «cuando suba algo a prod, la beta no haya nada para aprobar porque
 * lógicamente ya lo hice para que subiera prod». Promocionar ES aprobar.
 *
 * ⚠ ESTE TEST EXISTE POR UN FALLO QUE SOLO SE VIO EN CI. En local, la petición a Pages no sale
 * (no hay red hacia fuera), así que `_mcProdVersion` devolvía `null` y la rama nueva NO se
 * ejecutaba nunca: los 94 tests pasaban en verde sin haberla tocado. En CI sí sale, y allí el
 * bundle todavía va sin sellar (`APP_VERSION:"dev"`, porque los tests corren ANTES de
 * `stamp-version`). `_mcNewerVer` compara con `parseInt`, `parseInt("dev")` es `NaN`, y `NaN`
 * pierde todas las comparaciones → la app se declaraba «ya en producción» y escondía el veredicto
 * entero. La misma trampa del NaN que en la 4.9.2 dejó un móvil sin actualizarse nunca.
 *
 * Por eso aquí se FIJA la versión de producción con un doble, en vez de depender de la red: así
 * el caso se prueba igual en el portátil que en CI. */
async function conProduccionEn(page, version, delayMs = 0) {
  // Con la ardilla en el aire el panel guarda la versión de producción hasta que se pose (`mcEnTierra`, 4.26.314).
  // Al llegar, cada tanda pasa de «id» a «versión/id» y se repliega: si se había desplegado antes, su botón
  // desaparecía para siempre (22/12/2026, solo con la máquina cargada).
  await page.waitForFunction(() => !document.getElementById("mc-load") && window.__mcVuelo !== 1);
  // La app pide versión web y APK estable a la vez. Salvo que el test fije la APK, se da por
  // entregada: si no, las tandas nativas reales se colarían en las rondas sintéticas.
  await page.evaluate(({ v, delayMs }) => {
    // Este helper aísla UI e identidades con producción simulada; el caso de transporte
    // real conserva la bandera y exige el recibo antes de mostrar cualquier tanda.
    window._mcProdDeliveryChecked=true;
    window._mcProdVersion = () => delayMs === "a mano" ? new Promise(resolve => { (window.__llegaProd = window.__llegaProd || []).push(() => resolve(v)); }) : delayMs ? new Promise(resolve => setTimeout(() => resolve(v), delayMs)) : Promise.resolve(v);
    if (window._mcProdApk === undefined) window._mcProdApk = 9999;
    if (window._mcProdEntregas === undefined) {
      window._mcProdEntregas = { web:{}, edge:{} };
      window._mcProdApkRevisiones = {};
      RELEASE_NOTES.filter(n => !mcIsNewer(n.v,v)).forEach(n => (n.tandas||[]).forEach(g => {
        window._mcProdEntregas.web[g.id]=g.web;
        if (window._mcProdApk >= g.apk) { window._mcProdApkRevisiones[g.id]=g.native; window._mcProdEntregas.edge[g.id]=g.edge; }
      }));
    }
  }, { v: version, delayMs });
  const host = "e2e-beta-prod-" + Math.random().toString(36).slice(2, 7);
  await page.evaluate((id) => {
    const h = document.createElement("div");
    h.id = id;
    document.body.appendChild(h);
    ReactDOM.createRoot(h).render(
      React.createElement(BetaReviewPanel, { onClose: () => {}, showToast: () => {} }),
    );
  }, host);
  return page.locator(".beta-review");
}

test("con producción por DETRÁS, la beta sigue pidiendo veredicto", async ({ page }) => {
  await abrirRevisionBeta(page);
  await page.evaluate(() => { CONFIG.APP_VERSION = "4.13.0.7"; });   // una beta sellada de verdad
  await seedImplicitChecklist(page, { ver: "4.13.0.7" });
  const panel = await conProduccionEn(page, "0.0.1");
  await expect(panel).toBeVisible();
  await expect(panel.locator(".beta-tanda").first().getByRole("button", { name: /Aprobar esta (beta|tanda)/i })).toBeVisible();
  await expect(panel).not.toContainText(/Ya está en producción/i);
});

test("con producción ya en esta versión, no se pide ningún veredicto", async ({ page }) => {
  await abrirRevisionBeta(page);
  // Sellada, y producción por delante: producción ya pasó por aquí.
  await page.evaluate(() => { CONFIG.APP_VERSION = "4.13.0.7"; });
  const panel = await conProduccionEn(page, "999.0.0");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(/Ya está en producción/i);
  await expect(panel.locator(".beta-tanda")).toHaveCount(0);
  await expect(panel).not.toContainText(/\d+\/\d+/);
  await expect(panel.getByRole("button", { name: /Aprobar esta (beta|tanda)/i })).toHaveCount(0);
});

test("una versión sin sellar («dev») NO se da por aprobada sola", async ({ page }) => {
  await abrirRevisionBeta(page);
  // El bundle del repo va con APP_VERSION "dev" hasta que `stamp-version` corre. Con el NaN
  // suelto, esto escondía el veredicto en TODAS las betas que se probaran sin sellar.
  // Tip con tandas implícitas (no `[]`): si no, la ronda > prod sale vacía y el test no mide el NaN.
  await page.evaluate(() => {
    const tip = RELEASE_NOTES[0];
    if (tip) delete tip.tandas;
  });
  await page.evaluate(() => { CONFIG.APP_VERSION = "dev"; });
  const panel = await conProduccionEn(page, "4.12.1");
  await expect(panel).toBeVisible();
  await expect(panel.locator(".beta-tanda").first().getByRole("button", { name: /Aprobar esta (beta|tanda)/i })).toBeVisible();
});

test("el progreso sobrevive a cerrar la app (se prueba durante días)", async ({ page }) => {
  await abrirRevisionBeta(page);
  await seedImplicitChecklist(page);
  await page.evaluate(() => {
    const host = document.createElement("div");
    host.id = "e2e-beta";
    document.body.appendChild(host);
    ReactDOM.createRoot(host).render(React.createElement(BetaReviewPanel, { onClose: () => {}, showToast: () => {} }));
  });
  await page.locator(".beta-item").nth(0).getByRole("button", { name: /Va bien/i }).click();
  await expect(page.locator(".beta-review")).toContainText("1/");

  // Recarga completa: el progreso vive en localStorage por versión.
  // seedImplicitChecklist sella APP_VERSION a X.Y.Z.7 (el bundle es «dev»); tras reload
  // CONFIG vuelve a «dev», así que la clave se lee con la versión que se usó al marcar.
  const verMarcada = await page.evaluate(() => CONFIG.APP_VERSION);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  // La clave va por COMPILACIÓN (4.12.0.17), no por versión base (4.12.0) — cambiado el
  // 2026-07-26 a petición suya: «cuando me subas una nueva versión con el fix, que se resetee y
  // se ponga vacío». Antes, la beta siguiente heredaba las cruces y los comentarios de la
  // anterior, así que el arreglo llegaba ya marcado como fallo. Dentro de la MISMA beta el
  // progreso se conserva, que es lo que prueba este test.
  const guardado = await page.evaluate((v) => store.get("_betaReview_" + v), verMarcada);
  expect(guardado, "el progreso de la revisión se perdió al recargar").toEqual({ 0: "ok" });
});

test("en modo pruebas el veredicto NO sale del móvil", async ({ page }) => {
  // Coherencia con el blindaje del sandbox: `betaReport` está en CLOUD_WRITES, así que estando en
  // el banco de pruebas no se manda nada (aprobarías con datos falsos).
  await seedLoggedInDashboard(page);
  await page.addInitScript(() => {
    localStorage.setItem("_mcChannel", "beta");
    localStorage.setItem("micartera_sandbox", localStorage.getItem("micartera_v3"));
    localStorage.setItem("_mcSandbox", "1");
  });
  await page.goto("/");
  await expect(page.locator(".sandbox-bar")).toBeVisible({ timeout: 15_000 });

  const r = await page.evaluate(() => cloud.betaReport({ verdict: "approved", summary: "x" }).then(() => "resuelto"));
  expect(r, "betaReport debería estar anulado dentro del modo pruebas").toBe("resuelto");
});

/* Arrancar el canal beta desde una URL. Es lo que rompe la pescadilla que se muerde la cola: el
   interruptor de canal vive en Ajustes → Dev → Pruebas, que solo existe A PARTIR de la versión
   que quieres probar, así que la primera vez hay que poder entrar por fuera. */
test("?canal=beta activa el canal beta y limpia la URL", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/?canal=beta");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });

  await expect.poll(() => page.evaluate(() => localStorage.getItem("_mcChannel"))).toBe("beta");
  await expect.poll(() => page.evaluate(() => mcChannel())).toBe("beta");
  // La URL se limpia para que recargar no lo repita ni deje el parámetro pegado.
  expect(new URL(page.url()).search).toBe("");
});

test("?canal=estable devuelve el móvil al canal de todos", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.addInitScript(() => localStorage.setItem("_mcChannel", "beta"));
  await page.goto("/?canal=estable");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });

  await expect.poll(() => page.evaluate(() => localStorage.getItem("_mcChannel"))).toBeNull();
  await expect.poll(() => page.evaluate(() => mcChannel())).toBe("stable");
});

test("✓, «no lo puedo probar» Y los ✗ con su comentario se heredan entre compilaciones", async ({ page }) => {
  /* Petición 2026-07-26: lo que ya dio por bueno no se vuelve a preguntar si el texto del punto no
     ha cambiado. Y desde el 2026-08-01, los ✗ TAMBIÉN se heredan con su comentario.
     El motivo del cambio, con sus palabras: «ya he repetido los mensajes 3 veces, estoy hasta los
     cojones». La 4.13.0 sacó cinco compilaciones en tres días y cada una le borraba los fallos que
     acababa de escribir a mano — el panel no sabe si la compilación nueva ha tocado ese punto, así
     que resetear la cruz es apostar SU trabajo a que sí. */
  await abrirRevisionBeta(page);
  await seedImplicitChecklist(page,{minItems:3});
  await page.evaluate(() => {
    const items=betaChecklist(CONFIG.APP_VERSION).items;
    store.set("_betaReviewOk",{[items[0]]:"ok",[items[1]]:"na",[items[2]]:"ko"});
    store.set("_betaReviewNotas",{[items[2]]:"sigue pasando igual"});
    CONFIG.APP_VERSION=mcVerBase(CONFIG.APP_VERSION)+".8";
  });

  await page.evaluate(() => {
    const host = document.createElement("div");
    host.id = "e2e-beta";
    document.body.appendChild(host);
    ReactDOM.createRoot(host).render(
      React.createElement(BetaReviewPanel, { onClose: () => {}, showToast: () => {} }),
    );
  });
  const panel = page.locator(".beta-review");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(/vienen ya marcado/i);

  // El estado interno del panel (marks) es la fuente de verdad — el borde CSS depende del tema.
  const marks = await page.evaluate(() => {
    const root = document.querySelector(".beta-review");
    // React no expone marks; se lee lo que el usuario ve: botones con fondo distinto al ghost.
    // Más fiable: la clave de herencia + que esta compilación no tenga store propio aún.
    return {
      okKey: store.get("_betaReviewOk"),
      notas: store.get("_betaReviewNotas"),
      propia: store.get("_betaReview_" + CONFIG.APP_VERSION),
      items: betaChecklist(CONFIG.APP_VERSION).items.slice(0, 3),
    };
  });
  expect(marks.okKey[marks.items[0]]).toBe("ok");
  expect(marks.okKey[marks.items[1]]).toBe("na");
  expect(marks.okKey[marks.items[2]], "el ✗ sobrevive a la compilación").toBe("ko");
  expect(marks.notas[marks.items[2]], "y su comentario también").toBe("sigue pasando igual");
  expect(marks.propia, "esta compilación empieza sin marcas propias").toBeFalsy();

  // Y en la UI, que es lo que él ve: el 3.º punto vuelve con su casilla de comentario RELLENA,
  // avisado de que viene de antes. Lo que le ahorra es no volver a teclearlo.
  const tercero = panel.locator(".beta-item").nth(2);
  await expect(tercero.locator("input")).toHaveValue("sigue pasando igual");
  await expect(tercero).toContainText(/lo marcaste en la compilación anterior/i);
  await expect(panel).toContainText(/fallo que marcaste antes sigue aquí/i);
  // El progreso cuenta los tres heredados (dos buenos + la cruz).
  await expect(panel).toContainText("3/");
});

test("quitar un ✗ heredado se lleva su comentario (no reaparece en la siguiente)", async ({ page }) => {
  await abrirRevisionBeta(page);
  await seedImplicitChecklist(page);
  await page.evaluate(() => {
    const items = betaChecklist(CONFIG.APP_VERSION).items;
    store.set("_betaReviewOk", { [items[0]]: "ko" });
    store.set("_betaReviewNotas", { [items[0]]: "esto fallaba" });
    try { localStorage.removeItem("_betaReview_" + CONFIG.APP_VERSION); } catch (e) {}
    try { localStorage.removeItem("_betaReview_" + CONFIG.APP_VERSION + "_n"); } catch (e) {}
  });
  await page.evaluate(() => {
    const host = document.createElement("div");
    host.id = "e2e-beta2";
    document.body.appendChild(host);
    ReactDOM.createRoot(host).render(
      React.createElement(BetaReviewPanel, { onClose: () => {}, showToast: () => {} }),
    );
  });
  const panel = page.locator(".beta-review");
  await expect(panel).toBeVisible();
  // Esta compilación lo arregla → lo pone en ✓.
  await panel.locator(".beta-item").nth(0).getByRole("button", { name: /Va bien/i }).click();
  const r = await page.evaluate(() => {
    const items = betaChecklist(CONFIG.APP_VERSION).items;
    return { estado: (store.get("_betaReviewOk") || {})[items[0]], nota: (store.get("_betaReviewNotas") || {})[items[0]] };
  });
  expect(r.estado).toBe("ok");
  expect(r.nota, "si ya no falla, la nota no puede seguir viajando al parte").toBeFalsy();
});

/* VARIAS BETAS A LA VEZ, APROBABLES POR SEPARADO (petición suya 2026-07-29: «que se pudieran
 * implementar varias betas a la vez y que me des la opción de aprobarlas por separado pero que
 * estén juntas»).
 *
 * Lo que hay que blindar es que las tandas sean INDEPENDIENTES de verdad: un fallo en una no
 * puede bloquear a las otras, porque ese es todo el motivo de que existan. Y que una versión SIN
 * tandas siga comportándose exactamente como antes — hay 69 versiones de histórico detrás. */

test("una versión sin tandas declaradas sigue siendo una sola checklist", async ({ page }) => {
  await abrirRevisionBeta(page);
  const r = await page.evaluate(() => {
    // 4.8.0 ya no viaja en el bundle (tope 20). Se planta una entrada SIN la propiedad `tandas`,
    // que es lo que son las ~70 versiones del histórico.
    RELEASE_NOTES.unshift({
      v: "0.0.8", d: "e2e", t: "sin tandas e2e",
      items: { es: ["A", "B"], en: ["A", "B"], ca: ["A", "B"] },
    });
    const p = betaChecklist("0.0.8");
    return { n: p.tandas.length, id: p.tandas[0].id, items: p.tandas[0].items.length, total: p.items.length };
  });
  expect(r.n).toBe(1);
  expect(r.id).toBe("todo");
  expect(r.items).toBe(r.total);             // la tanda implícita lo lleva todo
});

/* Y el reverso, que es el bug que le reapareció el 8/9: una versión que SÍ declaró tandas y ya no
   tiene ninguna (las aprobó todas) NO puede resucitar como checklist «todo». Ausente y vacío
   dejaron de ser lo mismo a propósito; ver `betaTandas` y tests/beta-tandas-vacias.test.mjs. */
test("una versión con TODAS las tandas aprobadas ya no vuelve a pedir revisión", async ({ page }) => {
  await abrirRevisionBeta(page);
  const r = await page.evaluate(() => {
    RELEASE_NOTES.unshift({
      v: "0.0.9", d: "e2e", t: "todo aprobado e2e",
      items: { es: ["A", "B"], en: ["A", "B"], ca: ["A", "B"] },
      tandas: [],
    });
    /* Con prod: la ronda es solo 0.0.9 (vacía). Sin prod, el tip fontanería salta a la
       más nueva con puntos (4.19.86+) — eso es el panel real, no este contrato. */
    const p = betaChecklist("0.0.9", "0.0.8");
    return { n: p.tandas.length, total: p.items.length };
  });
  expect(r.n).toBe(0);
  expect(r.total).toBe(0);
});

test("la versión en curso: tandas (o la implícita) cubren TODOS los puntos alineados", async ({ page }) => {
  /* Sin la propiedad `tandas` betaTandas inventa una sola «todo» (versiones del histórico).
     Con varias, la lista plana TIENE que ser la concatenación exacta — regresión 2026-08-01. */
  await abrirRevisionBeta(page);
  // Tras promote con `tandas:[]` en todas, se siembra la implícita para comprobar la forma.
  await seedImplicitChecklist(page);
  const r = await page.evaluate(() => {
    const p = betaChecklist(CONFIG.APP_VERSION);
    return {
      n: p.tandas.length,
      ids: p.tandas.map((t) => t.id),
      suma: p.tandas.reduce((a, t) => a + t.items.length, 0),
      total: p.items.length,
      titulos: p.tandas.every((t) => t.id === "todo" || !!t.t),
      alineados: (() => {
        let i = 0;
        return p.tandas.every((g) => g.items.every((it) => p.items[i++] === it));
      })(),
    };
  });
  expect(r.n).toBeGreaterThan(0);
  expect(new Set(r.ids).size, "los ids de tanda no se pueden repetir").toBe(r.n);
  expect(r.suma).toBeGreaterThan(0);
  expect(r.titulos, "cada tanda con id propio necesita título; la implícita «todo» puede ir sin él").toBe(true);
  expect(r.suma, "la lista plana del panel TIENE que ser la concatenación de las tandas").toBe(r.total);
  expect(r.alineados, "cada índice global tiene que caer sobre el texto que enseña su tanda").toBe(true);
});

test("con prod conocida, la checklist junta toda la ronda (no solo la última versión)", async ({ page }) => {
  /* Regresión 2026-09-07: en 4.19.1.2 el panel enseñaba solo «Solo ese movimiento» y dejaba
     fuera 4.19.0. Con una prod vieja tiene que salir la ronda ENTERA, no la última versión.
     Se comprueba por FORMA, no contra una lista de versiones concretas: el 11/9, al vaciar las
     tandas que él ya había juzgado, este test acusó de regresión a una limpieza correcta. Lo que
     de verdad se defiende es que la ronda abarque VARIAS versiones y llegue hasta la más vieja. */
  await abrirRevisionBeta(page);
  const r = await page.evaluate(() => {
    /* Tras un promote limpio todas las notas reales llevan tandas:[]. Se plantan DOS versiones
       sintéticas con tandas vivas por encima de prod, para no depender de la ronda del día. */
    RELEASE_NOTES.unshift(
      { v: "4.99.0", d: "e2e", t: "tip e2e", tandas: [{ id: "nueva", t: "Nueva", items: { es: ["N1"], en: ["N1"], ca: ["N1"] } }], items: { es: ["N1"], en: ["N1"], ca: ["N1"] } },
      { v: "4.98.0", d: "e2e", t: "vieja e2e", tandas: [{ id: "vieja", t: "Vieja", items: { es: ["V1"], en: ["V1"], ca: ["V1"] } }], items: { es: ["V1"], en: ["V1"], ca: ["V1"] } },
    );
    const solo = betaChecklist("4.99.0");
    const ronda = betaChecklist("4.99.0", "4.18.7");
    const planos = [];
    ronda.tandas.forEach((g) => { planos.push.apply(planos, g.items); });
    return {
      soloN: solo.tandas.length,
      rondaN: ronda.tandas.length,
      rondaItems: ronda.items.length,
      ids: ronda.tandas.map((t) => t.id),
      titulos: ronda.tandas.map((t) => t.t),
      planosOk: planos.length === ronda.items.length && planos.every((it, i) => it === ronda.items[i]),
    };
  });
  expect(r.rondaN).toBeGreaterThan(r.soloN);
  /* La ronda tiene que venir de VARIAS versiones distintas (eso es lo que se rompió), y la más
     vieja sembrada tiene que estar dentro. */
  const versiones = r.ids.map((id) => String(id).split("/")[0]);
  expect(new Set(versiones).size).toBeGreaterThan(1);
  expect(versiones[versiones.length - 1]).not.toBe(versiones[0]);
  expect(r.titulos.every((t) => /^v4\./.test(String(t)))).toBe(true);
  expect(r.planosOk, "marks por índice: la lista plana = concat de tandas en el mismo orden").toBe(true);
  expect(r.rondaItems).toBeGreaterThanOrEqual(2);
});

/* PANEL CON TANDAS DE VARIAS VERSIONES (2026-09-07). Lo de arriba solo ejercita betaChecklist
 * en evaluate. Aquí se MONTA el panel: se pintan todas, marks va por índice de la lista plana
 * (marcar en la 2.ª no pisa la 1.ª) y aprobar UNA tanda no deja sent en las demás. */
test("panel: ronda multi-versión pinta tandas, marks por índice y aprobar una no pisa las otras", async ({ page }) => {
  await abrirRevisionBeta(page);
  await page.evaluate(() => {
    CONFIG.APP_VERSION = "9.9.2.7";
    // Este escenario aísla marcas y veredictos de dos tandas legado. Las modernas reales
    // no desaparecen por poner producción9.9.0 si su recibo llega nulo (CI351,1/10).
    RELEASE_NOTES = [
      { v: "9.9.2", d: "e2e", t: { es: "Nueva", en: "New", ca: "Nova" },
        tandas: [{ id: "nueva", t: "Tanda nueva e2e", items: { es: ["Punto N1 e2e", "Punto N2 e2e"], en: ["Punto N1 e2e", "Punto N2 e2e"], ca: ["Punto N1 e2e", "Punto N2 e2e"] } }],
        items: { es: ["fam 9.9.2"], en: ["fam 9.9.2"], ca: ["fam 9.9.2"] } },
      { v: "9.9.1", d: "e2e", t: { es: "Vieja", en: "Old", ca: "Vella" },
        tandas: [{ id: "vieja", t: "Tanda vieja e2e", items: { es: ["Punto V1 e2e", "Punto V2 e2e"], en: ["Punto V1 e2e", "Punto V2 e2e"], ca: ["Punto V1 e2e", "Punto V2 e2e"] } }],
        items: { es: ["fam 9.9.1"], en: ["fam 9.9.1"], ca: ["fam 9.9.1"] } },
    ];
    window.__betaReports = [];
    cloud.betaReport = function (p) { window.__betaReports.push(p); return Promise.resolve(); };
    try { localStorage.removeItem("_betaReview_" + CONFIG.APP_VERSION); } catch (e) {}
    try { localStorage.removeItem("_betaReview_" + CONFIG.APP_VERSION + "_v"); } catch (e) {}
    try { localStorage.removeItem("_betaReview_" + CONFIG.APP_VERSION + "_n"); } catch (e) {}
  });
  const panel = await conProduccionEn(page, "9.9.0");
  await expect(panel).toBeVisible();

  const tandas = panel.locator(".beta-tanda");
  await expect(tandas).toHaveCount(2);
  await expect(tandas.nth(0).locator(".beta-tanda-t")).toHaveText(/v9\.9\.2 · Tanda nueva e2e/);
  await expect(tandas.nth(1).locator(".beta-tanda-t")).toHaveText(/v9\.9\.1 · Tanda vieja e2e/);
  await expect(tandas.nth(0)).toContainText("Punto N1 e2e");
  await expect(tandas.nth(0)).toContainText("Punto N2 e2e");
  await expect(tandas.nth(1)).toContainText("Punto V1 e2e");
  await expect(tandas.nth(1)).toContainText("Punto V2 e2e");

  // Marcar N2 (índice global 1) y V1 (índice 2): la lista plana es [N1,N2,V1,V2].
  await tandas.nth(0).locator(".beta-item").nth(1).getByRole("button", { name: /Va bien/i }).click();
  await tandas.nth(1).locator(".beta-item").nth(0).getByRole("button", { name: /Falla/i }).click();
  const marks = await page.evaluate(() => store.get("_betaReview_" + CONFIG.APP_VERSION));
  expect(marks).toEqual({ 1: "ok", 2: "ko" });
  await expect(tandas.nth(0).locator(".beta-tanda-n")).toHaveText("1/2");
  await expect(tandas.nth(1).locator(".beta-tanda-n")).toHaveText("1/2");

  // Completar la tanda nueva y aprobarla: la vieja sigue sin veredicto.
  await tandas.nth(0).locator(".beta-item").nth(0).getByRole("button", { name: /Va bien/i }).click();
  await tandas.nth(0).getByRole("button", { name: /Aprobar esta tanda/i }).click();
  await expect(tandas.nth(0)).toContainText(/✅ aprobada/i);
  await expect(tandas.nth(1).getByRole("button", { name: /Aprobar esta tanda/i })).toBeVisible();
  await expect(tandas.nth(1)).not.toContainText(/✅ aprobada/i);
  const sent = await page.evaluate(() => store.get("_betaReview_" + CONFIG.APP_VERSION + "_v"));
  const reports = await page.evaluate(() => window.__betaReports);
  expect(reports).toHaveLength(1);
  expect(reports[0].tanda).toBe("9.9.2/nueva");
  // Desde 4.26.75 el parte guarda también la huella: es lo que lo casa si la tanda cambia de versión.
  expect(reports[0].huella).toMatch(/^[0-9a-f]{8}$/);
  expect(sent["9.9.2/nueva"]).toBe("approved");
  expect(sent._h).toBe(1);
  expect(sent["h:" + reports[0].huella]).toMatchObject({verdict:"approved",at:expect.any(Number)});
  expect(reports[0].verdict).toBe("approved");
  // Aprobar encoge solo esa tanda; abrir/cerrar no cambia sus marcas ni manda otro parte.
  const toggle = tandas.nth(0).locator(".beta-tanda-toggle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(tandas.nth(0).locator(".beta-item").first()).toBeHidden();
  await toggle.click();
  await expect(tandas.nth(0).locator(".beta-item").first()).toBeVisible();
  await toggle.click();
  expect(await page.evaluate(() => window.__betaReports.length)).toBe(1);
  // Recargar el panel conserva la aprobación y el plegado automático.
  await page.evaluate(() => {
    document.querySelector(".beta-review").remove();
    CONFIG.APP_VERSION = "9.9.2.8";
  });
  const again = await conProduccionEn(page, "9.9.0");
  const first = again.locator(".beta-tanda").first();
  await expect(first.locator(".beta-tanda-toggle")).toHaveAttribute("aria-expanded", "false");
  await first.locator(".beta-tanda-toggle").click();
  await first.getByRole("button", { name:/Cambiar de opinión/ }).click();
  expect(await page.evaluate(() => window.__betaReports.at(-1).verdict)).toBe("revoked");
  await expect(first.getByRole("button", { name:/Aprobar esta tanda/ })).toBeEnabled();
  await expect(again.locator(".beta-tanda").nth(1).getByRole("button", { name:/Aprobar esta tanda/ })).toBeDisabled();
  await page.evaluate(() => { document.querySelector(".beta-review").remove(); CONFIG.APP_VERSION="9.9.2.9"; });
  const changed = await conProduccionEn(page,"9.9.0");
  await expect(changed.locator(".beta-tanda").first().getByRole("button", {name:/Aprobar esta tanda/})).toBeEnabled();
});

/** Los escenarios de marcas aíslan sus dos tandas legado: una producción mayor no acredita
 *  las modernas ajenas y el tiempo de su recibo no puede decidir el resultado de este test.
 *  La versión anterior se calcula antes de aislar, conservando el escenario multiversión. */
async function conTandasDePrueba(page) {
  return page.evaluate(() => {
    const base = typeof mcVerBase === "function"
      ? mcVerBase(CONFIG.APP_VERSION)
      : String(CONFIG.APP_VERSION || "").split(".").slice(0, 3).join(".");
    const n = (RELEASE_NOTES || []).filter(function (x) { return x.v === base; })[0] || RELEASE_NOTES[0];
    if (!n) return "0.0.1";
    n.tandas = [
      { id: "a", t: "Tanda A de prueba", items: { es: ["Punto A1", "Punto A2"] } },
      { id: "b", t: "Tanda B de prueba", items: { es: ["Punto B1", "Punto B2"] } },
    ];
    const prev = (RELEASE_NOTES || []).reduce(function(best, x) {
      if (!x || !x.v || !mcIsNewer(base, x.v)) return best;
      return !best || mcIsNewer(x.v, best) ? x.v : best;
    }, "");
    // Los dos escenarios de marcas tampoco dependen de entregas ajenas ni de su respuesta de red.
    RELEASE_NOTES = [n];
    return prev || "0.0.1";
  });
}

test("un fallo en una tanda NO bloquea aprobar las otras", async ({ page }) => {
  await abrirRevisionBeta(page);
  // Compilación de la ronda VIVA (RELEASE_NOTES[0]), no un número clavado de una ronda ya cerrada.
  await page.evaluate(() => { CONFIG.APP_VERSION = RELEASE_NOTES[0].v + ".7"; });
  const prev = await conTandasDePrueba(page);
  // El primer render aún no conoce prod: CI contaba la ronda real antes del efecto.
  const panel = await conProduccionEn(page, prev, 250);
  await expect(panel).toBeVisible();

  const tandas = panel.locator(".beta-tanda");
  await expect(tandas, "la producción asíncrona deja solo las dos tandas sembradas").toHaveCount(2);

  const primera = tandas.nth(0), segunda = tandas.nth(1);

  // Abrir la tanda si está plegada (cabecera toggle); si no, los .beta-item van con hidden.
  const ensureOpen = async (t) => {
    const body = t.locator("[id^=beta-body-]");
    if (await body.getAttribute("hidden") !== null) {
      await t.locator("button.beta-tanda-toggle").click();
    }
    await expect(body).not.toHaveAttribute("hidden");
  };
  await ensureOpen(primera);
  await ensureOpen(segunda);

  // Solo los abiertos tienen «Va bien». Tras marcarlos se encogen a .beta-item-done (sin ese botón),
  // así que NO se itera por índice fijo — flaky en CI 4.19.55 (mismo patrón que .last() suelto).
  const marcarTodosVaBien = async (t) => {
    for (;;) {
      const btn = t.locator(".beta-item:not(.beta-item-done) button", { hasText: /Va bien/i }).first();
      if (await btn.count() === 0) break;
      await btn.click();
    }
  };
  await marcarTodosVaBien(primera);
  await expect(primera.getByRole("button", { name: /Aprobar esta tanda/i })).toBeEnabled();

  // Y en la SEGUNDA se marca un fallo. Lo que importa: la primera sigue aprobable.
  await segunda.locator(".beta-item:not(.beta-item-done) button", { hasText: /Falla/i }).first().click();
  await expect(segunda.getByRole("button", { name: /Aprobar esta tanda/i })).toBeDisabled();
  await expect(primera.getByRole("button", { name: /Aprobar esta tanda/i })).toBeEnabled();
  await expect(segunda).toContainText(/arréglalo antes de aprobar/i);
});

test("cada tanda lleva su cuenta propia, no la de la beta entera", async ({ page }) => {
  await abrirRevisionBeta(page);
  await page.evaluate(() => { CONFIG.APP_VERSION = RELEASE_NOTES[0].v + ".7"; });
  const prev = await conTandasDePrueba(page);
  const panel = await conProduccionEn(page, prev);
  // createRoot puede seguir montando el panel. Las dos tandas sembradas tienen dos
  // puntos cada una, aunque un count() inmediato todavía devuelva cero.
  const tandas = panel.locator(".beta-tanda");
  await expect(tandas).toHaveCount(2);
  const primera = tandas.nth(0), segunda = tandas.nth(1);
  await expect(primera.locator(".beta-item")).toHaveCount(2);
  await expect(segunda.locator(".beta-item")).toHaveCount(2);
  await expect(primera.locator(".beta-tanda-n")).toHaveText("0/2");
  await expect(segunda.locator(".beta-tanda-n")).toHaveText("0/2");
  await primera.locator(".beta-item").nth(0).getByRole("button", { name: /Va bien/i }).click();
  await expect(primera.locator(".beta-tanda-n")).toHaveText("1/2");

  // Marcar en la primera no puede mover el contador de la segunda.
  await expect(segunda.locator(".beta-tanda-n")).toHaveText("0/2");
});

/* EL «0/26» DE AJUSTES CUANDO YA HABÍA MARCADO COSAS (bug suyo, 2026-08-01: «me sale revisar
 * esta beta 0/26 cuando ya he aceptado o rechazado cosas, me tendría que salir conforme voy
 * poniendo»). La fila de Ajustes leía `_betaReview_`+versión BASE («4.13.0»), una clave que el
 * panel NUNCA escribe — el panel siempre guarda por COMPILACIÓN exacta («4.13.0.11»). La fila
 * leía aire y enseñaba 0 pasara lo que pasara. `betaMarksCount` es la función que ahora usan LOS
 * DOS sitios (fila y panel), así que blindar la función blinda a ambos a la vez. */
test("betaMarksCount cuenta lo marcado en ESTA compilación (no la versión base)", async ({ page }) => {
  await abrirRevisionBeta(page);
  await seedImplicitChecklist(page, { minItems: 3 });
  // Hace falta una nota con ≥3 puntos que SÍ viaje en el bundle (tope 20).
  await page.evaluate(() => {
    const base = (RELEASE_NOTES || []).find(function (n) {
      return betaChecklist(n.v).items.length >= 3;
    });
    CONFIG.APP_VERSION = (base ? base.v : RELEASE_NOTES[0].v) + ".11";
  });
  const r0 = await page.evaluate(() => betaMarksCount(betaChecklist(CONFIG.APP_VERSION)));
  expect(r0.n, "arranca en 0 sin nada marcado").toBe(0);
  expect(r0.tot).toBeGreaterThanOrEqual(3);

  await page.evaluate(() => {
    const items = betaChecklist(CONFIG.APP_VERSION).items;
    // Esto es EXACTAMENTE lo que escribe `save()` dentro del panel al marcar un punto: por
    // índice, bajo la clave de la COMPILACIÓN completa — la que la fila vieja no leía.
    store.set("_betaReview_" + CONFIG.APP_VERSION, { 0: "ok", 1: "ko", 2: "na" });
    void items;
  });
  const r1 = await page.evaluate(() => betaMarksCount(betaChecklist(CONFIG.APP_VERSION)));
  expect(r1.n, "la fila tiene que contar los 3 marcados, no seguir en 0").toBe(3);
});

test("betaMarksCount hereda lo aprobado de una compilación anterior, aunque cambie el número", async ({ page }) => {
  await abrirRevisionBeta(page);
  await seedImplicitChecklist(page, { minItems: 3 });
  await page.evaluate(() => {
    const base = (RELEASE_NOTES || []).find(function (n) {
      return betaChecklist(n.v).items.length >= 3;
    });
    CONFIG.APP_VERSION = (base ? base.v : RELEASE_NOTES[0].v) + ".10";
  });
  await page.evaluate(() => {
    const items = betaChecklist(CONFIG.APP_VERSION).items;
    store.set("_betaReviewOk", { [items[0]]: "ok", [items[1]]: "ko" });
  });
  // Compilación NUEVA, mismo texto de puntos: la cuenta tiene que seguir viendo esos dos.
  await page.evaluate(() => {
    CONFIG.APP_VERSION = mcVerBase(CONFIG.APP_VERSION) + ".11";
  });
  const r = await page.evaluate(() => betaMarksCount(betaChecklist(CONFIG.APP_VERSION)));
  expect(r.n).toBeGreaterThanOrEqual(2);
});

/* ─────────────────────────────────────────────────────────────────────────────
   PROBAR SIN BUSCAR NADA (petición suya del 2026-09-10)
   Dos quejas suyas, del mismo día y del mismo sitio:
   · «las que se aprueban se encogen, las que se rechazan también se deberían poder encoger»
   · «si estoy haciendo pruebas en 1, no quiero tener que bajar hasta abajo del todo para dar la
      siguiente y así sucesivamente [...] tengo que estar leyendo porque no me lo aprendo todo de
      memoria, te lo juro que me muero»
   No son estética: con 21 tandas esperando veredicto, el panel es lo que le impide dárnoslos.
   ───────────────────────────────────────────────────────────────────────────── */

/** Deja el panel montado con dos tandas de mentira (A y B, dos puntos cada una). */
async function panelConDosTandas(page) {
  await abrirRevisionBeta(page);
  await page.evaluate(() => {
    window.__betaReports = [];
    cloud.betaReport = function (p) { window.__betaReports.push(p); return Promise.resolve(); };
    const k = "_betaReview_" + CONFIG.APP_VERSION;
    try { localStorage.removeItem(k); localStorage.removeItem(k + "_v"); localStorage.removeItem(k + "_n"); } catch (e) {}
    try { localStorage.removeItem("_betaReviewOk"); localStorage.removeItem("_betaReviewNotas"); } catch (e) {}
  });
  const prod = await conTandasDePrueba(page);
  const panel = await conProduccionEn(page, prod);
  await expect(panel).toBeVisible();
  return panel;
}

test("una tanda RECHAZADA se encoge igual que una aprobada", async ({ page }) => {
  const panel = await panelConDosTandas(page);
  const a = panel.locator(".beta-tanda").first();
  await expect(a.locator(".beta-tanda-toggle")).toHaveAttribute("aria-expanded", "true");

  // Un fallo y a reportar: es el camino que antes dejaba la tanda abierta estorbando.
  await a.locator(".beta-item").first().getByRole("button", { name: /Falla/i }).click();
  await a.getByRole("button", { name: /Reportar .* fallo/i }).click();
  await expect(a).toContainText(/⛔ rechazada/i);

  await expect(a.locator(".beta-tanda-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(a.locator(".beta-item").first()).toBeHidden();

  // Y se puede volver a abrir para repasar lo que escribió, sin mandar otro parte.
  await a.locator(".beta-tanda-toggle").click();
  await expect(a.locator(".beta-tanda-toggle")).toHaveAttribute("aria-expanded", "true");
  expect(await page.evaluate(() => window.__betaReports.length)).toBe(1);
  expect(await page.evaluate(() => window.__betaReports[0].verdict)).toBe("rejected");
});

test("el punto que va bien se encoge a una línea y el ✗ NO (lleva su comentario debajo)", async ({ page }) => {
  const panel = await panelConDosTandas(page);
  const a = panel.locator(".beta-tanda").first();

  // Punto 1: ✓ → se encoge. Sigue leyéndose su texto, pero ya no ocupa media pantalla.
  await a.locator(".beta-item").first().getByRole("button", { name: /Va bien/i }).click();
  const p1 = a.locator(".beta-item").first();
  await expect(p1).toHaveClass(/beta-item-done/);
  await expect(p1).toContainText("Punto A1");
  await expect(p1.getByRole("button", { name: /Va bien/i })).toHaveCount(0);

  // Punto 2 sigue entero y es el único con botones: es el que le toca probar.
  const p2 = a.locator(".beta-item").nth(1);
  await expect(p2).not.toHaveClass(/beta-item-done/);
  await expect(p2.getByRole("button", { name: /Va bien/i })).toBeVisible();

  /* Un ✗ NO se encoge: debajo tiene «¿qué pasa exactamente?», y esconderlo sería tragarse lo
     único que hace útil un rechazo. Este es el caso que más caro sale si se hace mal. */
  await p2.getByRole("button", { name: /Falla/i }).click();
  await expect(a.locator(".beta-item").nth(1)).not.toHaveClass(/beta-item-done/);
  await expect(a.locator(".beta-item").nth(1).locator("input[placeholder*='exactamente']")).toBeVisible();
});

test("un punto encogido se vuelve a abrir para repasarlo, y se cierra otra vez", async ({ page }) => {
  const panel = await panelConDosTandas(page);
  const a = panel.locator(".beta-tanda").first();
  await a.locator(".beta-item").first().getByRole("button", { name: /Va bien/i }).click();
  await expect(a.locator(".beta-item").first()).toHaveClass(/beta-item-done/);

  await a.locator(".beta-item").first().click();
  const abierto = a.locator(".beta-item").first();
  await expect(abierto).not.toHaveClass(/beta-item-done/);
  // Repasar no cambia el veredicto del punto: sigue en ✓.
  await expect(abierto.getByRole("button", { name: /Va bien/i })).toBeVisible();
  expect(await page.evaluate(() => store.get("_betaReview_" + CONFIG.APP_VERSION))).toEqual({ 0: "ok" });

  await abierto.getByRole("button", { name: /Volver a encogerlo/i }).click();
  await expect(a.locator(".beta-item").first()).toHaveClass(/beta-item-done/);
});

test("«no lo puedo probar» también encoge; desmarcar vuelve a abrir el punto", async ({ page }) => {
  const panel = await panelConDosTandas(page);
  const a = panel.locator(".beta-tanda").first();
  await a.locator(".beta-item").first().getByRole("button", { name: /No lo puedo probar/i }).click();
  await expect(a.locator(".beta-item").first()).toHaveClass(/beta-item-done/);

  // Desmarcar (segundo toque sobre el mismo botón) devuelve el punto a la cola de pendientes.
  await a.locator(".beta-item").first().click();
  await a.locator(".beta-item").first().getByRole("button", { name: /No lo puedo probar/i }).click();
  expect(await page.evaluate(() => store.get("_betaReview_" + CONFIG.APP_VERSION))).toEqual({});
  await expect(a.locator(".beta-item").first()).not.toHaveClass(/beta-item-done/);
});

/* VOLVER AL MISMO SITIO DESPUÉS DE PROBAR
   La otra mitad de su queja, y la que no se ve leyendo el panel: para probar un punto TIENE que
   salir de la app, y Android le mata la WebView mientras paga o mira el widget. Sin esto, cada
   vuelta aterriza en Inicio y hay que rehacer Ajustes → Revisar la beta → bajar. */

test("salir a probar y volver: el panel se reabre solo y a la misma altura", async ({ page }) => {
  await panelConDosTandas(page);
  /* Estaba leyendo por la mitad cuando Android le mató la app.
     El DEDO va primero a posta (16/9): desde 4.24.4 la marca la pone `pointerdown`, no el scroll
     a secas, porque restaurar la altura dispara `scroll` sin que él toque nada y eso reabría
     Ajustes en bucle. Aquí se simula a una persona leyendo, así que hay dedo. */
  await page.locator(".beta-review").dispatchEvent("pointerdown");
  await page.evaluate(() => {
    const w = document.querySelector(".beta-review");
    w.scrollTop = 240;
    w.dispatchEvent(new Event("scroll"));
  });
  expect(await page.evaluate(() => localStorage.getItem("_betaPanelAbierto"))).not.toBeNull();
  expect(await page.evaluate(() => Number(localStorage.getItem("_betaPanelScroll")))).toBeGreaterThan(0);
  expect(await page.evaluate(() => betaDebeReabrirse())).toBe(true);
});

test("cerrar el panel A PROPÓSITO no lo reabre la próxima vez", async ({ page }) => {
  const panel = await panelConDosTandas(page);
  await panel.locator(".sub-push-h .back").click();
  expect(await page.evaluate(() => localStorage.getItem("_betaPanelAbierto"))).toBeNull();
  expect(await page.evaluate(() => betaDebeReabrirse())).toBe(false);
});

test("la marca caduca: si vuelve al día siguiente entra en su app, no en el panel", async ({ page }) => {
  await abrirRevisionBeta(page);
  // Salió hace tres horas: eso ya no es «he salido a probar», es otro día de su vida.
  expect(await page.evaluate(() => {
    localStorage.setItem("_betaPanelAbierto", String(Date.now() - 3 * 60 * 60 * 1000));
    return betaDebeReabrirse();
  })).toBe(false);
  expect(await page.evaluate(() => {
    localStorage.setItem("_betaPanelAbierto", String(Date.now() - 5 * 60 * 1000));
    return betaDebeReabrirse();
  })).toBe(true);
});


/* Tras promocionar solo Deudas, las otras pruebas deben seguir visibles en la beta. */
test("producción 4.26.67 conserva las siete tandas pendientes", async ({ page }) => {
  await abrirRevisionBeta(page,undefined,true);
  await page.evaluate(() => { CONFIG.APP_VERSION = "4.26.70.2"; });
  const panel = await conProduccionEn(page, "4.26.67");
  await expect(panel.locator(".beta-tanda")).toHaveCount(7);
  for (const title of ["Arranque con poca conexión", "Ayuda de Mi ciclo", "Widget después de reabrir", "Gasto del widget tras una compra", "Clasificación de gastos bancarios", "Banco del widget", "Widget con la app cerrada"]) {
    await expect(panel.locator(".beta-tanda-t").filter({ hasText: title })).toHaveCount(1);
  }
  await expect(panel).not.toContainText("Deudas terminadas");
  await expect(panel).not.toContainText("Abrir cuotas de deuda");
  await expect(panel).not.toContainText("Diagnósticos más privados");
  await expect(panel).not.toContainText("Inicio, Gastos y nómina");
  await expect(panel).not.toContainText("Saldo con nómina adelantada");
  await expect(panel).not.toContainText("Presupuesto por día de cobro");
  await expect(panel).not.toContainText("Balance de ingresos en Mi ciclo");
  await expect(panel).not.toContainText("Inicio y Mi ciclo");
  await expect(panel).toContainText("En la próxima compra habitual");
});

test("guion de recibos71 retirado en favor de74 conserva las siete pendientes", async ({ page }) => {
  await abrirRevisionBeta(page,undefined,true);
  await page.evaluate(() => { CONFIG.APP_VERSION = "4.26.71.1"; });
  const panel = await conProduccionEn(page, "4.26.67");
  await expect(panel.locator(".beta-tanda")).toHaveCount(7);
  await expect(panel).not.toContainText("Recibos pagados y vencidos");
  for(const title of ["Arranque con poca conexión", "Ayuda de Mi ciclo", "Widget después de reabrir", "Gasto del widget tras una compra", "Clasificación de gastos bancarios", "Banco del widget", "Widget con la app cerrada"]){
    await expect(panel.locator(".beta-tanda-t").filter({hasText:title})).toHaveCount(1);
  }
  await expect(panel).not.toContainText("Deudas terminadas");
});

test("Inicio73 conserva sus pruebas tras trasladar el guion de recibos a74", async ({ page }) => {
  await abrirRevisionBeta(page,undefined,true);
  await page.evaluate(() => { CONFIG.APP_VERSION = "4.26.73.1"; });
  const panel = await conProduccionEn(page, "4.26.67");
  await expect(panel.locator(".beta-tanda")).toHaveCount(8);
  for(const title of ["Presupuesto mensual de Inicio", "Arranque con poca conexión", "Ayuda de Mi ciclo", "Widget después de reabrir", "Gasto del widget tras una compra", "Clasificación de gastos bancarios", "Banco del widget", "Widget con la app cerrada"]){
    await expect(panel.locator(".beta-tanda-t").filter({hasText:title})).toHaveCount(1);
  }
  await expect(panel).not.toContainText("Deudas terminadas");
  await expect(panel).not.toContainText("Inicio y Mi ciclo");
});
test("corrección74 conserva todas las tandas y muestra una sola prueba de recibos", async ({ page }) => {
  await abrirRevisionBeta(page,undefined,true);
  await page.evaluate(() => { CONFIG.APP_VERSION = "4.26.74.1"; });
  const panel=await conProduccionEn(page,"4.26.67");
  await expect(panel.locator(".beta-tanda")).toHaveCount(9);
  const gas=panel.locator(".beta-tanda").filter({has:page.locator(".beta-tanda-t",{hasText:"Recibos pagados y vencidos"})});
  await expect(gas).toHaveCount(1);
  await expect(gas).toContainText("Paga un recibo");
  await expect(panel).toContainText("Presupuesto mensual de Inicio");
  for(const title of ["Arranque con poca conexión","Ayuda de Mi ciclo","Widget después de reabrir","Gasto del widget tras una compra","Clasificación de gastos bancarios","Banco del widget","Widget con la app cerrada"]){
    await expect(panel.locator(".beta-tanda-t").filter({hasText:title})).toHaveCount(1);
  }
});

/* 30/9: aprobó las cinco nativas tres veces porque cada promoción web las movía de versión.
   Su móvil guarda el parte como «4.26.67/id»; en 4.26.68 el panel debe reconocerlo. */
const NATIVAS = ["Widget después de reabrir", "Gasto del widget tras una compra", "Clasificación de gastos bancarios", "Banco del widget", "Widget con la app cerrada"];

async function panelRevisionExacta(page, lang, scenario, delayMs) {
  await abrirRevisionBeta(page);
  await page.evaluate(async ({lang,scenario}) => {
    await ensureLangPack(lang); CURLANG=lang;
    CONFIG.APP_VERSION="9.9.3.1";
    const g={id:"revision", t:"Revisión sintética", items:{es:["1. Comprobar A","2. Comprobar B"]},
      codigo:"a".repeat(64),web:"b".repeat(64),native:"c".repeat(64),apk:51};
    const old=betaHuella(g.id,g.t,g.items.es,1,g.codigo);
    if(scenario==="changed") { g.codigoDesde=g.codigo; g.revisionesDesde={web:g.web,native:g.native}; g.native="e".repeat(64); g.codigo="d".repeat(64); }
    RELEASE_NOTES=[{v:"9.9.3",t:"Escenario",tandas:[g],items:{es:[]}}];
    window._mcProdApk=9999;
    window._mcProdEntregas={web:{revision:g.web}};
    window._mcProdApkRevisiones={revision:"otra-revision"};
    const verdict=scenario==="rejected"?"rejected":"approved";
    store.set("_betaReview_9.9.2.1_v",{_h:1,["h:"+old]:{verdict,at:100}});
    store.set("_betaReviewOk",{"1. Comprobar A":"ok","2. Comprobar B":"ok"});
    store.set("_betaMarksHuella",{"1. Comprobar A":old,"2. Comprobar B":old});
    window.__betaReports=[];
    cloud.betaReport=p => { window.__betaReports.push(mcBetaLog(p)); return Promise.resolve(); };
  },{lang,scenario});
  return conProduccionEn(page,"9.9.9",delayMs);
}

// 22/12/2026: la versión de producción llega con el panel ya abierto y cambia el id de cada tanda
// («id» pasa a «versión/id»). La que él había desplegado se replegaba sola bajo el dedo.
test("una tanda desplegada a mano sigue abierta cuando llega la versión de producción", async ({page}) => {
  const panel=await panelRevisionExacta(page,"es","approved","a mano");
  const cabeza=panel.locator(".beta-tanda-toggle");
  await expect(cabeza).toHaveAttribute("aria-controls","beta-body-revision");
  await expect(cabeza).toHaveAttribute("aria-expanded","false");
  await cabeza.click();
  await expect(cabeza).toHaveAttribute("aria-expanded","true");
  await page.evaluate(() => window.__llegaProd.forEach(f => f()));
  await expect(cabeza).toHaveAttribute("aria-controls","beta-body-9.9.3/revision");
  await expect(cabeza).toHaveAttribute("aria-expanded","true");
  await expect(panel.getByRole("button",{name:/Cambiar de opinión/})).toBeVisible();
});

for(const lang of ["es","en","ca"]) for(const verdict of ["approved","rejected"]){
  test(`Metas94: conserva el parte real87 sin aprobar la revisión nueva (${lang}, ${verdict})`,async({page})=>{
    const {execFileSync}=await import("node:child_process");
    // Leemos la revisión publicada, no una huella inventada igualada a la revisión nueva.
    const previous=JSON.parse(execFileSync("git",["-c","safe.directory="+process.cwd(),"show","bc432fdbaa79c9661b888a5c7a054d18bed63e19:public/release-notes.json"],{encoding:"utf8"}));
    const note=previous.find(n=>n.v==="4.26.87");
    const old=note.tandas.find(g=>g.id==="inc-0310-01-meta-regla");
    await abrirRevisionBeta(page,lang,true);
    const record=await page.evaluate(({note,old,verdict})=>{
      CONFIG.APP_VERSION="4.26.94.1";
      const current=RELEASE_NOTES.find(n=>n.v==="4.26.94").tandas.find(g=>g.id===old.id);
      const fingerprint=betaHuella(old.id,rnT(old.t,"es"),rnItems(old,"es"),old.rev||1,old.codigo);
      const record={_h:1,["h:"+fingerprint]:{verdict,at:100}};
      store.set("_betaReview_4.26.87.1_v",record);
      const marks={}, identities={};
      rnItems(old,"es").forEach(it=>{marks[it]="ok";identities[it]=fingerprint;});
      store.set("_betaReviewOk",marks);store.set("_betaMarksHuella",identities);
      window._mcProdEntregas=null;window._mcProdApk=48;window._mcProdApkRevisiones=null;
      const preserved=RELEASE_NOTES.find(n=>n.v==="4.26.87");
      return {record,fingerprint,currentCode:current.codigo,oldCode:old.codigo,
        history:current.historial,aliases:current.desde||[],oldText:preserved.t,oldItems:preserved.items};
    },{note,old,verdict});
    expect(record.currentCode).not.toBe(record.oldCode);
    expect(record.history).toEqual(["4.26.87/inc-0310-01-meta-regla"]);
    expect(record.aliases).toEqual([]);
    expect(record.oldText).toEqual(note.t);expect(record.oldItems).toEqual(note.items);
    const panel=await conProduccionEn(page,"4.26.86");
    const row=panel.locator(".beta-tanda").filter({has:page.locator(".beta-tanda-t",{hasText:"Reglas de Metas: descuento y aportación al guardar"})});
    await expect(row).toHaveCount(1);
    await expect(row.locator(".beta-tanda-n")).toHaveText("0/3");
    await expect(row.getByRole("button",{name:/Aprobar esta tanda/})).toBeDisabled();
    expect(await page.evaluate(()=>store.get("_betaReview_4.26.87.1_v"))).toEqual(record.record);
  });
}

for(const lang of ["es","en","ca"]) {
  /* Hasta la 4.26.90 «Arranque con poca conexión» y «Ayuda de Mi ciclo» conservaban el OK porque su
     código era idéntico al aprobado. La 4.26.94 cambia el guardado del estado. «Ayuda de Mi ciclo»
     escribe estado: su web ya no es la aprobada y pide revisión nueva como las cinco nativas (la
     decisión anterior sigue en el historial; el store de 4.26.68 no se toca). «Arranque con poca
     conexión» no escribe estado: su código sigue siendo el aprobado y conserva el OK. */
  test(`revisión exacta: la fuente idéntica conserva OK; un cambio solo web y cinco web/nativos piden nueva revisión (${lang})`, async ({page}) => {
    await abrirRevisionBeta(page,lang,true);
    await sembrarAprobadasEn4267(page);
    await page.evaluate(async lang => { await ensureLangPack(lang); CURLANG=lang; CONFIG.APP_VERSION="4.26.76.1"; window._mcProdApk=48; window._mcProdEntregas=null; window._mcProdApkRevisiones=null; },lang);
    const panel=await conProduccionEn(page,"4.26.67");
    const before=await page.evaluate(()=>store.get("_betaReview_4.26.68.1_v"));
    const copy={es:{approved:"No necesitas aprobarla otra vez",unknown:"Entrega sin confirmar: web",native:"Pendiente de publicar: app Android"},en:{approved:"You do not need to approve it again",unknown:"Delivery unconfirmed: web",native:"Awaiting publication: Android app"},ca:{approved:"No cal que l’aprovis de nou",unknown:"Entrega sense confirmar: web",native:"Pendent de publicar: app Android"}}[lang];
    {
      const fila=panel.locator(".beta-tanda").filter({has:page.locator(".beta-tanda-t",{hasText:"Arranque con poca conexión"})});
      await expect(fila.locator(".beta-tanda-n")).toContainText("aprobada");
      await expect(fila.locator(".beta-tanda-estado")).toBeVisible();
      await expect(fila.locator(".beta-tanda-estado")).toContainText(copy.approved);
      await expect(fila.locator(".beta-tanda-entrega")).toBeVisible();
      await expect(fila.locator(".beta-tanda-entrega")).toContainText(copy.unknown);
      await expect(fila.locator(".hint").filter({hasText:/código cambió|code changed|codi ha canviat/})).toHaveCount(0);
    }
    for(const title of ["Ayuda de Mi ciclo"]) {
      const fila=panel.locator(".beta-tanda").filter({has:page.locator(".beta-tanda-t",{hasText:title})});
      await expect(fila).toHaveCount(1);
      await expect(fila.locator(".beta-tanda-n")).toHaveText(/^0\/\d+$/);
      await expect(fila.locator(".beta-tanda-n")).not.toContainText("aprobada");
      await expect(fila).not.toContainText(copy.approved);
      // Solo cambió su web: Android no aparece entre lo cambiado.
      const cambio=fila.locator(".hint").filter({hasText:/código cambió|code changed|codi ha canviat/});
      await expect(cambio).toContainText("web");
      await expect(cambio).not.toContainText("Android");
      await expect(fila.locator(".beta-tanda-entrega")).toBeVisible();
      await expect(fila.locator(".beta-tanda-entrega")).toContainText(copy.unknown);
    }
    // La guardia de nómina cambia el importador de TR; su OK anterior sigue en el historial.
    for(const title of NATIVAS) {
      const fila=panel.locator(".beta-tanda").filter({has:page.locator(".beta-tanda-t",{hasText:title})});
      await expect(fila.locator(".beta-tanda-n")).toHaveText(/^0\/\d+$/);
      await expect(fila.locator(".hint").filter({hasText:/código cambió|code changed|codi ha canviat/})).toContainText("web");
      await expect(fila.locator(".hint").filter({hasText:/código cambió|code changed|codi ha canviat/})).toContainText("Android");
      await expect(fila.getByRole("button",{name:/Aprobar esta tanda/})).toBeDisabled();
      await expect(fila.locator(".beta-tanda-entrega")).toContainText(copy.native);
      await expect(fila.locator(".beta-tanda-entrega")).toContainText(copy.unknown);
    }
    expect(await page.evaluate(()=>store.get("_betaReview_4.26.68.1_v"))).toEqual(before);
  });
  test(`entrega exacta: producción menor retira las siete tandas reales al llegar sus recibos (${lang})`, async ({page}) => {
    // El recibo sintético no puede competir con una consulta real que arrancó al abrir la app.
    await page.route("https://juanjoavila.github.io/Aely/**",route=>route.abort());
    await abrirRevisionBeta(page,lang,true);
    await page.evaluate(async()=>{ if(_mcProdVerCache) await _mcProdVerCache; });
    await sembrarAprobadasEn4267(page);
    await page.evaluate(async lang => {
      await ensureLangPack(lang);
      // Una lectura del panel de arranque aún pendiente no debe pisar después los recibos del mock.
      if(_mcProdVerCache) await _mcProdVerCache;
      CURLANG=lang; CONFIG.APP_VERSION=RELEASE_NOTES[0].v+".1";
      window._mcProdApk=48; window._mcProdEntregas=null;window._mcProdApkRevisiones=null;
      window._mcProdVersion=function(){ return new Promise(resolve=>{ window.__resolveDelivery=resolve; }); };
    },lang);
    const before=await page.evaluate(()=>store.get("_betaReview_4.26.68.1_v"));
    await page.evaluate(()=>{
      const h=document.createElement("div");h.id="e2e-beta-entrega";document.body.appendChild(h);
      ReactDOM.createRoot(h).render(React.createElement(BetaReviewPanel,{onClose:function(){},showToast:function(){}}));
    });
    const panel=page.locator("#e2e-beta-entrega .beta-review");
    await page.waitForFunction(()=>typeof window.__resolveDelivery==="function");
    await page.evaluate(()=>{
      window._mcProdEntregas={web:{},edge:{}};window._mcProdApkRevisiones={};
      betaChecklist(CONFIG.APP_VERSION,"4.26.67",48).tandas.filter(g=>["inc-2709-01-arranque-red","inc-2809-02-ayuda-ciclo","fin05-widget-reentrada","fin05-pago-cerrada","tr-descripcion-clasificacion","widget-banco","widget-app-cerrada"].includes(g.id.split("/").pop())).forEach(g=>{
        const id=g.id.split("/").pop();window._mcProdEntregas.web[id]=g.web;
        if(g.native) window._mcProdApkRevisiones[id]=g.native;
        if(g.edge) window._mcProdEntregas.edge[id]=g.edge;
      });
      window._mcProdApk=52;window.__resolveDelivery("4.26.67");
    });
    // Los recibos de las siete antiguas no entregan las tandas posteriores.
    const remaining=["ops-0410-panel-cola","inc-0310-gastos-sin-limite","inc-0310-broker-resultados","feature-0310-01-movilidad","inc-0310-01-meta-regla","inc-0210-02-categoria-elegida","feature-0210-01-gasolina-taxi","inc-0210-03-gastos-periodo","inc-0210-01-plan-cuota","beta-panel-veredictos","inc-2909-01-widget-periodo","inc-2909-03-retirada","inc-3009-nomina-anticipada","inc-2709-12-cyber-fab","inc-2709-14-preguntar","inc-2709-10-perfil","inc-3009-01-cargos","inc-2909-02-inicio-natural"];
    await expect(panel.locator(".beta-tanda")).toHaveCount(remaining.length);
    expect(await page.evaluate(()=>betaChecklist(CONFIG.APP_VERSION,"4.26.67",52).tandas.map(g=>g.id.split("/").pop()).sort())).toEqual(remaining.slice().sort());
    for(const title of ["Reglas de Metas: descuento y aportación al guardar","La categoría elegida no se deshace","Gastos y categorías del mismo periodo","Las cuotas cobradas dejan de estar pendientes","Las comprobaciones conservan su resultado","Widget: mes o Mi ciclo","Retiradas y presupuesto","Nómina sin adelantar el cobro","Botón + en Cyberpunk","Botón Preguntar","Perfil sin casillas gigantes","Recibos pagados y vencidos","Presupuesto mensual de Inicio"])
      await expect(panel.locator(".beta-tanda-t").filter({hasText:title})).toHaveCount(1);
    for(const title of NATIVAS.concat(["Arranque con poca conexión","Ayuda de Mi ciclo"]))
      await expect(panel.locator(".beta-tanda-t").filter({hasText:title})).toHaveCount(0);
    expect(await page.evaluate(()=>store.get("_betaReview_4.26.68.1_v"))).toEqual(before);
  });
  test(`revisión exacta: rechazo trasladado sigue vetando con producción mayor (${lang})`, async ({page}) => {
    const panel=await panelRevisionExacta(page,lang,"rejected");
    await expect(panel.locator(".beta-tanda")).toHaveCount(1);
    await expect(panel.locator(".beta-tanda-n")).toContainText("rechazada");
    await expect(panel).not.toContainText("ya pasó por aquí");
  });
  test(`revisión exacta: código nuevo exige puntos y veredicto nuevos (${lang})`, async ({page}) => {
    const panel=await panelRevisionExacta(page,lang,"changed");
    await expect(panel.locator(".beta-tanda-n")).toHaveText("0/2");
    await expect(panel.getByRole("button",{name:/Aprobar esta tanda/})).toBeDisabled();
    await expect(panel).not.toContainText("✅ aprobada");
    await expect(panel.locator(".hint").filter({hasText:/código cambió|code changed|codi ha canviat/})).toContainText("Android");
  });
  test(`revisión exacta: retirar se registra en servidor y conserva OK si falla (${lang})`, async ({page}) => {
    const panel=await panelRevisionExacta(page,lang,"approved");
    await panel.locator(".beta-tanda-toggle").click();
    await page.evaluate(() => { cloud.betaReport=() => Promise.reject(new Error("fallo sintético")); });
    await panel.getByRole("button",{name:/Cambiar de opinión/}).click();
    await expect(panel.locator(".beta-tanda-n")).toContainText("aprobada");
    await page.evaluate(() => { cloud.betaReport=p => { window.__betaReports.push(mcBetaLog(p)); return Promise.resolve(); }; });
    await panel.getByRole("button",{name:/Cambiar de opinión/}).click();
    await expect(panel.getByRole("button",{name:/Aprobar esta tanda/})).toBeEnabled();
    const part=await page.evaluate(() => window.__betaReports.at(-1));
    expect(part.verdict).toBe("revoked");
    expect(part.huella).toMatch(/^[0-9a-f]{8}:[0-9a-f]{64}$/);
    await panel.getByRole("button",{name:/Empezar la revisión de cero/}).click();
    expect(await page.evaluate(h => store.get("_betaReview_9.9.3.1_v")["h:"+h].verdict,part.huella)).toBe("revoked");
    expect(await page.evaluate(() => betaVerdictFor(betaChecklist(CONFIG.APP_VERSION,"9.9.9",9999).tandas[0],
      [window.__betaReports.at(-1),{huella:window.__betaReports.at(-1).huella,verdict:"approved"}]))).toBeNull();
  });
}
async function sembrarAprobadasEn4267(page) {
  await page.evaluate(() => {
    CONFIG.APP_VERSION = "4.26.71.1";
    const pack = betaChecklist(CONFIG.APP_VERSION,"4.26.67",48);
    const partes = {}, marcas = {};
    pack.tandas.filter((g) => g.historial.length).forEach((g) => {
      partes[g.historial[0]] = "approved";
      rnItems(g, "es").forEach((it) => { marcas[it] = "ok"; });
    });
    store.set("_betaReview_4.26.68.1_v", partes);
    store.set("_betaReviewOk", marcas);
  });
}

test("las nativas conservan el historial y sus cinco cambios web exigen revisión nueva", async ({ page }) => {
  await abrirRevisionBeta(page,undefined,true);
  await sembrarAprobadasEn4267(page);
  const historial=await page.evaluate(() => store.get("_betaReview_4.26.68.1_v"));
  await page.evaluate(() => { CONFIG.APP_VERSION="4.26.75.1"; window._mcProdApk = 48; window._mcProdEntregas=null; });
  const panel = await conProduccionEn(page, "4.26.67");
  for (const title of NATIVAS) {
    const fila = panel.locator(".beta-tanda").filter({ has: page.locator(".beta-tanda-t", { hasText: title }) });
    await expect(fila.locator(".beta-tanda-n")).toHaveText(/^0\/\d+$/);
    await expect(fila.locator(".hint").filter({hasText:/código cambió|code changed|codi ha canviat/})).toContainText("web");
    await expect(fila.getByRole("button",{name:/Aprobar esta tanda/})).toBeDisabled();
  }
  expect(await page.evaluate(() => store.get("_betaReview_4.26.68.1_v"))).toEqual(historial);
  const recibos = panel.locator(".beta-tanda").filter({ has: page.locator(".beta-tanda-t", { hasText: "Recibos pagados y vencidos" }) });
  await expect(recibos.locator(".beta-tanda-n")).not.toContainText("aprobada");
});

test("producción web por delante no retira las nativas mientras la APK estable no las lleve", async ({ page }) => {
  await abrirRevisionBeta(page,undefined,true);
  await page.evaluate(() => { CONFIG.APP_VERSION = "4.26.71.1"; window._mcProdApk = 48; window._mcProdEntregas=null; });
  const panel = await conProduccionEn(page, "4.26.69");
  for (const title of NATIVAS) await expect(panel.locator(".beta-tanda-t").filter({ hasText: title })).toHaveCount(1);
  await expect(panel.locator(".beta-tanda-t").filter({ hasText: "Ayuda de Mi ciclo" })).toHaveCount(1);
  await expect(panel.locator(".beta-tanda-t").filter({ hasText: "Recibos pagados y vencidos" })).toHaveCount(0);
});

// R1/R2: una publicación completa y un arranque nuevo, conservando localStorage real.
// Los digests proceden de fuentes modificadas, no de un código inventado igual para A.
test.describe("persistencia81 con compilaciones aisladas",()=>{
  test.use({serviceWorkers:"block"});
for(const lang of ["es","en","ca"])for(const mode of ["texto repetido","sin marcas","sin red"]){
  test("persistencia81 "+lang+" · A aprobada, B ajena, actualizar y reiniciar · "+mode,async({page})=>{
    const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
    const unrelated=text=>text.replace("function widgetCoveredEvents(","function betaAjena81(){ return 27; }\nfunction widgetCoveredEvents(")
      .replace(/enabled\(\)\{\s*return\s*!!sb;?\s*\},/,m=>"betaAjena81(){ return 27; },\n    "+m)
      .replace(/name:sp\.name,\s*amount:useAmt/,m=>m+"+1");
    const changed=f=>unrelated(read(f));
    const id="inc-2909-02-inicio-natural",aBefore=betaRevision(id,read),aAfter=betaRevision(id,changed);
    expect(aAfter.codigo,"una entrega ajena mantiene las unidades de A").toBe(aBefore.codigo);
    const aRealChange=betaRevision(id,f=>changed(f).replace("const REC_GRACE=3;","const REC_GRACE=4;"));
    expect(aRealChange.codigo).not.toBe(aBefore.codigo);
    const bCode=betaRevision("ajena81",changed,undefined,{web:[{file:"src/modules/00-core.js",data:"cloud",members:["betaAjena81"]}],unidades:true});
    const shared="Volver a abrir y comprobar el resultado sintético";
    const a={id:id,t:{es:"A · comprobación anterior",en:"A · previous check",ca:"A · comprovació anterior"},items:{es:[shared],en:[shared],ca:[shared]},...aBefore};
    const b={id:"ajena81",t:{es:"B · entrega ajena",en:"B · unrelated delivery",ca:"B · entrega aliena"},items:{es:[shared],en:[shared],ca:[shared]},...bCode};
    const note=(v,tandas)=>({v:v,t:{es:"Ronda sintética",en:"Synthetic round",ca:"Ronda sintètica"},items:{es:[],en:[],ca:[]},tandas:tandas});
    const html=read("public/index.html");let phase=0, notesOffline=false, notesStale=false;
    const catalogFor=stage=>stage===0?[note("9.9.1",[a])]:[note("9.9.2",[b]),note("9.9.1",[{...a,...(stage===2?aRealChange:aAfter)}])];
    const catalogSha=stage=>crypto.createHash("sha256").update(JSON.stringify(catalogFor(stage))).digest("hex");
    await seedLoggedInDashboard(page,{__seedOnce:true,__seenVersion:"99.99.99",settings:{autoPrices:false,theme:"green",lang:lang}});
    await page.addInitScript(()=>{localStorage.setItem("_mcChannel","beta");localStorage.setItem("_seenVersion","99.99.99");});
    await page.addInitScript(()=>{ if(localStorage.getItem("__betaNoCrypto")==="1"){const c=window.crypto;Object.defineProperty(window,"crypto",{value:{getRandomValues:c.getRandomValues.bind(c),randomUUID:c.randomUUID&&c.randomUUID.bind(c)},configurable:true});} });
    await page.route("**/release-notes.json*",route=>notesOffline?route.abort():route.fulfill({contentType:"application/json",body:JSON.stringify(catalogFor(notesStale?1:phase))}));
    await page.route("**/",route=>route.fulfill({contentType:"text/html",body:resellar(html,(phase?unrelated(html):html).replace(/_rnSha="[0-9a-f]{64}"/,'_rnSha="'+catalogSha(phase)+'"').replace("const REC_GRACE=3;",phase===2?"const REC_GRACE=4;":"const REC_GRACE=3;").replace('<head>','<head><script>localStorage.setItem("_seenVersion","9.9.'+(phase?"2":"1")+'");window.__e2eNewsSeenVersion="9.9.'+(phase?"2":"1")+'";</script>').replace(SELLO_RE,'APP_VERSION: "9.9.'+(phase?"2":"1")+'.'+(phase===2?"2":"1")+'"'))}));
    const mount=async()=>{
      await expect(page.locator(".botnav")).toBeVisible({timeout:15_000});await page.waitForFunction(()=>!document.getElementById("mc-load"));await dismissNews(page);await expect(page.locator(".wn-panel")).toHaveCount(0);
      const head=await page.evaluate(()=>ensureReleaseNotes().then(arr=>({v:arr[0]&&arr[0].v,url:releaseNotesUrl(),version:CONFIG.APP_VERSION})));
      expect(head).toMatchObject({v:phase?"9.9.2":"9.9.1",version:phase===2?"9.9.2.2":phase?"9.9.2.1":"9.9.1.1"});
      await page.evaluate(async()=>{if(_mcProdVerCache)await _mcProdVerCache;window._mcProdEntregas=null;window._mcProdApkRevisiones=null;window._mcProdApk=0;window.__betaReports=[];cloud.betaReport=p=>{window.__betaReports.push(p);return Promise.resolve();};});
      return conProduccionEn(page,mode==="sin red"?null:"9.9.0");
    };
    await page.goto("/");let panel=await mount();
    let rowA=panel.locator(".beta-tanda").filter({has:page.locator(".beta-tanda-t",{hasText:"A ·"})});
    await rowA.getByRole("button",{name:/Va bien/}).click();await rowA.getByRole("button",{name:/Aprobar esta tanda/}).click();
    await expect(rowA.locator(".beta-tanda-n")).toContainText("aprobada");
    const oldVerdict=await page.evaluate(()=>store.get("_betaReview_"+CONFIG.APP_VERSION+"_v"));
    if(mode==="sin marcas")await page.evaluate(()=>["_betaReviewMarks","_betaReviewOk","_betaMarksHuella"].forEach(k=>store.del(k)));
    phase=1;await page.reload();panel=await mount();
    rowA=panel.locator(".beta-tanda").filter({has:page.locator(".beta-tanda-t",{hasText:"A ·"})});
    const rowB=panel.locator(".beta-tanda").filter({has:page.locator(".beta-tanda-t",{hasText:"B ·"})});
    await expect(panel.locator(".beta-tanda")).toHaveCount(2);
    await expect(rowA.locator(".beta-tanda-toggle")).toHaveAttribute("aria-expanded","false");
    await expect(rowA.locator(".beta-tanda-n")).toContainText("aprobada");
    await expect(rowB.locator(".beta-tanda-toggle")).toHaveAttribute("aria-expanded","true");
    await expect(rowB.getByRole("button",{name:/Aprobar esta tanda/})).toBeDisabled();
    await expect(rowA.locator(".beta-tanda-entrega")).toContainText(/Entrega sin confirmar|Delivery unconfirmed|Entrega sense confirmar/);
    await rowB.getByRole("button",{name:/Falla/}).click();await rowB.locator("input").fill("Fallo sintético exclusivo de B");
    if(mode==="sin red")notesOffline=true;
    await page.reload();panel=await mount();
    rowA=panel.locator(".beta-tanda").filter({has:page.locator(".beta-tanda-t",{hasText:"A ·"})});
    await expect(rowA.locator(".beta-tanda-n")).toContainText("aprobada");
    await expect(rowA.locator(".beta-tanda-toggle")).toHaveAttribute("aria-expanded","false");
    await expect(panel.locator(".beta-tanda").filter({hasText:"B ·"}).locator("input")).toHaveValue("Fallo sintético exclusivo de B");
    expect(await page.evaluate(()=>store.get("_betaReview_9.9.1.1_v"))).toEqual(oldVerdict);
    if(mode==="sin red"){
      // Sin WebCrypto ni siquiera una caché antes válida acredita la compilación.
      await page.evaluate(()=>localStorage.setItem("__betaNoCrypto","1"));await page.reload();
      await expect(page.locator(".botnav")).toBeVisible();await page.waitForFunction(()=>!document.getElementById("mc-load"));
      expect(await page.evaluate(()=>ensureReleaseNotes().then(arr=>arr.length))).toBe(0);
      panel=await conProduccionEn(page,null);
      await expect(panel).toContainText(/Comprobaciones sin confirmar|Checks are unconfirmed|Comprovacions sense confirmar/);
      await expect(panel.locator(".beta-tanda")).toHaveCount(0);
      expect(await page.evaluate(()=>store.get("_betaReview_9.9.1.1_v"))).toEqual(oldVerdict);
      await page.evaluate(()=>localStorage.removeItem("__betaNoCrypto"));await page.reload();panel=await mount();
      rowA=panel.locator(".beta-tanda").filter({hasText:"A ·"});
    }
    await rowA.locator(".beta-tanda-toggle").click();await rowA.getByRole("button",{name:/Cambiar de opinión/}).click();
    await expect(rowA.getByRole("button",{name:/Aprobar esta tanda/})).toBeVisible();
    await page.reload();panel=await mount();
    rowA=panel.locator(".beta-tanda").filter({hasText:"A ·"});await expect(rowA.locator(".beta-tanda-n")).not.toContainText("aprobada");
    // Un rechazo posterior tampoco puede desaparecer al reiniciar.
    const item=rowA.locator(".beta-item").first();if(await item.getByRole("button",{name:/Falla/}).count()===0)await item.click();
    await item.getByRole("button",{name:/Falla/}).click();await rowA.getByRole("button",{name:/Reportar/}).click();
    await page.reload();panel=await mount();rowA=panel.locator(".beta-tanda").filter({hasText:"A ·"});
    await expect(rowA.locator(".beta-tanda-n")).toContainText("rechazada");
    phase=2;
    if(mode==="sin red"){
      notesOffline=true;await page.reload();
      await expect(page.locator(".botnav")).toBeVisible();await page.waitForFunction(()=>!document.getElementById("mc-load"));
      expect(await page.evaluate(()=>ensureReleaseNotes().then(arr=>arr.length))).toBe(0);
      panel=await conProduccionEn(page,null);
      await expect(panel).toContainText(/Comprobaciones sin confirmar|Checks are unconfirmed|Comprovacions sense confirmar/);
      await expect(panel.locator(".beta-tanda")).toHaveCount(0);
      expect(await page.evaluate(()=>store.get("_betaReview_9.9.1.1_v"))).toEqual(oldVerdict);
      // El SW puede responder bien con notas antiguas: la nueva compilación debe rechazarlas.
      notesOffline=false;notesStale=true;await page.reload();
      await expect(page.locator(".botnav")).toBeVisible();await page.waitForFunction(()=>!document.getElementById("mc-load"));
      expect(await page.evaluate(()=>ensureReleaseNotes().then(arr=>arr.length))).toBe(0);
      panel=await conProduccionEn(page,null);
      await expect(panel).toContainText(/Comprobaciones sin confirmar|Checks are unconfirmed|Comprovacions sense confirmar/);
      await expect(panel.locator(".beta-tanda")).toHaveCount(0);
      expect(await page.evaluate(()=>localStorage.getItem("_rnBetaRound_9.9.2.2"))).toBeNull();
      expect(await page.evaluate(()=>store.get("_betaReview_9.9.1.1_v"))).toEqual(oldVerdict);
      // Novedades comparte la verificación y ofrece recuperación sin reiniciar la app.
      await page.evaluate(()=>{const h=document.createElement("div");h.id="e2e-notes-retry";document.body.appendChild(h);const root=ReactDOM.createRoot(h);root.render(React.createElement(WhatsNew,{onClose:function(){ root.unmount();h.remove(); }}));});
      const news=page.locator(".wn-panel");
      await expect(news).toContainText(/No se han podido comprobar|could not be verified|No s’han pogut comprovar/);
      await expect(news).not.toContainText("…");
      notesStale=false;await news.getByRole("button",{name:/Probar otra vez|Try again|Tornar-ho a provar/}).click();
      await expect(news).toContainText("v9.9.2.2");
      await news.getByRole("button",{name:/Entendido|Got it|Entesos/}).click();
      await panel.getByRole("button",{name:/Probar otra vez|Try again|Tornar-ho a provar/}).click();
      await expect(panel.locator(".beta-tanda")).toHaveCount(2);
      expect(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("_rnBetaRound_")))).toEqual(["_rnBetaRound_9.9.2.2"]);
    }
    notesOffline=false;await page.reload();panel=await mount();rowA=panel.locator(".beta-tanda").filter({hasText:"A ·"});
    await expect(rowA.locator(".beta-tanda-toggle")).toHaveAttribute("aria-expanded","true");
    await expect(rowA.locator(".beta-tanda-n")).toHaveText("0/1");
    await expect(rowA.getByRole("button",{name:/Aprobar esta tanda/})).toBeDisabled();
    await panel.getByRole("button",{name:/Empezar la revisión de cero/}).click();
    await page.reload();panel=await mount();
    const resetB=panel.locator(".beta-tanda").filter({hasText:"B ·"});
    await resetB.getByRole("button",{name:/Falla/}).click();
    await expect(resetB.locator("input")).toHaveValue("");
    expect(await page.evaluate(h=>store.get("_betaReviewMarks")[h].notes,await page.evaluate(()=>betaChecklist(CONFIG.APP_VERSION,"9.9.0",0).tandas.find(g=>g.id.endsWith("ajena81")).huella))).toEqual({});
  });
}

});

for(const lang of ["es","en","ca"]) {
  test(`ronda mixta: conserva la checklist actual, modernas y comentarios con producción desconocida (${lang})`,async({page})=>{
    await abrirRevisionBeta(page,lang,true);
    const expected=await page.evaluate(async lang=>{
      await ensureLangPack(lang);CURLANG=lang;
      const ids=betaChecklist(RELEASE_NOTES[0].v+".1",null,48).tandas.map(g=>g.id.split("/").pop()).sort();
      RELEASE_NOTES.unshift({v:"4.26.99",t:{es:"Actual implícita",en:"Current implicit",ca:"Actual implícita"},items:{es:["1. A","2. B","3. C"],en:["1. A","2. B","3. C"],ca:["1. A","2. B","3. C"]}});
      CONFIG.APP_VERSION="4.26.99.1";window._mcProdApk=48;window._mcProdEntregas=null;window._mcProdApkRevisiones=null;
      window._mcProdVersion=()=>new Promise(resolve=>{window.__resolveMixed=resolve;});
      const host=document.createElement("div");host.id="e2e-mixed";document.body.appendChild(host);
      window.__mixedRoot=ReactDOM.createRoot(host);window.__mixedRoot.render(React.createElement(BetaReviewPanel,{onClose:function(){},showToast:function(){}}));
      return ids;
    },lang);
    expect(expected).toEqual(["ops-0410-panel-cola","inc-0310-gastos-sin-limite","inc-0310-broker-resultados","feature-0310-01-movilidad","inc-0310-01-meta-regla","inc-0210-02-categoria-elegida","feature-0210-01-gasolina-taxi","beta-panel-veredictos","fin05-pago-cerrada","fin05-widget-reentrada","inc-0210-01-plan-cuota","inc-0210-03-gastos-periodo","inc-2709-01-arranque-red","inc-2709-10-perfil","inc-2709-12-cyber-fab","inc-2709-14-preguntar","inc-2809-02-ayuda-ciclo","inc-2909-01-widget-periodo","inc-2909-02-inicio-natural","inc-2909-03-retirada","inc-3009-01-cargos","inc-3009-nomina-anticipada","tr-descripcion-clasificacion","widget-app-cerrada","widget-banco"].sort());
    const panel=page.locator("#e2e-mixed .beta-review"),row=panel.locator(".beta-tanda").filter({has:page.getByText("1. A",{exact:true})});
    await expect(panel.locator(".beta-tanda")).toHaveCount(expected.length+1);await expect(row).toHaveCount(1);
    await expect(row.locator(".beta-item")).toHaveCount(3);await expect(row.locator(".beta-tanda-n")).toHaveText("0/3");
    expect(await page.evaluate(()=>betaChecklist(CONFIG.APP_VERSION,null,48).tandas.map(g=>g.id.split("/").pop()).sort())).toEqual(expected.concat(["todo"]).sort());
    await row.locator(".beta-item").nth(0).getByRole("button",{name:/Va bien/}).click();
    await row.locator(".beta-item").nth(1).getByRole("button",{name:/No lo puedo probar/}).click();
    await row.locator(".beta-item").nth(2).getByRole("button",{name:/Falla/}).click();
    await row.locator("input").fill("Comentario sintético de la ronda mixta");
    await expect(row.locator(".beta-tanda-n")).toHaveText("3/3");
    await expect(row.getByRole("button",{name:/Reportar/})).toBeEnabled();await expect(row.getByRole("button",{name:/Aprobar esta/})).toBeDisabled();
    await page.waitForFunction(()=>typeof window.__resolveMixed==="function");await page.evaluate(()=>window.__resolveMixed("4.26.67"));
    await expect(panel.locator(".beta-tanda")).toHaveCount(expected.length+1);await expect(row).toHaveCount(1);
    await expect(row.locator(".beta-tanda-n")).toHaveText("3/3");await expect(row.locator("input")).toHaveValue("Comentario sintético de la ronda mixta");
    expect(await page.evaluate(()=>betaChecklist(CONFIG.APP_VERSION,"4.26.67",48).tandas.map(g=>g.id.split("/").pop()).sort())).toEqual(expected.concat(["todo"]).sort());
    // Una nota familiar sin puntos explícitos no vuelve a crear la revisión que acabamos de marcar.
    await page.evaluate(()=>{window.__mixedRoot.unmount();RELEASE_NOTES[0].tandas=[];window._mcProdVersion=()=>Promise.resolve(null);window.__mixedRoot=ReactDOM.createRoot(document.getElementById("e2e-mixed"));window.__mixedRoot.render(React.createElement(BetaReviewPanel,{onClose:function(){},showToast:function(){}}));});
    await expect(panel.locator(".beta-tanda")).toHaveCount(expected.length);await expect(row).toHaveCount(0);
    expect(await page.evaluate(()=>betaChecklist(CONFIG.APP_VERSION,null,48).tandas.map(g=>g.id.split("/").pop()).sort())).toEqual(expected);
  });
}



for(const lang of ["es","en","ca"])test(`contador activo: archivo109 no añade puntos ni fallos (${lang})`,async({page})=>{
  await abrirRevisionBeta(page,lang);
  const ref=JSON.parse(fs.readFileSync(new URL("../scripts/beta-archives.json",import.meta.url),"utf8")).refs["inc-0810-inicio-grafica-significado"];
  const historical=betaNotes([{v:ref.version,tandas:[ref.guion]}])[0];
  const current={id:"inicio-grafica-vuelve",t:{es:"Contador sintético"},items:{es:["1. Punto A","2. Punto B","3. Punto C"]},...betaRevision("inicio-grafica-vuelve")};
  const snapshot=await page.evaluate(({historical,current})=>{
    CONFIG.APP_VERSION="9.9.9.1";RELEASE_NOTES=[{v:"9.9.9",t:{es:"Caso de contador"},tandas:[current]},historical];
    const old=betaTandas(historical)[0],history={marks:{0:"ko"},notes:{0:"Fallo histórico conservado, sin sumar al contador"}};
    const decision={verdict:"rejected",at:200};
    store.set("_betaReview_9.9.9.1_v",{_h:1,["h:"+old.huella]:decision});
    store.set("_betaReviewMarks",{[old.huella]:history});
    window._mcProdEntregas={web:{},pruebas:{}};window._mcProdApk=52;window.__counterReports=[];
    cloud.betaReport=function(payload){window.__counterReports.push(payload);return Promise.resolve();};
    return {huella:old.huella,history,decision};
  },{historical,current});
  // Cada escenario consulta su propio panel; cambiar una global no desmonta el anterior.
  async function mountCounterPanel(){
    await page.evaluate(()=>{
      window._mcProdDeliveryChecked=true;window._mcProdVersion=()=>Promise.resolve(null);
      if(window.__counterRoot)window.__counterRoot.unmount();
      let host=document.getElementById("e2e-counter-own");
      if(!host){host=document.createElement("div");host.id="e2e-counter-own";document.body.appendChild(host);}
      window.__counterRoot=ReactDOM.createRoot(host);
      window.__counterRoot.render(React.createElement(BetaReviewPanel,{onClose:function(){},showToast:function(){}}));
    });
    return page.locator("#e2e-counter-own .beta-review");
  }
  const panel=await mountCounterPanel(),fresh=panel.locator('.beta-tanda:not([data-beta-historical="true"])'),old=panel.locator('.beta-tanda[data-beta-historical="true"]');
  const progress=panel.getByTestId("beta-active-progress");
  await expect(progress).toHaveText("0/3");
  await expect(fresh.locator(".beta-tanda-n")).toHaveText("0/3");
  expect(await page.evaluate(()=>betaMarksCount(betaChecklist(CONFIG.APP_VERSION,null,52)))).toEqual({n:0,tot:3});
  await expect(panel.getByRole("button",{name:"↺ Empezar la revisión de cero",exact:true})).toBeDisabled();
  await old.locator(".beta-tanda-toggle").click();
  await expect(old.locator(".beta-historical-note")).toHaveText(snapshot.history.notes[0]);
  await expect(old.locator(".beta-veredicto")).toHaveText({es:"⛔ Rechazada",en:"⛔ Rejected",ca:"⛔ Rebutjada"}[lang]);
  await expect(fresh.getByRole("button",{name:"✅ Aprobar esta tanda",exact:true})).toBeDisabled();
  await fresh.getByRole("button",{name:"✓ Va bien",exact:true}).nth(0).click();
  await expect(progress).toHaveText("1/3");
  await fresh.getByRole("button",{name:"✗ Falla",exact:true}).nth(0).click();
  await expect(progress).toHaveText("2/3");
  await fresh.getByRole("button",{name:"— No lo puedo probar",exact:true}).nth(1).click();
  await expect(progress).toHaveText("3/3");
  await expect(fresh.getByRole("button",{name:"✅ Aprobar esta tanda",exact:true})).toBeDisabled();
  await fresh.getByRole("button",{name:"✓ Va bien",exact:true}).nth(0).click();
  await expect(progress).toHaveText("3/3");
  await expect(fresh.getByRole("button",{name:"✅ Aprobar esta tanda",exact:true})).toBeEnabled();
  expect(await page.evaluate(()=>betaMarksCount(betaChecklist(CONFIG.APP_VERSION,null,52)))).toEqual({n:3,tot:3});
  await expect(panel).not.toContainText(/fallo que marcaste antes sigue aquí|punto viene ya marcado/);
  await expect(old.locator(".beta-historical-note")).toHaveText(snapshot.history.notes[0]);
  expect(await page.evaluate(h=>(store.get("_betaReviewMarks")||{})[h],snapshot.huella)).toEqual(snapshot.history);
  expect(await page.evaluate(()=>window.__counterReports.length)).toBe(0);
  await fresh.getByRole("button",{name:"✅ Aprobar esta tanda",exact:true}).click();
  await expect(fresh.locator(".beta-veredicto")).toContainText("Aprobada");
  const reports=await page.evaluate(()=>window.__counterReports);
  expect(reports).toHaveLength(1);
  expect(reports[0]).toMatchObject({tanda:"inicio-grafica-vuelve",probados:2,fallos:0,sinProbar:0,noProbable:1,heredados:0});
  expect(await page.evaluate(h=>(store.get("_betaReview_9.9.9.1_v")||{})["h:"+h],snapshot.huella)).toEqual(snapshot.decision);
  expect(await page.evaluate(h=>(store.get("_betaReviewMarks")||{})[h],snapshot.huella)).toEqual(snapshot.history);
  expect(await page.evaluate(()=>localStorage.getItem(BETA_ABIERTO_KEY))).toBeNull();
  // Un scroll ya pendiente no es un gesto nuevo; tocar después sí permite volver a revisar.
  const lifecycle=await page.evaluate(()=>{
    const wrap=document.querySelector("#e2e-counter-own .beta-review");
    if(!wrap)throw new Error("Falta el panel propio del contador");
    wrap.dispatchEvent(new Event("scroll",{bubbles:true}));
    const afterScroll=localStorage.getItem(BETA_ABIERTO_KEY)===null;
    wrap.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,pointerType:"touch"}));
    const afterPointer=localStorage.getItem(BETA_ABIERTO_KEY)!==null;
    const close=wrap.querySelector(".sub-push-h .back");
    if(!close)throw new Error("Falta el cierre del panel");
    close.click();
    wrap.dispatchEvent(new Event("scroll",{bubbles:true}));
    return {afterScroll,afterPointer,afterCloseScroll:localStorage.getItem(BETA_ABIERTO_KEY)===null};
  });
  expect(lifecycle).toEqual({afterScroll:true,afterPointer:true,afterCloseScroll:true});
  await page.evaluate(h=>{RELEASE_NOTES=[h];},historical);
  const only=await mountCounterPanel();
  await expect(only).toHaveCount(1);
  await expect(only.locator('.beta-tanda[data-beta-historical="true"]')).toHaveCount(1);
  await expect(only.locator('.beta-tanda:not([data-beta-historical="true"])')).toHaveCount(0);
  expect(await page.evaluate(()=>betaMarksCount(betaChecklist(CONFIG.APP_VERSION,null,52)))).toEqual({n:0,tot:0});
  expect(await page.evaluate(h=>(store.get("_betaReviewMarks")||{})[h],snapshot.huella)).toEqual(snapshot.history);
  expect(await page.evaluate(h=>(store.get("_betaReview_9.9.9.1_v")||{})["h:"+h],snapshot.huella)).toEqual(snapshot.decision);
  expect(await page.evaluate(()=>window.__counterReports.length)).toBe(1);
  await expect(only.getByTestId("beta-active-progress")).toHaveCount(0);
  await expect(only.getByTestId("beta-active-empty")).toHaveText({
    es:"No hay comprobaciones activas pendientes. Las referencias históricas conservan las decisiones guardadas.",
    en:"There are no active checks pending. Historical references retain saved decisions.",
    ca:"No hi ha comprovacions actives pendents. Les referències històriques conserven les decisions desades."
  }[lang]);
  await expect(only.getByRole("button",{name:"↺ Empezar la revisión de cero",exact:true})).toBeDisabled();
  await expect(only.getByRole("button",{name:/Aprobar esta tanda|Reportar/})).toHaveCount(0);
});

for(const lang of ["es","en","ca"])test(`109 histórica: conserva rechazo y guion, sin aprobación ni entrega actual (${lang})`,async({page})=>{
  await abrirRevisionBeta(page,lang);
  const archives=JSON.parse(fs.readFileSync(new URL("../scripts/beta-archives.json",import.meta.url),"utf8"));
  const oldId="inc-0810-inicio-grafica-significado",newId="inicio-grafica-vuelve",ref=archives.refs[oldId];
  const historical=betaNotes([{v:ref.version,tandas:[ref.guion]}])[0];
  const current={id:newId,t:{es:"Total actual sintético"},items:{es:ref.guion.items.es.slice()},...betaRevision(newId)};
  const snapshot=await page.evaluate(({historical,current})=>{
    CONFIG.APP_VERSION="9.9.9.1";RELEASE_NOTES=[{v:"9.9.9",t:{es:"Caso sintético"},tandas:[current]},historical];
    const old=betaTandas(historical)[0];
    const state={_h:1,["h:"+old.huella]:{verdict:"rejected",at:200}};
    store.set("_betaReview_9.9.9.1_v",state);
    const ledger={marks:{0:"ko"},notes:{0:"Fallo histórico sintético109\nSegunda línea conservada"}};
    store.set("_betaReviewMarks",{[old.huella]:ledger,["otra-huella"]:{marks:{0:"ko"},notes:{0:"Nota ajena que no debe aparecer"}}});
    const legacy={marks:{[old.items[0]]:"ko"},notes:{[old.items[0]]:"Comentario legado conservado"},owners:{[old.items[0]]:old.huella}};
    store.set("_betaReviewOk",legacy.marks);store.set("_betaReviewNotas",legacy.notes);store.set("_betaMarksHuella",legacy.owners);
    window._mcProdEntregas={web:{[historical.tandas[0].id]:historical.tandas[0].web},pruebas:{[historical.tandas[0].id]:{v:historical.v,contenido:JSON.stringify([old.id,old.t,old.items,1])}}};window._mcProdApk=52;window.__historicalReportCalls=0;
    cloud.betaReport=function(){window.__historicalReportCalls++;return Promise.resolve();};
    return {state,huella:old.huella,ledger,legacy};
  },{historical,current});
  const panel=await conProduccionEn(page,null),old=panel.locator('.beta-tanda[data-beta-historical="true"]'),fresh=panel.locator('.beta-tanda:not([data-beta-historical="true"])');
  await expect(old).toHaveCount(1);await expect(fresh).toHaveCount(1);
  await expect(old.locator(".beta-tanda-n")).toContainText("rechazada");
  await expect(old.locator(".beta-tanda-entrega")).toContainText({
    es:"Referencia histórica",en:"Historical reference",ca:"Referència històrica"
  }[lang]);
  await old.locator(".beta-tanda-toggle").click();
  await expect(old.locator(".beta-item")).toContainText(ref.guion.items.es[0]);
  await expect(old.locator(".beta-historical-mark")).toContainText({es:"Fallo guardado",en:"Saved failure",ca:"Fallada desada"}[lang]);
  await expect(old.locator(".beta-veredicto")).toHaveText({es:"⛔ Rechazada",en:"⛔ Rejected",ca:"⛔ Rebutjada"}[lang]);
  await expect(old.locator(".beta-historical-note")).toHaveText(snapshot.ledger.notes[0]);
  await expect(old).not.toContainText("Nota ajena que no debe aparecer");
  await expect(old.getByRole("button",{name:/Aprobar|Cambiar de opinión|Va bien|Falla|No lo puedo probar|Reportar/})).toHaveCount(0);
  await expect(old.locator("input")).toHaveCount(0);
  await expect(fresh.locator(".beta-tanda-n")).not.toContainText(/aprobada|rechazada/);
  await expect(fresh.getByRole("button",{name:"✅ Aprobar esta tanda",exact:true})).toBeVisible();
  expect(await page.evaluate(()=>window.__historicalReportCalls)).toBe(0);
  expect(await page.evaluate(()=>store.get("_betaReview_9.9.9.1_v"))).toEqual(snapshot.state);
  expect(snapshot.huella.endsWith(":"+ref.codigo)).toBe(true);
  await fresh.getByRole("button",{name:"✓ Va bien",exact:true}).click();
  await expect(old.locator(".beta-historical-note")).toHaveText(snapshot.ledger.notes[0]);
  await expect(fresh).not.toContainText(snapshot.ledger.notes[0]);
  expect(await page.evaluate(h=>(store.get("_betaReviewMarks")||{})[h],snapshot.huella)).toEqual(snapshot.ledger);
  expect(await page.evaluate(()=>store.get("_betaReviewOk"))).toEqual(snapshot.legacy.marks);
  expect(await page.evaluate(()=>store.get("_betaReviewNotas"))).toEqual(snapshot.legacy.notes);
  expect(await page.evaluate(()=>store.get("_betaMarksHuella"))).toEqual(snapshot.legacy.owners);
  expect(await page.evaluate(()=>window.__historicalReportCalls)).toBe(0);
});

for(const lang of ["es","en","ca"])test(`cola publicada: no vuelve a pedir las catorce entregadas (${lang})`,async({page})=>{
  // Dos tandas sintéticas montan el panel entero cuatro veces cada una: ~17 s con la máquina libre y
  // el CI (2 workers, la suite entera en paralelo) la dejó en los 60 s del límite, dos intentos seguidos
  // (run 41170325532). Es coste de montaje, no una espera por algo que no llega: se triplica el límite.
  // Y crece con el registro: `betaDelivery` calcula la huella de CADA alcance de beta-sources.json
  // (183 en la 4.26.277, ~60 s en Node con la máquina libre). En la 4.26.276 el CI pasó de los 180 s
  // en es y en, también al reintentar (run 46852872283): se dobla otra vez en vez de recortar lo que
  // comprueba. Acelerarlo de verdad es tocar beta-source-code.mjs, que mueve huellas publicadas.
  // El 24/12/2026 tardaba 5,3 min en el CI y pasaba de los 6 al coincidir los tres idiomas (runs 51570410344 y 51590466666).
  test.setTimeout(600_000);
  await abrirRevisionBeta(page,lang);
  // El retiro113 modifica sólo los dos guiones sustituidos: el histórico112 queda fijado
  // por Git, y la copia autorizada113 es un oráculo literal independiente del build.
  const before=JSON.parse(execFileSync("git",["show","61a80554e426cf1c93a74d016025ace1c87b5b5c:src/data/release-notes.json"],{encoding:"utf8",maxBuffer:5e6}));
  const retired=["inc-0810-nav-indicator","inc-0810-metas-editar-regla","inc-0810-backclose-handover"];
  const replaced=["inc-2709-07-bienes-toque","inc-0910-inicio-solo-actual"];
  const note113={v:'4.26.113',d:'2026-10-10',t:{es:'Bienes completos y vuelve la gráfica de Inicio',en:'Complete assets and the Home chart returns',ca:'Béns complets i torna la gràfica d’Inici'},items:{es:['En Cartera → Bienes ya puedes añadir un bien, editarlo y borrarlo, también cuando la lista está vacía.','Inicio recupera la gráfica del patrimonio.'],en:['In Wallet → Property, you can now add, edit and delete an asset, even when the list is empty.','Home brings back the net worth chart.'],ca:['A Cartera → Béns ja pots afegir un bé, editar-lo i esborrar-lo, també quan la llista és buida.','Inici recupera la gràfica del patrimoni.']},tandas:[{id:'bienes-completo',t:{es:'Bienes completos',en:'Complete assets',ca:'Béns complets'},items:{es:['1. En Cartera → Bienes, añade un bien con nombre y valor: aparece en la lista y sube el patrimonio.','2. Tócalo, cambia el valor y guarda. Ábrelo otra vez y pulsa Cancelar: no cambia nada.','3. Bórralo: pide confirmación. Al cancelar sigue ahí; al confirmar desaparece.'],en:['1. In Wallet → Property, add an asset with a name and value: it appears in the list and increases net worth.','2. Tap it, change the value and save. Open it again and press Cancel: nothing changes.','3. Delete it: confirmation is requested. Cancelling keeps it there; confirming removes it.'],ca:['1. A Cartera → Béns, afegeix un bé amb nom i valor: apareix a la llista i puja el patrimoni.','2. Toca’l, canvia el valor i desa. Obre’l una altra vegada i prem Cancel·la: no canvia res.','3. Esborra’l: demana confirmació. En cancel·lar continua allà; en confirmar desapareix.']}},{id:'inicio-grafica-vuelve',t:{es:'Vuelve la gráfica de Inicio',en:'The Home chart returns',ca:'Torna la gràfica d’Inici'},items:{es:['1. Abre Inicio: vuelve a verse la gráfica bajo el patrimonio y ya no aparece «Ahora».'],en:['1. Open Home: the chart is visible below net worth again and “Now” no longer appears.'],ca:['1. Obre Inici: torna a veure’s la gràfica sota el patrimoni i ja no apareix «Ara».']}}]};
  // La nota114 y su única tanda son otro oráculo literal: el catálogo vivo no se valida contra sí mismo.
  const note114={"v":"4.26.114","d":"2026-10-11","t":{"es":"Inicio sin solapes","en":"Home without overlaps","ca":"Inici sense solapaments"},"items":{"es":["Inicio ya no muestra por error la lista de categorías de Gastos encima de sus tarjetas."],"en":["Home no longer shows the Expenses category list on top of its cards by mistake."],"ca":["Inici ja no mostra per error la llista de categories de Despeses a sobre de les seves targetes."]},"tandas":[{"id":"inicio-solape-gastos","t":{"es":"Inicio sin solapes","en":"Home without overlaps","ca":"Inici sense solapaments"},"items":{"es":["1. Activa una temática en Ajustes → Apariencia → Temática (cualquiera que no sea «Ninguna»).","2. Entra en Gastos y abre el desglose «Por categoría».","3. Vuelve a Inicio: no debe verse ninguna lista de categorías encima de las tarjetas.","4. Desde Inicio, apunta dos gastos seguidos con el botón + y cierra: Inicio debe seguir limpio.","5. Vuelve a Gastos: el desglose sigue ahí y se puede abrir y cerrar."],"en":["1. Turn on a theme in Settings → Look & feel → Theme (any except “None”).","2. Go to Spending and open the “By category” breakdown.","3. Go back to Home: no category list should appear on top of the cards.","4. From Home, log two expenses in a row with the + button and close: Home should stay clean.","5. Go back to Spending: the breakdown is still there and can be opened and closed."],"ca":["1. Activa una temàtica a Ajustos → Aparença → Temàtica (qualsevol que no sigui «Cap»).","2. Entra a Despeses i obre el desglossament «Per categoria».","3. Torna a Inici: no s’ha de veure cap llista de categories a sobre de les targetes.","4. Des d’Inici, apunta dues despeses seguides amb el botó + i tanca: Inici ha de seguir net.","5. Torna a Despeses: el desglossament continua allà i es pot obrir i tancar."]}}]};
  // La nota115 lleva la tanda del widget con su APK: tercer oráculo literal, tampoco sale del build.
  const note115={"v":"4.26.115","d":"2026-10-11","t":{"es":"Widget al día","en":"Widget up to date","ca":"Widget al dia"},"items":{"es":["El widget se actualiza al pagar con el móvil aunque la app esté cerrada, sin pedir que la abras. Hace falta instalar la versión nueva de la app."],"en":["The widget updates when you pay with your phone even if the app is closed, without asking you to open it. The new version of the app needs to be installed."],"ca":["El widget s'actualitza en pagar amb el mòbil encara que l'app estigui tancada, sense demanar que l'obris. Cal instal·lar la versió nova de l'app."]},"tandas":[{"id":"widget-pago-app-cerrada","t":{"es":"Widget: pago con la app cerrada","en":"Widget: payment with the app closed","ca":"Widget: pagament amb l'app tancada"},"items":{"es":["1. Instala la versión nueva de la app cuando la beta te la ofrezca y ábrela una vez con conexión, hasta que cargue Inicio.","2. Mira el widget: debe enseñar la misma cifra que «Mi ciclo» en Inicio, sin el aviso «Abre la app para actualizar».","3. Cierra la app del todo y paga algo pequeño con el móvil.","4. Cuando llegue la notificación del gasto, mira el widget: la cifra sube ese importe y no aparece el aviso.","5. Abre la app: Inicio y el widget coinciden, y el pago no está sumado dos veces."],"en":["1. Install the new version of the app when the beta offers it and open it once while online, until Home loads.","2. Look at the widget: it must show the same figure as “My cycle” on Home, without the “Open the app to update” notice.","3. Close the app completely and pay for something small with your phone.","4. When the expense notification arrives, look at the widget: the figure goes up by that amount and the notice does not appear.","5. Open the app: Home and the widget match, and the payment is not counted twice."],"ca":["1. Instal·la la versió nova de l'app quan la beta te l'ofereixi i obre-la una vegada amb connexió, fins que carregui Inici.","2. Mira el widget: ha de mostrar la mateixa xifra que «El meu cicle» a Inici, sense l'avís «Obre l'app per actualitzar».","3. Tanca l'app del tot i paga alguna cosa petita amb el mòbil.","4. Quan arribi la notificació de la despesa, mira el widget: la xifra puja aquest import i no apareix l'avís.","5. Obre l'app: Inici i el widget coincideixen, i el pagament no està sumat dues vegades."]},"apk":53}]};
  // La nota116 lleva la tanda de los bancos (solo web): cuarto oráculo literal.
  const note116={"v":"4.26.116","d":"2026-10-11","t":{"es":"Bancos sin huecos y widget arreglado","en":"Banks without gaps and widget fixed","ca":"Bancs sense forats i widget arreglat"},"items":{"es":["Si pasas días sin sincronizar, ya no se queda nada por el camino: lo que faltaba entra poco a poco cada vez que pulsas sincronizar bancos.","La fecha de «Saldo actualizado» es la de la última lectura real del banco.","Si llevas más de 90 días sin sincronizar un banco, la app te avisa de que el banco solo entrega los últimos 90 días.","El widget vuelve a mostrar tu cifra de «Mi ciclo» y se actualiza al pagar con el móvil aunque la app esté cerrada. Para el pago con la app cerrada hace falta instalar la versión nueva de la app."],"en":["If you go days without syncing, nothing is left behind anymore: what was missing comes in little by little each time you tap sync banks.","The “Balance updated” date is the time of the last real reading from the bank.","If you have gone more than 90 days without syncing a bank, the app tells you that the bank only provides the last 90 days.","The widget shows your “My cycle” figure again and updates when you pay with your phone even if the app is closed. Paying with the app closed needs the new version of the app to be installed."],"ca":["Si passes dies sense sincronitzar, ja no es queda res pel camí: el que faltava entra a poc a poc cada vegada que prems sincronitza bancs.","La data de «Saldo actualitzat» és la de l'última lectura real del banc.","Si portes més de 90 dies sense sincronitzar un banc, l'app t'avisa que el banc només lliura els últims 90 dies.","El widget torna a mostrar la xifra de «El meu cicle» i s'actualitza en pagar amb el mòbil encara que l'app estigui tancada. Per al pagament amb l'app tancada cal instal·lar la versió nova de l'app."]},"tandas":[{"id":"bancos-sin-hueco","t":{"es":"Bancos sin huecos","en":"Banks without gaps","ca":"Bancs sense forats"},"items":{"es":["1. En Cartera, dentro de «Tus cuentas», toca el icono «Sincronizar bancos» y espera a que termine.","2. Abre Gastos: los movimientos nuevos de tus bancos aparecen, cada uno una sola vez, sin repetidos.","3. Vuelve a Cartera y toca el icono «Conectar cuentas» para abrir «Mis bancos»: en cada banco, la línea «Saldo actualizado» marca la hora de ahora.","4. Toca «Sincronizar bancos» otra vez: no aparece ningún movimiento repetido en Gastos y «Saldo actualizado» pasa a la hora nueva."],"en":["1. In Portfolio, inside “Your accounts”, tap the “Sync banks” icon and wait for it to finish.","2. Open Spending: the new transactions from your banks appear, each one only once, with no repeats.","3. Go back to Portfolio and tap the “Connect accounts” icon to open “My banks”: on each bank, the “Balance updated” line shows the time right now.","4. Tap “Sync banks” again: no repeated transaction appears in Spending and “Balance updated” moves to the new time."],"ca":["1. A Cartera, dins de «Els teus comptes», toca la icona «Sincronitza els bancs» i espera que acabi.","2. Obre Despeses: els moviments nous dels teus bancs apareixen, cadascun una sola vegada, sense repetits.","3. Torna a Cartera i toca la icona «Connectar comptes» per obrir «Els meus bancs»: a cada banc, la línia «Saldo actualitzat» marca l'hora d'ara.","4. Toca «Sincronitza els bancs» una altra vegada: no apareix cap moviment repetit a Despeses i «Saldo actualitzat» passa a l'hora nova."]}},{"id":"widget-ciclo-puente","t":{"es":"Widget: cifra de Mi ciclo y pago con la app cerrada","en":"Widget: My cycle figure and payment with the app closed","ca":"Widget: xifra de El meu cicle i pagament amb l'app tancada"},"items":{"es":["1. Actualiza la app web (sin instalar nada todavía) y ábrela: el widget vuelve a mostrar la cifra de «Mi ciclo», sin el aviso «Abre la app para actualizar».","2. Instala la app nueva (54) y ábrela: la cifra del widget sigue igual.","3. Cierra la app del todo y paga algo pequeño con el móvil: cuando llegue la notificación del gasto, la cifra del widget sube ese importe y no sale el aviso.","4. Abre la app: la cifra coincide con la de «Mi ciclo» en Inicio y el pago no está sumado dos veces."],"en":["1. Update the web app (without installing anything yet) and open it: the widget shows the “My cycle” figure again, without the “Open the app to update” notice.","2. Install the new app (54) and open it: the widget figure stays the same.","3. Close the app completely and pay for something small with your phone: when the expense notification arrives, the widget figure goes up by that amount and the notice does not appear.","4. Open the app: the figure matches “My cycle” on Home and the payment is not counted twice."],"ca":["1. Actualitza l'app web (sense instal·lar res encara) i obre-la: el widget torna a mostrar la xifra de «El meu cicle», sense l'avís «Obre l'app per actualitzar».","2. Instal·la l'app nova (54) i obre-la: la xifra del widget continua igual.","3. Tanca l'app del tot i paga alguna cosa petita amb el mòbil: quan arribi la notificació de la despesa, la xifra del widget puja aquest import i no surt l'avís.","4. Obre l'app: la xifra coincideix amb la d'«El meu cicle» a Inici i el pagament no està sumat dues vegades."]},"apk":54}]};
  // La nota117 lleva la tanda de la pantalla de entrada (solo web): quinto oráculo literal.
  const note117={"v":"4.26.117","d":"2026-10-12","t":{"es":"Nueva pantalla de entrada","en":"New opening screen","ca":"Nova pantalla d'entrada"},"items":{"es":["Nueva pantalla de entrada: el logo aparece con una luz suave mientras la app se prepara, y al entrar todo responde desde el primer gesto. En tema claro el nombre ya se lee bien."],"en":["New opening screen: the logo appears with a soft glow while the app gets ready, and everything responds from the very first swipe. The name is now easy to read in the light theme."],"ca":["Nova pantalla d'entrada: el logotip apareix amb una llum suau mentre l'app es prepara, i en entrar tot respon des del primer gest. Amb el tema clar el nom ja es llegeix bé."]},"tandas":[{"id":"splash-animado","t":{"es":"Nueva pantalla de entrada","en":"New opening screen","ca":"Nova pantalla d'entrada"},"items":{"es":["1. Actualiza la app y ciérrala del todo (quítala de recientes); el cambio se ve en la segunda apertura tras actualizar. Ábrela: debe verse la tarjeta con el logo, una luz verde suave que respira detrás y el nombre debajo, sin barras ni cortes.","2. Fíjate en el momento de entrar: primero desaparece el logo y después el fondo. En ningún instante debe verse el logo encima de la pantalla de Inicio.","3. Nada más entrar, desliza a Gastos, Plan y Cartera. Deben ir fluidas desde el primer deslizamiento.","4. En Ajustes pon el tema claro, cierra la app del todo y ábrela. No debe haber fogonazo ni salto brusco de color, y «Aely» debe leerse bien."],"en":["1. Update the app and close it completely (remove it from recent apps); the change shows on the second opening after updating. Open it: you should see the card with the logo, a soft green glow breathing behind it and the name below, with no bars or cuts.","2. Watch the moment you enter: first the logo disappears and then the background. At no point should the logo be visible on top of the Home screen.","3. Right after entering, swipe to Spending, Plan and Portfolio. They should be smooth from the very first swipe.","4. In Settings choose the light theme, close the app completely and open it. There should be no flash or abrupt colour jump, and “Aely” should be easy to read."],"ca":["1. Actualitza l'app i tanca-la del tot (treu-la de recents); el canvi es veu a la segona obertura després d'actualitzar. Obre-la: s'ha de veure la targeta amb el logotip, una llum verda suau que respira al darrere i el nom a sota, sense barres ni talls.","2. Fixa't en el moment d'entrar: primer desapareix el logotip i després el fons. En cap instant s'ha de veure el logotip damunt de la pantalla d'Inici.","3. Just en entrar, llisca a Despeses, Pla i Cartera. Han d'anar fluides des del primer lliscament.","4. A Ajustos posa el tema clar, tanca l'app del tot i obre-la. No hi ha d'haver cap fogonada ni salt brusc de color, i «Aely» s'ha de llegir bé."]}}]};
  const prior=before.map(n=>n.tandas?{...n,tandas:n.tandas.filter(g=>!replaced.includes(g.id))}:n);
  expect(prior.length).toBe(229);
  // La cola publicada se conserva como fixture: producción ya consolida las notas y vacía las tandas.
  const catalogue=JSON.parse(execFileSync("git",["show","e5304f49b97041b430989856894ea0a80aca669c:src/data/release-notes.json"],{encoding:"utf8",maxBuffer:8e6}));
  expect(catalogue).toEqual([note117,{...note116,tandas:note116.tandas.filter(g=>g.id!=="bancos-sin-hueco")},{...note115,tandas:[]},note114,{...note113,tandas:[]},...prior]);
  const expected=betaNotes([note117,{...note116,tandas:note116.tandas.filter(g=>g.id!=="bancos-sin-hueco")},{...note115,tandas:[]},note114,{...note113,tandas:[]},...prior]);
  expect(expected.length).toBe(234);
  expect(expected.slice(0,5).map(n=>[n.v,n.tandas.map(g=>[g.id,g.apk||0])])).toEqual([["4.26.117",[["splash-animado",0]]],["4.26.116",[["widget-ciclo-puente",54]]],["4.26.115",[]],["4.26.114",[["inicio-solape-gastos",0]]],["4.26.113",[]]]);
  await page.evaluate(notes=>{RELEASE_NOTES=notes;},betaNotes(catalogue));
  expect(await page.evaluate(()=>RELEASE_NOTES)).toEqual(expected);
  const closed=["bancos-sin-hueco","inc-0310-01-meta-regla","ops-0410-panel-cola","inc-0310-gastos-sin-limite","inc-0310-broker-resultados","feature-0310-01-movilidad","inc-2909-01-widget-periodo","fin05-widget-reentrada","fin05-pago-cerrada","tr-descripcion-clasificacion","widget-banco","widget-app-cerrada",...retired];
  expect(await page.evaluate(ids=>RELEASE_NOTES.flatMap(n=>n.tandas||[]).filter(g=>ids.includes(g.id)).map(g=>g.id),closed)).toEqual([]);
  const deliveries=JSON.parse(fs.readFileSync(new URL("../public/beta-delivery.json",import.meta.url),"utf8"));
  expect(deliveries.web["inc-2709-07-bienes-toque"]).toBeUndefined();
  expect(deliveries.web["inc-0910-inicio-solo-actual"]).toBeUndefined();
  // El catálogo actual retira las dos pruebas; el guion publicado sigue como fixture sintético.
  for(const g of note113.tandas){
    expect(deliveries.pruebas[g.id]).toBeUndefined();
    await expect(page.locator(".beta-tanda-t").filter({hasText:"v4.26.113 · "+g.t.es})).toHaveCount(0);
  }
  const published=betaNotes([note113,...prior]),publishedDeliveries=betaDelivery(published);
  for(const group113 of note113.tandas){
  const deliveries=publishedDeliveries;
  const id113=group113.id,without113=structuredClone(deliveries);
  delete without113.web[id113];delete without113.pruebas[id113];
  expect(deliveries.web[id113]).toBe(published[0].tandas.find(g=>g.id===id113).web);
  expect(deliveries.pruebas[id113]).toEqual({v:"4.26.113",contenido:JSON.stringify([id113,group113.t.es,group113.items.es,1])});
  const host="e2e-retirement113-"+lang+"-"+id113;
  // Un recibo sintético completo no debe esconder una tanda113 cuando falta sólo el suyo.
  await page.evaluate(({deliveries,host,notes})=>{
    RELEASE_NOTES=notes;
    window._mcProdEntregas=deliveries;window._mcProdApkRevisiones={};
    CONFIG.APP_VERSION=RELEASE_NOTES[0].v+".1";window._mcProdApk=52;
    window._mcProdDeliveryChecked=true;window._mcProdVersion=()=>Promise.resolve("4.26.94");
    store.set("_betaReview_4.26.87.1_v",{_h:1,"h:historia-sintetica":{verdict:"rejected",at:100}});
    const h=document.createElement("div");h.id=host;document.body.appendChild(h);
    window.__retirement113Root=ReactDOM.createRoot(h);
    window.__retirement113Root.render(React.createElement(BetaReviewPanel,{onClose:()=>{},showToast:()=>{}}));
  },{deliveries:without113,host,notes:published});
  const panel=page.locator("#"+host+" .beta-review"),active=panel.locator('.beta-tanda:not([data-beta-historical="true"])');
  try{
    await expect(panel).toBeVisible();
    await expect(panel.locator('.beta-tanda[data-beta-historical="true"]')).toHaveCount(1);
    await expect(active).toHaveCount(1);
    await expect(active.locator(".beta-tanda-t")).toHaveText("v4.26.113 · "+group113.t.es);
    await expect(active.locator(".beta-tanda-n.ok")).toHaveCount(0);
    await expect(active.getByRole("button",{name:/Aprobar esta tanda/})).toBeDisabled();
    expect(await page.evaluate(id=>{
      const pack=betaChecklist(CONFIG.APP_VERSION,"4.26.94",52),current=pack.tandas.filter(g=>!g.referenciaHistorica),g=current.find(g=>g.id.split("/").pop()===id);
      return {ids:current.map(g=>g.id.split("/").pop()),pending:betaPruebaPendiente(g,52,CONFIG.APP_VERSION,"4.26.94"),
        verdict:betaSavedVerdicts(pack)[g.id]||null};
    },id113)).toEqual({ids:[id113],pending:true,verdict:null});
    expect(await page.evaluate(()=>window._mcProdEntregas)).toEqual(without113);
    // Desmontar evita que el primer panel conserve estado o callbacks al comprobar el recibo exacto.
    await page.evaluate(({deliveries,host})=>{
      window.__retirement113Root.unmount();window._mcProdEntregas=deliveries;
      window.__retirement113Root=ReactDOM.createRoot(document.getElementById(host));
      window.__retirement113Root.render(React.createElement(BetaReviewPanel,{onClose:()=>{},showToast:()=>{}}));
    },{deliveries,host});
    await expect(panel).toBeVisible();
    await expect(panel.locator('.beta-tanda[data-beta-historical="true"]')).toHaveCount(1);
    await expect(active).toHaveCount(0);
    await expect(panel.getByRole("button",{name:/Aprobar esta tanda/})).toHaveCount(0);
    expect(await page.evaluate(()=>window._mcProdEntregas)).toEqual(deliveries);
    expect(await page.evaluate(()=>store.get("_betaReview_4.26.87.1_v"))).toEqual({_h:1,"h:historia-sintetica":{verdict:"rejected",at:100}});
  }finally{
    await page.evaluate(({host,notes})=>{
      RELEASE_NOTES=notes;
      if(window.__retirement113Root)window.__retirement113Root.unmount();
      const h=document.getElementById(host);if(h)h.remove();delete window.__retirement113Root;
    },{host,notes:expected});
  }
  }
});

for(const lang of ["es","en","ca"])test(`promoción117: entrega por superficies, Novedades canónicas y decisiones intactas (${lang})`,async({page})=>{
  await abrirRevisionBeta(page,lang);
  // Novedades de la promoción tal como se fusionó (309fc9b0): cada beta posterior añade su nota encima.
  const promoted=JSON.parse(execFileSync("git",["show","309fc9b005b5412a843dba216f0286420919b4aa:src/data/release-notes.json"],{encoding:"utf8",maxBuffer:8e6}));
  const production=JSON.parse(execFileSync("git",["show","4935a3051d54a726670aa0ec4eea00d5486fd1bb:src/data/release-notes.json"],{encoding:"utf8",maxBuffer:8e6}));
  // El contrato de entrega se ejercita con los guiones publicados; la promoción muestra una sola nota.
  const before=JSON.parse(execFileSync("git",["show","e5304f49b97041b430989856894ea0a80aca669c:src/data/release-notes.json"],{encoding:"utf8",maxBuffer:8e6}));
  for(const n of before)if(n.tandas)n.tandas=n.tandas.filter(g=>g.id!=="inc-0810-inicio-grafica-significado");
  await page.evaluate(notes=>{RELEASE_NOTES=notes;},betaNotes(before));
  const ref=JSON.parse(fs.readFileSync(new URL("../scripts/beta-archives.json",import.meta.url),"utf8")).refs["inc-0810-inicio-grafica-significado"];
  const old=betaNotes([{v:ref.version,tandas:[ref.guion]}])[0].tandas[0];
  const receipt=JSON.parse(execFileSync("git",["show","4935a3051d54a726670aa0ec4eea00d5486fd1bb:public/beta-delivery.json"],{encoding:"utf8",maxBuffer:8e6}));
  const apk=JSON.parse(execFileSync("git",["show","4935a3051d54a726670aa0ec4eea00d5486fd1bb:public/apk.json"],{encoding:"utf8",maxBuffer:8e6}));
  const saved=await page.evaluate(({old,receipt,apk})=>{
    CONFIG.APP_VERSION="4.26.117.1";
    const g=betaTandas({tandas:[old]})[0],ledger={marks:{0:"ko"},notes:{0:"Rechazo histórico sintético conservado"}};
    store.set("_betaReviewMarks",{[g.huella]:ledger});
    const decisions={_h:1,["h:"+g.huella]:{verdict:"rejected",at:1}};
    for(const n of RELEASE_NOTES)for(const raw of n.tandas||[]){if(!["splash-animado","widget-ciclo-puente","inicio-solape-gastos"].includes(raw.id))continue;const unit=betaTandas({tandas:[raw]})[0];decisions["h:"+unit.huella]={verdict:"approved",at:2};}
    store.set("_betaReview_4.26.117.1_v",decisions);
    window._mcProdEntregas=receipt;window._mcProdApk=52;window._mcProdApkRevisiones=apk.revisiones||{};
    return {huella:g.huella,ledger,decisions};
  },{old,receipt,apk});
  const panel=await conProduccionEn(page,"4.26.111");
  await expect(panel.locator('.beta-tanda[data-beta-historical="true"]')).toHaveCount(0);
  await expect(panel.locator('.beta-tanda')).toHaveCount(3);
  expect(await page.evaluate(()=>betaChecklist(CONFIG.APP_VERSION,"4.26.111",52).tandas.map(g=>g.id.split('/').pop()).sort())).toEqual(["inicio-solape-gastos","splash-animado","widget-ciclo-puente"]);
  // Entrega sintética exacta: la web sola mantiene pendiente el nativo; después también se acredita la APK.
  await page.evaluate(()=>{
    window._mcProdEntregas={web:{},edge:{},pruebas:{}};
    for(const n of RELEASE_NOTES)for(const g of n.tandas||[]){window._mcProdEntregas.web[g.id]=g.web;if(g.edge)window._mcProdEntregas.edge[g.id]=g.edge;window._mcProdEntregas.pruebas[g.id]={v:n.v,contenido:JSON.stringify([g.id,rnT(g.t,"es"),rnItems(g,"es"),g.rev||1])};}
    window._mcProdVersion=()=>Promise.resolve("4.26.117");document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(panel.locator('.beta-tanda')).toHaveCount(1);
  await expect(panel.locator('.beta-tanda')).toContainText("Mi ciclo");
  await page.evaluate(()=>{window._mcProdApk=55;window._mcProdApkRevisiones={};for(const n of RELEASE_NOTES)for(const g of n.tandas||[])if(g.native)window._mcProdApkRevisiones[g.id]=g.native;document.dispatchEvent(new Event("visibilitychange"));});
  await expect(panel.locator('.beta-tanda')).toHaveCount(0);
  expect(await page.evaluate(h=>(store.get("_betaReviewMarks")||{})[h],saved.huella)).toEqual(saved.ledger);
  expect(await page.evaluate(()=>store.get("_betaReview_4.26.117.1_v"))).toEqual(saved.decisions);
  await page.evaluate(notes=>{
    RELEASE_NOTES=notes;document.dispatchEvent(new Event("visibilitychange"));
    const host=document.createElement("div");document.body.appendChild(host);
    ReactDOM.createRoot(host).render(React.createElement(WhatsNew,{onClose:()=>{}}));
  },promoted);
  await expect(panel.locator('.beta-tanda')).toHaveCount(0);
  const news=page.locator('.wn-panel');
  await expect(news).toBeVisible();
  const versions=news.locator('button').filter({hasText:/^v\d+\./});
  await expect(versions).toHaveCount(20);
  await news.locator('.btn-ghost.btn-block').click();
  await expect(versions).toHaveCount(227);
  expect((await versions.locator("span:first-child").allTextContents()).map(x=>x.match(/^v(\d+\.\d+\.\d+)/)[1])).toEqual(["4.26.117",...production.map(n=>n.v)]);
  // Se mira la versión de cada fila, no el texto corrido del panel: «v4.26.11» seguido de su
  // fecha «22 sep 2026» se lee como «v4.26.112» y daba un falso positivo (CI del 12/10/2026).
  const shown=(await versions.locator("span:first-child").allTextContents()).map(x=>x.match(/^v(\d+\.\d+\.\d+)/)[1]);
  expect(shown).not.toContain("4.26.109");expect(shown).not.toContain("4.26.112");
  await expect(news).toContainText(production.find(n=>n.v==="4.26.111").t[lang]);
  expect(await page.evaluate(h=>(store.get("_betaReviewMarks")||{})[h],saved.huella)).toEqual(saved.ledger);
  expect(await page.evaluate(()=>store.get("_betaReview_4.26.117.1_v"))).toEqual(saved.decisions);

});

/* Beta 4.26.213 (07/11/2026): solo web, sin APK nueva (sigue la 64): pulido de Plan › Recibos del vídeo del dueño, arnés e2e con ACK común (PR 354) y gemelos incrementales (PR 355); UNA tanda para toda la zona Recibos (recibos-zona-pulida, quince pasos) que sustituye a siete (tandas: [] en sus versiones); el panel enseña diez. */
/* Beta 4.26.212 (07/11/2026): solo web, sin APK nueva (sigue la 64): Deshacer al quitar un recibo con «Lo descuento» y desde la ficha (PR 349 y 351), guardia de TAE con «Lo descuento» (PR 350), cargos pendientes aparte en «¿Cuál es el cargo?», traspaso propio manual desde un ingreso (PR 352) y arnés de recibo-cargo-en-gastos (PR 353, solo test); cuatro tandas nuevas (recibo-quitar-deshacer, deuda-tae-con-descuento, recibo-cargo-pendiente y traspaso-ingreso-manual, doce pasos en total) y las doce anteriores, sin veredicto, siguen: el panel enseña dieciséis. */
/* Beta 4.26.211 (01/11/2026): solo web, sin APK nueva (sigue la 64): recibo anual con cuadrícula de meses, Siguiente sin parpadeo, «Ya me lo ha pagado» compacto (PR 346), velo de las hojas con fundido (PR 347), traspaso propio solo si la identidad en la nube coincide (PR 345), PR 344 y 348 solo docs/test; dos tandas nuevas (recibo-anual-mes y plan-velo-fundido, cuatro pasos cada una) y las diez anteriores, sin veredicto, siguen: el panel enseña doce. */
/* Beta 4.26.210 (01/11/2026): solo web, sin APK nueva (sigue la 64): traspaso propio confirmado por fila desde la ficha (PR 341), PR 342 y 343 solo test; una tanda nueva (traspaso-propio-confirmado, seis pasos) y las nueve anteriores, sin veredicto, siguen: el panel enseña diez. */
/* Beta 4.26.209 (01/11/2026): solo web, sin APK nueva (sigue la 64): «Lo descuento» con deudas sin interés, PR 340 solo test y la primera deuda desde Recibos sin cortar; una tanda nueva (deuda-lo-descuento, ocho pasos) y las ocho anteriores, sin veredicto, siguen: el panel enseña nueve. */
/* Beta 4.26.208 (01/11/2026): solo web, sin APK nueva (sigue la 64): inversión mensual de Trade Republic confirmada una vez desde la ficha (PR 339); una tanda nueva (tr-inversion-mensual, dos pasos) y las siete anteriores, sin veredicto, siguen: el panel enseña ocho. */
/* Beta 4.26.207 (01/11/2026): solo web, sin APK nueva (sigue la 64): la tarjeta del mes cerrado de Plan › Recibos compara siempre con el mes anterior (arreglo del rechazo a plan-recibos-t6, cuya tanda pasa a la nota de la 207 con su frase y el paso 1 nuevo); el panel sigue en siete tandas. */
/* Beta 4.26.206 (01/11/2026): CON APK nueva (64): el aviso de la víspera dice el mínimo previsto del mes en ese banco (PRO-03 web y nativo) y «Sin día de cobro · ponle día» en las cuotas de deuda; dos tandas nuevas (pro03-aviso-te-llega, con apk 64, y deuda-ponle-dia, un paso cada una) y las cinco de la 205 a la 202 (sin veredicto) siguen: el panel enseña siete. */
/* Beta 4.26.205 (01/11/2026): solo web, sin APK nueva (sigue la 63): Plan › Recibos v6, tanda 6 (resumen del mes cerrado con foto del mes, «Dic ›» y primer uso); una tanda nueva (plan-recibos-t6, dos pasos) y las cuatro de la 204, la 203 y la 202 (sin veredicto) siguen: el panel enseña cinco. */
/* Beta 4.26.204 (01/11/2026): solo web, sin APK nueva (sigue la 63): Plan › Recibos v6, tanda 5 (personas, recibos compartidos, «Te deben», «Ya me lo ha pagado» y «Lo descuento» de una deuda; «¿Te llega?» reserva lo que cobra el banco entero en un compartido); una tanda nueva (plan-recibos-t5, tres pasos) y las tres de la 203 y la 202 (sin veredicto) siguen: el panel enseña cuatro. */
/* Beta 4.26.203 (01/11/2026): solo web, sin APK nueva (sigue la 63): Plan › Recibos, QA de la 200 (hoja por pasos, cuotas enlazadas con ficha, simuladores) y cuota marcada a mano = pagada; una tanda nueva (plan-recibos-qa, siete pasos) y las dos de la 202 (sin veredicto) siguen: el panel enseña tres. */
/* Beta 4.26.202 (01/11/2026): solo web, sin APK nueva (sigue la 63): guardar sin cambios un recibo ya pagado no toca su pago (PR 333) y la tarjeta del mes cerrado y su imagen usan el límite de aquel mes (PR 336); dos tandas nuevas (plan-recibos-guardar-pagado, un paso; informe-mes-limite-del-mes, dos pasos) y el panel enseña dos. */
/* Beta 4.26.201 (31/10/2026): solo web, sin APK nueva (sigue la 63): pausar un recibo vencido en una cuenta a mano con lectura manual trazable compensa el saldo y reanudar lo deshace (PR 332); sin tanda nueva y con la de la 199 (plan-recibos-t4) aprobada por el dueño (21:13): la 200 (gastos-filtros-icono), aprobada por el dueño a las 21:37, también sale: el panel queda sin tandas. */
/* Beta 4.26.200 (31/10/2026): solo web, sin APK nueva (sigue la 63): cierre de la producción 4.26.198 mezclado en beta (la nota única de la 198 sustituye a la del corte de beta) y el botón de filtros de Gastos con deslizadores y globito (PR 331); una tanda nueva (gastos-filtros-icono, dos pasos) y la de la 199 (plan-recibos-t4), sin veredicto, se queda: el panel enseña dos. */
/* Beta 4.26.199 (31/10/2026): solo web, sin APK nueva (sigue la 63): Plan › Recibos, tanda 4: añadir y editar un recibo por pasos, «Solo este mes / Desde ahora», «Solo una vez» y «En varios pagos»; una tanda nueva (plan-recibos-t4, tres pasos) y las de la 194 a la 198, aprobadas por el dueño el 31/10, se retiran: el panel enseña solo la suya. */
/* Beta 4.26.198 (31/10/2026): solo web, sin APK nueva (sigue la 63): Inicio enseña los próximos cargos del mes que viene cuando ya está todo pagado, Últimos movimientos = la lista de Gastos y los traspasos van plegados al final del día en Gastos; una tanda nueva (inicio-traspasos, tres pasos) y las de la 194, 195, 196 y 197, sin veredicto, se quedan: el panel enseña cinco. */
/* Beta 4.26.197 (31/10/2026): solo web, sin APK nueva (sigue la 63): la barra inferior escondida ya no reaparece sola cuando Gastos carga más filas al bajar; una tanda nueva (barra-gastos-carga, un paso) y las de la 194 (plan-recibos-t3), la 195 (fin28-aviso-enlace-manual) y la 196 (tr-login-v2), sin veredicto, se quedan: el panel enseña cuatro. */
/* Beta 4.26.196 (31/10/2026): con APK 63: Conectar Trade Republic cae al login v2 de TR (aprobación en su app o código), FIN-25 R1/R2 (PR 325, sin tanda) y jarvis-resumen (tooling); una tanda nueva (tr-login-v2, un paso, apk 63) y las de la 194 (plan-recibos-t3) y la 195 (fin28-aviso-enlace-manual), sin veredicto, se quedan: el panel enseña tres. */
/* Beta 4.26.195 (31/10/2026): solo web, sin APK nueva: aviso al vincular a mano un cargo a un recibo si parece el mismo cargo que ya paga otro; una tanda nueva (fin28-aviso-enlace-manual, dos pasos) y la de la 194 (plan-recibos-t3), sin veredicto, se queda: el panel enseña dos. */
/* Beta 4.26.194 (31/10/2026): solo web, sin APK nueva: Plan › Recibos «¿Te llega?» (hoja por banco, recorrido único, nómina editable, «¿Y si gasto…?»); una tanda nueva (plan-recibos-t3, tres pasos) y la de la 193 (recibos-anual-inversiones-eur), aprobada, sale: el panel enseña una. */
/* Beta 4.26.193 (28/10/2026): solo web, sin APK nueva: los meses de cobro de un recibo anual o periódico sin repetidos ni inválidos (PR321) y «Tus inversiones» que arranca en euros si la moneda elegida no tiene cambio (PR323); una tanda nueva (recibos-anual-inversiones-eur, dos pasos) y la de la 192 (gastos-renombrar-traspaso), aprobada por el dueño el 28/10 (22:47), sale: el panel enseña una. */
/* Beta 4.26.192 (28/10/2026): solo web, sin APK nueva: renombrar sin conexión un movimiento negativo (traspaso, inversión, deudas, bizum) ya no lo convierte en ingreso (PR320); una tanda nueva (gastos-renombrar-traspaso, tres pasos) y la de la 191 (gastos-renombrar-otro-banco), aprobada por el dueño el 28/10 (19:11), sale: el panel enseña una. */
/* Beta 4.26.191 (28/10/2026): solo web (y el espejo de presupuesto en servidor), sin APK nueva: renombrar un gasto del banco ya no esconde el gasto igual de otro banco (FIN-29/30, PR319); una tanda nueva (gastos-renombrar-otro-banco, tres pasos) y la de la 190 (plan-recibos-v6-t2), aprobada por el dueño el 28/10 (16:21), sale: el panel enseña una. */
/* Beta 4.26.190 (28/10/2026): solo web, sin APK nueva: Plan › Recibos tanda 2 (avisos en Para revisar, posponer con deshacer y pausar un recibo); una tanda nueva (plan-recibos-v6-t2, tres pasos) y la de la 189 (deuda-ir-suave), aprobada por el dueño el 28/10 (15:00), sale: el panel enseña una. */
/* Beta 4.26.189 (28/10/2026): solo web, sin APK nueva: tocar una deuda (una cuota en Plan › Recibos o la fila gris de Gastos) lleva a su tarjeta con un deslizamiento y la resalta; una tanda nueva (deuda-ir-suave, tres pasos) y la de la 188 (plan-recibos-v6-t1), aprobada por el dueño el 28/10 (13:28), sale: el panel enseña una. */
/* Beta 4.26.188 (28/10/2026): solo web, sin APK nueva: Plan › Recibos estrena pantalla en modo normal (queda por pagar y si llega, Para revisar, Pendiente, Ya pagados, ficha y selector de cargo); una tanda nueva (plan-recibos-v6-t1, cuatro pasos) y las de la 187, la 186 y la 185, aprobadas por el dueño el 28/10, salen: el panel enseña una. */
/* Beta 4.26.187 (26/10/2026): solo web, sin APK nueva: el anillo de Este mes en Inicio cuenta siempre lo gastado del límite (0 → 100 % y, pasado, sigue subiendo en rojo); una tanda nueva (inicio-anillo-usado, un paso) y las de la 186 (widget-se-actualiza-solo) y la 185 (widget-pasado-del-limite) siguen sin veredicto: el panel enseña tres. */
/* Beta 4.26.186 (26/10/2026): solo web e ingest, sin APK nueva: el widget de la pantalla de inicio vuelve a recoger la cifra nueva cuando se usa la app (el alcance del mes vuelve a 8 elementos); una tanda nueva (widget-se-actualiza-solo, un paso) y la de la 185 (widget-pasado-del-limite) sigue sin veredicto: el panel enseña dos. */
/* Beta 4.26.185 (26/10/2026): con APK nueva (62), el widget de la pantalla de inicio no dice «Puedes gastar 0 €» pasado el límite y pone la cifra y la barra en rojo; el aviso de compra nativo ya filtra repetidos por identidad de evento (sin anunciarlo); una tanda nueva (widget-pasado-del-limite, un paso, apk 62) y las dos de la 184 y la 183 salen (aprobadas por el dueño el 26/10): el panel enseña una. */
/* Beta 4.26.184 (26/10/2026): en el mes natural el límite descuenta los ingresos que te entran salvo la nómina (igual en Inicio, Gastos y el widget) y Gastos → Categorías pierde la barra del límite; una tanda nueva (gastos-margen-sin-nomina, dos pasos) y la de la 183 (gastos-scroll-fluido-cifras) sigue sin veredicto: el panel enseña dos. */
/* Beta 4.26.183 (26/10/2026): bajar rápido por Gastos va fluido, las cifras del límite coinciden en Gastos, Inicio y el widget (Inicio pasado de límite con % y «X € de más») y los importes llevan punto de miles; una tanda nueva (gastos-scroll-fluido-cifras, dos pasos) y la de la 182 (gastos-recibo-fila-textos-cortos) sale (aprobada por el dueño el 26/10): el panel enseña una. */
/* Beta 4.26.182 (26/10/2026): en Gastos los recibos salen como un movimiento más, atenuado, y no en el bloque «Recibos · no cuentan»; textos más cortos en toda la app y «Pendiente» en Plan → Recibos; una tanda nueva (gastos-recibo-fila-textos-cortos, dos pasos) y la de la 181 (gastos-meses-letra-nombres) sale (aprobada por el dueño el 26/10): el panel enseña una. */
/* Beta 4.26.181 (26/10/2026): Gastos → Meses deja el último día del mes también con la letra grande, los rótulos nuevos del tamaño de letra y la PR315/PR316 (solo docs y tests); una tanda nueva (gastos-meses-letra-nombres, dos pasos) y las de la 176, 175 y 174 salen (aprobadas por el dueño el 26/10). */
/* Beta 4.26.180 (26/10/2026): el guardado final de bank-callback exige id, dueño, state NULL y la emisión original (SEC-02 F1, PR314, solo una Edge Function sin desplegar), sin tanda nueva (no hay nada visible); las de la 176 (recibo-vinculo-saldo), la 175 (gastos-lag-ciclos-r3) y la 174 (inicio-mes-futuro) siguen sin veredicto. */
/* Beta 4.26.179 (26/10/2026): el cliente lee la marca no bancaria de gemela nativa de compras iguales seguidas (SEC-02 F2 fase 1, escritor del ingest apagado), sin tanda nueva (no hay nada visible); las de la 176 (recibo-vinculo-saldo), la 175 (gastos-lag-ciclos-r3) y la 174 (inicio-mes-futuro) siguen sin veredicto. */
/* Beta 4.26.178 (26/10/2026): el idioma elegido en otro móvil se carga y repinta sin recargar (UX-18) y el informe de límites de las Edge (SEC-02, sin backend), sin tanda nueva (probarlo exige dos móviles a la vez); las de la 176 (recibo-vinculo-saldo), la 175 (gastos-lag-ciclos-r3) y la 174 (inicio-mes-futuro) siguen sin veredicto. */
/* Beta 4.26.177 (26/10/2026): el cargo de tarjeta de fin de mes paga el recibo del mes del cargo (FIN-27 R2), sin tanda nueva (no se puede asegurar un caso así en sus datos de hoy); las de la 176 (recibo-vinculo-saldo), la 175 (gastos-lag-ciclos-r3) y la 174 (inicio-mes-futuro) siguen sin veredicto: el panel enseña tres. */
/* Beta 4.26.176 (26/10/2026): el plazo de la lectura del estado de la nube (FIN-04), el saldo al momento al rehacer el vínculo de un recibo y un test de deudas con el calendario de Madrid (solo web); la tanda nueva recibo-vinculo-saldo va en la 176 junto a las de la 175 (gastos-lag-ciclos-r3) y la 174 (inicio-mes-futuro), ambas sin veredicto: el panel enseña tres. */
/* Beta 4.26.175 (25/10/2026): el lag de Gastos, tercera ronda (salto de mes y de ciclo, asa de ordenar que se tragaba el desliz a Plan) y los textos de Deudas con el mes de Madrid (solo web); la tanda nueva gastos-lag-ciclos-r3 va en la 175 junto a la de la 174 (inicio-mes-futuro, sin veredicto): el panel enseña dos. */
/* Beta 4.26.174 (25/10/2026): un apunte con fecha del mes que viene cuenta en SU mes y las deudas usan la fecha de Madrid (solo web); la tanda nueva inicio-mes-futuro es la única del panel: las de la 173 y la 172 ya las votó el dueño (plan-dos-moviles y la de la 172 aprobadas, gastos-lag-ciclos rechazada) y salen (tandas:[]). */
/* Beta 4.26.173 (25/10/2026): Plan a tres vías para recibos y deudas con dos móviles (FIN-04 fase 2 parte B, solo web); la tanda nueva plan-dos-moviles va en la 173 junto a la del lag y la fila de ciclos (gastos-lag-ciclos, su rechazo «Lagazo guapo» de la 172) y la de la 172 se queda en la 172 sin sus pasos del lag: el panel enseña tres. */
/* Beta 4.26.172 (25/10/2026): los reportes del 25/10 en Gastos (aportación a meta, fila gris de Inversiones, tanda 6 de Gastos v5 y el lag al deslizar); las cinco tandas de Gastos v5 de la 167 a la 169 ya las votó el dueño y salen del panel (tandas:[]), y la 172 trae una sola tanda de doce pasos: el panel enseña una. */
/* Beta 4.26.171 (25/10/2026): una lectura de gastos colgada ya no para las bajadas y reconectar no reescribe el histórico (solo web, sin tanda nueva); la tanda de los dos móviles la aprobó el dueño en la 170 y sale del panel, así que la 170 y la 171 quedan vacías; las cinco de Gastos v5 se quedan donde estaban: el panel enseña cinco. */
/* Beta 4.26.170 (25/10/2026): dos móviles sin pisarse (FIN-04 parte A y el sello de arranque, solo web); las cinco tandas de Gastos v5 siguen sin veredicto y se quedan donde estaban (tres en la 169, una en la 168 y otra en la 167): el panel enseña seis. */
/* Beta 4.26.169 (25/10/2026): Gastos v5 tanda 5 (hoja de Filtros definitiva y fuera «Actualizar gastos», solo web); las tandas de las secciones y de los movimientos siguen sin veredicto y pasan a la 169 con los pasos que cambian corregidos, la de las suscripciones se queda en la 168 y la del filtro en la 167: el panel enseña cinco. */
/* Beta 4.26.168 (24/10/2026): Gastos v5 tanda 4 (Suscripciones como bandeja con fichas, solo web); la tanda de las secciones sigue sin veredicto y pasa de la 167 a la 168 con su paso 4 reescrito, la del filtro se queda en la 167 y la de movimientos en la 165: el panel enseña cuatro. Antes, 4.26.167 (24/10/2026): Gastos v5 tanda 3 (tocar una categoría filtra, meses fijos y límite por pulsación larga o chip, solo web); la tanda de las secciones sigue sin veredicto y pasa de la 166 a la 167 con un paso menos, así que la 166 queda vacía, y la de movimientos se queda en la 165: el panel enseña tres. Antes, 4.26.166 (24/10/2026): Gastos v5 tanda 2, las secciones Movimientos / Categorías / Suscripciones (solo web); la tanda gastos-v5-movimientos sigue sin veredicto y se queda en la 165, así que el panel enseña dos. Antes, 4.26.165 (24/10/2026): el arreglo del hueco bajo la cifra en Mi ciclo (solo web); la tanda gastos-v5-movimientos sigue sin veredicto y pasa de la 164 a la 165 con un paso más; la 164 queda vacía. Antes, 4.26.164 (24/10/2026): Gastos v5 tanda 1 (solo web); la 163 queda vacía (deuda-nueva-desde-su-dia aprobada el 24/10). Antes, 4.26.163 (21/10/2026): la financiación nueva cuenta desde su día de alta (FIN-12, solo web); la 162 y la 161 quedan vacías (categoria-coche y cartera-moneda aprobadas el 21/10). Antes, 4.26.162 (20/10/2026): la categoría Coche (con Edge, sin APK) con cartera-moneda de la 161 aún pendiente y la 160 vacía (gastos-dos-bancos aprobada). Antes, 4.26.161 (20/10/2026): moneda de Ajustes en los brókers de Cartera (FIN-22, solo web) con gastos-dos-bancos de la 160 aún pendiente. Antes, 4.26.160 (20/10/2026): gastos de dos bancos iguales (FIN-19) con Edge y la 159 vacía. Antes, 4.26.159 (20/10/2026): meses a mano en recibos (solo web) con la 158 vacía. Antes, 4.26.158 (20/10/2026): ficha de YouTube r4 (solo web) con la 157 vacía. Antes, 4.26.157 (20/10/2026): vibración ronda 6 (solo web) con la 156 vacía. Antes, 4.26.156 (20/10/2026): vibración ronda 5 (solo web) con la 155 vacía por rechazo. Antes, 4.26.154 (20/10/2026): Cartera sin lagazo y renombrar sin cobertura (solo web) encima de las tandas de la 153 y anteriores. Antes, 4.26.153 (19/10/2026): vibración ronda 3, ola de Gestionar plan con raíz única, diagnóstico de recibo y renombrado en la lista (solo web) encima de las tandas de la 151, 149, 147, 146 y 144; la 152, la 150, la 148 y la 145 quedan con `tandas:[]`. Antes, 4.26.152 (19/10/2026): ola de Gestionar plan y vibración ronda 2 (APK 60) encima de las tandas de la 151, 149, 148 (YouTube), 147, 146 y 144; la 150 y la 145 quedan con `tandas:[]`. Antes, 4.26.151 (19/10/2026): renombrar y notas seguras (PR 286) encima de las tandas de la 150, 149, 148, 147, 146 y 144; la 145 sigue con `tandas:[]`. Antes, 4.26.150 (19/10/2026): Gestionar plan sin ola (PR 285) encima de las tandas de la 149, 148, 147, 146 y 144; la 145 sigue con `tandas:[]`. Antes, 4.26.149 (19/10/2026): swipes rápidos entre pestañas (PR 284, UX-14) encima de las tandas de la 148, 147, 146 y 144; la 145 sigue con `tandas:[]`. Antes, 4.26.148 (19/10/2026): enlazar recibo y vibración con ajustador (APK 59) encima de las tandas de la 147, la 146 y la 144; la 145 queda con `tandas:[]`. Antes, 4.26.145 (19/10/2026): la nota nueva (vibración ronda 3) con sus dos tandas (5 y 4 pasos: vibración y Plan por confirmar) más la de Guardar en Deudas de la 144, sin votar (3 pasos), ÚNICAS del panel, encima de la
 * 4.26.143 y el hotfix 4.26.142, que quedan con `tandas:[]` (propiedad presente), y del historial de la producción 4.26.137 (0f6f2acd). Aquí no se inyecta nada: se mira el catálogo
 * que lleva el bundle. Las versiones se leen fila a fila (ver la nota del 12/10 sobre «v4.26.11» + «22 sep»). */
for(const lang of ["es","en","ca"])test(`beta200: la nota nueva del botón de filtros de Gastos con su tanda; la de la 199 (Recibos por pasos), sin veredicto, se queda; las de la 194 a la 198, aprobadas, quedan sin tandas (${lang})`,async({page})=>{
  await abrirRevisionBeta(page,lang);
  const production=JSON.parse(execFileSync("git",["show","0f6f2acd96c8ecb81ca094e902c5e1afdf4ed51e:src/data/release-notes.json"],{encoding:"utf8",maxBuffer:8e6}));
  expect(production.length).toBe(234);
  const catalog=await page.evaluate(()=>RELEASE_NOTES.map(n=>[n.v,Array.isArray(n.tandas)?n.tandas.length:-1]));
  // La 195 lleva la tanda de vincular un cargo a un recibo y la 194 conserva la suya (sin veredicto del dueño); la 194 lleva la tanda de «¿Te llega?» de Recibos y la 193 (recibos anuales y moneda de inversiones) queda vacía (aprobada); la 193 llevaba la tanda de recibos anuales y moneda de inversiones y la 192 (renombrar un traspaso) la aprobó el dueño el 28/10 (22:47) y queda vacía; la 191 (renombrar sin esconder otro gasto) la aprobó el dueño el 28/10 (19:11) y queda vacía; la 190 (pausar y posponer recibos), aprobada por el dueño el 28/10 (16:21), queda vacía; la 189 (tocar una deuda) la aprobó el dueño el 28/10 (15:00) y queda vacía; la 188 (Plan › Recibos nuevo) la aprobó el dueño el 28/10 (13:28) y queda vacía; la 187 (anillo de Inicio), la 186 (widget que se actualiza solo) y la 185 (widget pasado del límite, APK 62), aprobadas por el dueño el 28/10 (09:03), quedan vacías; la 184 y la 183, aprobadas por el dueño el 26/10 (19:18 y 19:19), quedan vacías; la 182 y la 181, aprobadas por el dueño el 26/10, quedan vacías; la 180, la 179, la 178 y la 177 no llevan tanda y la 176, la 175 y la 174, aprobadas por el dueño el 26/10, quedan vacías; la 173, la 172, la 171, la 170 y las cinco de Gastos v5 (169, 168 y 167), ya votadas, quedan vacías; todo lo anterior está aprobado y vacío (se vigila la forma, no una lista de versiones).
  // La cola se corta por la longitud de la cabecera: con un 93 a mano, cada bump que sumaba una
  // versión arriba sin tocar el número repetía la 4.26.167 y el test caía (4.26.263, 28/11).
  // Desde la 268 cada nota con `tandas:[]` sale del build con su tanda automática (pruebas-<versión>, 12/12).
  const cabeza=[["4.26.406",1],["4.26.405",1],["4.26.404",1],["4.26.403",1],["4.26.402",1],["4.26.401",1],["4.26.400",1],["4.26.398",1],["4.26.397",1],["4.26.396",1],["4.26.395",1],["4.26.394",1],["4.26.393",1],["4.26.392",1],["4.26.391",1],["4.26.390",1],["4.26.389",1],["4.26.388",1],["4.26.387",1],["4.26.386",1],["4.26.385",1],["4.26.384",1],["4.26.382",1],["4.26.381",1],["4.26.380",1],["4.26.379",1],["4.26.378",1],["4.26.377",1],["4.26.376",1],["4.26.375",1],["4.26.374",1],["4.26.373",1],["4.26.372",1],["4.26.371",1],["4.26.370",1],["4.26.369",1],["4.26.368",1],["4.26.367",1],["4.26.366",1],["4.26.365",1],["4.26.364",1],["4.26.363",1],["4.26.362",1],["4.26.361",1],["4.26.360",1],["4.26.359",1],["4.26.358",1],["4.26.357",1],["4.26.356",1],["4.26.355",1],["4.26.354",1],["4.26.353",1],["4.26.352",1],["4.26.351",1],["4.26.350",1],["4.26.349",1],["4.26.348",1],["4.26.347",1],["4.26.346",1],["4.26.345",1],["4.26.344",1],["4.26.343",1],["4.26.342",1],["4.26.341",1],["4.26.340",1],["4.26.339",1],["4.26.338",1],["4.26.337",1],["4.26.335",1],["4.26.334",1],["4.26.333",1],["4.26.332",1],["4.26.331",1],["4.26.330",1],["4.26.328",1],["4.26.327",1],["4.26.326",1],["4.26.325",1],["4.26.324",1],["4.26.323",1],["4.26.322",1],["4.26.321",1],["4.26.320",1],["4.26.319",1],["4.26.318",1],["4.26.317",1],["4.26.316",1],["4.26.315",1],["4.26.314",1],["4.26.313",1],["4.26.312",1],["4.26.311",1],["4.26.310",1],["4.26.309",1],["4.26.308",1],["4.26.307",1],["4.26.306",1],["4.26.305",1],["4.26.304",1],["4.26.303",1],["4.26.302",1],["4.26.301",1],["4.26.300",1],["4.26.299",1],["4.26.298",1],["4.26.297",1],["4.26.296",1],["4.26.295",1],["4.26.294",1],["4.26.293",1],["4.26.292",1],["4.26.291",1],["4.26.290",1],["4.26.289",1],["4.26.288",1],["4.26.287",1],["4.26.286",1],["4.26.285",1],["4.26.284",1],["4.26.281",1],["4.26.279",1],["4.26.278",1],["4.26.277",1],["4.26.276",1],["4.26.275",1],["4.26.274",1],["4.26.273",1],["4.26.272",1],["4.26.271",1],["4.26.270",1],["4.26.269",1],["4.26.268",1],["4.26.267",1],["4.26.266",1],["4.26.265",1],["4.26.264",1],["4.26.263",0],["4.26.262",1],["4.26.259",0],["4.26.258",0],["4.26.256",0],["4.26.255",0],["4.26.254",0],["4.26.253",0],["4.26.252",0],["4.26.251",0],["4.26.250",0],["4.26.249",1],["4.26.248",1],["4.26.247",1],["4.26.246",1],["4.26.245",1],["4.26.244",1],["4.26.243",1],["4.26.242",1],["4.26.241",0],["4.26.240",0],["4.26.239",0],["4.26.238",0],["4.26.237",0],["4.26.236",0],["4.26.235",0],["4.26.234",0],["4.26.233",0],["4.26.232",0],["4.26.231",0],["4.26.230",0],["4.26.229",0],["4.26.228",0],["4.26.227",0],["4.26.226",0],["4.26.225",0],["4.26.224",0],["4.26.223",0],["4.26.222",0],["4.26.221",0],["4.26.220",0],["4.26.219",0],["4.26.218",0],["4.26.217",0],["4.26.216",0],["4.26.215",0],["4.26.214",0],["4.26.213",0],["4.26.212",0],["4.26.211",0],["4.26.210",0],["4.26.209",0],["4.26.208",0],["4.26.207",0],["4.26.206",0],["4.26.205",0],["4.26.204",0],["4.26.203",0],["4.26.202",0],["4.26.201",0],["4.26.200",0],["4.26.199",0],["4.26.198",0],["4.26.197",0],["4.26.196",0],["4.26.195",0],["4.26.194",0],["4.26.193",0],["4.26.192",0],["4.26.191",0],["4.26.190",0],["4.26.189",0],["4.26.188",0],["4.26.187",0],["4.26.186",0],["4.26.185",0],["4.26.184",0],["4.26.183",0],["4.26.182",0],["4.26.181",0],["4.26.180",0],["4.26.179",0],["4.26.178",0],["4.26.177",0],["4.26.176",0],["4.26.175",0],["4.26.174",0],["4.26.173",0],["4.26.172",0],["4.26.171",0],["4.26.170",0],["4.26.169",0],["4.26.168",0],["4.26.167",0]];
  expect(catalog).toEqual([...cabeza,...catalog.slice(cabeza.length).map(c=>[c[0],0])]);
  const pack=await page.evaluate(()=>{CONFIG.APP_VERSION="4.26.250.1";const p=betaChecklist(CONFIG.APP_VERSION,"4.26.117",55);return {tandas:p.tandas.length,items:p.items.length};});
  // 50 (la 4.26.250 no abre tanda nueva: siguen las ocho de la 249; la 4.26.249 abre beta-249 con cinco pasos y deja beta-248 (8), beta-247 (7), beta-246 (5), beta-245 (7), beta-244 (5), beta-243 (10) y dinero-242 (3), sin veredicto, en su versión). Antes 45 (la 4.26.248 abre beta-248 con ocho pasos y deja beta-247 (7), beta-246 (5), beta-245 (7), beta-244 (5), beta-243 (10) y dinero-242 (3), sin veredicto, en su versión). Antes 37 (la 4.26.247 abre beta-247 con siete pasos y deja beta-246 (5, con los pasos 1, 2 y 5 rehechos), beta-245 (7), beta-244 (5), beta-243 (10, con los pasos 3, 6, 7 y 9 rehechos) y dinero-242 (3), sin veredicto, en su versión). Antes 30 (la 4.26.246 abre beta-246 con cinco pasos y deja beta-245 (7), beta-244 (5), beta-243 (10) y dinero-242 (3), sin veredicto, en su versión). Antes 25 (la 4.26.245 abre beta-245 con siete pasos y deja beta-244 (5), beta-243 (10) y dinero-242 (3), sin veredicto, en su versión). Antes 18 (la 4.26.244 abre beta-244 con cinco pasos y deja beta-243 (10) y dinero-242 (3), sin veredicto, en su versión). Antes 13 (la 4.26.243 abre beta-243 con diez pasos y deja dinero-242 (3), sin veredicto, en su versión). Antes 3 (la 4.26.242 abre dinero-242 con tres pasos; las tres de la 241, aprobadas el 18/11 y en producción, quedan con tandas: []). Antes 6 (la 4.26.241 abre teclado-241 con dos pasos, retira concepto-239 sin veredicto porque la sustituye, y deja diseno-240 (3) y dinero-238 (1)). Antes 6 (la 4.26.240 abre diseno-240 con tres pasos y deja concepto-239 (2) y dinero-238 (1), sin veredicto, en su versión). Antes 3 (la 4.26.239 abre concepto-239 con dos pasos y deja dinero-238 (1), sin veredicto, en su versión). Antes 1 (la 4.26.238 abre dinero-238 con un paso y retira con tandas: [] las cinco aprobadas el 17/11: diseno-237, dinero-237, remate-236, diseno-235 y dinero-234). Antes 22 (la 4.26.237 abre diseno-237 con cuatro pasos y dinero-237 con tres, y deja remate-236 (6), diseno-235 (6) y dinero-234 (3), sin veredicto, en su versión). Antes 15 (la 4.26.236 abre remate-236 con seis pasos y deja diseno-235 (6) y dinero-234 (3), sin veredicto, en su versión). Antes 9 (la 4.26.235 abre diseno-235 con seis pasos y deja dinero-234, sin veredicto, con sus tres). Antes 3 (la 4.26.234 retira auditorias-233, que el dueño aprobó, y abre dinero-234 con tres pasos). Antes 7 (la 4.26.233 retira plan-gastos-232, que el dueño aprobó, y abre auditorias-233 con siete pasos). Antes 7 (la 4.26.232 sustituye plan-gastos-231, sin veredicto, por plan-gastos-232, que la cubre con lo nuevo en siete pasos). Antes 7 (la 4.26.231 sustituye recibos-230, sin veredicto, por plan-gastos-231, que cubre lo suyo y lo nuevo en siete pasos). Antes 6 (la 4.26.230 retira recibos-retoques-229, que el dueño aprobó 4/4, y abre recibos-230 con seis pasos). Antes 4 (la 4.26.229 retira las diez tandas que el dueño aprobó en la 228 y abre recibos-retoques-229 con cuatro pasos). Antes 57 (la 4.26.228 recorta repetidos y suma «Te deben» con lo que casa solo y Gastos › Suscripciones: recibos-zona-pulida 36, cargo pendiente 1, ingreso manual 3, traspaso propio 4, «Lo descuento» 6, informe 1). Antes 65: recibos-zona-pulida con 37 pasos (la 4.26.227 suma el 37, el traspaso entre tus bancos y las cifras en inglés); antes 36 (la 4.26.223 quita el 13, el 17 y el 27, ver Catálogo213); antes, 39 pasos (renumerados en la 4.26.217: «cobró distinto» en el 16, el ojo en el 28 y abrir la zona sin tirón en el 29; la 4.26.218 suma el pausado en el 30 y la barra en el 31; la 4.26.219, el simulador en el 32; la 4.26.221, prueba gratis, permanencia, deslizar y «Te deben» del 33 al 39).
  expect(pack).toEqual({tandas:8,items:50});
  const title=await page.evaluate(lang=>rnT(RELEASE_NOTES[0].t,lang),lang);
  const items=await page.evaluate(lang=>rnItems(RELEASE_NOTES[0],lang),lang);
  // Sin número clavado: cada bump cambia la nota de cabeza (5, 6, 4 líneas…) y el 6 de la 4.26.262
  // rompió la 4.26.263. Basta con que haya líneas; abajo se comprueba que el panel las enseña todas.
  expect(items.length).toBeGreaterThan(0);
  await page.evaluate(()=>{
    const host=document.createElement("div");document.body.appendChild(host);
    ReactDOM.createRoot(host).render(React.createElement(WhatsNew,{onClose:()=>{}}));
  });
  const news=page.locator('.wn-panel');
  await expect(news).toBeVisible();
  await expect(news).toContainText(title);
  for(const item of items)await expect(news).toContainText(item);
  const versions=news.locator('button').filter({hasText:/^v\d+\./});
  await expect(versions).toHaveCount(20);
  await news.locator('.btn-ghost.btn-block').click();
  // El catálogo entero, no un 356 que cada versión nueva dejaba atrasado.
  await expect(versions).toHaveCount(catalog.length);
  const shown=(await versions.locator("span:first-child").allTextContents()).map(x=>x.match(/^v(\d+\.\d+\.\d+)/)[1]);
  expect(shown).toEqual(["4.26.406","4.26.405","4.26.404","4.26.403","4.26.402","4.26.401","4.26.400","4.26.398","4.26.397","4.26.396","4.26.395","4.26.394","4.26.393","4.26.392","4.26.391","4.26.390","4.26.389","4.26.388","4.26.387","4.26.386","4.26.385","4.26.384","4.26.382","4.26.381","4.26.380","4.26.379","4.26.378","4.26.377","4.26.376","4.26.375","4.26.374","4.26.373","4.26.372","4.26.371","4.26.370","4.26.369","4.26.368","4.26.367","4.26.366","4.26.365","4.26.364","4.26.363","4.26.362","4.26.361","4.26.360","4.26.359","4.26.358","4.26.357","4.26.356","4.26.355","4.26.354","4.26.353","4.26.352","4.26.351","4.26.350","4.26.349","4.26.348","4.26.347","4.26.346","4.26.345","4.26.344","4.26.343","4.26.342","4.26.341","4.26.340","4.26.339","4.26.338","4.26.337","4.26.335","4.26.334","4.26.333","4.26.332","4.26.331","4.26.330","4.26.328","4.26.327","4.26.326","4.26.325","4.26.324","4.26.323","4.26.322","4.26.321","4.26.320","4.26.319","4.26.318","4.26.317","4.26.316","4.26.315","4.26.314","4.26.313","4.26.312","4.26.311","4.26.310","4.26.309","4.26.308","4.26.307","4.26.306","4.26.305","4.26.304","4.26.303","4.26.302","4.26.301","4.26.300","4.26.299","4.26.298","4.26.297","4.26.296","4.26.295","4.26.294","4.26.293","4.26.292","4.26.291","4.26.290","4.26.289","4.26.288","4.26.287","4.26.286","4.26.285","4.26.284","4.26.281","4.26.279","4.26.278","4.26.277","4.26.276","4.26.275","4.26.274","4.26.273","4.26.272","4.26.271","4.26.270","4.26.269","4.26.268","4.26.267","4.26.266","4.26.265","4.26.264","4.26.263","4.26.262","4.26.259","4.26.258","4.26.256","4.26.255","4.26.254","4.26.253","4.26.252","4.26.251","4.26.250","4.26.249","4.26.248","4.26.247","4.26.246","4.26.245","4.26.244","4.26.243","4.26.242","4.26.241","4.26.240","4.26.239","4.26.238","4.26.237","4.26.236","4.26.235","4.26.234","4.26.233","4.26.232","4.26.231","4.26.230","4.26.229","4.26.228","4.26.227","4.26.226","4.26.225","4.26.224","4.26.223","4.26.222","4.26.221","4.26.220","4.26.219","4.26.218","4.26.217","4.26.216","4.26.215","4.26.214","4.26.213","4.26.212","4.26.211","4.26.210","4.26.209","4.26.208","4.26.207","4.26.206","4.26.205","4.26.204","4.26.203","4.26.202","4.26.201","4.26.200","4.26.199","4.26.198","4.26.197","4.26.196","4.26.195","4.26.194","4.26.193","4.26.192","4.26.191","4.26.190","4.26.189","4.26.188","4.26.187","4.26.186","4.26.185","4.26.184","4.26.183","4.26.182","4.26.181","4.26.180","4.26.179","4.26.178","4.26.177","4.26.176","4.26.175","4.26.174","4.26.173","4.26.172","4.26.171","4.26.170","4.26.169","4.26.168","4.26.167","4.26.166","4.26.165","4.26.164","4.26.163","4.26.162","4.26.161","4.26.160","4.26.159","4.26.158","4.26.157","4.26.156","4.26.155","4.26.154","4.26.153","4.26.152","4.26.151","4.26.150","4.26.149","4.26.148","4.26.147","4.26.146","4.26.145","4.26.144","4.26.143","4.26.142","4.26.141","4.26.140","4.26.139","4.26.138",...production.map(n=>n.v)]);
  for(const v of ["4.26.131","4.26.130","4.26.129","4.26.127"])expect(shown).not.toContain(v);
});

/* LAS PRUEBAS SALEN SOLAS (12/12): veinte betas desde la 268 le llegaron con el panel vacío porque
   sus notas nacían con `tandas:[]`. Con el catálogo real del bundle y producción en la 274, el panel
   pinta la tanda automática de la versión que corre con sus pasos numerados. */
test("cola beta: cada beta sin tanda escrita trae su prueba automática en el panel",async({page})=>{
  await abrirRevisionBeta(page,"es");
  const v=await page.evaluate(()=>{
    const v=RELEASE_NOTES[0].v;CONFIG.APP_VERSION=v+".1";
    window._mcProdEntregas={web:{},edge:{},pruebas:{}};window._mcProdApk=9999;window._mcProdApkRevisiones={};
    window._mcProdVersion=()=>Promise.resolve("4.26.274");
    cloud.betaReport=()=>Promise.resolve();
    const host=document.createElement("div");host.id="e2e-auto";document.body.appendChild(host);
    ReactDOM.createRoot(host).render(React.createElement(BetaReviewPanel,{onClose:function(){},showToast:function(){}}));
    return v;
  });
  const panel=page.locator("#e2e-auto .beta-review");
  await expect(panel.locator(".beta-tanda").first()).toBeVisible();
  await expect(panel).toContainText("1. Comprueba:");
  await expect(panel).toContainText("v"+v);
  await expect(panel).not.toContainText("v4.26.274");
});
