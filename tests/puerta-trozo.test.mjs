/* La puerta de las pantallas que van fuera del index, cuando el fichero de la caché es de antes de que naciera la que se
   pide (23/12/2026): Actividad se mudó a copias.js y, con el copias.js viejo ya abierto o en caché, la puerta pintaba un
   componente que no existía y tiraba la app. Service worker, red y reloj imitados; la puerta y las pantallas, reales. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const PUERTA=lee("src/modules/15-import-hoja.js"), NUEVO=lee("src/lazy/copias.js"), VIEJO="function CopiasVisor(){}";
const respira=async()=>{ for(let i=0;i<20;i++) await Promise.resolve(); };

function movil({cache=null,red=true,cree=red}){
  const M={ cache, red, pedidos:0, puestos:new Set(), avisos:[], cierres:0, plazos:new Map(), t:0 }; let id=0;
  const c=vm.createContext({ navigator:{get onLine(){ return M.cree; }}, t:k=>k, console,
    setTimeout:(f,ms)=>{ M.plazos.set(++id,{f,a:M.t+ms}); return id; }, clearTimeout:i=>M.plazos.delete(i),
    document:{createElement:()=>{ const s={remove(){ M.puestos.delete(s); }}; return s; },head:{appendChild:s=>{ M.pedidos++; M.puestos.add(s);
      // Como public/sw.js: contesta con lo que tiene y baja lo nuevo por detrás; sin red ni copia, index.html.
      const tenia=M.cache, sirve=tenia||(M.red?NUEVO:null);
      setImmediate(()=>{ if(sirve) vm.runInContext(sirve,c); s.onload(); if(M.red) M.cache=NUEVO; });
    }}},
    React:{createElement:(comp,p)=>{ assert.equal(typeof comp,"function","se pinta algo que existe"); return comp.name; }} });
  M.cree=cree; c.window=c;
  let huecos=[], i=0;
  c.useState=v=>{ const k=i++, h=huecos; if(!(k in h)) h[k]=v; return [h[k],x=>{ h[k]=x; }]; };
  c.useEffect=f=>{ const k=i++; if(!(k in huecos)) huecos[k]=f()||(()=>{}); };
  vm.runInContext(PUERTA,c);
  // Abre una pantalla y deja correr el reloj hasta `ms`. → lo que queda pintado, o null.
  M.abre=async(comp,ms=9000)=>{
    huecos=[]; const mio=huecos, pinta=()=>{ huecos=mio; i=0; return c.PuertaTrozo({src:"copias.js",comp,p:{showToast:x=>M.avisos.push(x),onClose:()=>{ M.cierres++; }}}); };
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

test("en frío, Copias y Actividad en los dos órdenes: una sola descarga",async()=>{
  for(const orden of [["CopiasVisor","ActividadHoja"],["ActividadHoja","CopiasVisor"]]){
    const M=movil({}); for(const x of [...orden,...orden]) assert.equal(await M.abre(x),x);
    limpio(M); assert.equal(M.pedidos,1);
  }
});
test("con el fichero viejo en caché, Copias abre a la primera y Actividad en cuanto llega el nuevo",async()=>{
  for(const orden of [["CopiasVisor","ActividadHoja"],["ActividadHoja","CopiasVisor"]]){
    const M=movil({cache:VIEJO}); for(const x of [...orden,...orden]) assert.equal(await M.abre(x),x);
    limpio(M); assert.ok(M.pedidos<=3); assert.equal(M.cache,NUEVO);
  }
});
for(const [nombre,cree] of [["sin red",false],["con wifi pero sin internet",true]]) test("con el fichero viejo y "+nombre+", Actividad avisa y cierra, y Copias sigue abriendo",async()=>{
  const M=movil({cache:VIEJO,red:false,cree});
  assert.equal(await M.abre("ActividadHoja"),null); avisa(M);
  assert.equal(M.cache,VIEJO,"la copia que había no se pierde");
  assert.equal(await M.abre("CopiasVisor"),"CopiasVisor"); limpio(M);
  // Vuelve la red, sin reabrir la app.
  M.red=M.cree=true; assert.equal(await M.abre("ActividadHoja"),"ActividadHoja"); limpio(M);
});
test("sin red y sin copia avisa y cierra; al volver la red abre",async()=>{
  const M=movil({red:false}); assert.equal(await M.abre("ActividadHoja"),null); avisa(M);
  M.red=M.cree=true; assert.equal(await M.abre("ActividadHoja"),"ActividadHoja"); limpio(M);
  assert.equal(M.puestos.size,1,"el intento que no trajo nada no deja su <script>");
});
