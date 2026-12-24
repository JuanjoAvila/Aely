// El cobro del día 1 (24/12/2026). La hora viaja en UTC: un cargo del 1/10 a las 00:15 en España es
// «2026-09-30T22:15Z», y Suscripciones, Recibos y el Plan cortaban ese texto: septiembre con dos cobros
// y octubre «sin pagar». Aquí se mira en qué mes cae EN CADA SITIO, con el móvil en Madrid y en Canarias.
// Datos inventados. Cada mutante tiene que tumbar algún caso: si no, el caso no vigila nada.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(read("src/build-order.json")), shell=read("src/shell.html");
const reloj={ms:0};
const ADELANTO=Number(/FLOW_ADELANTO *= *(\d+)/.exec(read("src/modules/08-motor-bank.js"))[1]);
const carga=(cambios={})=>{
  const src=f=>{ let s=read(f); for(const [de,a] of cambios[f]||[]){ assert.equal(s.split(de).length,2,"el mutante no encuentra su línea: "+de); s=s.replace(de,()=>a); } return s; };
  const c=loadPureLogic(shell.replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>src("src/modules/"+f)).join("\n")));
  vm.runInNewContext(src("src/lazy/calendario-logica.js"),c);
  vm.runInNewContext(src("src/lazy/asistente.js"),c);
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[reloj.ms])); } static now(){ return reloj.ms; } };
  return c;
};
const dos=n=>String(n).padStart(2,"0"), copia=x=>JSON.parse(JSON.stringify(x));
const fila=(id,date,amount,p)=>Object.assign({id,date,amount,merchant:"NETFLIX.COM",category:"ocio",source:"ob",ent:"revolut",status:"BOOK"},p);
const estado=p=>copia(Object.assign({accounts:[{id:"rv",ent:"revolut",role:"fijos",value:900}],fixed:[],bankTx:[],debts:[],oneoffs:[],
  flows:[],goals:[],expenses:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],settings:{}},p));
const recibo=(day,p)=>Object.assign({id:"f",name:"NETFLIX.COM",amount:10,freq:"mensual",day,account:"revolut",category:"ocio"},p);

/* [zona del móvil, hora de su reloj, el día que es en España]. Con el reloj en Canarias, el 30/9 a las 23:30
   ya es 1/10 en Madrid: manda Madrid, como en el presupuesto y en Gastos. */
const CASOS=[];
for(const zona of ["Europe/Madrid","Atlantic/Canary"]) for(const [y,m] of [[2026,7],[2026,10],[2026,12],[2027,1]]) {
  const iso=y+"-"+dos(m)+"-01", verano=m===7||m===10, off=(verano?1:0)+(zona==="Europe/Madrid"?1:0), z="+0"+off+":00";
  const fin=new Date(Date.UTC(y,m-1,0)).toISOString().slice(0,10);
  for(const h of ["00:00","00:30","01:30","02:30"]) CASOS.push([zona,iso+"T"+h+":00"+z,iso]);
  CASOS.push([zona,fin+"T23:30:00"+z,zona==="Europe/Madrid"?fin:iso]);
  CASOS.push([zona,iso,iso],[zona,fin,fin],[zona,iso+"T12:00:00Z",iso]);
}

