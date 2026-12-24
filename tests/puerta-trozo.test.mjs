/* La puerta de las pantallas que van fuera del index, cuando el fichero de la caché es de antes de que naciera la que se
   pide (23/12/2026): con el paneles.js viejo ya abierto o en caché, la puerta pintaba un componente que no existía y tiraba
   la app. Y cuando la red se queda colgada, sin contestar ni bien ni mal: la petición se quedaba para siempre y la
   pantalla no volvía a abrir (Chatin, 23/12/2026). Service worker, red y reloj imitados; la puerta y las pantallas,
   reales. Que una etiqueta pasada a otro documento no se ejecuta lo prueba en el navegador e2e/compartir-perezoso. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const PUERTA=lee("src/modules/15-import-hoja.js"), VIEJO="function PrivacidadHoja(){}";
// El vigilante del sello, el de verdad (shell.html).
const SUYO=lee("src/shell.html").match(/  window\.mcSuyo=function[\s\S]*?\n  \};\n/)[0];
const MODULOS=fs.readdirSync(new URL("../src/modules",import.meta.url)).filter(f=>f.endsWith(".js")).map(f=>lee("src/modules/"+f)).join("\n");
// Todas las pantallas que van aparte, sacadas del código: [fichero, componente].
const PUERTAS=[...MODULOS.matchAll(/PuertaTrozo,\{\s*src:"([\w-]+\.js)",\s*comp:"(\w+)"/g)].map(m=>[m[1],m[2]])
  .concat([...MODULOS.matchAll(/PuertaPanel\("(\w+)"\)/g)].map(m=>["paneles.js",m[1]]));
const respira=async()=>{ for(let i=0;i<20;i++) await Promise.resolve(); };

function movil({cache=null,red=true,cree=red,src="paneles.js"}){
  const NUEVO=lee("src/lazy/"+src);
  const M={ cache, red, src, NUEVO, cuelga:false, colgados:[], urls:[], pedidos:0, puestos:new Set(), avisos:[], cierres:0, plazos:new Map(), t:0 }; let id=0;
  const c=vm.createContext({ navigator:{get onLine(){ return M.cree; }}, t:k=>k, console, _mcMedias:null,
    setTimeout:(f,ms)=>{ M.plazos.set(++id,{f,a:M.t+ms}); return id; }, clearTimeout:i=>M.plazos.delete(i),
    document:{ implementation:{createHTMLDocument:()=>({adoptNode:s=>{ s.remove(); s.fuera=true; }})},
      createElement:()=>{ const s={remove(){ M.puestos.delete(s); }}; return s; },head:{appendChild:s=>{ M.pedidos++; M.urls.push(s.src); M.puestos.add(s);
      if(M.cuelga){ M.colgados.push(s); return; }
      // Como el worker de la web publicada (hasta PESO 3): contesta con lo que tiene y baja lo nuevo por detrás; sin red ni copia, index.html.
      const tenia=M.cache, sirve=tenia||(M.red?NUEVO:null);
      setImmediate(()=>{ if(sirve) vm.runInContext(sirve,c); s.onload(); if(M.red) M.cache=NUEVO; });
    }}},
    React:{createElement:(comp,p)=>{ assert.equal(typeof comp,"function","se pinta algo que existe"); return comp.name; }} });
  M.cree=cree; c.window=c;
  let huecos=[], i=0;
  c.useState=v=>{ const k=i++, h=huecos; if(!(k in h)) h[k]=v; return [h[k],x=>{ h[k]=x; }]; };
  c.useEffect=f=>{ const k=i++; if(!(k in huecos)) huecos[k]=f()||(()=>{}); };
  vm.runInContext("var mcSello;"+SUYO+PUERTA,c); M.c=c;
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
    let v=pinta();
    for(const fin=M.t+ms;M.t<=fin&&!v&&!M.cierres;M.t+=100){
      await new Promise(setImmediate); await respira();
      for(const [k,p] of [...M.plazos]) if(p.a<=M.t){ M.plazos.delete(k); p.f(); }
      await respira(); v=pinta();
    }
    if(v) mio.forEach(x=>typeof x==="function"&&x());
    return v;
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
  for(const x of ["PrivacidadHoja","CopiasVisor","BetaReviewHoja","ViajeHoja","ViajeCrearHoja","Shared","HojaImport","TourGuiado"]) assert.ok(PUERTAS.some(p=>p[1]===x),x);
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

/* La actualización a medias (Chatin, 24/12/2026): la página es de una versión y el service worker que manda da lo de la
   anterior. El sello se lee antes de ejecutar. */
const conSello=(texto)=>{
  const M=movil({cache:texto,red:false}); M.medias=0;
  vm.runInContext('mcSello="2.0-x"',M.c); M.c.mcAMedias=()=>{ M.medias++; M.c._mcMedias={}; };
  M.c.fetch=async()=>new Response(M.cache);
  return M;
};
for(const [que,texto] of [["de otra versión",lee("src/lazy/paneles.js")+"\n/*mc:1.0-x*/\n"],["de antes del sello",lee("src/lazy/paneles.js")],["que es la página",'<!doctype html><html data-mc="2.0-x">']])
  test("con sello, un trozo "+que+" no se ejecuta: avisa, cierra y cuenta como actualización a medias",async()=>{
    const M=conSello(texto);
    assert.equal(await M.abre("PrivacidadHoja"),null); avisa(M);
    assert.equal(M.pedidos,0,"no llega a la página"); assert.ok(M.medias>0); assert.equal(typeof M.c.PrivacidadHoja,"undefined");
  });
test("con sello, el trozo suyo abre; y si se completa mientras se espera, también",async()=>{
  const suyo=lee("src/lazy/paneles.js")+"\n/*mc:2.0-x*/\n", M=conSello(suyo);
  assert.equal(await M.abre("PrivacidadHoja"),"PrivacidadHoja"); limpio(M); assert.equal(M.medias,0);
  const N=conSello(lee("src/lazy/paneles.js")); N.cree=true; N.a(3000,()=>{ N.cache=suyo; });
  assert.equal(await N.abre("PrivacidadHoja"),"PrivacidadHoja"); limpio(N);
});
