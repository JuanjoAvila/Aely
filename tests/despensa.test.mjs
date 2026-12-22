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
  ["if(!of||of.n!==o.n||!despensaMismo(of.inicio,o.inicio)) return state;","if(!of) return state;"],
  ["const c=Math.min(of.c,o.c);","const c=o.c;"],
  ["g.amount=Math.max(g.amount,x.amount);","g.amount=Math.min(g.amount,x.amount);","00-core.js"],
  ["g.n===x.n&&despensaMismo(g.despensa,x.despensa)","g.id===x.id","00-core.js"],
  ["cerrada:true","cerrada:false"],
  ["const baja=Math.min(","const baja=0*Math.min("],
  ["if(esDespensa(x)){ despensaC-=c; return; }","if(esDespensa(x)) despensaC-=c;"],
  ["(NOMINAS_VENTANA_DIAS+1)*864e5","7*864e5","00-core.js"],
  ["if(g.length<2) return;","return;"],
  ["Math.max(0,r.presupuestoRaw-r.libre-r.contra)","Math.max(0,r.previsto-Math.max(0,r.libre))"],
  ["&&!despensaCuenta(x,P)) return x;",") return x;"],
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
  assert.equal(oferta(d).c,3000,"y vuelve a ofrecerse"); assert.equal(oferta(d).n,2);
});
caso("Deshacer llega al otro móvil, gane quien gane la mezcla",()=>{
  const u=base0(usar(st(910))), d=quita(u,u.reservaLog[0]);
  assert.equal(metido(mezcla(u,d)),0); assert.equal(metido(mezcla(d,u)),0);
});
caso("1. Usar, deshacer y volver a usar con el otro móvil sin haber visto el deshacer: ni se pierde ni resucita",()=>{
  const B=base0(usar(st(910))), A1=quita(B,B.reservaLog[0]), A=usar(A1);
  assert.deepEqual(pant(A).map(x=>ct(x.amount)),[0,-3000]);
  for(const m of [mezcla(A,B),mezcla(B,A),mezcla(mezcla(A,B),B)]){ assert.equal(metido(m),3000); assert.equal(quedan(m),2000); assert.deepEqual(pant(m),pant(A)); }
  const Z=quita(A,A.reservaLog[1]);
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
  assert.equal(metido(c.despensaAlDia(Object.assign({},f,{fixed:[]}),c.Date.now())),2200,"no sube sola: se vuelve a ofrecer");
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
    assert.deepEqual(copia(c.despensaJunta(u.reservaLog,u.reservaLog,f.reservaLog)),copia(f.reservaLog));
    assert.deepEqual(copia(c.despensaJunta(f.reservaLog,f.reservaLog,u.reservaLog)),copia(f.reservaLog));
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
  assert.equal(B.reservaLog[0].despensa-A.reservaLog[0].despensa,20*864e5);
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
if(fallos){ console.log("\n"+fallos+" en rojo"); process.exit(1); }
console.log("\nOK despensa");