function suite(c){
  const fallos=[], caso=(n,fn)=>{ try{ fn(); }catch(e){ fallos.push(n+": "+String(e.message).split("\n").slice(0,3).join(" ")); } };
  const antes=process.env.TZ;
  try{
    for(const [zona,hora,dia] of CASOS){
      process.env.TZ=zona;
      const [y,m,d]=dia.split("-").map(Number), ya=m===1?y-1:y, ma=m===1?12:m-1, sig=m===12?[y+1,1]:[y,m+1], n=zona+" "+hora+" -> "+dia+" ";
      reloj.ms=Date.parse(dia+"T12:00:00Z")+864e5;
      // Como llega de la nube: `expenseFromRow` la pasa a UTC. Sin hora es la fila del extracto.
      const x=hora.length===10?fila("final",hora,10):Object.assign(c.expenseFromRow({id:"final",fecha:hora,comercio:"NETFLIX.COM",importe:10,cat:"ocio",source:"ob:revolut"}),{status:"BOOK"});
      caso(n+"día y mes",()=>{ assert.equal(c.recDay(x.date),d); assert.equal(c.csYmDe(x.date),y*12+m-1); });
      caso(n+"Recibos",()=>{
        const s=estado({fixed:[recibo(d)],expenses:[x]}), hoy=c.fixedEstadoMes(s,s.fixed[0],y,m,d);
        assert.equal(hoy.paid,true); assert.equal(hoy.day,d); assert.equal(hoy.expense.id,"final");
        const otro=d===1?[ya,ma]:sig;
        assert.equal(!!c.fixedEstadoMes(s,s.fixed[0],otro[0],otro[1],d===1?new Date(Date.UTC(ya,ma,0)).getUTCDate():1).expense,false,"no paga también el mes de al lado");
      });
      caso(n+"lo que entra",()=>{
        const s=estado({flows:[{id:"nom",kind:"income",name:"Nómina",amount:2000,to:"revolut",day:d}],expenses:[Object.assign({},x,{amount:-2000,category:"ingreso",merchant:"EMPRESA SL"})]});
        const e=c.flowEstadoMes(s,s.flows[0],y,m,d); assert.equal(e.expense&&e.expense.id,"final"); assert.equal(e.day,d);
      });
      // Prevista el primer día cuya ventana de adelanto ya no asoma al mes anterior: solo se mira la lista de este mes.
      if(d===1) caso(n+"lo que entra, adelantado",()=>{
        const s=estado({flows:[{id:"nom",kind:"income",name:"Nómina",amount:2000,to:"revolut",day:1+ADELANTO}],expenses:[Object.assign({},x,{amount:-2000,category:"ingreso",merchant:"EMPRESA SL"})]});
        const e=c.flowEstadoMes(s,s.flows[0],y,m,2); assert.equal(e.expense&&e.expense.id,"final");
      });
      caso(n+"cuota de una deuda",()=>{
        const s=estado({debts:[{id:"p",name:"Préstamo",monthly:10,day:d,balance:300,account:"revolut"}],expenses:[Object.assign({},x,{debtId:"p",category:"deudas"})]});
        assert.equal(c.debtPaymentState(s,s.debts[0],y,m,d).paid,true);
      });
      if(d===1) for(const conRecibo of [false,true]) caso(n+"Suscripciones"+(conRecibo?" con recibo":""),()=>{
        const prev=[3,2,1].map(k=>fila("p"+k,new Date(Date.UTC(y,m-1-k,1,10)).toISOString(),10));
        const s=estado({expenses:prev.concat(x),fixed:conRecibo?[recibo(1)]:[],subsDentro:conRecibo?[{id:"t",fijo:"f",tipo:"sub",en:1}]:[]});
        const M=c.csModelo(s,c.detectSubscriptions(s.expenses),reloj.ms), ve=k=>M.mes(k).cobros.map(q=>[q.dia,q.imp,q.pag]);
        assert.deepEqual(copia([ve(y*12+m-2),ve(y*12+m-1)]),[[[1,10,true]],[[1,10,true]]]);
        assert.equal(M.mes(y*12+m-2).total,10); assert.equal(M.mes(y*12+m-1).total,0);
      });
    }
    process.env.TZ="Europe/Madrid"; reloj.ms=Date.parse("2026-10-02T10:00:00Z");
    const noche=p=>fila("final","2026-09-30T22:15:00.000Z",10,p);
    // Lo guardado antes del arreglo: la prueba de septiembre lleva «2026-09-30» y el cargo es ya de octubre.
    const f=recibo(1), vieja=x=>c.fixedPaymentBind({kind:"expense",key:c.fixedExpenseKey(x),identity:c.fixedPaymentIdentity("revolut",x),expenseId:"final",
      expenseKey:c.keyOfExpense(x),date:x.date.slice(0,10),bank:"revolut",amount:10,model:c.fixedPaymentModel(f,9)},f,9);
    const conPrueba=(x,expenses)=>estado({fixed:[Object.assign({},f,{paymentProofs:{[2026*12+9]:vieja(x)}})],expenses});
    caso("una prueba de septiembre de verdad sigue valiendo, con su fila y sin ella",()=>{
      const x=noche({date:"2026-09-29T22:15:00.000Z"});
      for(const e of [[x],[]]){ const s=conPrueba(x,e); assert.ok(c.fixedPaymentProof(s,s.fixed[0],2026,9,30)); }
    });
    for(const id of ["final","otro-id"]) caso("una prueba vieja no paga dos meses con un cargo ("+id+")",()=>{
      const x=noche({id}), s=conPrueba(x,[x]);
      assert.equal(c.fixedPaymentProof(s,s.fixed[0],2026,9,30),null);
      assert.equal(c.fixedEstadoMes(s,s.fixed[0],2026,10,2).paid,true);
    });
    caso("las claves guardadas no cambian: lo enlazado y lo borrado sigue igual",()=>{
      assert.equal(c.fixedPaymentIdentity("revolut",noche()),'["revolut","2026-09-30",10,"NETFLIX.COM"]');
      assert.match(c.keyOfExpense(noche()),/2026-09-30/);
      assert.equal(c.expenseIsTombstoned(noche(),c.expenseDeletedSet(estado({deleted:[c.keyOfExpense(noche())]}))),true);
    });
    caso("fechas raras: sin fecha, sin zona o rota, como siempre",()=>{
      assert.equal(c.recDay(null),null); assert.equal(c.recDay("2026-10-01T23:30:00"),1); assert.equal(c.recDay("2026-13-45T23:00:00Z"),45);
      assert.equal(c.recDay("2026-03-28T23:30:00Z"),29); assert.equal(c.recDay("2026-10-24T22:30:00Z"),25); assert.equal(c.recDay("2026-10-25T22:30:00Z"),25);
    });
    caso("el chat de la ardilla lo cuenta en octubre",()=>{
      const s=estado({expenses:[noche()]}), dice=q=>c.MC_ASIST.api.interpreta(q,s,reloj.ms);
      assert.equal(dice("¿cuánto he gastado en netflix en octubre?").total,1); assert.ok(!dice("¿cuánto he gastado en netflix en septiembre?").total);
    });
  } finally { if(antes===undefined) delete process.env.TZ; else process.env.TZ=antes; }
  return fallos;
}

