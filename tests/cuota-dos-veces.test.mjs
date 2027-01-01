// Fallo 17 (26/12/2026): en una cuenta para todo, la cuota de un préstamo resta como gasto y por
// calendario. La lectura del banco lo compensa; en descubierto o con el banco caído no la hay, y con
// −70 € en el banco Fuvy decía −270, hoy y en todo el pasado. Aquí el banco va a mano, paso a paso.
// Datos inventados. Corre también con TZ=UTC.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

let AHORA=0;
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8"), order=JSON.parse(read("src/build-order.json"));
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>read("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };
const IBAN="ES00SINTETICA0001", json=x=>JSON.parse(JSON.stringify(x));
const fila=(id,date,amount,x)=>Object.assign({id,date,amount,merchant:"SUPER ENCINA",category:"super",source:"ob",ent:"bbva",obAcc:IBAN,extId:"x"+id},x);
const cuota=(id,date,amount,x)=>fila(id,date,amount,Object.assign({merchant:"FINANCIERA RIO",category:"deudas",debtId:"p1"},x));
const inicio=(dia,imp,x)=>Object.assign({fixed:[],bankTx:[],expenses:[],oneoffs:[],flows:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],
  settings:{expenseBanks:["bbva"]},_dynBalAnchored:true,_netoUnaCuenta:true,
  accounts:[{id:"aD",ent:"bbva",name:"Cuenta",role:"ambos",spendFrom:true,value:250,bankIban:IBAN}],
  debts:[{id:"p1",ent:"familia",name:"Préstamo Rio",value:imp*6,original:imp*6,monthly:imp,months:6,amort:imp,startMonth:2026*12+10,asOf:2026*12+10,day:dia,account:"bbva"}]},x);
/* Un paso = abrir la app ese día: cierra el mes si toca, entran las filas y se lee el saldo del banco.
   `lee`: "si" (el banco lo da, sea cual sea) o "no" (el banco no contesta). */
const paso=(s,f,filas,saldo,lee)=>{
  AHORA=+new Date(f+"T12:00:00"); s=c.reconcileTR(json(s));
  s=Object.assign({},s,{expenses:filas.concat(s.expenses)});
  const ok=lee!=="no", at=new Date(AHORA).toISOString();
  return c.applyBankBalances(s,[{aspsp:"BBVA",ok:true,accountPhases:1,accounts:[{uid:"u1",iban:IBAN,ok:true,balanceOk:ok,balanceAt:ok?at:undefined,balances:ok?[{type:"CLBD",amount:String(saldo),currency:"EUR"}]:[]}]}]).state;
};
const pinta=s=>+c.saldoCuentaMostrada(s.accounts[0],c.insumosSaldoGasto(s)).toFixed(2);
// pasos: [fecha, filas que entran, saldo del banco]. En cada uno, y en el modo caído, lo pintado es lo del banco.
// i547: si el banco no dio otro saldo, los importes de calendario y las filas
// OB no reanclan la cuenta. Las filas OB de estos escenarios no son gastos a
// mano posteriores. Con lectura SI se comprueba cada respuesta real p[2].
const recorre=(ini,pasos,modo)=>pasos.reduce((s,p,i)=>{
  const n=paso(s,p[0],p[1],p[2],i&&modo==="no"?"no":"si");
  assert.equal(pinta(n),modo==="no"?pasos[0][2]:p[2],modo+" "+p[0]); return n;
},ini);
const caso=(nombre,ini,pasos)=>test(nombre,()=>{ ["si","no"].forEach(m=>recorre(json(ini),pasos,m)); });

caso("DT3 · 130 € leídos, cuota de 200: el banco en −70, no −270",inicio(10,200),
  [["2026-12-05",[fila("a","2026-12-05",120)],130],["2026-12-10",[cuota("b","2026-12-10",200)],-70],["2026-12-26",[],-70]]);
caso("DR3 · 225,40 € leídos, cuota de 310,45: −85,05, no −395,50",inicio(10,310.45),
  [["2026-11-03",[fila("a","2026-11-03",84.6)],225.4],["2026-11-10",[cuota("b","2026-11-10",310.45)],-85.05],["2026-11-21",[],-85.05]]);
caso("MC3 · en rojo por la cuota y cambia el mes",inicio(28,200),
  [["2026-11-26",[fila("a","2026-11-26",120)],130],["2026-11-28",[cuota("b","2026-11-28",200)],-70],["2026-12-03",[fila("d","2026-12-03",15.5)],-85.5]]);
