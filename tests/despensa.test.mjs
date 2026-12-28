// La despensa: con el límite agotado, Inicio ofrece meter en el presupuesto lo que de verdad sobra este periodo.
// Cifras inventadas: el repo es público.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {execFileSync} from "node:child_process";
import {transformSync} from "esbuild";
import {createLogicSandbox,extractPureLogicSource} from "../scripts/load-pure-logic.mjs";
import {cargarMotor,base,mov,dia,NOV,AHORA} from "./helpers/plan-reparto-fixture.mjs";

// `--mutante=<n>`: rompe una regla a propósito; la prueba tiene que ponerse roja (npm no lo usa).
const MUT=[
  ["return r.contra<r.presupuesto?null:Math.max(0,r.libre+r.contra-r.presupuestoRaw)","return r.contra<r.presupuesto?null:Math.max(0,r.libre-(r.contra-r.presupuestoRaw))"],
  ["if(!of||of.n!==o.n||!despensaMismo(of.inicio,o.inicio)) return guardado;","if(!of) return guardado;"],
  ["const c=Math.min(of.c,o.c);","const c=o.c;"],
  ["else extra.amount=Math.min(g.amount,x.amount);","else extra.amount=Math.max(g.amount,x.amount);","00-core.js"],
  ["if(a.n!==b.n||despensaVisto(a,b)) return false;","return false;","00-core.js"],
  ["mismo?null:{cerrada:true}","null"],
  ["const baja=Math.min(","const baja=0*Math.min("],
  ["if(esDespensa(x)){ despensaC-=c; return; }","if(esDespensa(x)) despensaC-=c;"],
  ["(NOMINAS_VENTANA_DIAS+0.5)*864e5","7*864e5","00-core.js"],
  ["if(g.de.length<2) return;","return;"],
  ["Math.max(0,r.presupuestoRaw-r.libre-r.contra)","Math.max(0,r.previsto-Math.max(0,r.libre))"],
  ["if(!g.length) g=de.filter(function(x){ return despensaCuenta(x,P); });",""],
  // El toque es el mismo aunque cambie el modo, y un mes cerrado no se toca.
  ["if(despensaMes(va)!==despensaMes(ms)) return x;",""],
  ["if(!esDespensa(x)||!x.ciclo||","if(!esDespensa(x)||"],
  ["if(P.cycle){\r\n    log=","if(true){\r\n    log="],
  ["(NOMINAS_VENTANA_DIAS+0.5)*864e5","(NOMINAS_VENTANA_DIAS+1)*864e5","00-core.js"],
  ["Math.min(ta,tb)>=(ta<=tb?b:a).despensa||","","00-core.js"],
  ["!!a.ciclo===!!b.ciclo&&despensaMismo","despensaMismo","00-core.js"],
  ["if(otra) v=","if(false) v="],
  ["despensaMes(f(x))===hoy?","true?"],
  ["if(vio.length) x.vio=vio;",""],
  ["mg!==mx?mx<mg:","","00-core.js"],
  ["if(vg!==vx) return Object.assign({},vx>vg?x:g,extra);","if(vg!==vx) return Object.assign({},vx>vg?g:x,extra);","00-core.js"],
  ["if(x.q&&x.q[k]>0) q[k]=Math.min(g.q[k],x.q[k]);","q[k]=g.q[k];","00-core.js"],
  ["return despensa>0&&b>0?","return despensa>0?","03-tab-dash.js"],
  ["return c-mas;","return c;"],
  ["const puesto=hecho?despensaMetido(state,hecho):0,","const puesto=hecho?hecho.c:0,","despensa-oferta.js"],
  ["Math.min(puesto,planReparto(state,{}).libre)","puesto","despensa-oferta.js"],
  ["Math.min(puesto,planReparto(state,{}).libre)","planReparto(state,{}).libre","despensa-oferta.js"],
  // Nada se baja, se vacía ni se cierra solo.
  ["if(x.deshecha||g.deshecha){","if(false){","00-core.js"],
  ["if(!x.cerrada) delete out.cerrada;","","00-core.js"],
  ["f(x)>f(g)):!!g.cerrada","f(x)>f(g)):!!x.cerrada","00-core.js"],
  ["{amount:0,deshecha:true}","{amount:0}"],
  ["const state=despensaOrden(guardado,o.ms||Date.now())","const state=despensaAlDia(guardado,o.ms||Date.now())"],
  ["return cambia?Object.assign({},state,{reservaLog:despensaCon(log)}):state;","return state;"],
];
const nMut=(process.argv.find(a=>a.startsWith("--mutante="))||"").slice(10);
const mutar=nMut===""?null:t=>{ const [a,b]=MUT[+nMut]; assert.ok(t.includes(a),"el mutante "+nMut+" no encuentra su línea"); return t.split(a).join(b); };
if(mutar) mutar.modulo=MUT[+nMut][2];

let fallos=0;
const caso=(n,fn)=>{ try{ fn(); console.log("✓ "+n); }catch(e){ fallos++; console.log("✗ "+n+"\n    "+String(e.stack||e).split("\n").slice(0,3).join("\n    ")); } };
const ct=x=>Math.round(x*100), copia=x=>JSON.parse(JSON.stringify(x));
const T2=(d,h)=>Date.parse("2026-11-"+String(d).padStart(2,"0")+"T"+(h||"11:00:00")+"Z");
let c; try{ c=cargarMotor(mutar); }catch(e){ console.log(String(e.message)); process.exit(1); }

// Entran 930 €, límite de 900 €: hay 30 € guardados sea cual sea lo gastado.
const st=(gastado,over)=>base(Object.assign({expenses:[mov("n1",3,-930,{merchant:"Nómina Empresa SL"}),mov("g1",5,gastado,{category:"super"})]},over||{}));
const oferta=(s,m)=>(m||c).despensaOferta(s,(m||c).Date.now());
const usar=(s,o,ms,m)=>{ m=m||c; o=o||oferta(s,m); return o?m.usarDespensa(s,{n:o.n,inicio:o.inicio,c:o.c,ms:ms||m.Date.now()}):s; };
const quedan=(s,m)=>ct((m||c).dashboardBudgetStats(s).remaining);
const quita=(s,x)=>c.deshacerDespensa(s,x?{n:x.n,inicio:x.despensa}:{n:9,inicio:0});
const metido=s=>(s.reservaLog||[]).filter(c.esDespensa).reduce((a,x)=>a+ct(-x.amount),0);

