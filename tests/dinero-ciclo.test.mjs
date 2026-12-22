// Auditoría de dinero del 22/12/2026, H4: el reparto de «Mi ciclo» y las deudas a plazos antes de su primera cuota. Ejecuta el código real con reloj fijable. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const reloj={t:0}, pon=iso=>{ reloj.t=Date.parse(iso); };
const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[reloj.t])); } static now(){ return reloj.t; } };
const json=x=>JSON.parse(JSON.stringify(x)), eur=n=>+Number(n).toFixed(2);
const ymHoy=()=>{ const p=c.madridYmdParts(reloj.t); return p.y*12+p.m-1; };

/* ---- H4 · «Mi ciclo» y los cargos de calendario ---- */
const fila=(id,date,amount,merchant,category)=>({id,uuid:id,date,amount,merchant,category,ent:"caixabank",source:"ob",extId:"x-"+id});
const ciclo=(mas,filas)=>{ const v=json(c.buildEmpty()), hasta=reloj.t;
  return Object.assign(v,{onboarded:true,budget:650,settings:Object.assign({},v.settings,{expenseBanks:["caixabank"],budgetCycle:true}),
    accounts:[{id:"a1",ent:"caixabank",name:"Diaria",role:"ambos",spendFrom:true,value:3000}]},json(mas),{expenses:filas.filter(f=>Date.parse(f.date)<=hasta)}); };
const mide=(iso,mas,filas)=>{ pon(iso); const s=ciclo(mas,filas), G=c.monthBudgetStats(s,null,null,null,c.budgetPeriodOf(s)), L=c.limiteDeStats(G,s), I=c.dashboardBudgetStats(s), P=c.planReparto(s,{});
  return {deu:P.deu/100,rec:P.rec/100,libre:P.libre/100,gastos:eur(L.budget),inicio:eur(I.budget),queda:eur(I.remaining)}; };
const nominas=dd=>["06","07","08"].map((m,i)=>fila("n"+i,"2026-"+m+"-"+dd+"T08:40:00.000Z",-1500,"Nómina Empresa SL","ingreso"));
const COMPRA=fila("g1","2026-06-25T10:00:00.000Z",60,"Mercadona","super");

test("H4: «Mi ciclo» no aparta la cuota de un mes anterior a la primera del plan (antes 125 de más el 1/07)",()=>{
  pon("2026-06-15T10:00:00Z"); const d=Object.assign(json(c.deudaAPlazos(300,50,2,"caixabank",15,"Tele")),{restarPres:true}), f=nominas("06").concat([COMPRA]);
  const en=iso=>mide(iso,{debts:[d]},f), antes={deu:0,rec:0,libre:1440,gastos:650,inicio:650,queda:590};
  assert.deepEqual(en("2026-06-30T21:30:00Z"),antes);
  assert.deepEqual(en("2026-06-30T22:30:00Z"),antes,"pasar de las 23:30 a las 00:30 no cambia nada");
  const julio=en("2026-07-10T10:00:00Z"), agosto=en("2026-08-10T10:00:00Z");
  assert.deepEqual([julio.deu,julio.gastos,julio.inicio,agosto.deu],[125,525,525,125],"en tres ciclos, los 250 que se deben");
});

test("H4: con la cuota antes del día de cobro, la primera sí es del ciclo que ya había empezado",()=>{
  pon("2026-06-15T10:00:00Z"); const d=json(c.deudaAPlazos(300,50,2,"caixabank",3,"Tele")), f=nominas("06").concat([COMPRA]);
  assert.deepEqual(["2026-06-30T21:30:00Z","2026-06-30T22:30:00Z","2026-07-10T10:00:00Z","2026-08-10T10:00:00Z"].map(i=>mide(i,{debts:[d]},f).deu),[125,125,125,0]);
});

test("H4: una deuda ya empezada y un préstamo sin plazo siguen contando el mes anterior",()=>{
  pon("2026-07-03T10:00:00Z"); const hoy=ymHoy(), f=nominas("20").concat([COMPRA]);
  const deu=d=>mide("2026-07-03T10:00:00Z",{debts:[Object.assign({id:"d",name:"Sofá",value:1200,monthly:100,day:25,account:"caixabank"},d)]},f).deu;
  assert.equal(deu({months:12,asOf:hoy}),0,"alta normal este mes: la del 25/06 no existió");
  assert.equal(deu({months:12,asOf:hoy-3}),100);
  assert.equal(deu({months:12}),100,"sin ancla guardada no se sabe cuándo empezó: como siempre");
  assert.equal(deu({asOf:hoy}),100,"sin plazo, el ancla es solo la fecha del saldo");
});
test("H4: la cuota ya cobrada de un mes anterior al ancla sigue en Recibos y en el ciclo que la pagó",()=>{
  const f=nominas("20").concat([COMPRA]), q=(id,date,mas)=>Object.assign(fila(id,date+"T07:00:00.000Z",100,"SOFA A PLAZOS","deudas"),{debtId:"d"},mas);
  const d=mas=>Object.assign({id:"d",name:"Sofá",value:1200,monthly:100,months:12,day:25,asOf:2026*12+6,account:"caixabank"},mas);   // reanclada en julio
  const de=(deuda,filas)=>{ pon("2026-07-03T10:00:00Z"); const s=ciclo({debts:[deuda]},f.concat(filas)), p=c.planChargesMonth(s,6,2026,30), P=c.planReparto(s,{});
    return [p.paidBills.filter(x=>x.kind==="debt").length,p.pendingBills.filter(x=>x.kind==="debt").length,P.deu/100,P.reservaDeudas/100,P.trozos.reduce((a,x)=>a+x.c,0)===P.entra]; };
  assert.deepEqual(de(d(),[q("q1","2026-06-25")]),[1,0,100,0,true]);
  assert.deepEqual(de(d({restarPres:true}),[q("q1","2026-06-25")]),[1,0,100,100,true],"y el límite descuenta la misma cuota");
  assert.deepEqual(de(d(),[]),[0,0,0,0,true],"sin cargo del banco no se inventa: que haya pasado el día no prueba nada");
  assert.deepEqual(de(d(),[q("q2","2026-06-25",{debtId:"otra"})])[0],0,"la cuota de otra deuda no vale");
  assert.deepEqual(de(d({day:2}),[q("q3","2026-06-30")]).slice(0,3),[0,0,100],"la 1.ª de julio cobrada dos días antes es la de julio, una vez");
});