caso("dos cuotas en rojo, en dos meses, con el banco sin leer desde el primero",inicio(28,200),
  [["2026-11-26",[],130],["2026-11-28",[cuota("b","2026-11-28",200)],-70],["2026-12-28",[cuota("d","2026-12-28",200)],-270],["2027-01-03",[],-270]]);
caso("cuota del 30 cobrada el 1 siguiente",inicio(30,200),
  [["2026-11-28",[],130],["2026-11-30",[],-70],["2026-12-01",[cuota("b","2026-12-01",200)],-70],["2027-01-02",[cuota("d","2027-01-01",200)],-270]]);
caso("cobrada a otro importe parecido: lo que cobró el banco",inicio(10,158.53),
  [["2026-12-05",[],100],["2026-12-10",[cuota("b","2026-12-10",158.6)],-58.6]]);
// A trozos, lo que falta sigue dado por cobrado en su día, como siempre: «¿Te llega?» cuenta con ello (`yaRestado`).
test("a trozos: 60 de 200 el día 10 se quedan en −70 (la cuota entera), y al llegar el resto cuadra",()=>{
  recorre(inicio(10,200),[["2026-12-05",[],130],["2026-12-10",[cuota("b","2026-12-10",60)],70,-70],["2026-12-14",[cuota("d","2026-12-14",140)],-70]],"no");
});
test("a trozos, uno en cada mes",()=>{
  recorre(inicio(28,200),[["2026-11-26",[],130],["2026-11-28",[cuota("b","2026-11-28",60)],70,-70],["2026-12-02",[cuota("d","2026-12-02",140)],-70],["2027-01-01",[],-270]],"no");
});

// CONTROLES: salían bien y siguen igual.
caso("DK3 · la misma cuota con dinero de sobra",inicio(10,200),
  [["2026-12-05",[],5000],["2026-12-10",[cuota("b","2026-12-10",200)],4800],["2026-12-26",[],4800]]);
caso("DT1 · en rojo por algo que no es la cuota",inicio(25,200),
  [["2026-12-05",[],130],["2026-12-10",[fila("b","2026-12-10",200)],-70]]);
caso("DK4 · cuenta solo de gasto diario: no lleva las cuotas del calendario",(()=>{ const s=inicio(10,200); s.accounts[0].role="diario"; return s; })(),
  [["2026-12-05",[],130],["2026-12-10",[cuota("b","2026-12-10",200)],-70]]);
test("la cuota que ya estaba en la lectura, o pudo estar pendiente en ella, sale como antes",()=>{
  // Pendiente el 26, el banco aún da 130; la cobra el 28, que es su día: una vez, no ninguna.
  recorre(inicio(28,200),[["2026-11-27",[cuota("b","2026-11-26",200,{obPending:true})],130],["2026-11-28",[],-70],["2026-12-02",[],-70]],"no");
  // Cobrada el mismo día que se leyó, ya dentro de lo leído.
  recorre(inicio(10,200),[["2026-12-10",[cuota("b","2026-12-10",200)],50],["2026-12-20",[],50]],"no");
});
test("el atrasado de un mes no devuelve la cuota del siguiente",()=>{
  // La del 1/11 se cobra el 20 (ya estaba restada al leer el 10); Fuvy aprende el día 20 y ahí resta la de diciembre.
  recorre(inicio(1,200),[["2026-11-10",[],130],["2026-11-20",[cuota("b","2026-11-20",200)],-70],["2026-12-01",[],-70],["2026-12-21",[],-270]],"no");
});
test("la del 1 cobrada el 31 y vista con el mes ya cerrado: solo restó por calendario, no se devuelve",()=>{
  recorre(inicio(1,200),[["2026-12-20",[],130],["2027-01-02",[cuota("b","2026-12-31",200)],-70]],"no");
});
test("sin cobro, o cobrada en otro banco o de una deuda de otro banco, no se devuelve nada",()=>{
  recorre(inicio(10,200),[["2026-12-05",[],130],["2026-12-10",[],-70]],"no");
  recorre(inicio(10,200),[["2026-12-05",[],130],["2026-12-10",[cuota("b","2026-12-10",200,{ent:"ing"})],-70]],"no");
  const s=inicio(10,200); s.debts[0].account="ing";
  recorre(s,[["2026-12-05",[],130],["2026-12-10",[cuota("b","2026-12-10",200)],-70]],"no");
});
test("cambiar el uso de la cuenta en rojo no mueve lo que se ve",()=>{
  const s=recorre(inicio(10,200),[["2026-12-05",[],130],["2026-12-10",[cuota("b","2026-12-10",200)],-70]],"no");
  const d=c.applyAccountRole(s,"aD","diario"); assert.equal(pinta(d),130); // i547: ultimo saldo leido, no calendario
  assert.equal(pinta(c.applyAccountRole(d,"aD","ambos")),130);
});

