/* La puerta de las pantallas que van fuera del index, cuando el fichero de la caché es de antes de que naciera la que se
   pide (23/12/2026): con el paneles.js viejo ya abierto o en caché, la puerta pintaba un componente que no existía y tiraba
   la app. Y cuando la red se queda colgada, sin contestar ni bien ni mal: la petición se quedaba para siempre y la
   pantalla no volvía a abrir (Chatin, 23/12/2026). Service worker, red y reloj imitados; la puerta y las pantallas,
   reales. Que una etiqueta pasada a otro documento no se ejecuta lo prueba en el navegador e2e/compartir-perezoso. */
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { test } from "node:test";

const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const PUERTA=lee("src/modules/15-import-hoja.js"), VIEJO="function PrivacidadHoja(){}";
// Quien mira el sello antes de poner la etiqueta vive en la página, no en el bundle.
const SHELL=lee("src/shell.html"), PON=SHELL.slice(SHELL.indexOf("window.mcSello="),SHELL.indexOf("/* EL SALTO DE LA ARDILLA. Va pegado"));
const MODULOS=fs.readdirSync(new URL("../src/modules",import.meta.url)).filter(f=>f.endsWith(".js")).map(f=>lee("src/modules/"+f)).join("\n");
// La espera a que se pose la ardilla de la carga, la de verdad.
const CORE=lee("src/modules/00-core.js"), POSA=CORE.slice(CORE.indexOf("function mcAlPosarse("),CORE.indexOf("/* Sin `requestIdleCallback` (Safari"));
// Todas las pantallas que van aparte, sacadas del código: [fichero, componente].
const PUERTAS=[...MODULOS.matchAll(/PuertaTrozo,\{\s*src:"([\w-]+\.js)",\s*comp:"(\w+)"/g)].map(m=>[m[1],m[2]])
  .concat([...MODULOS.matchAll(/PuertaPanel\("(\w+)"\)/g)].map(m=>["paneles.js",m[1]]));
// La huella, calculada en el acto. La de verdad la hace otro hilo y tarda lo que quiera la máquina: con el PC cargado, el
// reloj de mentira llegaba al plazo antes que ella y la prueba caía sin que la app fallara (27/12/2026).
const HUELLA={ subtle:{ digest:async(_,b)=>new Uint8Array(createHash("sha256").update(new Uint8Array(b)).digest()) } };
const respira=async()=>{ for(let i=0;i<20;i++) await Promise.resolve(); };

/** `sello`: la página va sellada y con service worker, así que cada fichero se lee antes de ejecutarlo. */
function movil({cache=null,red=true,cree=red,src="paneles.js",sello="",lang="es"}){
  const NUEVO=lee("src/lazy/"+src)+(sello?"\n/*mc:"+sello+"*/\n":"");
  const M={ cache, red, src, NUEVO, cuelga:false, colgados:[], urls:[], pedidos:0, puestos:new Set(), avisos:[], cierres:0, plazos:new Map(), t:0, oyen:new Map(), suelta:new Set() }; let id=0;
  const oye=(e,f)=>{ if(!M.oyen.has(e)) M.oyen.set(e,new Set()); M.oyen.get(e).add(f); }, calla=(e,f)=>M.oyen.get(e)?.delete(f);
  const c=vm.createContext({ navigator:{get onLine(){ return M.cree; },serviceWorker:{controller:sello?{}:null,addEventListener:oye,removeEventListener:calla}}, t:k=>k, console, CURLANG:lang,
    addEventListener:oye, removeEventListener:calla, setInterval:(f,ms)=>{ oye("cada"+ms,f); return f; }, clearInterval:f=>calla("cada60000",f),
    TextDecoder, Uint8Array, crypto:HUELLA, btoa, useBackClose(){},
    // El service worker que manda: da lo suyo y baja lo nuevo por detrás; sin red ni copia, la portada con un 200.
    fetch:async()=>{ M.leidos=(M.leidos||0)+1; const x=M.cache||(M.red?(M.falta?null:NUEVO):"<!doctype html>"); if(M.red&&!M.falta) setImmediate(()=>{ M.cache=NUEVO; });
      return { ok:x!=null, status:x!=null?200:404, arrayBuffer:async()=>new TextEncoder().encode(x).buffer }; },
    setTimeout:(f,ms,...x)=>{ M.plazos.set(++id,{f:()=>f(...x),a:M.t+ms}); return id; }, clearTimeout:i=>M.plazos.delete(i),
    document:{ implementation:{createHTMLDocument:()=>({adoptNode:s=>{ s.remove(); s.fuera=true; s.ownerDocument=null; }})},
      documentElement:{dataset:{mc:sello}}, addEventListener:oye, removeEventListener:calla, body:"body",
      createElement:()=>{ const s={ownerDocument:c.document,remove(){ M.puestos.delete(s); }}; return s; },head:{appendChild:s=>{ M.pedidos++; M.urls.push(s.src); M.puestos.add(s);
      if(M.cuelga){ M.colgados.push(s); return; }
      // Como el worker de la web publicada (hasta PESO 3): contesta con lo que tiene y baja lo nuevo por detrás; sin red ni copia, index.html.
      const tenia=M.cache, sirve=tenia||(M.red?NUEVO:null);
      setImmediate(()=>{ if(sirve) vm.runInContext(sirve,c); s.onload(); if(M.red) M.cache=NUEVO; });
    }}},
    ReactDOM:{createPortal:x=>x},
    React:{createElement:(comp,p,...h)=>{ if(typeof comp==="string") return {p,h}; assert.equal(typeof comp,"function","se pinta algo que existe"); M.props=p; return comp.name; }} });
  M.cree=cree; c.window=c;
  let huecos=[], i=0;
  c.useState=v=>{ const k=i++, h=huecos; if(!(k in h)) h[k]=v; return [h[k],x=>{ h[k]=typeof x==="function"?x(h[k]):x; }]; };
  c.useRef=v=>{ const k=i++; return huecos[k]||(huecos[k]={current:v}); };
  c.useEffect=f=>{ const k=i++; if(!(k in huecos)) huecos[k]=f()||(()=>{}); };
  vm.runInContext(PON+POSA+PUERTA,c); M.c=c;
  M.avisa=e=>[...(M.oyen.get(e)||[])].forEach(f=>f());
  // Lo que enseña ahora la pantalla que se dejó abierta.
  M.mira=async()=>{ await M.pasa(3000); return M.pinta(); };
  // Contesta por fin la petición colgada. Como el navegador: la que ya está en otro documento no se ejecuta ni avisa.
  M.llega=async s=>{ if(!s.fuera){ vm.runInContext(NUEVO,c); if(s.onload) s.onload(); } await respira(); };
  // Deja correr el reloj `ms` sin nada pintado, y programa cosas para el minuto que toque.
  M.pasa=async ms=>{ for(const fin=M.t+ms;M.t<fin;){ M.t+=100; for(const [k,p] of [...M.plazos]) if(p.a<=M.t){ M.plazos.delete(k); p.f(); } await new Promise(setImmediate); await respira(); } };
  M.a=(t,f)=>M.plazos.set(++id,{f,a:t});
  // La precarga en reposo, colgada, en el instante 0.
  M.precarga=async comp=>{ c.mcScheduleIdle=f=>f(); M.cuelga=true; c.trozosCalienta([[src,comp]]); await respira(); assert.equal(M.pedidos,1); };
  // Abre una pantalla y deja correr el reloj hasta `ms`. → lo que queda pintado, o null.
  M.abre=async(comp,ms=9000)=>{
    huecos=[]; const mio=huecos, pinta=()=>{ huecos=mio; i=0; return c.PuertaTrozo({src,comp,p:{showToast:x=>M.avisos.push(x),onClose:()=>{ M.cierres++; }}}); };
    M.pinta=pinta; let v=pinta();
    for(const fin=M.t+ms;M.t<=fin&&(!v||v==="AbriendoTrozo")&&!M.cierres;M.t+=100){
      await new Promise(setImmediate); await respira();
      for(const [k,p] of [...M.plazos]) if(p.a<=M.t){ M.plazos.delete(k); p.f(); }
      await respira(); v=pinta();
    }
    // La de «actualización incompleta» se queda abierta: es la que tiene que completarse.
    if(v&&v!=="MediasHoja") mio.forEach(x=>typeof x==="function"&&x());
    return v==="AbriendoTrozo"?null:v;
  };
  return M;
}
const limpio=M=>assert.deepEqual([M.avisos,M.cierres],[[],0]);
const avisa=M=>{ assert.deepEqual([M.avisos,M.cierres],[["err_offline"],1]); M.avisos=[]; M.cierres=0; };

test("en frío, Privacidad y Actividad en los dos órdenes: una sola descarga",async()=>{
  for(const orden of [["PrivacidadHoja","ActividadHoja"],["ActividadHoja","PrivacidadHoja"]]){
    const M=movil({}); for(const x of [...orden,...orden]) assert.equal(await M.abre(x),x);
    limpio(M); assert.equal(M.pedidos,1);
  }
});
test("con el fichero viejo en caché, Privacidad abre a la primera y Actividad en cuanto llega el nuevo",async()=>{
  for(const orden of [["PrivacidadHoja","ActividadHoja"],["ActividadHoja","PrivacidadHoja"]]){
    const M=movil({cache:VIEJO}); for(const x of [...orden,...orden]) assert.equal(await M.abre(x),x);
    limpio(M); assert.ok(M.pedidos<=3); assert.equal(M.cache,M.NUEVO);
  }
});
for(const [nombre,cree] of [["sin red",false],["con wifi pero sin internet",true]]) test("con el fichero viejo y "+nombre+", Actividad avisa y cierra, y Privacidad sigue abriendo",async()=>{
  const M=movil({cache:VIEJO,red:false,cree});
  assert.equal(await M.abre("ActividadHoja"),null); avisa(M);
  assert.equal(M.cache,VIEJO,"la copia que había no se pierde");
  assert.equal(await M.abre("PrivacidadHoja"),"PrivacidadHoja"); limpio(M);
  // Vuelve la red, sin reabrir la app.
  M.red=M.cree=true; assert.equal(await M.abre("ActividadHoja"),"ActividadHoja"); limpio(M);
});
test("sin red y sin copia avisa y cierra; al volver la red abre",async()=>{
  const M=movil({red:false}); assert.equal(await M.abre("ActividadHoja"),null); avisa(M);
  M.red=M.cree=true; assert.equal(await M.abre("ActividadHoja"),"ActividadHoja"); limpio(M);
  assert.equal(M.puestos.size,1,"el intento que no trajo nada no deja su <script>");
});

test("están todas las pantallas que van aparte, y cada una en su fichero",()=>{
  for(const x of ["PrivacidadHoja","CopiasVisor","BetaReviewHoja","ViajeHoja","ViajeCrearHoja","Shared","HojaImport","TutorialesHoja"]) assert.ok(PUERTAS.some(p=>p[1]===x),x);
  for(const [src,comp] of PUERTAS) assert.match(lee("src/lazy/"+src),new RegExp("^function "+comp+"\\(","m"),src);
});
for(const [src,comp] of PUERTAS) test("red colgada con "+comp+" ("+src+"): avisa y cierra, y al volver a tocar abre; lo que llega tarde no pisa",async()=>{
  const M=movil({src}); M.cuelga=true;
  assert.equal(await M.abre(comp),null); avisa(M); assert.equal(M.pedidos,1);
  M.cuelga=false; assert.equal(await M.abre(comp),comp); limpio(M);
  assert.equal(M.pedidos,2); assert.notEqual(M.urls[1],M.urls[0],"otra dirección: la misma esperaría detrás de la colgada");
  const abierta=M.c[comp]; await M.llega(M.colgados[0]);
  assert.equal(M.c[comp],abierta,"la pantalla abierta sigue siendo la misma"); assert.equal(M.puestos.size,1);
  assert.equal(await M.abre(comp),comp); limpio(M); assert.equal(M.pedidos,2);
});
test("red colgada: si la primera petición llega tarde y nadie ha reintentado, se aprovecha",async()=>{
  const M=movil({}); M.cuelga=true; assert.equal(await M.abre("ActividadHoja"),null); avisa(M);
  await M.llega(M.colgados[0]);
  for(const x of ["ActividadHoja","PrivacidadHoja"]) assert.equal(await M.abre(x),x);
  limpio(M); assert.deepEqual([M.pedidos,M.puestos.size],[1,1]);
});
test("red colgada varias veces seguidas: una petición por toque, sin bucle, y como mucho dos etiquetas (la primera y la última)",async()=>{
  const M=movil({}); M.cuelga=true;
  for(let n=1;n<=4;n++){ assert.equal(await M.abre("ActividadHoja"),null); avisa(M); assert.deepEqual([M.pedidos,M.puestos.size],[n,Math.min(n,2)]); }
  M.cuelga=false; assert.equal(await M.abre("ActividadHoja"),"ActividadHoja"); limpio(M);
  for(const s of M.colgados) await M.llega(s);
  assert.deepEqual([M.pedidos,M.puestos.size],[5,1]);
});
test("red colgada con el fichero viejo ya abierto: lo que había sigue abriendo, y Actividad abre al volver",async()=>{
  const M=movil({cache:VIEJO}); assert.equal(await M.abre("PrivacidadHoja"),"PrivacidadHoja");
  M.cuelga=true; assert.equal(await M.abre("ActividadHoja"),null); avisa(M);
  assert.equal(await M.abre("PrivacidadHoja"),"PrivacidadHoja"); limpio(M);
  M.cuelga=false; assert.equal(await M.abre("ActividadHoja"),"ActividadHoja"); limpio(M);
});
/* LA PRECARGA EN REPOSO NO LE RECORTA EL PLAZO A QUIEN TOCA (Chatin, 23/12/2026). El límite contaba desde la precarga: con
   una red lenta, tocar a los 7,9 s avisaba y cerraba a la décima, aunque el fichero llegara justo después. El toque
   tiene sus 8 s; a los 4, si lo que había en camino sigue sin contestar, se pide otra vez, una sola, sin soltar la primera. */
for(const [src,comp] of PUERTAS) test("precarga lenta con "+comp+" ("+src+"): se toca a los 7,9 s, llega a los 8,1 y abre; colgada de verdad, abre con un reintento",async()=>{
  let M=movil({src}); await M.precarga(comp); await M.pasa(7900);
  M.a(8100,()=>M.llega(M.colgados[0]));
  assert.equal(await M.abre(comp),comp); limpio(M); assert.equal(M.pedidos,1); assert.ok(M.t<=8400,"abre en cuanto llega");
  await M.pasa(20000); limpio(M); assert.deepEqual([M.pedidos,M.puestos.size],[1,1]);

  M=movil({src}); await M.precarga(comp); await M.pasa(7900); M.cuelga=false;
  assert.equal(await M.abre(comp),comp); limpio(M); assert.equal(M.pedidos,2); assert.ok(M.t<=7900+4300);
  const abierta=M.c[comp]; await M.llega(M.colgados[0]); await M.pasa(20000);
  assert.equal(M.c[comp],abierta,"la vieja no pisa la abierta"); assert.deepEqual([M.pedidos,M.puestos.size],[2,1]);
});
for(const [src,comp] of [["compartido.js","Shared"],["viaje.js","ViajeHoja"],["panel-beta.js","BetaReviewHoja"]]){
  test("precarga colgada y reintento sin respuesta con "+comp+": avisa una vez, a los 8 s del toque, y no pide más",async()=>{
    const M=movil({src}); await M.precarga(comp); await M.pasa(7900);
    assert.equal(await M.abre(comp),null); avisa(M); assert.ok(M.t>=7900+8000,"el plazo es el del toque");
    await M.pasa(60000); limpio(M); assert.equal(M.pedidos,2);
    M.cuelga=false; assert.equal(await M.abre(comp),comp); limpio(M); assert.equal(M.pedidos,3);
    const abierta=M.c[comp]; for(const s of M.colgados) await M.llega(s);
    assert.equal(M.c[comp],abierta); assert.equal(M.puestos.size,1);
  });
  test("con las dos peticiones en camino abre la que llegue antes, y la otra no pisa: "+comp,async()=>{
    for(const gana of [0,1]){
      const M=movil({src}); await M.precarga(comp); await M.pasa(7900);
      M.a(14000,()=>M.llega(M.colgados[gana]));
      assert.equal(await M.abre(comp),comp); limpio(M); assert.equal(M.pedidos,2);
      const abierta=M.c[comp]; await M.llega(M.colgados[1-gana]);
      assert.equal(M.c[comp],abierta); assert.equal(M.puestos.size,1);
    }
  });
  test("precarga ya caducada: se toca a los 20 s, la primera llega a los 20,1 y abre, aunque la nueva se cuelgue: "+comp,async()=>{
    const M=movil({src}); await M.precarga(comp); await M.pasa(20000);
    M.a(20100,()=>M.llega(M.colgados[0]));
    assert.equal(await M.abre(comp),comp); limpio(M); assert.deepEqual([M.pedidos,M.puestos.size],[2,1]);
  });
  test("la precarga falla justo después de tocar: un reintento y abre; si también falla, avisa: "+comp,async()=>{
    for(const vuelve of [true,false]){
      const M=movil({src}); await M.precarga(comp); await M.pasa(1000);
      M.a(1100,()=>{ M.cuelga=!vuelve; M.colgados[0].onerror(); });
      if(!vuelve) M.a(1500,()=>M.colgados[1].onerror());
      assert.equal(await M.abre(comp),vuelve?comp:null); if(vuelve) limpio(M); else avisa(M);
      assert.equal(M.pedidos,2); await M.pasa(20000); assert.equal(M.pedidos,2);
    }
  });
}
test("red colgada al dejarlos leídos en reposo (trozosCalienta): al tocar después, abre",async()=>{
  const M=movil({src:"viaje.js"}); M.c.mcScheduleIdle=f=>f(); M.cuelga=true;
  M.c.trozosCalienta([["viaje.js","ViajeHoja"]]); assert.equal(M.pedidos,1);
  for(M.t+=8000;[...M.plazos].some(([,p])=>p.a<=M.t);) for(const [k,p] of [...M.plazos]) if(p.a<=M.t){ M.plazos.delete(k); p.f(); }
  await respira(); M.cuelga=false;
  for(const x of ["ViajeCrearHoja","ViajeHoja"]) assert.equal(await M.abre(x),x);
  limpio(M); assert.deepEqual([M.pedidos,M.puestos.size],[2,1]);
});

/* ACTUALIZACIÓN A MEDIAS (24/12/2026): la portada es de una versión y lo guardado, de otra. */
const textos=x=>typeof x==="string"?[x]:x&&x.h?x.h.flatMap(textos):[];
const hoja=M=>textos(M.c.MediasHoja(M.props));
test("una pieza de otra versión no se ejecuta: se dice en los tres idiomas y no se cierra sola",async()=>{
  for(const [lang,dice] of [["es","Actualización incompleta"],["en","Update incomplete"],["ca","Actualització incompleta"]]){
    // El componente existe en la vieja: sin mirar el sello se pintaría el de la otra versión.
    const M=movil({cache:VIEJO,red:false,sello:"nueva",lang});
    assert.equal(await M.abre("PrivacidadHoja"),"MediasHoja"); limpio(M);
    assert.equal(M.pedidos,0,"ninguna etiqueta puesta"); assert.equal(typeof M.c.PrivacidadHoja,"undefined");
    assert.equal(hoja(M)[0],dice); assert.equal(hoja(M).length,4);
    assert.equal(M.cache,VIEJO,"la copia que había no se pierde");
    M.props.onClose(); assert.equal(M.cierres,1,"se puede cerrar");
  }
});
for(const que of ["online","visibilitychange","cada60000","controllerchange"]) test("a medias y abierta, se completa sola al volver la red ("+que+")",async()=>{
  const M=movil({cache:VIEJO,red:false,sello:"nueva"});
  assert.equal(await M.abre("PrivacidadHoja"),"MediasHoja");
  M.avisa(que); assert.equal(await M.mira(),"MediasHoja","sin red sigue diciéndolo"); limpio(M);
  M.red=M.cree=true; M.avisa(que);
  assert.equal(await M.mira(),"PrivacidadHoja"); limpio(M);
  assert.equal([...M.oyen.values()].reduce((n,x)=>n+x.size,0),0,"completa, ya no escucha nada");
});
test("nunca en blanco: a los 300 ms sin llegar dice que está abriendo; con el hueco ya sabido, el aviso sale al momento",async()=>{
  for(const [lang,dice] of [["es","Abriendo…"],["en","Opening…"],["ca","Obrint…"]]){
    const M=movil({lang}); M.cuelga=true; M.abre("ActividadHoja",0); await M.pasa(200); assert.equal(M.pinta(),null,"abriendo deprisa no parpadea");
    await M.pasa(200); assert.equal(M.pinta(),"AbriendoTrozo"); assert.equal(M.c.AbriendoTrozo().h[0],dice);
  }
  // Con wifi pero sin internet: antes agotaba los tres reintentos (más de 2 s) con la pantalla vacía.
  const S=movil({red:false,cree:true,sello:"nueva"}); S.c.mcMedias=true;
  assert.equal(await S.abre("PrivacidadHoja"),"MediasHoja"); assert.ok(S.t<=300,"aviso a los "+S.t+" ms"); limpio(S);
  // Y sin que conteste nadie, no espera los 8 s.
  const C=movil({sello:"nueva"}); C.c.mcMedias=true; C.c.fetch=()=>new Promise(()=>{});
  assert.equal(await C.abre("PrivacidadHoja"),"MediasHoja"); assert.ok(C.t<=1700,"aviso a los "+C.t+" ms"); limpio(C);
});
test("con la ardilla de la carga en el aire no se pinta nada, ni el aviso ni la pantalla: entra al posarse",async()=>{
  for(const cuelga of [true,false]){
    const M=movil({}); M.c.__mcVuelo=1; M.c.requestAnimationFrame=f=>M.c.setTimeout(f,16); M.cuelga=cuelga;
    M.abre("ActividadHoja",0); await M.pasa(900); assert.equal(M.pinta(),null,"en el aire");
    M.c.__mcVuelo=2; M.avisa("mc-posada"); await M.pasa(300); assert.equal(M.pinta(),cuelga?"AbriendoTrozo":"ActividadHoja","posada");
  }
});
test("a medias, «Reintentar» la completa; con otra versión esperando, entra en ella",async()=>{
  const M=movil({cache:VIEJO,red:false,sello:"nueva"});
  await M.abre("PrivacidadHoja"); M.red=M.cree=true; M.props.otra();
  assert.equal(await M.mira(),"PrivacidadHoja"); limpio(M);
  const N=movil({cache:VIEJO,red:false,sello:"nueva"}); let entra=0;
  await N.abre("PrivacidadHoja"); N.c._mcWaiting={}; N.c.__mcApplyUpdate=()=>entra++; N.props.otra();
  assert.equal(entra,1);
});
test("sellada: con lo suyo abre a la primera; un fichero que el servidor no tiene es incompleta; sin red y entera, sin conexión",async()=>{
  const sello="nueva", bien=lee("src/lazy/paneles.js")+"\n/*mc:nueva*/\n";
  const M=movil({cache:bien,red:false,sello}); assert.equal(await M.abre("PrivacidadHoja"),"PrivacidadHoja"); limpio(M);
  assert.match([...M.puestos][0].integrity,/^sha256-.{44}$/,"solo se ejecuta el fichero que se ha leído");
  const N=movil({sello}); N.falta=true; assert.equal(await N.abre("PrivacidadHoja"),"MediasHoja"); limpio(N);
  const S=movil({red:false,sello}); assert.equal(await S.abre("PrivacidadHoja"),null); avisa(S);
  // La misma respuesta, con el arranque sabiendo que el worker que manda es de otra versión.
  const B=movil({red:false,sello}); B.c.mcMedias=true; assert.equal(await B.abre("PrivacidadHoja"),"MediasHoja"); limpio(B);
});