caso("Las cuentas aprobadas, con 30 € guardados",()=>{
  const da=g=>{ const s=st(g), o=oferta(s); const u=usar(s,o); return [o&&o.c,o&&o.masC,quedan(u)]; };
  assert.deepEqual(da(900),[3000,0,3000],"justo en 0: quedan 30");
  assert.deepEqual(da(910),[3000,1000,2000],"10 de más: quedan 20");
  assert.deepEqual(da(930),[3000,3000,0],"30 de más: 0 libres");
  assert.deepEqual(da(930.01),[3000,3001,-1],"30,01 de más: 0,01 de más");
  assert.deepEqual(da(950),[3000,5000,-2000],"50 de más: pone los 30 y sigue 20 de más");
  assert.deepEqual(da(900.07),[3000,7,2993],"los céntimos, exactos");
});
caso("Sin límite agotado, sin nada guardado o sin saberlo, no hay aviso",()=>{
  assert.equal(oferta(st(899.99)),null,"queda un céntimo de límite");
  assert.equal(oferta(st(900,{budget:930})),null);
  assert.equal(oferta(st(930,{budget:930})),null,"despensa vacía");
  assert.equal(oferta(st(1000,{budget:950})),null,"ni en negativo");
  assert.equal(oferta(st(900,{budget:0})),null,"sin presupuesto");
  assert.equal(oferta(st(900,{expenses:[mov("g1",5,900,{category:"super"})]})),null,"sin ingresos no se sabe");
  const espera=st(900,{flows:[{id:"f1",type:"income",name:"Nómina Empresa",amount:930,day:28}],
    expenses:[mov("n0",3,-930,{merchant:"Nómina Empresa SL",date:dia(28,10)}),mov("g1",5,900,{category:"super"})]});
  assert.equal(c.planReparto(espera,{}).libre,null); assert.equal(oferta(espera),null,"la nómina aún no ha llegado");
  assert.equal(oferta(st(900,{accounts:base().accounts.concat([{ent:"caixabank",role:"ahorro",value:0,balanceStale:true}])})),null,"una cuenta sin leer");
});
caso("El ahorro, las metas, las deudas y los recibos no se tocan ni se ofrecen",()=>{
  const s=st(900,{aportaciones:[{id:"a1",name:"Fondo",amount:10}],fixed:[{id:"r1",name:"Fibra sintética",amount:8,day:25,freq:"mes",account:"sabadell"}]});
  const o=oferta(s); assert.equal(o.c,1200);
  const u=usar(s,o);
  for(const k of ["goals","aportaciones","debts","fixed","accounts","expenses","budget","settings"]) assert.equal(u[k],s[k],k);
  const a=c.planReparto(s,{}), b=c.planReparto(u,{});
  for(const k of ["entra","rec","deu","met","aho","gas","libre","gastado"]) assert.equal(b[k],a[k],k);
});
caso("Una reserva para metas sin destino conocido no se come lo añadido en la fila de Metas",()=>{
  const s=st(850,{reservaLog:[{id:"x",amount:20,date:dia(4)}],budget:870});
  const u=usar(s); assert.ok(metido(u)>0);
  assert.equal(c.planReparto(u,{}).met,c.planReparto(s,{}).met);
});
caso("Dos toques no suman dos veces y el importe se recalcula al guardar",()=>{
  const s=st(910), o=oferta(s), u=usar(s,o);
  assert.equal(usar(u,o),u,"el segundo toque no toca el estado"); assert.equal(metido(u),3000);
  const menos=st(910,{aportaciones:[{id:"a1",name:"Fondo",amount:25}]});
  assert.equal(metido(usar(menos,o)),500,"si ha entrado un gasto entre medias, solo lo que hay ahora");
  assert.equal(metido(usar(st(910,{budget:880}),o)),3000,"y nunca más de lo que decía la franja");
  assert.equal(metido(usar(st(910),{n:o.n,inicio:o.inicio-20*864e5,c:o.c})),0,"una franja del periodo anterior no vale");
  assert.equal(usar(st(910),o,T2(21,"13:00:00")).budget,900,"el límite del mes no cambia");
});
caso("Si luego sobra más y se vuelve a agotar, se puede usar otra vez",()=>{
  let s=usar(st(900)); assert.equal(oferta(s),null);
  s=Object.assign({},s,{expenses:s.expenses.concat([mov("g2",18,30),mov("n2",19,-250,{merchant:"Nómina Empresa SL"})])});
  const o=oferta(s); assert.deepEqual([o.n,o.c],[2,25000]);
  assert.equal(quedan(usar(s,o)),25000);
});

/* ---- Deshacer y dos móviles ---- */
const D="u-sintetico";
const mezcla=(a,b)=>{ // la nube es `b`: como `syncFromCloud`, los gastos se unen y los asientos con la función de la app
  const m=c.goalSyncPull(a,copia(b),D,"r1",false,true), ids=new Set(a.expenses.map(e=>e.id));
  return Object.assign({},b,a,m,{expenses:a.expenses.concat(b.expenses.filter(e=>!ids.has(e.id))),
    reservaLog:c.despensaJunta(m._goalSync.keepLocalReserves?a.reservaLog:b.reservaLog,a.reservaLog,b.reservaLog)});
};
const base0=s=>Object.assign({},s,c.goalSyncPull(s,copia(s),D,"r0",false,true));
const pant=s=>copia(s.reservaLog.filter(c.esDespensa)).sort((x,y)=>x.id<y.id?-1:1);
caso("Deshacer lo quita y, si se repite, no hace nada",()=>{
  const s=st(910), u=usar(s), x=u.reservaLog[0], d=quita(u,x);
  assert.equal(quedan(d),quedan(s)); assert.equal(quita(d,x),d); assert.equal(quita(s),s);
  assert.equal(oferta(d).c,3000,"y vuelve a ofrecerse"); assert.deepEqual([oferta(d).n,oferta(d).v],[1,2],"como la misma vez, que es la que tiene el otro móvil");
});
caso("Deshacer llega al otro móvil, gane quien gane la mezcla",()=>{
  const u=base0(usar(st(910))), d=quita(u,u.reservaLog[0]);
  assert.equal(metido(mezcla(u,d)),0); assert.equal(metido(mezcla(d,u)),0);
});
caso("1. Usar, deshacer y volver a usar con el otro móvil sin haber visto el deshacer: ni se pierde ni resucita",()=>{
  const B=base0(usar(st(910))), A1=quita(B,B.reservaLog[0]), A=usar(A1);
  assert.deepEqual(pant(A).map(x=>ct(x.amount)),[-3000]);
  for(const m of [mezcla(A,B),mezcla(B,A),mezcla(mezcla(A,B),B)]){ assert.equal(metido(m),3000); assert.equal(quedan(m),2000); assert.deepEqual(pant(m),pant(A)); }
  const Z=quita(A,A.reservaLog[0]);
  assert.equal(metido(mezcla(B,Z)),0); assert.equal(metido(mezcla(mezcla(B,A),Z)),0);
});
caso("2. Dos móviles sin red con cantidades distintas: una sola vez y nunca más de lo respaldado",()=>{
  const s=base0(st(910)), conFondo=Object.assign({},s,{expenses:s.expenses.concat([mov("inv",20,12.35,{category:"inversion"})])});
  const A=usar(s,null,T2(21)), B=usar(conFondo,null,T2(21,"10:30:00"));
  assert.deepEqual([metido(A),metido(B)],[3000,1765]);
  for(const m of [mezcla(A,B),mezcla(B,A)]){
    const f=c.despensaAlDia(m,c.Date.now()); assert.equal(metido(f),1765); assert.equal(quedan(f),765); assert.equal(c.planReparto(f,{}).libre,765);
    assert.equal(f.reservaLog.filter(c.esDespensa).length,1);
  }
  assert.deepEqual(pant(mezcla(A,B)),pant(mezcla(B,A)),"los dos acaban igual");
  // El que tenía más usó, además, la segunda vez: la mezcla no puede dejar más de lo que hay.
  const A2=usar(Object.assign({},A,{expenses:A.expenses.concat([mov("g3",20,20),mov("n3",20,-201,{merchant:"Nómina Empresa SL"})])}));
  const f=c.despensaAlDia(mezcla(A2,B),c.Date.now()), r=c.planReparto(f,{});
  assert.ok(r.previsto<=Math.max(0,r.libre),"lo que queda por gastar está respaldado: "+r.previsto+" / "+r.libre);
});
caso("El asiento no provoca un conflicto de Metas ni pierde lo que el otro móvil apartó",()=>{
  const s=base0(st(910,{goals:[{id:"m1",name:"Viaje",target:500,saved:0}]})), A=usar(s);
  const B=Object.assign({},s,{reservaLog:[{id:"x1",goalId:"m1",amount:5,date:dia(20)}],goals:[{id:"m1",name:"Viaje",target:500,saved:5}]});
  for(const m of [mezcla(A,B),mezcla(B,A)]){
    assert.equal(m._goalSync.conflicts.length,0); assert.equal(m.goals[0].saved,5);
    assert.equal(m.reservaLog.filter(x=>x.id==="x1").length,1); assert.equal(metido(m),3000);
  }
});

