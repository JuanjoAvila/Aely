// Qué ardilla sale en la despensa: la que celebra, la triste (lo guardado no llega) o la que se guarda la bellota (nada que dar).
// Cifras inventadas: el repo es público.
import assert from "node:assert/strict";
import fs from "node:fs";
import {cargarMotor,base,mov,dia} from "./helpers/plan-reparto-fixture.mjs";

// `--mutante=<n>`: rompe una regla a propósito; la prueba tiene que ponerse roja (npm no lo usa).
const OFERTA="despensa-oferta.js";
const MUT=[
  ["!(m.r.contra>m.r.presupuesto)) return null;","!(m.r.contra>=m.r.presupuesto)) return null;"],
  ["if(!m||m.c>0||!(","if(!m||!("],
  ["return v>=i||v!=null&&despensaMismo(v,i)?null:i;","return i;"],
  ["return v>=i||v!=null&&despensaMismo(v,i)?null:i;","return v!=null?null:i;"],
  ["return v>=i||v!=null&&despensaMismo(v,i)?null:i;","return v===i?null:i;"],
  ["{settings:Object.assign({},state.settings,{despEsc:inicio})}","{settings:{despEsc:inicio}}"],
  ["{settings:Object.assign({},state.settings,{despEsc:inicio})}","{expenses:state.expenses.slice(),settings:Object.assign({},state.settings,{despEsc:inicio})}"],
  ["return v>=inicio?state:Object","return Object"],
  ['const ESTADO3_AJUSTES_FUERA=["reservaRules"','const ESTADO3_AJUSTES_FUERA=["despEsc","reservaRules"',"00-core.js"],
  ["corto=!!of&&of.c<of.masC","corto=!!of&&of.c<=of.masC"],
  ["{llega:c>=of.masC,","{llega:true,"],
  ["return n===s||c>=of.masC?n:despensaMarca(n,of.inicio);","return n;"],
  ["return n===s||c>=of.masC?n:despensaMarca(n,of.inicio);","return despensaMarca(n,of.inicio);"],
  ["if(guarda.current) set(function(s){ return despensaMarca(s,vacia); });","set(function(s){ return despensaMarca(s,vacia); });"],
  ["if(guarda.current) set(function(s){ return despensaMarca(s,vacia); });",""],
  ["if((id||!agotado)&&guarda.current) guarda.current.corta();",""],
  ["if(!(state&&state.budget>0)||(state.accounts||[]).some(cuentaSinLeer)) return null;","if(!(state&&state.budget>0)) return null;"],
];
const nMut=(process.argv.find(a=>a.startsWith("--mutante="))||"").slice(10);
const rompe=(t,f)=>{ if(nMut==="") return t; const [a,b,m]=MUT[+nMut]; if((m||OFERTA)!==f) return t; assert.ok(t.includes(a),"el mutante "+nMut+" no encuentra su línea"); return t.split(a).join(b); };
const mutar=nMut===""?null:t=>rompe(t,MUT[+nMut][2]||OFERTA);
if(mutar&&MUT[+nMut][2]) mutar.modulo=MUT[+nMut][2];

let fallos=0;
const caso=(n,fn)=>{ try{ fn(); console.log("✓ "+n); }catch(e){ fallos++; console.log("✗ "+n+"\n    "+String(e.stack||e).split("\n").slice(0,3).join("\n    ")); } };
const copia=x=>JSON.parse(JSON.stringify(x)), en=iso=>cargarMotor(mutar,iso&&Date.parse(iso));
const c=en();

// Entran 930 €. Con 900 de límite hay 30 guardados; con 930, nada.
const st=(gastado,budget,over)=>base(Object.assign({budget,expenses:[mov("n1",3,-930,{merchant:"Nómina Empresa SL"}),mov("g1",5,gastado,{category:"super"})]},over||{}));
/* El componente de verdad con un React mínimo: `ve()` lo pinta y corre sus efectos; `mcDespensa` solo apunta qué se le pide.
   `lista:false`, como cuando sus posturas no han podido bajar. */