/* ORDEN 399 (26/12/2026): el saldo del puente de Trade Republic y el tecleado se leen sin la hora del extracto
   (la `t` de la marca), así que lo de arriba no les llegaba: 100 € de cuota restaban 200 todos los días hasta
   volver a leer. El cargo entra por la notificación del móvil y la app lo enlaza sola por su comercio. */
const TR="trade_republic", aviso=(id,date,amount)=>({id,date,amount,merchant:"FINANCIERA RIO",category:"otros",source:"macrodroid",ent:TR});
const enTR=x=>Object.assign(inicio(1,100),{accounts:[{id:"aT",ent:TR,name:"Trade Republic",role:"ambos",spendFrom:true,value:0}],settings:{expenseBanks:[TR],brokersOn:[TR]},
  fixed:[{id:"f1",name:"Alquiler",amount:380,freq:"mensual",account:TR,day:1}],cuotaAlias:{[TR+"|financiera rio"]:"p1"}},x);
enTR.debts=x=>x.debts.map(d=>Object.assign({},d,{account:TR}));
const ponTR=x=>{ const s=enTR(x); s.debts=enTR.debts(s); return s; };
const totales=s=>{ const i=c.insumosSaldoGasto(s); return Object.assign({},i,{roundupThisMonth:i.roundup,monthlyInvestThisMonth:i.monthlyInvest}); };
const lecturasFixture=new WeakMap();
const abre=(s,f,filas)=>{ const antes=lecturasFixture.get(s); AHORA=+new Date(f.length>10?f:f+"T12:00:00"); s=c.reconcileTR(json(s)); s=Object.assign({},s,{expenses:(filas||[]).concat(s.expenses)}); const m=c.marcarCuotasDeDeuda(s); const n=json(m?m.state:s); if(antes)lecturasFixture.set(n,antes); return n; };
const puente=(s,eur)=>{const n=json(c.applyTrCash(s,eur,totales(s)));lecturasFixture.set(n,{eur,fecha:new Date(AHORA).toISOString().slice(0,10),ids:new Set(s.expenses.map(x=>x.id))});return n;};
const teclea=(s,eur)=>json(c.manualBalanceWrite(s,[{id:s.accounts[0].id,typed:eur,expected:c.manualBalanceTarget(s.accounts[0])}]));
// i547: para cada paso de las 399/401/402, el oraculo viene de los datos del
// escenario (importe que dio el puente y avisos reales), nunca del saldo,
// la marca de produccion o el calendario. Los p[2] siguen siendo obligatorios
// en TODAS las variantes a mano; no se elimina ninguna prueba antigua.
const dias=(s,pasos,nombre)=>pasos.reduce((x,p)=>{
  const f=lecturasFixture.get(x), n=abre(x,p[0],p[1]);
  const fecha=p[0].slice(0,10);
  const gastos=(p[1]||[]).concat(x.expenses||[]).filter(e=>f&&e.source==="macrodroid"&&e.ent===TR&&e.date.slice(0,10)>=f.fecha&&e.date.slice(0,10)<=fecha&&!f.ids.has(e.id)&&!e.possibleDup);
  const resta=[...new Map(gastos.map(e=>[e.id,e.amount])).values()].reduce((a,v)=>a+v,0);
  assert.equal(pinta(n),f?+(f.eur-resta).toFixed(2):p[2],(nombre||"")+" "+p[0]); return n;
},s);
// Las dos maneras de leer sin hora: el puente, y a mano sin puente ni banco.
const LEE={puente:[puente,{}],"a mano":[teclea,{settings:{expenseBanks:[TR],brokersOn:[]}}]};
const lee=(k,f,eur,x)=>{ const s=LEE[k][0](abre(ponTR(Object.assign({},LEE[k][1],x)),f),eur); assert.equal(pinta(s),eur,k+": recién leído"); return s; };
const CASO399=[["2026-12-31",[],1000],["2027-01-01",[],520]];   // el 1 bajan el alquiler (380) y la cuota (100)
Object.keys(LEE).forEach(k=>{
  test("399 · "+k+" · cobrada el 1: resta 100, no 200, los días 1, 2 y 3",()=>{
    const s=lee(k,"2026-12-23T17:08:00",1000);
    if(k==="puente") { const m=json(s.accounts[0].anclaReglas); delete m.ap; assert.deepEqual(m,{r:240,v:s.accounts[0].value,t:null}); }   // `ap` es cuándo se apuntó: no es hora de lectura
    const n=dias(s,[CASO399[0],["2027-01-01",[aviso("b","2027-01-01",100)],520],["2027-01-02",[],520],["2027-01-03",[],520]]);
    assert.equal(n.expenses[0].debtId,"p1","la enlaza la app");
  });
  test("399 · "+k+" · cobrada el 2: igual, y al mes siguiente la otra",()=>{
    dias(lee(k,"2026-12-23T17:08:00",1000),CASO399.concat([["2027-01-02",[aviso("b","2027-01-02",100)],520],["2027-01-03",[],520],
      ["2027-01-31",[],520],["2027-02-01",[aviso("d","2027-02-01",100)],40],["2027-02-09",[],40]]));
  });
  test("399 · "+k+" · volver a leer cuadra ese día y los siguientes, también si el saldo es el mismo",()=>{
    [520,512.3].forEach(eur=>{
      const s=dias(lee(k,"2026-12-23T17:08:00",1000),[["2027-01-02",[aviso("b","2027-01-02",100)],520]]);
      const n=LEE[k][0](s,eur); assert.equal(pinta(n),eur);
      dias(n,[["2027-01-03",[],eur],["2027-01-20",[],eur],["2027-02-01",[aviso("d","2027-02-01",100)],+(eur-480).toFixed(2)]]);
    });
  });
  test("399 · "+k+" · leída ya cobrada: una vez, ese mes y el que viene",()=>{
    dias(lee(k,"2027-01-02T09:00:00",520,{expenses:[aviso("b","2027-01-01",100)]}),[["2027-01-03",[],520],["2027-02-01",[],40]]);
  });
  test("399 · "+k+" · solo de gasto diario, la cuota no va por calendario y no se devuelve nada",()=>{
    const s=lee(k,"2026-12-23T17:08:00",1000,{accounts:[{id:"aT",ent:TR,name:"TR",role:"diario",spendFrom:true,value:0}]});
    dias(s,[["2027-01-01",[aviso("b","2027-01-01",100)],900],["2027-01-03",[],900]]);
  });
  test("399 · "+k+" · solo de recibos, la cuota no resta como gasto y no se devuelve nada",()=>{
    // Esta es la que cae si a `cuotasRestadasDosVeces` se le quita el «ambos».
    const s=lee(k,"2026-12-23T17:08:00",1000,{accounts:[{id:"aT",ent:TR,name:"TR",role:"fijos",spendFrom:false,value:0}]});
    dias(s,[["2027-01-01",[aviso("b","2027-01-01",100)],520],["2027-01-03",[],520],["2027-02-01",[],40]]);
  });
});
test("399 · el puente sigue sin activar lo del recibo cobrado antes de su día (H3 pide la hora del extracto)",()=>{
  const s=lee("puente","2026-12-23T17:08:00",1000);
  assert.equal(c.lecturaDeSusRecibos(s,TR),0); assert.equal(c.lecturaDeSusRecibos(s,TR,true),0);
});
test("399 · leída por el banco sin hora: el sello de antes no vale, no se devuelve nada",()=>{
  // `saldoLeidoAt` es del 1; el banco leyó el 12, ya con la cuota dentro, y no mandó la hora.
  let s=inicio(10,200); s.accounts[0].saldoLeidoAt="2026-12-01T10:00:00.000Z"; AHORA=+new Date("2026-12-12T12:00:00");
  s=Object.assign({},s,{expenses:[cuota("b","2026-12-10",200)]});
  s=c.applyBankBalances(s,[{aspsp:"BBVA",ok:true,accountPhases:1,accounts:[{uid:"u1",iban:IBAN,ok:true,balanceOk:true,balances:[{type:"CLBD",amount:"50",currency:"EUR"}]}]}]).state;
  dias(s,[["2026-12-12",[],50],["2026-12-20",[],50],["2027-01-02",[],50]]);
});
test("399 · sin ninguna lectura no se devuelve nada: se queda como estaba",()=>{
  const s=ponTR({settings:{expenseBanks:[TR],brokersOn:[]}}); s.accounts[0].value=1000; s.trAnchor="2026-12";
  dias(s,[["2027-01-01",[aviso("b","2027-01-01",100)],-60]]);
});