/* ---- Un recibo nuevo después ---- */
caso("Llega un recibo después de usarlo: lo añadido baja a lo que sigue respaldado",()=>{
  const u=usar(st(910)), con=x=>Object.assign({},u,{fixed:[{id:"r9",name:"Seguro sintético",amount:x,day:25,freq:"mes",account:"sabadell"}]});
  const al=x=>{ const f=c.despensaAlDia(con(x),c.Date.now()), r=c.planReparto(f,{}); return [metido(f),quedan(f),r.libre]; };
  assert.deepEqual(al(8),[2200,1200,1200]); assert.deepEqual(al(20),[1000,0,0]); assert.deepEqual(al(45),[0,-1000,-2500],"sin respaldo no queda nada añadido");
  const f=c.despensaAlDia(con(8),c.Date.now()); assert.equal(c.despensaAlDia(f,c.Date.now()),f,"una vez al día, no reescribe");
  assert.equal(c.despensaAlDia(u,c.Date.now()),u);
  assert.equal(metido(con(8)),3000,"lo guardado no se mueve"); assert.equal(metido(c.despensaAlDia(Object.assign({},con(8),{fixed:[]}),c.Date.now())),3000,"si el recibo se va, vuelve a estar entero");
  const gast=usar(st(950)); assert.equal(c.despensaAlDia(gast,c.Date.now()),gast,"con todo gastado no quita nada");
});

/* ---- El mismo límite en todas partes ---- */
const ts=(f,imp)=>{ const mod={exports:{}}, src=fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/^import\s[\s\S]*?from\s+"[^"]+";\r?\n/gm,"");
  new Function("module","exports",...Object.keys(imp),transformSync(src,{loader:"ts",format:"cjs"}).code)(mod,mod.exports,...Object.values(imp)); return mod.exports; };
caso("Inicio, Gastos, Plan, el mes cerrado, la racha y el servidor ven el mismo límite",()=>{
  const u=usar(st(910)), i=c.dashboardBudgetStats(u), p=c.planReparto(u,{});
  assert.deepEqual([ct(i.budget),p.presupuesto,ct(c.limiteDeStats(c.monthBudgetStats(u),u).budget)],[93000,93000,93000]);
  const S=ts("supabase/functions/_shared/presupuesto.ts",{});
  assert.equal(ct(Math.max(0,u.budget-S.reservadoDesde(u,i.periodStart))),93000,"el servidor resta el mismo registro");
  const dic=cargarMotor(mutar,Date.parse("2026-12-10T11:00:00Z")), cierra=x=>dic.closedMonthBudgetStats(Object.assign({budgetByMonth:{"2026-11":900}},x),dic.inicioDeMesMs(T2(10)),dic.inicioDeMesMs(dic.Date.now())), cerrado=cierra(u);
  assert.equal(ct(cerrado.budget),93000,"noviembre cerrado"); assert.equal(ct(cerrado.against),91000);
  assert.equal(ct(dic.dashboardBudgetStats(u).budget),90000,"y diciembre empieza con el suyo");
  const racha=x=>dic.underBudgetStreak(Object.assign({},x,{budgetByMonth:{"2026-11":900}}));
  assert.notDeepEqual(copia(racha(u)),copia(racha(st(910))),"la racha cuenta noviembre como cumplido");
  assert.equal(dic.despensaOferta(u,dic.Date.now()),null);
});
caso("3. Lo añadido no se cuenta como apartado para metas y deudas",()=>{
  const s=st(850,{budget:870,goals:[{id:"m1",name:"Viaje",target:500,saved:20}],reservaLog:[{id:"x1",goalId:"m1",amount:20,date:dia(4)}]}), u=usar(s), b=c.dashboardBudgetStats(u), r=c.planReparto(u,{});
  assert.equal(ct(b.apartado),2000); assert.equal(ct(b.despensa),metido(u)); assert.ok(metido(u)>0);
  assert.equal(r.despensa,metido(u)); assert.equal(r.presupuesto,87000-2000+metido(u));
  const solo=c.dashboardBudgetStats(usar(st(910))); assert.equal(ct(solo.apartado),0,"nunca en negativo");
  const mods=["03-tab-dash","04-tab-gastos","18-plan-deudas-metas","09-tab-debts-goals","14-v4-screens"].map(f=>fs.readFileSync(new URL("../src/modules/"+f+".js",import.meta.url),"utf8")).join("\n");
  assert.ok(!/reserved:bud\.reserved|reserved:bs\.reserved/.test(mods),"ninguna pantalla pinta el neto como apartado");
});