const src=rompe(fs.readFileSync(new URL("../src/lazy/"+OFERTA,import.meta.url),"utf8"),OFERTA), dash=fs.readFileSync(new URL("../src/modules/03-tab-dash.js",import.meta.url),"utf8");
const trozo=dash.slice(dash.indexOf("function despensaPartes("),dash.indexOf("function DespensaPuerta("))+src.slice(src.indexOf("function despensaTexto("));
function inicio(s,{m=c,lista=true}={}){
  const p={s,sale:[],pide:[],cortes:0}, celdas=[]; let i=0, efectos=[];
  const celda=v=>{ const k=i++; if(!(k in celdas)) celdas[k]=v; return k; }, igual=(a,b)=>!!a&&!!b&&a.length===b.length&&a.every((x,k)=>Object.is(x,b[k]));
  const efecto=(fn,deps)=>{ const x=celdas[celda({})]; if(igual(x.deps,deps)) return; efectos.push(()=>{ if(x.fuera) x.fuera(); x.deps=deps; x.fuera=fn(); }); };
  const mcD=(sec,o)=>{ p.sale.push(o.llega?"celebra":"triste"); return {aviso:0,arranca(){},corta(){}}; };
  mcD.pinta=()=>{}; mcD.espera=(sec,n,empieza)=>{ p.pide.push(n); if(empieza) empieza(); return ()=>{}; };
  mcD.esconde=()=>{ if(!lista) return null; p.sale.push("esconde"); return {corta(){ p.cortes++; }}; };
  const doble={React:{createElement:(t,q,...h)=>({t,p:q||{},h}),Fragment:"f"},ReactDOM:{createPortal:x=>x},document:{body:{}},mcDespensa:mcD,
    useMemo:fn=>fn(),useState:v=>{ const k=celda(v); return [celdas[k],n=>{ celdas[k]=n; }]; },useRef:v=>celdas[celda({current:v})],useEffect:efecto,useLayoutEffect:efecto,
    setTimeout:()=>0,clearTimeout(){},t:k=>k,tf:k=>k,eur:String,cycleMoney:String,RPT_DEPS_REPARTO:()=>[{}],Date:m.Date};
  ["despensaOferta","despensaVacia","despensaMarca","despensaMetido","usarDespensa","deshacerDespensa","despensaLibre","planReparto"].forEach(k=>{ doble[k]=m[k]; });
  const Des=new Function(...Object.keys(doble),trozo+";return Despensa;")(...Object.values(doble));
  const nodos=(n,f)=>Array.isArray(n)?n.flatMap(x=>nodos(x,f)):n&&typeof n==="object"?(f(n)?[n]:[]).concat(nodos(n.h,f)):[];
  p.ve=()=>{ i=0; efectos=[]; const b=m.dashboardBudgetStats(p.s), r=Des({state:p.s,set:fn=>{ p.s=fn(p.s); },agotado:b.budget!=null&&!(b.remaining>0),hoy:21});
    nodos(r,n=>n.p.ref).forEach(n=>{ n.p.ref.current={closest:()=>"tarjeta"}; }); efectos.forEach(f=>f()); p.boton=nodos(r,n=>n.t==="button"&&n.p.onClick&&n.p.className)[0]; return p; };
  p.toca=()=>{ p.boton.p.onClick(); return p.ve(); };
  return p.ve();
}
const marca=s=>s.settings.despEsc, NOV1=c.planReparto(st(950,930),{}).periodo.startMs;

