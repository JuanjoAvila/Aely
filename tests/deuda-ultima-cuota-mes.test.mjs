// LA ÚLTIMA CUOTA SALE EN SU MES, CON SU IMPORTE Y UNA SOLA VEZ (26/12/2026). Sin plazo y con interés el saldo llega a 0
// el día 1 del último mes y su cuota no salía en Recibos ni en el presupuesto; el saldo del banco no la restaba, y con
// plazo dejaba de restarla desde su día y al cerrar el mes. El cuadro de referencia se calcula aquí, no con la app.
// Cifras inventadas; un solo motor con el reloj movible.
import assert from "node:assert/strict";
import fs from "node:fs";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
let ahora=0;
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));
c.Date=class extends Date{constructor(...a){super(...(a.length?a:[ahora]));}static now(){return ahora;}};
const reloj=(k,d)=>{ ahora=Date.UTC(Math.floor(k/12),k%12,d,11); return {y:Math.floor(k/12),m:k%12+1,d}; };
const cts=x=>Math.round(x*100), plain=x=>JSON.parse(JSON.stringify(x));
const ENE=2027*12;
// Lo que cobra el banco, mes a mes: cuota entera hasta que lo que se debe con sus intereses cabe en una.
const cobros=(v,q,tin)=>{ const r=tin/1200,out=[]; for(let b=v;b>0.005;){ const debe=b*(1+r); out.push(debe-q>0.005?q:Math.round(debe*100)/100); b=debe-q; } return out; };
const sinPlazo=x=>({id:"p",name:"Préstamo inventado",value:1000,original:4000,monthly:300,day:10,asOf:ENE,apr:6,account:"sabadell",restarPres:true,...x});
const conPlazo=x=>({id:"p",name:"Financiación inventada",value:1200,original:1200,monthly:300,months:4,day:10,asOf:ENE+1,account:"sabadell",restarPres:true,...x});
const estado=(d,x)=>({budget:900,settings:{expenseBanks:["bbva"]},accounts:[{id:"a1",ent:"sabadell",role:"fijos",value:5000},{id:"a2",ent:"bbva",role:"diario",spendFrom:true,value:500}],
  expenses:[],fixed:[],debts:[d],goals:[],flows:[],oneoffs:[],reservaLog:[],aportaciones:[],deleted:[],...x});
let total=0,fallos=0;
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n").slice(0,3).join(" ")); } }
const filas=(s,h)=>{ const p=c.planChargesMonth(s,h.m,h.y,h.d); return p.pendingBills.concat(p.paidBills).filter(x=>x.id==="debt_p"); };