/* ORDEN 401 (26/12/2026): la cuota del día 1 que el banco cobra los últimos días del mes anterior. El cierre de
   diciembre la restaba como gasto y enero otra vez por calendario, hasta volver a leer. Cuota 100 y alquiler 380. */
// Con meses pagados el 1, Fuvy no aprende el 28 o el 29 como día de cobro.
const PAGADAS=["2026-10-01","2026-11-01","2026-12-01"].map((d,i)=>Object.assign(aviso("h"+i,d,100),{debtId:"p1",category:"deudas"}));
Object.keys(LEE).forEach(k=>{
  const en23=x=>lee(k,"2026-12-23T17:08:00",1000,Object.assign({expenses:PAGADAS},x));
  ["28","29","30","31"].forEach(d=>[false,true].forEach(releer=>test("401 · "+k+" · cobrada el "+d+"/12"+(releer?", releyendo el 31":"")+": enero no la resta otra vez",()=>{
    let s=dias(en23(),[["2026-12-"+d,[aviso("b","2026-12-"+d,100)],900],["2026-12-31",[],900]]);
    if(releer) s=LEE[k][0](s,900);
    dias(s,[["2027-01-01",[],520],["2027-01-03",[],520],["2027-01-31",[aviso("d","2027-01-31",100)],420],["2027-02-01",[],40],["2027-03-01",[],-440]]);
  })));
  test("401 · "+k+" · fechada el 31 pero vista el 1, con diciembre ya cerrado: también una vez",()=>{
    dias(en23(),[["2026-12-31",[],1000],["2027-01-01",[aviso("b","2026-12-31",100)],520],["2027-01-03",[],520]]);
  });
  test("401 · "+k+" · un pago aparte el 28 o el 30 y la de enero en su día: restan los dos",()=>{
    ["28","30"].forEach(d=>["01","04"].forEach(e=>[false,true].forEach(releer=>{
      let s=dias(en23(),[["2026-12-"+d,[aviso("b","2026-12-"+d,100)],900],["2026-12-31",[],900]]); if(releer) s=LEE[k][0](s,900);
      // Sin enlazar, o enlazada a mano a la misma deuda.
      [{},{debtId:"p1",category:"deudas"}].forEach(x=>dias(s,[["2027-01-"+e,[Object.assign(aviso("d","2027-01-"+e,100),x)],420],["2027-01-09",[],420]]));
    })));
  });
  test("401 · "+k+" · cobrada el 25: puede ser la de diciembre con retraso, sale como antes",()=>{
    dias(en23(),[["2026-12-25",[aviso("b","2026-12-25",100)],900],["2027-01-01",[],420]]);
  });
  test("401 · "+k+" · fechada el 1 y ya dentro al cerrar diciembre: ese cierre no la restó",()=>{
    const s=en23(); s.expenses=[Object.assign(aviso("b","2027-01-01",100),{debtId:"p1",category:"deudas"})].concat(s.expenses);
    dias(s,[["2027-01-01",[],520]]);
  });
  test("401 · "+k+" · a trozos, los dos el 31",()=>{
    dias(en23(),[["2026-12-31",[["b",60],["d",40]].map(x=>Object.assign(aviso(x[0],"2026-12-31",x[1]),{debtId:"p1",category:"deudas"})),900],["2027-01-01",[],520]]);
  });
  test("401 · "+k+" · más de una cuota de golpe: vuelve una",()=>{
    dias(en23(),[["2026-12-30",[aviso("b","2026-12-30",100),aviso("d","2026-12-30",100)],800],["2027-01-01",[],420]]);
  });
  test("401 · "+k+" · con el día 3, el 1 aún no ha restado: no se devuelve antes de tiempo",()=>{
    const s=en23(); s.debts[0].day=3;
    const n=dias(s,[["2026-12-31",[aviso("b","2026-12-31",100)],900]]);
    dias(n,[["2027-01-01",[],520]]); dias(n,[["2027-01-04",[],520]]);
  });
  test("401 · "+k+" · solo de gasto diario: enero no la resta y no hay nada que devolver",()=>{
    dias(en23({accounts:[{id:"aT",ent:TR,name:"TR",role:"diario",spendFrom:true,value:0}]}),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],900]]);
  });
  test("401 · "+k+" · si los recibos los lleva otra cuenta del banco, a esta no se le devuelve",()=>{
    let s=en23(); s.accounts.unshift({id:"aR",ent:TR,name:"Recibos",role:"fijos",spendFrom:false,value:0});
    const ve=()=>+c.saldoCuentaMostrada(s.accounts[1],c.insumosSaldoGasto(s)).toFixed(2);
    s=abre(s,"2026-12-31",[aviso("b","2026-12-31",100)]); const antes=ve(); s=abre(s,"2027-01-01"); assert.equal(ve(),antes);
  });
  test("401 · "+k+" · solo de recibos, el cargo no restó en diciembre y no se devuelve",()=>{
    dias(en23({accounts:[{id:"aT",ent:TR,name:"TR",role:"fijos",spendFrom:false,value:0}]}),[["2026-12-31",[aviso("b","2026-12-31",100)],1000],["2027-01-01",[],520]]);
  });
});
test("401 · el interés del mes es sobre lo que de verdad había al cerrar",()=>{
  const s=lee("puente","2026-12-23T17:08:00",1000,{expenses:PAGADAS}); s.accounts[0].interestApr=12;
  dias(s,[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],529]]);
});
// 620 y no 520: con la deuda ya a 0, el cierre no resta la cuota de diciembre. Ya era así; aquí se vigila que no suba a 720.
test("401 · la última cuota, que el calendario no resta, no se devuelve",()=>{
  const d=Object.assign({},inicio(1,100).debts[0],{months:3,value:300,original:300}), s=lee("puente","2026-12-23T17:08:00",1000,{expenses:PAGADAS,debts:[d]});
  dias(s,[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],620]]);
});
const PAGADAS_BBVA=["2026-10-01","2026-11-01","2026-12-01"].map((d,i)=>cuota("h"+i,d,200));
caso("401 · el banco con hora: cobrada el 31, y enero",inicio(1,200,{expenses:PAGADAS_BBVA}),
  [["2026-12-20",[],130],["2026-12-31",[cuota("b","2026-12-31",200)],-70],["2027-01-01",[],-70],["2027-01-31",[cuota("d","2027-01-31",200)],-270],["2027-02-01",[],-270]]);