/* ---- 4. La versión anterior ---- */
caso("4. Un móvil con la versión anterior lo conserva y enseña el mismo límite",()=>{
  const SHA="2e4e3431a", ve=f=>execFileSync("git",["show",SHA+":"+f],{encoding:"utf8",maxBuffer:1<<28});
  const js=JSON.parse(ve("src/build-order.json")).map(f=>ve("src/modules/"+f)).join("\n");
  class Reloj extends Date{constructor(...a){super(...(a.length?a:[AHORA]));}static now(){return AHORA;}}
  const v=createLogicSandbox({Date:Reloj}); vm.runInNewContext(extractPureLogicSource(ve("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)),v);
  assert.equal(typeof v.despensaOferta,"undefined");
  const s=st(910,{goals:[{id:"m1",name:"Viaje",target:500,saved:0}]}), u=usar(s);
  assert.equal(ct(v.dashboardBudgetStats(u).budget),93000); assert.equal(quedan(u,v),2000);
  const p=v.planReparto(u,{}), q=c.planReparto(u,{});
  for(const k of ["presupuesto","met","libre","gastado","total"]) assert.equal(p[k],q[k],k);
  const m0=Object.assign({},s,v.goalSyncPull(s,copia(s),D,"r0",false,true));
  const baja=Object.assign({},m0,v.goalSyncPull(m0,copia(u),D,"r1",false,false),{reservaLog:copia(u.reservaLog)});
  assert.equal(baja._goalSync.keepLocalReserves,false,"se queda con el registro de la nube");
  const guarda=v.liberarReservasHuerfanas(v.seedFlows(v.applyReservaMensual(baja)));
  assert.deepEqual(copia(guarda.reservaLog),copia(u.reservaLog)); assert.deepEqual(copia(v.slimForCloud(guarda).reservaLog),copia(u.reservaLog));
  assert.equal(metido(mezcla(base0(u),guarda)),3000);
});

/* ---- 5. Cambio de periodo ---- */
const ciclo=(exp,over)=>base(Object.assign({settings:{expenseBanks:["sabadell"],budgetCycle:true},expenses:exp},over||{}));
const otro=(d,h)=>cargarMotor(mutar,T2(d,h));
caso("5. «Mi ciclo»: mismo límite en Inicio y Plan, y no pasa al ciclo siguiente",()=>{
  const s=ciclo([mov("n1",3,-930,{merchant:"Nómina Empresa SL"}),mov("g1",5,910,{category:"super"})]);
  assert.equal(c.dashboardBudgetStats(s).cycle,true);
  const u=usar(s); assert.equal(metido(u),3000); assert.equal(quedan(u),2000); assert.equal(c.planReparto(u,{}).presupuesto,93000);
  const sig=Object.assign({},u,{expenses:u.expenses.concat([mov("n2",3,-930,{merchant:"Nómina Empresa SL",date:dia(3,12)})])});
  const m=cargarMotor(mutar,Date.parse("2026-12-05T11:00:00Z")); assert.equal(ct(m.dashboardBudgetStats(sig).budget),90000);
  assert.equal(m.despensaAlDia(sig,m.Date.now()),sig,"sin nada que arreglar");
});
caso("5. La nómina se adelanta al mismo día o a antes de usarlo: se queda en el ciclo que acaba",()=>{
  const s=ciclo([mov("n1",3,-930,{merchant:"Nómina Empresa SL",date:dia(25,10)}),mov("g1",5,910,{category:"super"})]), u=usar(s,null,T2(21));
  assert.equal(metido(u),3000);
  for(const d of [21,20]){
    const m=otro(23), sig=Object.assign({},u,{expenses:u.expenses.concat([mov("n2",d,-930,{merchant:"Nómina Empresa SL"})])});
    assert.equal(m.repPeriodo(sig,m.Date.now()).startMs>T2(19),true);
    const f=m.despensaAlDia(sig,m.Date.now()), b=m.dashboardBudgetStats(f);
    assert.equal(ct(b.budget),90000,"el ciclo nuevo empieza sin él"); assert.equal(ct(b.despensa),0); assert.equal(m.despensaAlDia(f,m.Date.now()),f);
    const ms=Date.parse(f.reservaLog[0].date); assert.ok(ms<b.periodStart&&ms>=T2(d-2),"y se queda en el que acaba");
    // El otro móvil, aún con la fecha vieja, no lo devuelve al ciclo nuevo.
    for(const j of [c.despensaJunta(u.reservaLog,u.reservaLog,f.reservaLog),c.despensaJunta(f.reservaLog,f.reservaLog,u.reservaLog)])
      assert.deepEqual(copia(m.despensaAlDia(Object.assign({},sig,{reservaLog:j}),m.Date.now()).reservaLog),copia(f.reservaLog));
  }
});
caso("5. El mismo ciclo cambia de día de inicio: sigue contando, y dos móviles con inicios distintos lo suman una vez",()=>{
  const con=(d,a)=>ciclo([mov("n1",d,-930,{merchant:"Nómina Empresa SL"}),mov("g1",6,910,{category:"super"})]);
  const A=base0(usar(con(3),null,T2(21))), B=usar(con(5),null,T2(21));
  assert.notEqual(A.reservaLog[0].id,B.reservaLog[0].id);
  const m=c.despensaJunta(B.reservaLog,A.reservaLog,B.reservaLog); assert.equal(m.length,1); assert.equal(ct(-m[0].amount),3000);
  assert.deepEqual(copia(m),copia(c.despensaJunta(A.reservaLog,B.reservaLog,A.reservaLog)));
  const pronto=otro(4), P=usar(ciclo([mov("n1",3,-930,{merchant:"Nómina Empresa SL"}),mov("g1",3,910,{category:"super"})]),null,T2(4),pronto);
  assert.equal(metido(P),3000);
  const movido=Object.assign({},P,{expenses:[mov("n1",5,-930,{merchant:"Nómina Empresa SL"}),mov("g1",6,910,{category:"super"})]});
  const f=c.despensaAlDia(movido,c.Date.now()); assert.equal(quedan(f),2000,"no se queda huérfano"); assert.equal(c.despensaAlDia(f,c.Date.now()),f);
});
caso("5. Pasar de «mes» a «Mi ciclo» no lo suma dos veces ni deja de estar respaldado",()=>{
  const s=st(910,{expenses:[mov("n1",12,-930,{merchant:"Nómina Empresa SL"}),mov("g1",13,910,{category:"super"})]}), u=usar(s);
  const x=c.despensaAlDia(Object.assign({},u,{settings:{expenseBanks:["sabadell"],budgetCycle:true}}),c.Date.now()), r=c.planReparto(x,{});
  assert.ok(r.previsto<=Math.max(0,r.libre)); assert.ok(quedan(usar(x))<=2000);
});
/* ---- Dos móviles que no conocen las mismas nóminas (verificación de la cuenta, 22/12/2026) ---- */
const NOM={merchant:"Nómina Empresa SL"}, fondo=x=>[{id:"a1",name:"Fondo",amount:x}];
// El dinero del periodo, tras la mezcla y ya al día: lo añadido, lo que queda en Inicio y lo que sobra en Plan.
const alDia=(m,k)=>{ const f=(k||c).despensaAlDia(m,(k||c).Date.now()), r=(k||c).planReparto(f,{}); assert.equal((k||c).despensaAlDia(f,(k||c).Date.now()),f,"y no vuelve a escribir"); return {f,desp:r.despensa,quedan:quedan(f,k),libre:r.libre}; };
caso("6. Dos nóminas a 7, 8, 9 y 10 días y un móvil que aún no tiene la primera: se suma una vez, en los dos órdenes",()=>{
  for(const sep of [6,7,8,9,10]) for(const gasto of [900,950,1000]){
    const g=mov("g1",20,gasto,{category:"super"}), n2=mov("n2",5+sep,-930,NOM), h="sep "+sep+", gasto "+gasto;
    const A=base0(usar(ciclo([mov("n1",5,-200,NOM),n2,g],{aportaciones:fondo(200)}))), B=base0(usar(ciclo([n2,g])));
    assert.deepEqual([metido(A),metido(B)],[3000,3000],h);
    assert.equal(B.reservaLog[0].despensa-A.reservaLog[0].despensa,sep*864e5,h);
    for(const [a,b] of [[A,B],[B,A]]){
      const junto=c.despensaJunta(b.reservaLog,a.reservaLog,b.reservaLog); assert.equal(junto.length,1,h);
      const x=alDia(Object.assign(mezcla(a,b),{aportaciones:fondo(200)}));
      assert.deepEqual([x.desp,x.quedan,x.libre],[3000,ct(930-gasto),ct(930-gasto)],h);
    }
  }
});
caso("6. Nóminas encadenadas (días 1, 11 y 21): un móvil ancla en la primera y otro en la última, y se suma una vez",()=>{
  const n=[mov("n1",1,-200,NOM),mov("n2",11,-930,NOM),mov("n3",21,-930,NOM)], g=mov("g1",21,950,{category:"super"});
  const A=base0(usar(ciclo([n[0],n[1],g],{aportaciones:fondo(200)}))), B=base0(usar(ciclo([n[2],g])));
  assert.deepEqual([metido(A),metido(B)],[3000,3000]);
  // En días: donde el reloj cambia por medio (Nueva York, el 1 de noviembre) son 20 días y una hora.
  assert.equal(Math.round((B.reservaLog[0].despensa-A.reservaLog[0].despensa)/864e5),20);
  // Con todo sobra mucho más (otra nómina entera) o lo justo: el toque es el mismo y son 30.
  for(const aho of [200,930]) for(const [a,b] of [[A,B],[B,A]]){
    const x=alDia(Object.assign(mezcla(a,b),{aportaciones:fondo(aho)}));
    assert.equal(x.desp,3000,"ahorro "+aho); assert.equal(x.quedan,-2000);
    assert.equal(x.f.reservaLog.filter(c.esDespensa).length,1);
    // Quien vuelve con el suyo sin unir no lo resucita, y deshacerlo desde cualquiera de los dos lo quita del todo.
    assert.equal(alDia(Object.assign(mezcla(x.f,b),{aportaciones:fondo(aho)})).desp,3000);
    for(const o of [A.reservaLog[0],B.reservaLog[0]]){
      const d=quita(x.f,o); assert.equal(metido(d),0); assert.equal(alDia(Object.assign(mezcla(d,b),{aportaciones:fondo(aho)})).desp,0);
    }
  }
});
caso("6. El total del periodo nunca pasa de lo respaldado, tampoco con más gastado que el límite",()=>{
  for(const gasto of [900,930,950,1000,1200]){
    const s=st(gasto), uno=usar(s), x=uno.reservaLog[0];
    // Gastar más después no se lleva nada de lo que sí estaba respaldado.
    assert.equal(c.despensaAlDia(uno,c.Date.now()),uno,"gasto "+gasto);
    const dos=alDia(Object.assign({},uno,{reservaLog:[x,Object.assign({},x,{id:x.id.replace(/1$/,"2"),n:2})]}));
    assert.deepEqual([dos.desp,dos.quedan,dos.libre],[3000,ct(930-gasto),ct(930-gasto)],"gasto "+gasto);
  }
});
/* ---- Un mes cerrado no cambia por nada de después (segunda vuelta de la cuenta, 22/12/2026) ---- */
const en=iso=>cargarMotor(mutar,Date.parse(iso)), modo=(s,v)=>Object.assign({},s,{settings:Object.assign({},s.settings,{budgetCycle:v})});
const srv=ts("supabase/functions/_shared/presupuesto.ts",{});
// Los meses de 2026 ya cerrados en la app y en el servidor, y el límite de ahora.
const mesesDe=(k,s,meses)=>meses.map(m=>{
  const de=k.inicioDeMesMs(Date.parse("2026-"+m+"-15T12:00:00Z")), a=k.inicioDeMesMs(de+35*864e5);
  const app=ct(k.closedMonthBudgetStats(Object.assign({},s,{budgetByMonth:{["2026-"+m]:900}}),de,a).budget);
  assert.equal(90000-ct(srv.reservadoDesde(s,de))+ct(srv.reservadoDesde(s,a)),app,"el servidor, igual en "+m); return app; });
const limite=(k,s)=>ct(k.dashboardBudgetStats(s).budget);
const enMes=(id,m,d,x,e)=>mov(id,d,x,Object.assign({date:dia(d,m)},x<0?NOM:{category:"super"},e||{}));
caso("7. Pasar de «Mi ciclo» a «mes», y al revés, no mueve lo usado a otro mes",()=>{
  const oct=[enMes("n1",10,28,-930),enMes("g1",10,29,960)];
  for(const [n,ciclo,cambio,mas] of [["a mes el 01/11",true,"2026-11-01T11:00:00Z",[]],["con gasto en noviembre",true,"2026-11-05T11:00:00Z",[enMes("g2",11,2,100)]],
    ["con nómina y gasto en noviembre",true,"2026-11-28T11:00:00Z",[enMes("g2",11,2,100),enMes("n2",11,27,-930)]],["a ciclo el 01/11",false,"2026-11-01T11:00:00Z",[]]]){
    const m0=en("2026-10-30T11:00:00Z"), k=en(cambio), s=modo(base({expenses:oct}),ciclo), u=usar(s,null,null,m0);
    assert.equal(metido(u),3000,n);
    const antes=Object.assign({},u,{expenses:oct.concat(mas)}); assert.deepEqual(mesesDe(k,antes,["10","11"]),[93000,90000],n);
    const pasa=k.despensaAlDia(modo(antes,!ciclo),k.Date.now()); assert.deepEqual(mesesDe(k,pasa,["10","11"]),[93000,90000],n+", al cambiar");
    const vuelve=k.despensaAlDia(modo(pasa,ciclo),k.Date.now()); assert.deepEqual(mesesDe(k,vuelve,["10","11"]),[93000,90000],n+", al volver");
    assert.equal(limite(k,vuelve),limite(k,antes),n);
  }
});
caso("7. Mes y medio sin nómina, «Mi ciclo» cae a mes él solo: lo usado en diciembre se queda en diciembre",()=>{
  const s=modo(base({expenses:[enMes("n1",10,28,-930),enMes("g1",10,29,960)]}),true), u=usar(s,null,null,en("2026-12-05T11:00:00Z"));
  assert.equal(metido(u),3000);
  for(const d of ["14","20","31"]){ const k=en("2026-12-"+d+"T11:00:00Z"), f=k.despensaAlDia(u,k.Date.now());
    assert.equal(k.repPeriodo(f,k.Date.now()).cycle,false); assert.deepEqual(mesesDe(k,f,["10","11"]),[90000,90000]); assert.equal(limite(k,f),93000); }
});
caso("7. La nómina que empieza ciclo en otro mes no se lleva el toque a él",()=>{
  // Usado el 30/10; luego se borra esa nómina y la que queda es del 02/11: a cinco días, el mismo ciclo movido.
  const m0=en("2026-10-30T11:00:00Z"), k=en("2026-11-20T11:00:00Z"), u=usar(modo(base({expenses:[enMes("n1",10,28,-930),enMes("g1",10,29,960)]}),true),null,null,m0);
  const f=k.despensaAlDia(Object.assign({},u,{expenses:[enMes("n1",11,2,-930),enMes("g1",10,29,960)]}),k.Date.now());
  assert.deepEqual(mesesDe(k,f,["10","11"]),[93000,90000]);
});
caso("8. Un móvil en «mes» y otro en «Mi ciclo», con la nómina entre el 9 y el 25: el mismo toque cuenta una vez y noviembre se cierra con él",()=>{
  const dic=en("2026-12-10T11:00:00Z");
  for(const D of [9,12,13,15,25]){
    const k=en("2026-11-"+String(D+3).padStart(2,"0")+"T11:00:00Z"), s=base({expenses:[enMes("n0",10,D,-930),enMes("g0",10,D,900),mov("n1",D,-930,NOM),mov("g1",D,960,{category:"super"})]});
    const A=base0(usar(modo(s,false),null,null,k)), B=base0(usar(modo(s,true),null,k.Date.now()+6e4,k)); assert.deepEqual([metido(A),metido(B)],[3000,3000],"día "+D);
    for(const [a,b] of [[A,B],[B,A]]) for(const v of [false,true]){
      const f=k.despensaAlDia(modo(mezcla(a,b),v),k.Date.now()); assert.equal(f.reservaLog.length,1,"día "+D); assert.equal(limite(k,f),93000);
      assert.deepEqual(mesesDe(dic,f,["10","11"]),[90000,93000],"día "+D);
      assert.equal(metido(k.despensaJunta(f.reservaLog,f.reservaLog,b.reservaLog).reduce((o,x)=>({reservaLog:o.reservaLog.concat(x)}),{reservaLog:[]})),3000,"y no vuelve");
    }
  }
});
caso("8. Dos ciclos a 11 días justos son dos, y a 10 el mismo, también con el cambio de hora en medio",()=>{
  // El 25/10/2026 el día tiene 25 horas y el 28/03/2027, 23.
  for(const [d1,d2,mismo] of [["2026-10-20","2026-10-31",false],["2026-10-20","2026-10-30",true],["2027-03-20","2027-03-31",false],["2027-03-20","2027-03-30",true],["2026-11-03","2026-11-14",false]]){
    const h=d=>c.madridMediodiaMs?c.madridMediodiaMs(d):Date.parse(d+"T11:00:00Z"), ini=d=>c.repPeriodo(modo(base({expenses:[mov("n",1,-930,Object.assign({date:d+"T10:00:00.000Z"},NOM))]}),true),h(d)).startMs;
    assert.equal(c.despensaMismo(ini(d1),ini(d2)),mismo,d1+" y "+d2);
  }
  const g=(id,m,d)=>enMes(id,m,d,960), A=usar(modo(base({expenses:[enMes("n1",10,20,-930),g("g1",10,21)]}),true),null,null,en("2026-10-22T11:00:00Z"));
  const B=usar(modo(base({expenses:[enMes("n2",10,31,-930),g("g2",10,31)]}),true),null,null,en("2026-11-01T11:00:00Z"));
  assert.deepEqual([metido(A),metido(B)],[3000,3000]); assert.equal(c.despensaJunta([],A.reservaLog,B.reservaLog).length,2,"son dos toques");
});
caso("9. Usar, deshacer y volver a usar sin red mientras el otro móvil usa dos veces: quedan las dos",()=>{
  for(const ciclo of [true,false]){
    const k=en("2026-11-03T11:00:00Z"), k2=en("2026-11-04T11:00:00Z"), t0=k.Date.now(), s=base0(modo(base({expenses:[mov("n1",3,-930,Object.assign({date:"2026-11-03T08:00:00.000Z"},NOM)),mov("g1",3,910,{category:"super",date:"2026-11-03T09:00:00.000Z"})]}),ciclo));
    const A1=usar(s,null,t0,k), A=usar(k.deshacerDespensa(A1,{n:1,inicio:A1.reservaLog[0].despensa,ms:t0}),null,t0+6e4,k), B1=usar(s,null,t0+12e4,k);
    const B=usar(Object.assign({},B1,{expenses:B1.expenses.concat([mov("i2",4,-250,NOM),mov("g2",4,50)]),fixed:[{id:"r9",name:"Seguro sintético",amount:200,day:25,freq:"mes",account:"sabadell"}]}),null,null,k2);
    assert.deepEqual([metido(A),metido(B)],[3000,8000]);
    for(const j of [mezcla(A,B),mezcla(B,A),mezcla(mezcla(A,B),B)]){ const m=Object.assign(j,{fixed:B.fixed}), f=k2.despensaAlDia(m,k2.Date.now()); assert.equal(metido(f),8000); assert.equal(limite(k2,f),98000); }
  }
  // Vuelta a usar tras deshacerla, manda la última, aunque en el otro móvil la anterior siguiera puesta con menos.
  const x={id:"despensa|1|1",amount:-10,date:dia(21),despensa:T2(1),n:1}, y=Object.assign({},x,{id:"despensa|1|1|2",v:2,amount:-30});
  for(const [a,b] of [[x,y],[y,x]]){ const j=c.despensaJunta([],[a],[b]); assert.equal(j.length,1); assert.equal(j[0].amount,-30); }
  const cero=c.despensaJunta([],[Object.assign({},x,{amount:0})],[y]); assert.deepEqual(cero.map(z=>z.amount),[-30],"deshecha sí deja volver a usarla");
});
caso("10. Dos toques de verdad no se funden aunque los dos sean el primero de su periodo",()=>{
  // Uno en «mes» el 02/11 y otro, ya en «Mi ciclo», el 08/11 con la nómina del 05/11.
  const A=usar(base({expenses:[mov("n0",1,-930,NOM),mov("g0",1,960)]}),null,null,en("2026-11-02T11:00:00Z")), B=usar(modo(base({expenses:[mov("n1",5,-930,NOM),mov("g1",6,960)]}),true),null,null,en("2026-11-08T11:00:00Z"));
  assert.deepEqual([metido(A),metido(B)],[3000,3000]); for(const j of [c.despensaJunta([],A.reservaLog,B.reservaLog),c.despensaJunta([],B.reservaLog,A.reservaLog)]) assert.equal(j.length,2);
  // El mismo móvil, en dos ciclos; luego borra la segunda nómina y quedan los dos en uno.
  const oct=[enMes("n1",10,25,-930),enMes("g1",10,26,960)], u=usar(modo(base({expenses:oct}),true),null,null,en("2026-10-30T11:00:00Z"));
  const dos=usar(Object.assign({},u,{expenses:oct.concat([mov("n2",6,-930,NOM),mov("g2",6,960)])}),null,null,en("2026-11-08T11:00:00Z"));
  assert.deepEqual(dos.reservaLog.map(x=>x.n),[1,1]); assert.equal(metido(dos),6000);
  const k=en("2026-11-09T11:00:00Z"), f=k.despensaAlDia(Object.assign({},dos,{expenses:oct.concat([mov("n3",6,-930,{merchant:"Transferencia"})])}),k.Date.now());
  assert.equal(f.reservaLog.filter(x=>x.n===1&&!x.de).length,2); assert.deepEqual(mesesDe(k,f,["10"]),[93000]);
});
caso("10. El mismo toque en dos móviles a un lado y otro del día 1 cuenta en el mes del primero",()=>{
  const s=modo(base({expenses:[enMes("n1",10,28,-930),enMes("g1",10,29,960)]}),true), A=base0(usar(s,null,null,en("2026-10-30T11:00:00Z"))), B=base0(usar(s,null,null,en("2026-11-02T11:00:00Z"))), k=en("2026-11-05T11:00:00Z");
  for(const m of [mezcla(A,B),mezcla(B,A)]){ const f=k.despensaAlDia(m,k.Date.now()); assert.equal(metido(f),3000); assert.deepEqual(mesesDe(k,f,["10","11"]),[93000,90000]); }
});
caso("11. Un recibo que llega con el mes del toque ya cerrado baja lo de ahora y no aquel mes",()=>{
  const s=modo(base({expenses:[enMes("n1",10,28,-930),enMes("g1",10,29,910)]}),true), u=base0(usar(s,null,null,en("2026-10-30T11:00:00Z"))), k=en("2026-11-05T11:00:00Z");
  const con=x=>Object.assign({},u,{fixed:[{id:"r9",name:"Seguro sintético",amount:x,day:25,freq:"mes",account:"sabadell"}]});
  const f=k.despensaAlDia(con(8),k.Date.now()); assert.equal(limite(k,f),92200); assert.deepEqual(mesesDe(k,f,["10","11"]),[93000,89200]);
  assert.equal(k.despensaAlDia(f,k.Date.now()),f,"y no vuelve a escribir");
  // El otro móvil lo baja por su cuenta: al juntarse no se baja dos veces.
  const g=k.despensaAlDia(con(8),k.Date.now()+36e5); for(const [a,b] of [[f,g],[g,f],[f,con(8)],[con(8),f]]){ const m=k.despensaAlDia(mezcla(a,b),k.Date.now()); assert.equal(limite(k,m),92200); assert.deepEqual(copia(m.reservaLog),copia(f.reservaLog)); }
  const d=k.deshacerDespensa(f,{n:1,inicio:u.reservaLog[0].despensa,ms:k.Date.now()}); assert.equal(limite(k,d),90000); assert.deepEqual(mesesDe(k,d,["10","11"]),[90000,90000]);
  assert.equal(limite(k,k.despensaAlDia(mezcla(d,f),k.Date.now())),90000,"deshecho, tampoco vuelve la baja suelta");
});
caso("11. Nóminas encadenadas y usado en días distintos: una vez, y cerrado el ciclo la copia vieja no vuelve a sumar",()=>{
  // Uno lo usa el 12 sabiendo de las nóminas del 1 y el 11; el otro, el 22, solo de la del 21. Con las tres es un ciclo.
  const n=[mov("n1",1,-200,NOM),mov("n2",11,-930,NOM),mov("n3",21,-930,NOM)], g=[mov("g1",11,950,{category:"super"}),mov("g2",21,950,{category:"super"})];
  const A=base0(usar(ciclo([n[0],n[1],g[0]],{aportaciones:fondo(200)}),null,null,en("2026-11-12T11:00:00Z"))), k=en("2026-11-22T11:00:00Z"), B=base0(usar(ciclo([n[2],g[1]]),null,null,k));
  assert.deepEqual([metido(A),metido(B)],[3000,3000]);
  const todo=(x,mas)=>Object.assign({},x,{aportaciones:fondo(200),expenses:n.concat(g,mas||[])}), dic=en("2026-12-10T11:00:00Z"), n4=[enMes("n4",12,4,-930)];
  for(const [a,b] of [[A,B],[B,A]]){
    const x=alDia(todo(mezcla(a,b)),k); assert.equal(x.desp,3000); assert.equal(limite(k,x.f),93000);
    for(const [p,q] of [[x.f,B],[B,x.f],[x.f,A],[A,x.f]]){ const z=dic.despensaAlDia(todo(mezcla(p,q),n4),dic.Date.now()); assert.deepEqual(mesesDe(dic,z,["11"]),[93000]); assert.equal(limite(dic,z),90000); }
  }
});
caso("11. Dos ciclos de verdad en el mismo mes siguen siendo dos toques, en «Mi ciclo» y en «mes»",()=>{
  const n=[mov("n1",5,-930,NOM),mov("n2",20,-930,NOM)], g=[mov("g1",6,900,{category:"super"}),mov("g2",20,900,{category:"super"})];
  const A=base0(usar(ciclo([n[0],g[0]]),null,null,en("2026-11-07T11:00:00Z"))), B=base0(usar(ciclo([n[1],g[1]]),null,null,en("2026-11-21T11:00:00Z")));
  assert.deepEqual([metido(A),metido(B)],[3000,3000]);
  for(const [a,b] of [[A,B],[B,A]]) for(const v of [true,false]){ const f=c.despensaAlDia(modo(Object.assign(mezcla(a,b),{expenses:n.concat(g)}),v),c.Date.now()); assert.equal(f.reservaLog.length,2); assert.equal(metido(f),6000); }
});
/* ---- Solo un toque cambia lo guardado (23/12/2026) ---- */
const hiela=x=>{ if(x&&typeof x==="object"&&!Object.isFrozen(x)){ Object.freeze(x); Object.values(x).forEach(hiela); } return x; };
caso("14. Abrir en un aparato al que le faltan datos no toca lo guardado: solo cambia lo que se pinta",()=>{
  const u=usar(st(910)), corto=hiela(Object.assign(copia(u),{aportaciones:fondo(30)})), v=c.despensaVista(corto,null);
  assert.equal(metido(corto),3000); assert.equal(metido({reservaLog:v.log}),0,"aquí no sobra nada y no se enseña"); assert.equal(v.de,corto.reservaLog);
  assert.equal(c.despensaVista(corto,v),v,"y no repinta si no cambia"); assert.equal(c.despensaVista(u,null),null,"con todos los datos no hace falta");
  assert.equal(metido(mezcla(corto,u)),3000); assert.equal(metido(mezcla(u,corto)),3000);
  const m=cargarMotor(mutar,T2(23)), ant=ciclo([mov("n1",3,-930,{merchant:"Nómina Empresa SL",date:dia(25,10)}),mov("g1",5,910,{category:"super"})]), a=usar(ant,null,T2(21));
  const sig=hiela(Object.assign(copia(a),{expenses:copia(a.expenses).concat([mov("n2",20,-930,{merchant:"Nómina Empresa SL"})])}));
  assert.ok(m.despensaVista(sig,null).log[0].cerrada,"el ciclo que acaba sí se cierra al pintar"); assert.ok(!sig.reservaLog[0].cerrada);
});
caso("14. La rebaja, el vaciado o el cierre que guardaba solo un aparato sin actualizar no se aceptan, en los dos órdenes",()=>{
  const x=usar(st(910)).reservaLog[0], otra=o=>Object.assign({},x,o);
  for(const [n,o] of [["vaciada",{amount:0}],["rebajada",{amount:-10}],["cerrada",{cerrada:true,date:new Date(T2(20)).toISOString()}],["cerrada y vacía",{cerrada:true,amount:0}],["con baja de otro mes",{q:{"2026-11":800}}]])
    for(const [a,b] of [[x,otra(o)],[otra(o),x]]) assert.deepEqual(copia(c.despensaJunta([],[a],[b])),[copia(x)],n);
  // Con las dos ya rebajadas no hay de dónde saberlo: se queda la que más tenga.
  assert.equal(c.despensaJunta([],[otra({amount:-10})],[otra({amount:-20})])[0].amount,-20);
});
caso("14. Deshacer sí la quita, venga de donde venga, y solo toca la suya",()=>{
  const u=usar(st(910)), x=u.reservaLog[0], d=quita(u,x).reservaLog[0]; assert.equal(d.deshecha,true);
  for(const o of [{},{amount:0},{amount:-10},{cerrada:true}]) for(const par of [[d,Object.assign({},x,o)],[Object.assign({},x,o),d]]){ const j=c.despensaJunta([],[par[0]],[par[1]]); assert.deepEqual([j.length,ct(j[0].amount),j[0].deshecha],[1,0,true]); }
  // Quitar la segunda con un recibo de por medio no guarda la rebaja de la primera.
  const dos=Object.assign({},u,{reservaLog:[x,Object.assign({},x,{id:x.id.replace(/1$/,"2"),n:2,amount:-20})],fixed:[{id:"r9",name:"Seguro sintético",amount:25,day:25,freq:"mes",account:"sabadell"}]});
  assert.equal(metido(c.despensaAlDia(dos,c.Date.now())),500); assert.deepEqual(copia(quita(dos,dos.reservaLog[1]).reservaLog.map(y=>ct(y.amount))),[-3000,0]);
});
/* ---- Lo que se lee en Inicio ---- */
caso("12. Con el límite por debajo de lo añadido no se parte la línea",()=>{
  assert.deepEqual(copia(c.despensaLinea(930,30)),{b:900,x:30}); assert.deepEqual(copia(c.despensaLinea(80.07,80)),{b:.07,x:80});
  for(const [b,x] of [[30,80],[80,80],[930,0],[0,0]]) assert.equal(c.despensaLinea(b,x),null,b+" y "+x);
});
caso("13. Lo que ofrece Inicio, lo que sobra en Plan y lo que queda al usarlo son la misma cifra",()=>{
  let vistos=0;
  for(const extra of [0,12.05,41.2,300]) for(const gasto of [900,900.01,911.06,929.99,930,930.01,950,1200]){
    const s=st(+(gasto+extra).toFixed(2)); if(extra) s.expenses.push(mov("x1",7,-extra,{merchant:"Venta inventada"}));
    const o=oferta(s); if(!o) continue;
    const libre=c.despensaLibre(o.c,o.masC), u=usar(s,o), h="gasto "+gasto+", otros ingresos "+extra; vistos++;
    assert.equal(libre,c.planReparto(s,{}).libre,h+": Plan antes"); assert.equal(c.planReparto(u,{}).libre,libre,h+": Plan después");
    assert.equal(quedan(u),libre,h+": Inicio después");
  }
  assert.ok(vistos>=20,"casos con oferta: "+vistos);
});
caso("12. El aviso de después dice lo que de verdad quedó puesto",()=>{
  const f="despensa-oferta.js", dash=fs.readFileSync(new URL("../src/modules/03-tab-dash.js",import.meta.url),"utf8"); let src=fs.readFileSync(new URL("../src/lazy/"+f,import.meta.url),"utf8"); if(mutar&&mutar.modulo===f) src=mutar(src);
  const trozo=dash.slice(dash.indexOf("function despensaPartes("),dash.indexOf("function DespensaPuerta("))+src.slice(src.indexOf("function despensaTexto("));
  const RECIBO=x=>s=>Object.assign({},s,{fixed:[{id:"r9",name:"Seguro sintético",amount:x,day:25,freq:"mes",account:"sabadell"}]});
  const GASTO=x=>s=>Object.assign({},s,{expenses:s.expenses.concat([mov("g9",6,x,{category:"super"})])});
  // Los de `luego` entran durante el aviso: un gasto baja lo que queda; un ingreso no lo sube por encima de lo puesto.
  for(const [recibo,antes,dice,gastado,luego,clave] of [[0,true,"30"],[22,true,"8"],[45,true,null],[22,false,"8"],[45,false,null],
    [0,true,"10",900,20],[0,true,"15",910,5],[0,true,"30",910,25,"desp_tapado"],[0,true,"30",930,0,"desp_tapado"],[0,true,"30",900,-50]]){
    // Un React mínimo: lo que devuelve el componente, sin navegador.
    let s=st(gastado||900), ranuras=[], i=0; const h=v=>{ const k=i++; if(!(k in ranuras)) ranuras[k]=v; return k; };
    const dobles={React:{createElement:(t,p,...h)=>({t,p:p||{},h}),Fragment:"f"},ReactDOM:{createPortal:x=>x},document:{body:{}},useMemo:fn=>fn(),useState:v=>{ const k=h(v); return [ranuras[k],n=>{ ranuras[k]=n; }]; },
      useRef:v=>ranuras[h({current:v})],useEffect:()=>{},useLayoutEffect:()=>{},trozoCarga:()=>Promise.resolve(),t:k=>k==="desp_t"?"{x}":k,tf:(k,o)=>k+" "+o.x};
    const Des=new Function(...Object.keys(dobles),"despensaOferta","despensaVacia","despensaMarca","despensaMetido","usarDespensa","deshacerDespensa","despensaLibre","planReparto","RPT_DEPS_REPARTO","eur","cycleMoney","Date",trozo+";return Despensa;")(...Object.values(dobles),c.despensaOferta,c.despensaVacia,c.despensaMarca,c.despensaMetido,c.usarDespensa,c.deshacerDespensa,c.despensaLibre,c.planReparto,()=>[],x=>String(x),x=>String(x),c.Date);
    const ve=()=>c.despensaAlDia(s,c.Date.now()), set=fn=>{ s=fn(s); }, pinta=()=>{ i=0; return Des({state:ve(),set,agotado:true,hoy:21}); };
    const nodos=(n,f)=>Array.isArray(n)?n.flatMap(x=>nodos(x,f)):n&&typeof n==="object"?(f(n)?[n]:[]).concat(nodos(n.h,f)):[], texto=n=>Array.isArray(n)?n.map(texto).join(""):n&&typeof n==="object"?texto(n.h):n==null||n===false?"":String(n);
    const boton=nodos(pinta(),n=>n.t==="button")[0];
    if(recibo&&antes) set(RECIBO(recibo));
    boton.p.onClick(); if(recibo&&!antes) set(RECIBO(recibo));
    if(luego) set(GASTO(luego));
    ranuras[ranuras.findIndex(v=>v===false)]=true;
    const aviso=nodos(pinta(),n=>n.p["data-testid"]==="despensa-deshacer")[0], x=aviso?texto(aviso.h[0]):null;
    assert.equal(x===null?null:x.replace(/[^0-9,.]/g,"").replace(/[,.]00$/,""),dice,"recibo "+recibo+(antes?" antes":" después")); if(gastado){ assert.equal(x.split(" ")[0],clave||"desp_hecho",gastado+"+"+luego); assert.equal(metido(ve()),3000); } else assert.equal(metido(ve()),ct(+(dice||0)));
  }
});
if(fallos){ console.log("\n"+fallos+" en rojo"); process.exit(1); }
console.log("\nOK despensa");
