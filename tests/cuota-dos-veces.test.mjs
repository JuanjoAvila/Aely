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
const recorre=(ini,pasos,modo)=>pasos.reduce((s,p,i)=>{
  const n=paso(s,p[0],p[1],p[2],i&&modo==="no"?"no":"si"); assert.equal(pinta(n),p[3]==null?p[2]:p[3],modo+" "+p[0]); return n;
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
  const d=c.applyAccountRole(s,"aD","diario"); assert.equal(pinta(d),-70);
  assert.equal(pinta(c.applyAccountRole(d,"aD","ambos")),-70);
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
const abre=(s,f,filas)=>{ AHORA=+new Date(f.length>10?f:f+"T12:00:00"); s=c.reconcileTR(json(s)); s=Object.assign({},s,{expenses:(filas||[]).concat(s.expenses)}); const m=c.marcarCuotasDeDeuda(s); return json(m?m.state:s); };
const puente=(s,eur)=>json(c.applyTrCash(s,eur,totales(s)));
const teclea=(s,eur)=>json(c.manualBalanceWrite(s,[{id:s.accounts[0].id,typed:eur,expected:c.manualBalanceTarget(s.accounts[0])}]));
const dias=(s,pasos,nombre)=>pasos.reduce((x,p)=>{ const n=abre(x,p[0],p[1]); assert.equal(pinta(n),p[2],(nombre||"")+" "+p[0]); return n; },s);
// Las dos maneras de leer sin hora: el puente, y a mano sin puente ni banco.
const LEE={puente:[puente,{}],"a mano":[teclea,{settings:{expenseBanks:[TR],brokersOn:[]}}]};
const lee=(k,f,eur,x)=>{ const s=LEE[k][0](abre(ponTR(Object.assign({},LEE[k][1],x)),f),eur); assert.equal(pinta(s),eur,k+": recién leído"); return s; };
const CASO399=[["2026-12-31",[],1000],["2027-01-01",[],520]];   // el 1 bajan el alquiler (380) y la cuota (100)
Object.keys(LEE).forEach(k=>{
  test("399 · "+k+" · cobrada el 1: resta 100, no 200, los días 1, 2 y 3",()=>{
    const s=lee(k,"2026-12-23T17:08:00",1000);
    if(k==="puente") assert.deepEqual(json(s.accounts[0].anclaReglas),{r:240,v:s.accounts[0].value,t:null});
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
caso("401 · el banco con hora: cobrada el 31, y enero",inicio(1,200),
  [["2026-12-20",[],130],["2026-12-31",[cuota("b","2026-12-31",200)],-70],["2027-01-01",[],-70],["2027-01-31",[cuota("d","2027-01-31",200)],-270],["2027-02-01",[],-270]]);
test("401 · pendiente que ya estaba en la lectura: el banco pudo no haberla descontado, sale como antes",()=>{
  recorre(inicio(1,200),[["2026-12-31",[cuota("b","2026-12-30",200,{obPending:true})],130],["2027-01-01",[],-70]],"no");
  // La lectura sin hora del extracto también cuenta: su hora queda en `obBalAt`.
  const s=paso(inicio(1,200),"2026-12-31",[cuota("b","2026-12-30",200,{obPending:true})],130,"si"); delete s.accounts[0].anclaReglas; s.obBalAt={BBVA:new Date(AHORA).toISOString()};
  assert.equal(pinta(paso(s,"2027-01-01",[],0,"no")),-70);
  // Pendiente, pero posterior a la lectura: no iba dentro.
  recorre(inicio(1,200),[["2026-12-22",[],130],["2026-12-31",[cuota("b","2026-12-31",200,{obPending:true})],-70],["2027-01-01",[],-70]],"no");
});