test("401 · pendiente que ya estaba en la lectura: el banco pudo no haberla descontado, sale como antes",()=>{
  recorre(inicio(1,200,{expenses:PAGADAS_BBVA}),[["2026-12-31",[cuota("b","2026-12-30",200,{obPending:true})],130],["2027-01-01",[],-70]],"no");
  // La lectura sin hora del extracto también cuenta: su hora queda en `obBalAt`.
  const s=paso(inicio(1,200,{expenses:PAGADAS_BBVA}),"2026-12-31",[cuota("b","2026-12-30",200,{obPending:true})],130,"si"); delete s.accounts[0].anclaReglas; s.obBalAt={BBVA:new Date(AHORA).toISOString()};
  assert.equal(pinta(paso(s,"2027-01-01",[],0,"no")),130); // i547: no hubo nuevo saldo
  // Pendiente, pero posterior a la lectura: no iba dentro.
  recorre(inicio(1,200,{expenses:PAGADAS_BBVA}),[["2026-12-22",[],130],["2026-12-31",[cuota("b","2026-12-31",200,{obPending:true})],-70],["2027-01-01",[],-70]],"no");
});

/* ORDEN 402 (27/12/2026): lo cobrado a fin de mes puede ser la cuota ATRASADA de diciembre, o un pago aparte. El
   cierre solo devuelve si lo cobrado antes prueba que es la de enero; si hay duda, sale lo de siempre. */
