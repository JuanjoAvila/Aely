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
    /* ENLAZADO A MANO ANTES DEL ARREGLO (24/12/2026): el comercio no casa con el nombre del recibo, así que solo lo sostiene
       la prueba, guardada en septiembre con el día UTC. Cada cargo paga su mes de Madrid, y uno solo. */
    reloj.ms=Date.parse("2027-03-15T10:00:00Z");
    const deNoche=(y,m,p)=>{ const h=new Date(Date.UTC(y,m-1,0,m>4&&m<11?22:23,15)).toISOString(); return fila("c"+y+"-"+m,h,700,Object.assign({merchant:"J GARCIA LOPEZ",category:"vivienda"},p)); };
    const casa=p=>Object.assign({id:"alq",name:"Alquiler",amount:700,bankAmount:700,day:1,account:"revolut",active:true,freq:"mensual"},p);
    const guardada=(f,x)=>{ const [Y,M]=x.date.slice(0,7).split("-").map(Number); return [Y*12+M,c.fixedPaymentBind({kind:"expense",key:c.fixedExpenseKey(x),identity:c.fixedPaymentIdentity("revolut",x),expenseId:x.id,
      expenseKey:c.keyOfExpense(x),date:x.date.slice(0,10),bank:"revolut",amount:x.amount,model:c.fixedPaymentModel(f,M)},f,M)]; };
    const enlazados=(xs,p,mas)=>{ const f=casa(p); f.paymentProofs=Object.fromEntries(xs.map(x=>guardada(f,x))); return estado(Object.assign({fixed:[f],expenses:xs},mas)); };
    const paga=(s,y,m,t)=>{ const r=c.fixedEstadoMes(s,s.fixed[0],y,m,t||new Date(Date.UTC(y,m,0)).getUTCDate()); return r.paid?(r.expense||{}).id||(r.proof||{}).expenseId||"sin cargo":null; };
    const pr=(s,y,m)=>{ const q=c.fixedPaymentProof(s,s.fixed[0],y,m,31); return q&&q.expenseId; };
    caso("a mano: un mes",()=>{
      const s=enlazados([deNoche(2026,10)]), antes=JSON.stringify(s.fixed);
      assert.deepEqual([paga(s,2026,8),paga(s,2026,9),paga(s,2026,10,2),paga(s,2026,11)],[null,null,"c2026-10",null]);
      assert.equal(c.fixedEstadoMes(s,s.fixed[0],2026,10,2).day,1);
      assert.equal(JSON.stringify(c.reconcileFixedPaymentProofs(s,2026,10,2).fixed),antes,"se lee, no se reescribe");
    });
    caso("a mano: varios meses seguidos, con el cambio de año",()=>{
      const ms=[[2026,10],[2026,11],[2026,12],[2027,1],[2027,2]], s=enlazados(ms.map(([y,m])=>deNoche(y,m)));
      for(const [y,m] of ms){ assert.equal(paga(s,y,m),"c"+y+"-"+m); assert.equal(pr(s,y,m),"c"+y+"-"+m); }
      assert.equal(paga(s,2026,9),null); assert.equal(paga(s,2027,3),null);
    });
    caso("a mano: solo si el día guardado es el de ESA fila",()=>{
      const x=deNoche(2026,10), s=enlazados([x]);
      s.expenses[0].date="2026-10-01T10:00:00.000Z"; assert.equal(pr(s,2026,10),null,"otra hora: el día guardado ya no es el suyo"); assert.equal(c.fixedPaymentCorrida(s,s.fixed[0],2026*12+9),null);
      const t=enlazados([deNoche(2026,10,{date:"2026-09-30T10:00:00.000Z"})]);
      assert.deepEqual([paga(t,2026,9),paga(t,2026,10,2)],["c2026-10",null],"del 30 de verdad");
      const u=enlazados([x]); u.expenses[0].id="nuevo-id"; assert.deepEqual([paga(u,2026,9),paga(u,2026,10,2)],[null,"c2026-10"],"el id cambió al sincronizar");
      const v=enlazados([x]); v.expenses=[]; assert.equal(pr(v,2026,9),"c2026-10","sin su fila en este móvil, como estaba"); assert.equal(pr(v,2026,10),null);
    });
    caso("a mano: el recibo no se cobra el mes siguiente, o ya tiene otro pago",()=>{
      const s=enlazados([deNoche(2026,10)],{freq:"año",months:[9]}); assert.equal(paga(s,2026,9),"c2026-10");
      const otro=fila("otro","2026-10-20T10:00:00.000Z",700,{merchant:"J GARCIA LOPEZ",category:"vivienda"}), t=enlazados([deNoche(2026,10),otro]);
      assert.deepEqual([paga(t,2026,9),paga(t,2026,10)],["c2026-10","otro"],"los dos meses, cada uno con el suyo");
      // La cadena se para en el mes que tiene pago propio: noviembre lee el suyo y no se queda con el de octubre.
      const u=enlazados([deNoche(2026,10),otro,deNoche(2026,12)]); assert.deepEqual([9,10,11,12].map(m=>paga(u,2026,m)),["c2026-10","otro",null,"c2026-12"]);
    });
    for(const [n,quita] of [["en la ficha del gasto",(s,x)=>c.linkFixedPayment(s,x.id,null,2026,10,2)],["«No es este recibo»",(s,x)=>c.quitarCargoDeRecibo(s,x.id,1).state],
      ["Deshacer",(s,x)=>c.desenlazarCargoAMano(s,x.id,2026,10,2).state]]) caso("a mano: quitar el enlace "+n,()=>{
      const x=deNoche(2026,10,{reciboId:"alq"}), s=enlazados([x],{paidYm:2026*12+9,paidDay:30});
      assert.deepEqual([paga(s,2026,9),paga(s,2026,10,2)],[null,"c2026-10"],"la marca de pagado de septiembre no paga dos veces");
      const q=quita(s,x), r=q.state||q;
      assert.equal(Object.keys(r.fixed[0].paymentProofs).length,0); assert.equal(r.fixed[0].paidYm,undefined);
      assert.equal(paga(r,2026,9),null);
    });
    caso("a mano: enlazar otro cargo donde estaba guardado",()=>{
      const sep=fila("sep","2026-09-05T10:00:00.000Z",700,{merchant:"J GARCIA LOPEZ",category:"vivienda"});
      const s=enlazados([deNoche(2026,10),deNoche(2026,11)]); s.expenses.push(sep);
      const r=c.linkFixedPayment(s,"sep","alq",2026,9,30); assert.notEqual(r,s);
      assert.deepEqual([9,10,11].map(m=>paga(r,2026,m)),["sep","c2026-10","c2026-11"]);
    });
    caso("a mano: editar el recibo no pierde el pago",()=>{
      const s=enlazados([deNoche(2026,10)]);
      for(const alcance of ["desde","mes"]) for(const p of [{name:"Piso"},{amount:720,bankAmount:720}]){
        const r=c.fixedEditarRecibo(s,"alq",p,alcance,2026,10,2), e=(r.state||r); if(!e.fixed) continue;
        assert.deepEqual([paga(e,2026,9),paga(e,2026,10,2)],[null,"c2026-10"],alcance+" "+JSON.stringify(p));
      }
    });
    // El dinero, y no solo la marca: ni cuenta como gasto del mes ni sigue «por pagar» en el Plan.
    caso("a mano: ni gastado ni por pagar, y el día 5 igual",()=>{
      const mira=(xs,p)=>{ const s=enlazados(xs,p,{budget:500}), ahora=Date.parse("2026-10-03T10:00:00Z"), m=c.marcarCargosEnlazados(s,2026,10,3).state||s; reloj.ms=ahora;
        try{ const b=c.monthBudgetStats(m,ahora), l=c.planReparto(m,{nowMs:ahora}); return [b.spent,l.quedaPagar,l.recPagado]; } finally { reloj.ms=Date.parse("2027-03-15T10:00:00Z"); } };
      assert.deepEqual(mira([deNoche(2026,9),deNoche(2026,10)]),[0,0,70000]);
      assert.deepEqual(mira([deNoche(2026,9,{date:"2026-09-04T22:15:00.000Z"}),deNoche(2026,10,{date:"2026-10-04T22:15:00.000Z"})].slice(0,1),{day:5}),[0,70000,0],"octubre sin cargo: pendiente");
    });
    caso("a mano: mover el recibo de día o de meses, ningún cargo paga dos veces",()=>{
      for(const p of [{day:5},{day:28},{day:30},{freq:"bimestral",months:[2,4,6,8,10,12]},{freq:"bimestral",months:[1,3,5,7,9,11]},{freq:"año",months:[9]},{freq:"año",months:[10]}])
        for(const alcance of ["desde","mes"]){
          const s=enlazados([deNoche(2026,9),deNoche(2026,10)]), r=c.fixedEditarRecibo(s,"alq",p,alcance,2026,10,2), e=r.state||r;
          const q=[8,9,10,11].map(m=>paga(e,2026,m)).filter(Boolean), que=alcance+" "+JSON.stringify(p);
          assert.equal(new Set(q).size,q.length,que); assert.ok(q.includes("c2026-10"),"octubre se pierde: "+que);
        }
    });
    caso("metas: un cobro de esa madrugada ya repartido no se vuelve a ofrecer",()=>{
      const x=deNoche(2026,10,{amount:-2000,category:"ingreso",merchant:"EMPRESA SL"}), s=estado({expenses:[x],goals:[{id:"g",name:"Viaje",target:3000,saved:100}],
        settings:{reservaRules:[{id:"r",kind:"fixed",value:100,goalId:"g"}]},reservaLog:[{id:"l",ruleId:"r",goalId:"g",amount:100,incomeKey:"2026-09-30|-2000|EMPRESA SL"}]});
      assert.equal(c.reservaEstadoDe(s,{inc:s.expenses[0]}).estado,"repartido");
    });
    caso("una nómina de esa madrugada enlazada a mano al mes que acaba sigue en él",()=>{
      const x=deNoche(2026,10,{amount:-2000,category:"ingreso",merchant:"EMPRESA SL"}), f={id:"nom",kind:"income",name:"Nómina",amount:2000,to:"revolut",day:30,
        llegadas:{[2026*12+9]:{expenseId:x.id,identity:c.fixedPaymentIdentity("revolut",x),date:"2026-09-30",bank:"revolut",amount:2000}}};
      const s=estado({flows:[f],expenses:[x]}), e=c.flowEstadoMes(s,s.flows[0],2026,9,30), o=c.flowEstadoMes(s,s.flows[0],2026,10,31);
      assert.equal(e.expense&&e.expense.id,x.id); assert.equal(e.day,1); assert.equal(e.mes,10); assert.ok(!o.expense,"no cuenta también en octubre");
      s.flows[0].llegadas[2026*12+9].date="2026-09-29"; assert.ok(!c.flowEstadoMes(s,s.flows[0],2026,9,30).expense);
    });
    reloj.ms=Date.parse("2026-10-02T10:00:00Z");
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
  "el recibo lee siempre el día del texto":{[M8]:[["  if(!e||!fixedPaymentNoche(x.date)) return ds;","  if(e) return utc;"]]},
  "el índice de cargos por mes corta el texto":{[M8]:[["add(c.filas,diaMadrid(x.date).slice(0,7),x)","add(c.filas,String(x.date).slice(0,7),x)"]]},
  "las entradas por mes cortan el texto":{[M8]:[["const k=diaMadrid(x.date).slice(0,7), l=idx.get(k)",'const k=String(x.date||"").slice(0,7), l=idx.get(k)']]},
  "la prueba vieja no se lee en el mes siguiente":{[M8]:[["  if(!p) p=fixedPaymentCorrida(s,e,y*12+m-1);","  if(0) p=0;"]]},
  "la prueba vieja paga también su mes":{[M8]:[['if(p&&p.kind==="expense"&&fixedPaymentCorrida(s,e,y*12+m)) p=null;',"if(0) p=null;"]]},
  "vale cualquier prueba de fin de mes":{[M8]:[["if(!x||String(x.date).slice(0,10)!==p.date||","if(!x||"]]},
  "le quita el pago al mes que ya tiene otro":{[M8]:[["  if(e.paymentProofs[ym+1]&&!fixedPaymentCorrida(s,e,ym+1)) return null;\n",""],["||fixedPaymentPropio(s,e,Y,M,x)) return null;",") return null;"]]},
  "se mueve aunque el recibo no se cobre ese mes":{[M8]:[["||!occursIn(e,M,Y)||cleanDay(dayIn(e,M,Y))!==1) return null;\n  var index",") return null;\n  var index"]]},
  "la marca de pagado vieja paga septiembre":{[M8]:[["  if(posted&&persisted&&posted.kind===\"expense\"&&paidDay===recDay(posted.date)&&fixedPaymentCorrida(s,e,y*12+m)) persisted=false;","  "]]},
  "al quitar el enlace solo mira su mes":{[M8]:[["(noche?[ym,ym-1]:[ym])","[ym]"]]},
  "enlazar otro pisa el que se lee en el mes siguiente":{[M8]:[["proofs=fixedPaymentHueco(s,e,ym+1);proofs[ym+1]=leida;",""]]},
  "la nómina enlazada de madrugada se pierde":{[M8]:[["return u===l.date&&u.slice(0,7)===ym;","return false;"]]},
  "la identidad guardada cambia de día":{[M8]:[["JSON.stringify([bank,String(x.date).slice(0,10)","JSON.stringify([bank,diaMadrid(x.date)"]]},
  "el mes del calendario corta el texto":{[CAL]:[["function csYmDe(ds){ ds=diaMadrid(ds);","function csYmDe(ds){"]]},
  "el chat corta el texto":{[ASI]:[["return diaMadrid(x.date); }","return String(x.date).slice(0,10); }"]]}
};
for(const [nombre,cambios] of Object.entries(MUTANTES)) test("mutante: "+nombre,()=>{ const f=suite(carga(cambios)); assert.ok(f.length,"ningún caso lo nota"); console.log("  "+nombre+": "+f.length+" fallos"); });