test("sin plazo: cada mes, su cuota en Recibos, en el presupuesto y en «se te van», y después ninguna",()=>{
  const debe=cobros(1000,300,6);
  assert.deepEqual(debe,[300,300,300,111.12]);
  const d=sinPlazo();
  for(let i=1;i<=7;i++) for(const dia of [1,9,10,28]){
    const h=reloj(ENE+i,dia),q=debe[i-1]||0,s=estado(d),nom="mes "+i+" día "+dia;
    const f=filas(s,h);
    assert.equal(f.length,q?1:0,nom+": filas");
    if(q) assert.equal(cts(f[0].amount),cts(q),nom+": importe");
    assert.equal(cts(c.monthBudgetStats(s).reserved),cts(q),nom+": reservado");
    assert.equal(cts(c.billsHeroTotal(s,null,h.m,h.y)),cts(q),nom+": se te van");
    assert.equal(c.billsGroupRows(s,"debt",h.m,h.y).length,q?1:0,nom+": grupo Deudas");
    assert.equal(cts(c.billsCuotaAnualDe(s,d,h.m,h.y)),cts(debe.slice(i-1).reduce((a,x)=>a+x,0)),nom+": al año");
    assert.equal(cts(c.monthNetForAccount(s,"sabadell",h.y,h.m,h.d)),dia>=10?0-cts(q):0,nom+": neto del banco");
    assert.equal(c.debtCuentaEnMes(d,Math.floor((ENE+i+1)/12),(ENE+i+1)%12+1),!!debe[i],nom+": mes que viene");
  }
});
test("la última sin cobrar: pendiente y vencida; con su cargo, pagada",()=>{
  const h=reloj(ENE+4,12),d=sinPlazo(),p=c.planChargesMonth(estado(d),h.m,h.y,h.d).pendingBills;
  assert.equal(p.length,1);assert.equal(p[0].overdue,true);
  const x={id:"x",merchant:"Cargo inventado",obName:"Cargo inventado",amount:111.12,date:"2027-05-10",ent:"sabadell",category:"deudas",source:"ob",status:"BOOK",debtId:"p"};
  const r=c.planChargesMonth(estado(d,{expenses:[x]}),h.m,h.y,h.d);
  assert.equal(r.pendingBills.length,0);assert.equal(r.paidBills.length,1);
});
test("con plazo: el neto resta la última desde su día y no la suelta",()=>{
  for(const d of [conPlazo(),conPlazo({value:2000,balloon:800}),conPlazo({value:1185.1,original:1185.1,apr:6})]) for(let i=1;i<=6;i++) for(const dia of [9,10,28]){
    const h=reloj(ENE+i,dia),s=estado(d),bl=i===4?d.balloon||0:0;
    const q=i>4?0:d.apr&&i===4?285.1:300; // con plazo baja en línea recta también con interés: 1.185,10 − 3 × 300
    assert.equal(cts(c.monthNetForAccount(s,"sabadell",h.y,h.m,h.d)),dia>=10?0-cts(q+bl):0,[d.value,i,dia].join("/"));
    assert.equal(c.debtCuentaEnMes(d,h.y,h.m+1),i<4,"mes que viene "+i);
  }
});
test("mes cerrado, también varios de golpe: el cierre resta cada cuota una vez",()=>{
  for(const d of [sinPlazo(),conPlazo()]){
    const debe=d.months?[300,300,300,300]:cobros(1000,300,6);
    for(let desde=1;desde<=4;desde++) for(let hoy=desde+1;hoy<=7;hoy++){
      reloj(ENE+hoy,3); let x=0;
      for(let k=desde;k<hoy;k++) x+=c.monthNetForAccount(estado(d),"sabadell",Math.floor((ENE+k)/12),(ENE+k)%12+1,null);
      assert.equal(cts(x),0-cts(debe.slice(desde-1,hoy-1).reduce((a,q)=>a+q,0)),[d.months,desde,hoy].join("/"));
    }
  }
});
test("miles de préstamos: lo que la app cobra mes a mes es lo que cobra el banco",()=>{
  let s=7; const rnd=()=>{ s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  let n=0,cola=0;
  for(let k=0;k<1500;k++){
    const v=Math.round((200+rnd()*9000)*100)/100,tin=Math.round((0.5+rnd()*11)*100)/100,q=Math.round((v/(2+rnd()*20)+v*tin/1200)*100)/100;
    const debe=cobros(v,q,tin),d=sinPlazo({value:v,monthly:q,apr:tin}),ult=debe[debe.length-1];
    if(ult<=q*0.021){ cola++; continue; }
    let x=0;
    for(let i=1;i<=debe.length+2;i++){ const h=reloj(ENE+i,28); const a=c.debtCuentaEnMes(d,h.y,h.m)?c.debtCuotaIn(d,h.y,h.m):0; x+=cts(a);
      assert.equal(cts(a),cts(debe[i-1]||0),[v,q,tin,i].join("/"));
      assert.equal(cts(c.monthNetForAccount(estado(d),"sabadell",h.y,h.m,h.d)),0-cts(debe[i-1]||0),"neto "+[v,q,tin,i].join("/")); }
    n++;
  }
  assert.ok(n>1300&&cola>5,"casos "+n+", colas "+cola);
});
test("un resto de céntimos no abre otro mes vencido, y el saldo se queda como estaba",()=>{
  // 600,40 al 6 % con cuota de 202,00: la cuarta sería de 0,46.
  const v=600.4,q=202,debe=cobros(v,q,6),d=sinPlazo({value:v,monthly:q});
  assert.equal(debe.length,4);assert.ok(debe[3]<1);
  reloj(ENE+3,20);assert.ok(c.debtBalance(d)>0.4,"no se borra lo que falta");
  const h=reloj(ENE+4,20);assert.equal(filas(estado(d),h).length,0);
});
test("«¿Te llega?» no resta dos veces la última que aún no ha cobrado",()=>{
  for(const d of [sinPlazo(),conPlazo()]){
    const ult=d.months?300:111.12,h=reloj(ENE+4,12),s=estado(d);
    const suma=evs=>evs.filter(e=>e.bank==="sabadell").reduce((a,e)=>a+e.amt,0);
    const mostrado=x=>5000+c.monthNetForAccount(x,"sabadell",h.y,h.m,h.d);
    assert.equal(cts(mostrado(s)+suma(c.pendingWalkEvents(s,h.y,h.m,h.d))),cts(5000-ult),"tecleado antes de su día");
    // Leído del banco después de su día y sin el cobro: ese saldo aún lo lleva dentro y hay que restarlo.
    const a={...s.accounts[0],saldoLeidoAt:new Date(ahora).toISOString()},l={...s,accounts:[a,s.accounts[1]]};
    assert.equal(cts(suma(c.pendingWalkEvents(l,h.y,h.m,h.d))),0-cts(ult),"leído hoy");
  }
});
test("liquidar o amortizar del todo no devuelve al banco la cuota ya cobrada",()=>{
  for(const d of [conPlazo(),conPlazo({value:1185.1,original:1185.1,apr:6})]) for(const i of [1,2,3]){
    const h=reloj(ENE+i,15),antes=c.monthNetForAccount(estado(d),"sabadell",h.y,h.m,h.d),b=c.debtBalance(d),o=c.deudaAmortizada(d,b,b);
    assert.ok(o.settledAt);assert.equal(cts(c.debtBalance(o)),0);
    assert.equal(cts(c.monthNetForAccount(estado(o),"sabadell",h.y,h.m,h.d)),cts(antes),"amortizada en el mes "+i);
    const g=reloj(ENE+i+1,15);assert.equal(c.monthNetForAccount(estado(o),"sabadell",g.y,g.m,g.d),0,"y después nada");
  }
  const h=reloj(ENE+4,15);assert.equal(cts(c.monthNetForAccount(estado(sinPlazo({settledAt:"2027-05-12T10:00:00Z"})),"sabadell",h.y,h.m,h.d)),-11112);
  const g=reloj(ENE+5,15);assert.equal(c.monthNetForAccount(estado(sinPlazo({settledAt:"2027-05-12T10:00:00Z"})),"sabadell",g.y,g.m,g.d),0,"y al mes siguiente nada");
});
test("las que acaban antes de febrero de 2027, como hasta ahora: su cuenta se ancló sin restarla",()=>{
  const h=reloj(ENE,15);
  assert.equal(c.monthNetForAccount(estado(conPlazo({asOf:ENE-3})),"sabadell",h.y,h.m,h.d),0);
  assert.equal(c.monthNetForAccount(estado(sinPlazo({asOf:ENE-4})),"sabadell",h.y,h.m,h.d),0);
});
test("el día que se actualiza, nada salta: ni un saldo escrito a mano o amortizado con la versión anterior, ni una cerrada",()=>{
  const ENERO=ENE,ver=(d,i,dia)=>{ const h=reloj(ENERO+i,dia); return [cts(c.debtBalance(d)),cts(c.monthNetForAccount(estado(d),"sabadell",h.y,h.m,h.d)),filas(estado(d),h).length]; };
  // 12.000 a 48 meses al 7 % (cuota 287,36, baja lineal de 250). Con 3 pagadas se escribió 11.000: la versión anterior guardó 11.750.
  const mano=conPlazo({value:11750,original:12000,monthly:287.36,amort:244.79,months:48,apr:7,asOf:ENE-3});
  assert.deepEqual(ver(mano,-1,15),[1101563,-28736,1]);
  // Lo mismo tras amortizar 1.000 con la versión anterior: value baja 1.000 y el plazo se acorta.
  const amortizada=conPlazo({value:11000,original:12000,monthly:287.36,amort:250,months:44,apr:7,asOf:ENE-3});
  assert.deepEqual(ver(amortizada,-1,15),[1025000,-28736,1]);
  // Sin plazo, contada desde hoy: el saldo escrito es el que se ve, y su cuota de este mes sigue restada.
  assert.deepEqual(ver(sinPlazo({value:640.5,asOf:ENE}),0,15),[64050,-30000,1]);
  // Cerradas con la versión anterior: con plazo (queda lo ya pagado), sin plazo a 0, y una lineal que con intereses no ha acabado.
  for(const d of [conPlazo({value:750,original:12000,monthly:287.36,amort:250,months:3,apr:7,asOf:ENE-2,settledAt:"2027-01-12T10:00:00Z"}),
    sinPlazo({value:0,asOf:ENE,settledAt:"2027-01-12T10:00:00Z"}),
    sinPlazo({value:30000,monthly:500,asOf:ENE-60,archivedAt:"2027-01-12T10:00:00Z"})]) for(const i of [0,1,2,6,14])
      assert.deepEqual(ver(d,i,15),[0,0,0],"cerrada "+d.value+" mes "+i);
});
test("sin interés o con capital propio, sin plazo: nada cambia",()=>{
  const h=reloj(ENE+4,15);
  for(const x of [{apr:0},{amort:250},{apr:900}]) assert.equal(c.debtFin(sinPlazo(x)),null,JSON.stringify(x));
  assert.equal(filas(estado(sinPlazo({apr:0})),h).length,0);
});
console.log(`\ndeuda-ultima-cuota-mes: ${total} ok, ${fallos} fallos`);
if(fallos) process.exit(1);