const pagada=(id,d,imp)=>Object.assign(aviso(id,d,imp||100),{debtId:"p1",category:"deudas"}), LEIDA="2026-12-23T17:08:00";
// Los cargos entran sin enlazar, como en la vida real: con dos en el mismo mes, la app enlaza uno solo.
const meses=(...f)=>f.map((d,i)=>aviso("m"+i,d,100));
Object.keys(LEE).forEach(k=>{
  ["28","29","30","31"].forEach(d=>[false,true].forEach(releer=>{
    const mira=(nombre,hist,pasos)=>test("402 · "+k+" · "+nombre+" "+d+"/12"+(releer?", releyendo el 31":""),()=>{
      let s=dias(lee(k,LEIDA,1000,{expenses:hist}),[["2026-12-"+d,pasos.filas(d),pasos.queda],["2026-12-31",[],pasos.queda]]);
      if(releer) s=LEE[k][0](s,pasos.queda);
      dias(s,pasos.luego);
    });
    // Sin la de diciembre: el cargo la paga, y enero resta la suya el 1 aunque el banco la cobre el 4 (la app no se abre ese mes).
    mira("la atrasada de diciembre, cobrada el",meses("2026-10-01","2026-11-01"),{filas:x=>[aviso("b","2026-12-"+x,100)],queda:900,
      luego:[["2027-01-01",[],420],["2027-01-02",[],420],["2027-02-01",[aviso("d","2027-01-04",100)],-60]]});
    // Un pago aparte enlazado a mano, menor o mayor que la cuota: no es la de enero.
    [50,500].forEach(imp=>mira("un pago aparte de "+imp+" el",meses("2026-10-01","2026-11-01","2026-12-01"),{filas:x=>[pagada("b","2026-12-"+x,imp)],queda:1000-imp,
      luego:[["2027-01-01",[],520-imp],["2027-01-02",[],520-imp],["2027-01-15",[],520-imp]]}));
  }));
  test("402 · "+k+" · la atrasada y la de enero, las dos a fin de mes: vuelve una",()=>{
    [["29","31"],["31","31"],["28","30"],["28","31"]].forEach(p=>{
      let s=lee(k,LEIDA,1000,{expenses:meses("2026-10-01","2026-11-01")});
      s=dias(s,p[0]===p[1]?[["2026-12-31",[aviso("b","2026-12-31",100),aviso("d","2026-12-31",100)],800]]:[["2026-12-"+p[0],[aviso("b","2026-12-"+p[0],100)],900],["2026-12-"+p[1],[aviso("d","2026-12-"+p[1],100)],800]]);
      dias(s,[["2027-01-01",[],420],["2027-01-02",[],420],["2027-02-01",[],-60]]);
    });
  });
  test("402 · "+k+" · unas veces el último día y otras el 1: la del 31/12 es la de enero",()=>{
    [["2026-08-31","2026-10-01","2026-10-30","2026-12-01"],["2026-09-01","2026-10-01","2026-10-31","2026-11-30"],["2026-10-01","2026-11-01","2026-11-30"],["2026-09-30","2026-11-01","2026-11-30"]].forEach(h=>
      dias(lee(k,LEIDA,1000,{expenses:meses(...h)}),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],520],["2027-01-02",[],520],["2027-02-01",[aviso("d","2027-02-01",100)],40]]));
  });
  test("402 · "+k+" · siempre a fin de mes: con tres seguidas ya es costumbre; con dos, puede ir una por detrás",()=>{
    const v=(...h)=>pinta(dias(lee(k,LEIDA,1000,{expenses:meses(...h)}),[["2026-12-31",[aviso("b","2026-12-31",100)],900]].concat([["2027-01-01",[],h.length>2?520:420]])));
    v("2026-09-30","2026-10-31","2026-11-30"); v("2026-10-31","2026-11-30");
    // La costumbre se rompe: noviembre sin cobrar y dos el 31/12, o un mes en blanco y dos juntas para ponerse al día.
    dias(lee(k,LEIDA,1000,{expenses:meses("2026-08-31","2026-09-30","2026-10-31")}),[["2026-12-31",[aviso("b","2026-12-31",100),aviso("d","2026-12-31",100)],800],["2027-01-01",[],320]]);
    dias(lee(k,LEIDA,1000,{expenses:meses("2026-08-31","2026-10-31","2026-11-30","2026-11-30")}),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],420]]);
  });
  test("402 · "+k+" · un mes sin fila de hace medio año, o un trozo suelto al empezar, no estorban",()=>{
    [meses("2026-06-01","2026-07-01","2026-09-01","2026-10-01","2026-11-01","2026-12-01"),[pagada("y","2026-10-10",50)].concat(meses("2026-11-01","2026-12-01"))].forEach(h=>
      dias(lee(k,LEIDA,1000,{expenses:h}),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],520]]));
  });
  test("402 · "+k+" · la de enero, enlazada a mano después de la atrasada: lo de enero no cambia de quién era la del 31",()=>{
    dias(lee(k,LEIDA,1000,{expenses:meses("2026-10-01","2026-11-01")}),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],420],["2027-01-04",[pagada("d","2027-01-04")],420],["2027-01-20",[],420]]);
  });
  test("402 · "+k+" · estado antiguo de solo gasto diario: el calendario no resta la cuota y no se devuelve",()=>{
    const s=lee(k,LEIDA,1000,{expenses:PAGADAS,accounts:[{id:"aT",ent:TR,name:"TR",role:"diario",spendFrom:true,value:0}]});
    const cierra=viejo=>{ const x=abre(s,"2026-12-31",[aviso("b","2026-12-31",100)]); if(viejo) delete x._netoUnaCuenta; return pinta(abre(x,"2027-01-01")); };
    assert.equal(cierra(false),900); assert.equal(cierra(true),900);
  });
  test("402 · "+k+" · sin nada cobrado antes, o con noviembre también sin cobrar: hay duda, sale como antes",()=>{
    [[],["2026-10-01"],["2026-10-01","2026-12-01"]].forEach(h=>dias(lee(k,LEIDA,1000,{expenses:meses(...h)}),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],420]]));
  });
  test("402 · "+k+" · lo que no es una cuota cobrada no vale de prueba",()=>{
    const sin=(x,s)=>dias(lee(k,LEIDA,1000,Object.assign({expenses:meses("2026-10-01","2026-11-01").concat(x)},s)),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],420]]);
    sin([Object.assign(pagada("z","2026-12-01"),{possibleDup:true})]);                       // repetida
    const no=aviso("z","2026-12-01",100); sin([no],{cuotaNo:[c.keyOfExpense(no)]});          // «no es una cuota»
    sin([Object.assign(aviso("z","2026-12-17",100),{merchant:"TIENDA LUNA"})]);              // otro comercio
    sin([Object.assign(aviso("z","2026-12-01",100),{debtId:"otra",category:"deudas"})]);     // de otra deuda
    sin([pagada("z","2026-12-01",50)]);                                                      // solo la mitad
    sin([aviso("z","2026-12-01",40)]);                                                       // otro importe
    sin([aviso("z","2026-11-01",100)]);                                                      // dos veces la de noviembre: demasiado pronto para ser diciembre
    sin([pagada("y","2026-10-30",50),pagada("z","2026-12-10",50)]);                          // dos pagos aparte con una cuota entera en medio no suman otra
  });
  test("402 · "+k+" · la de diciembre a trozos también la paga",()=>{
    dias(lee(k,LEIDA,1000,{expenses:meses("2026-10-01","2026-11-01").concat(pagada("y","2026-12-01",60),pagada("z","2026-12-03",40))}),
      [["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],520]]);
  });
  // Cobrada el 1, puede ser la del mes anterior con retraso: solo cuenta como la suya si consta también la anterior.
  test("402 · "+k+" · la del día 1 sin nada antes puede ir una por detrás: sale como antes",()=>{
    // Noviembre cobrada el 1/12 y diciembre el 31/12. El 1/1 faltan por cobrar el alquiler (380) y enero.
    dias(lee(k,"2026-11-25T10:00:00",1000),[["2026-12-01",[aviso("b","2026-12-01",100)],520],["2026-12-31",[aviso("d","2026-12-31",100)],420],["2027-01-01",[],-60],["2027-01-31",[],-60]]);
  });
  test("402 · "+k+" · la del día 1 tras un mes en blanco, lo mismo",()=>{
    // Una el 31/7, nada en agosto ni el 1/9, y luego el 1/10 y el 31/10: pueden ser septiembre y octubre.
    dias(lee(k,"2026-09-25T10:00:00",1000,{expenses:meses("2026-07-31")}),[["2026-10-01",[aviso("b","2026-10-01",100)],520],["2026-10-31",[aviso("d","2026-10-31",100)],420],["2026-11-01",[],-60]]);
    // Otra del 31 y otra del 1 después no quitan la duda.
    dias(lee(k,LEIDA,1000,{expenses:meses("2026-08-31","2026-10-31","2026-12-01")}),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],420]]);
  });
  test("402 · "+k+" · una del 1 y dos a fin de mes no es prueba; dos juntas sin nada antes, sí (la atrasada y la siguiente)",()=>{
    dias(lee(k,LEIDA,1000,{expenses:meses("2026-10-01","2026-10-31","2026-11-30")}),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],420]]);
    dias(lee(k,LEIDA,1000),[["2026-12-31",[aviso("b","2026-12-31",100),aviso("d","2026-12-31",100)],800],["2027-01-01",[],420]]);
  });
  test("402 · "+k+" · la del día 1 con la anterior cobrada, también a trozos, sí lo prueba",()=>{
    [meses("2026-11-01","2026-12-01"),meses("2026-10-31","2026-12-01"),meses("2026-10-01").concat(pagada("y","2026-11-01",60),pagada("z","2026-11-03",40),aviso("x","2026-12-01",100)),meses("2026-10-01","2026-11-01","2026-12-01").concat(pagada("y","2026-10-10",50))].forEach(h=>
      dias(lee(k,LEIDA,1000,{expenses:h}),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],520]]));
  });
  test("402 · "+k+" · siempre el día 1 y una sin cobrar, o antes solo un trozo suelto: la del 31/12 puede ser la atrasada",()=>{
    [meses("2026-08-01","2026-09-01","2026-10-01","2026-11-01"),meses("2026-09-01","2026-10-01","2026-12-01"),meses("2026-12-01").concat(pagada("y","2026-11-10",50))].forEach(h=>
      dias(lee(k,LEIDA,1000,{expenses:h}),[["2026-12-31",[aviso("b","2026-12-31",100)],900],["2027-01-01",[],420]]));
  });
});