caso("Cuál sale, con 930 € de límite y nada guardado",()=>{
  for(const [g,sale] of [[800,[]],[929.99,[]],[930,[]],[930.01,["esconde"]],[950,["esconde"]],[1400,["esconde"]]]){
    const p=inicio(st(g,930)); assert.deepEqual(p.sale,sale,"gastado "+g); assert.equal(p.boton,undefined,"sin botón, gastado "+g); assert.equal(marca(p.s),sale.length?NOV1:undefined);
  }
});
caso("Cuál sale al tocar «Usarlos», con 30 € guardados: triste solo si no llegan",()=>{
  for(const [g,sale,pide] of [[900,"celebra",[]],[910,"celebra",[]],[929.99,"celebra",[]],[930,"celebra",[]],[930.01,"triste",["triste"]],[950,"triste",["triste"]]]){
    const p=inicio(st(g,900)); assert.deepEqual([p.sale,p.pide],[[],pide],"antes de tocar, gastado "+g);
    assert.equal(c.despensaVacia(p.s,c.Date.now()),null,"con algo que dar no se guarda la bellota, gastado "+g);
    p.toca(); assert.deepEqual(p.sale,[sale],"gastado "+g);
    assert.equal(marca(p.s),sale==="triste"?NOV1:undefined,"marca, gastado "+g);
    p.ve(); assert.deepEqual(p.sale,[sale],"no sale otra detrás, gastado "+g);
  }
});
caso("Una vez por periodo: ni con el gasto siguiente ni al volver a abrir; en el periodo nuevo, otra",()=>{
  const p=inicio(st(950,930)); p.ve(); assert.deepEqual(p.sale,["esconde"]);
  p.s=Object.assign({},p.s,{expenses:p.s.expenses.concat([mov("g2",6,12)])}); p.ve(); assert.deepEqual(p.sale,["esconde"],"otro gasto");
  assert.deepEqual(inicio(copia(p.s)).sale,[],"al volver a abrir");
  const dic=en("2026-12-15T11:00:00Z"), s=copia(p.s);
  s.expenses.push(mov("n2",3,-930,{date:dia(3,12),merchant:"Nómina Empresa SL"}),mov("g3",5,960,{date:dia(5,12),category:"super"}));
  const q=inicio(s,{m:dic}); assert.deepEqual(q.sale,["esconde"],"en diciembre"); assert.ok(marca(q.s)>NOV1); assert.deepEqual(inicio(copia(q.s),{m:dic}).sale,[],"y otra vez, no");
});
caso("En «Mi ciclo», el mismo ciclo con el inicio movido unos días no es uno nuevo",()=>{
  const s=n=>st(950,930,{settings:{expenseBanks:["sabadell"],budgetCycle:true},expenses:[mov("n1",n,-930,{merchant:"Nómina Empresa SL"}),mov("g1",9,950,{category:"super"})]});
  const p=inicio(s(3)); assert.deepEqual(p.sale,["esconde"]);
  for(const n of [2,6,8]){ const x=s(n); x.settings.despEsc=marca(p.s); assert.notEqual(c.planReparto(x,{}).periodo.startMs,marca(p.s),"el inicio se mueve"); assert.deepEqual(inicio(x).sale,[],"nómina el día "+n); }
});
caso("La marca es un ajuste y nada más: el dinero, los gastos y los demás ajustes son los mismos",()=>{
  const s=st(950,930), antes=copia(s), n=c.despensaMarca(s,NOV1);
  assert.equal(n.expenses,s.expenses,"la misma lista: si cambia, se reescribe el histórico entero"); assert.deepEqual(s,antes,"no toca el de antes");
  const {settings,...resto}=copia(n), {settings:a,...r2}=antes; assert.deepEqual(resto,r2); assert.deepEqual(settings,{...a,despEsc:NOV1});
  assert.equal(c.despensaMarca(n,NOV1),n,"ya puesta, el mismo estado"); assert.equal(c.despensaMarca(n,NOV1-864e5),n,"y no va hacia atrás");
  for(const f of ["planReparto","dashboardBudgetStats"]) assert.deepEqual(copia(f==="planReparto"?c[f](n,{}):c[f](n)),copia(f==="planReparto"?c[f](s,{}):c[f](s)),f);
  // La triste cambia lo mismo que «Usarlos» sin ella, más la marca.
  const t=st(950,900), o=c.despensaOferta(t,c.Date.now()), usado=copia(c.usarDespensa(t,{n:o.n,inicio:o.inicio,c:o.c,ms:c.Date.now()})), p=inicio(t).toca();
  assert.deepEqual(copia(p.s.reservaLog),usado.reservaLog); assert.equal(p.s.expenses,t.expenses);
});
caso("Dos móviles: la ven los dos o uno, y al juntarse queda vista sin perder el ajuste del otro",()=>{
  const b=Object.assign(st(950,930),{_savedAt:1}), a=Object.assign(c.despensaMarca(b,NOV1),{_savedAt:2}), otro=Object.assign({},b,{settings:Object.assign({},b.settings,{theme:"blue"}),_savedAt:3});
  for(const [l,n] of [[a,otro],[otro,a]]){ const r=c.fusionarEstado3(copia(b),copia(l),copia(n)); assert.equal(marca(r.estado),NOV1); assert.equal(r.estado.settings.theme,"blue"); assert.equal(r.conflictos.length,0); assert.deepEqual(inicio(r.estado).sale,[]); }
  const los2=c.fusionarEstado3(copia(b),copia(a),copia(Object.assign({},a,{_savedAt:5}))); assert.equal(los2.conflictos.length,0); assert.equal(marca(los2.estado),NOV1);
});
caso("Si no se ha podido enseñar, no se da por vista; y si entra dinero a mitad, se corta",()=>{
  const p=inicio(st(950,930),{lista:false}); assert.deepEqual(p.sale,[]); assert.equal(marca(p.s),undefined); assert.deepEqual(inicio(p.s).sale,["esconde"]);
  const q=inicio(st(950,930)); q.ve(); assert.equal(q.cortes,0,"anotarla no la corta");
  q.s=Object.assign({},q.s,{expenses:q.s.expenses.concat([mov("n2",7,-100,{merchant:"Nómina Empresa SL"})])}); q.ve(); assert.ok(q.cortes>0);
});
caso("Con una cuenta sin leer o sin presupuesto no sale ninguna",()=>{
  assert.deepEqual(inicio(st(950,0)).sale,[]);
  const s=st(950,930); s.accounts=s.accounts.concat([{ent:"sabadell",name:"Otra",role:"diario",value:0,balanceStale:true}]);
  assert.ok(s.accounts.some(c.cuentaSinLeer),"el caso siembra una sin leer"); assert.deepEqual(inicio(s).sale,[]);
});
if(fallos){ console.log("\n"+fallos+" en rojo"); process.exit(1); }
console.log("\nOK despensa-ardillas");