test("el cobro del día 1 cae en su mes en todas partes ("+CASOS.length+" horas)",()=>{ assert.deepEqual(suite(carga()),[]); });

const M8="src/modules/08-motor-bank.js", CAL="src/lazy/calendario-logica.js", ASI="src/lazy/asistente.js";
const MUTANTES={
  "todo vuelve a cortar en UTC":{[M8]:[["  const p=madridYmdParts(ms); d=p.ym","  const p=new Date(ms).toISOString().split(\"T\")[0].split(\"-\"); d=p.join(\"-\"); if(0) d=p.ym"]]},
  "la hora límite, a las 23 UTC (en verano son dos)":{[M8]:[['z&&s.slice(11,13)<"22"','z&&s.slice(11,13)<"23"']]},
  "recDay corta el texto":{[M8]:[['const p=diaMadrid(ds).split("-")','const p=String(ds||"").slice(0,10).split("-")']]},
  "el día del recibo corta el texto":{[M8]:[["var ds=diaMadrid(date),d=recDay(ds)",'var ds=String(date||"").slice(0,10),d=recDay(ds)']]},
  "el índice de cargos por mes corta el texto":{[M8]:[["add(c.filas,diaMadrid(x.date).slice(0,7),x)","add(c.filas,String(x.date).slice(0,7),x)"]]},
  "las entradas por mes cortan el texto":{[M8]:[["const k=diaMadrid(x.date).slice(0,7), l=idx.get(k)",'const k=String(x.date||"").slice(0,7), l=idx.get(k)']]},
  "la prueba vieja no mira el mes siguiente":{[M8]:[["if(!rows.length&&recDay(p.date)>=28)","if(false)"]]},
  "la identidad guardada cambia de día":{[M8]:[["JSON.stringify([bank,String(x.date).slice(0,10)","JSON.stringify([bank,diaMadrid(x.date)"]]},
  "el mes del calendario corta el texto":{[CAL]:[["function csYmDe(ds){ ds=diaMadrid(ds);","function csYmDe(ds){"]]},
  "el chat corta el texto":{[ASI]:[["return diaMadrid(x.date); }","return String(x.date).slice(0,10); }"]]}
};
for(const [nombre,cambios] of Object.entries(MUTANTES)) test("mutante: "+nombre,()=>{ const f=suite(carga(cambios)); assert.ok(f.length,"ningún caso lo nota"); console.log("  "+nombre+": "+f.length+" fallos"); });
