/* LOS CARGOS DEL MES SE CALCULAN UNA VEZ (24/12/2026). `planChargesMonth` guarda lo último que calculó (11-app-main.js).
   Un importe viejo por una clave incompleta sería el peor fallo posible aquí, así que se prueba contra la cuenta de siempre:
   · con carteras al azar que cambian de un campo en un campo, lo guardado es idéntico a recalcular;
   · CUALQUIER campo del estado que cambie obliga a recalcular, también uno que no exista hoy;
   · los tres que quedan fuera de la clave no los lee nadie de la cuenta (se ejecuta con el estado espiado);
   · y el día, el idioma, el titular y la cartera también cuentan. Todo inventado. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {cargarMotor,base,mov,dia,NOV} from "./helpers/plan-reparto-fixture.mjs";

const app=fs.readFileSync(new URL("../src/modules/11-app-main.js",import.meta.url),"utf8");
const bloque=/const _planMemo=\[\];[\s\S]*?\}\)\(planChargesMonth\);/.exec(app);
assert.ok(bloque,"no se encuentra lo guardado de planChargesMonth");
const c=cargarMotor(), pura=c.planChargesMonth;
let cuentas=0;
c.planChargesMonth=function(s,m,y,h){ cuentas++; return pura(s,m,y,h); };
vm.runInContext(bloque[0],c);
const guardada=c.planChargesMonth, J=JSON.stringify;
const pide=(s,m=11,y=2026,h=21)=>{ const n=cuentas, v=guardada(s,m,y,h); return {v,nueva:cuentas>n}; };
const igual=(s,m,y,h,donde)=>assert.equal(J(guardada(s,m,y,h)),J(pura(s,m,y,h)),donde);

let R=0; const rnd=()=>{ R=(R*1664525+1013904223)>>>0; return R/4294967296; };
const de=l=>l[Math.floor(rnd()*l.length)], ent=(a,b)=>a+Math.floor(rnd()*(b-a+1)), BANCOS=["sabadell","revolut","trade_republic"];
const NOMBRES=["Luz sintética","Fibra sintética","Gimnasio sintético","Agua sintética","Seguro sintético"];
let n=0; const id=p=>p+(++n);
const recibo=()=>{ const a=ent(5,90), r={id:id("r"),name:de(NOMBRES),amount:a,day:de([1,5,12,20,21,28,31,null]),freq:de(["mes","mes","año","trimestre"]),account:de(BANCOS)};
  if(rnd()<.4){ const p=ent(2,30); r.bankAmount=a+p; r.reparto=[{id:de(["p1","p2"]),n:de(["Ana Pérez","Luis Gil"]),via:de(["bizum","debt"]),debtId:"d1",amt:p}]; }
  return r; };
const deuda=(i)=>({id:i||id("d"),name:"Préstamo "+ent(1,9),value:ent(500,12000),monthly:ent(20,300),months:de([3,12,40]),day:de([1,5,26,31]),asOf:NOV-ent(0,8),account:de(BANCOS)});
const entrada=()=>({id:id("f"),kind:de(["income","transfer"]),name:de(["Nómina","Ana Pérez","A la otra cuenta"]),amount:ent(5,2000),to:de(BANCOS),from:"sabadell",day:de([1,3,15,25])});
const suelto=()=>({id:id("o"),name:"Suelto",amount:ent(5,80),year:2026,month:de([11,12]),day:de([3,20,null]),account:de(BANCOS)});
// Un gasto que a menudo ES el cobro de algo de arriba: mismo nombre, importe y banco.
const gasto=s=>{ const f=de(s.fixed.concat(s.debts,s.flows)), x=rnd()<.75&&f, banco=x?(x.account||x.to):de(BANCOS), a=x?(x.bankAmount||x.monthly||(x.kind==="income"?-x.amount:x.amount)):ent(1,200);
  return mov(id("g"),ent(1,28),a,{merchant:x?x.name:"Comercio",ent:banco,source:de(["manual","ob:"+banco]),extId:de([undefined,id("x")]),debtId:x&&x.monthly&&rnd()<.5?x.id:undefined,date:dia(ent(1,28),de([10,11,11,12]))}); };
const lista=(k,f)=>Array.from({length:k},f);
function cartera(){
  const s=base({_historyOwner:"u1",_savedAt:1,accountBalanceHistory:{},bankTx:[],reciboNo:{},cuotaAlias:{},trasAbonoDesde:null,obAbsorbedPending:[],obAbsorbedConfirmed:[]});
  s.settings={expenseBanks:["sabadell"],profile:{fullName:"Marta Ruiz Soto"}};
  s.fixed=lista(ent(1,6),recibo); s.debts=[deuda("d1")].concat(lista(ent(0,3),()=>deuda())); s.flows=lista(ent(0,4),entrada); s.oneoffs=lista(ent(0,2),suelto);
  s.expenses=lista(ent(3,25),()=>gasto(s));
  s.bankTx=s.expenses.slice(0,4).map(x=>({id:x.extId||x.id,ent:x.ent,date:x.date.slice(0,10),amount:x.amount,merchant:x.merchant,status:de(["BOOK","PDNG"])}));
  return s;
}
const cambia=(l,f)=>{ const i=ent(0,l.length-1); return l.map((x,k)=>k===i?f(x):x); };
const PASOS={
  fixed:s=>rnd()<.5?s.fixed.concat([recibo()]):cambia(s.fixed,x=>({...x,amount:x.amount+1,bankAmount:x.bankAmount&&x.bankAmount+1})),
  debts:s=>cambia(s.debts,x=>({...x,monthly:x.monthly+1,day:ent(1,28)})),
  flows:s=>s.flows.concat([entrada()]), oneoffs:s=>s.oneoffs.concat([suelto()]),
  expenses:s=>rnd()<.5?s.expenses.concat([gasto(s)]):s.expenses.slice(1),
  deleted:s=>s.deleted.concat([s.expenses.length?s.expenses[0].id:"nada"]),
  accounts:s=>s.accounts.concat([{id:id("a"),ent:de(BANCOS),role:"fijos",value:5}]),
  bankTx:s=>s.bankTx.slice(1), settings:s=>({...s.settings,profile:{fullName:de(["Ana Pérez Gil","Marta Ruiz Soto"])}}),
  _savedAt:s=>s._savedAt+1,
};

test("carteras al azar que cambian de campo en campo: idéntico a recalcular",()=>{
  const vistos=new Set(); let distintas=0, aciertos=0;
  for(let k=0;k<250;k++){
    let s=cartera(), antes=null;
    for(let p=0;p<8;p++){
      [[11,2026,21],[12,2026,0],[11,2026,5]].forEach(a=>igual(s,...a,"cartera "+k+" paso "+p));
      if(!pide(s).nueva) aciertos++;
      const v=J(pura(s,11,2026,21)); if(antes!=null&&v!==antes) distintas++; antes=v;
      JSON.parse(v).paidBills.forEach(x=>vistos.add(x.id[0])); if(v.includes('"teDeben":{')) vistos.add("deben"); if(v.includes('"llego"')||JSON.parse(v).flowsDone.length) vistos.add("llego");
      const campo=de(Object.keys(PASOS)); s={...s,[campo]:PASOS[campo](s)};
    }
  }
  assert.equal(aciertos,2000,"lo mismo pedido otra vez no se vuelve a calcular");
  assert.ok(distintas>400,"los cambios casi no mueven la lista: no probaría nada ("+distintas+")");
  ["f","d","deben","llego"].forEach(x=>assert.ok(vistos.has(x),"ninguna cartera llega a "+x));
});

test("cualquier campo del estado que cambie obliga a recalcular, también uno nuevo",()=>{
  const s={...cartera(),reservaLog:[],catOverrides:{},cuotaMano:{}}, fuera=["_savedAt","accountBalanceHistory","settings"];
  Object.keys(s).concat("un_campo_de_mañana").forEach(k=>{
    pide(s);
    const v=s[k], otro=Array.isArray(v)?v.slice():v&&typeof v==="object"?{...v}:"otro";
    assert.equal(pide({...s,[k]:otro}).nueva,!fuera.includes(k),k);
  });
  // Uno que aparece o que se va, y una lista a la que se le añade en el sitio.
  pide(s); const {reciboNo,...sin}=s; assert.equal(pide(sin).nueva,true,"campo que se va");
  pide(s); s.bankTx.push({id:"z",ent:"sabadell",date:"2026-11-02",amount:3,status:"BOOK"}); assert.equal(pide(s).nueva,true,"lista alargada en el sitio");
});

test("lo que queda fuera de la clave no lo lee la cuenta",()=>{
  const leidos=new Set(), ajustes=new Set();
  const espia=(o,set)=>new Proxy(o,{get(t,k){ if(typeof k==="string") set.add(k); return t[k]; },ownKeys(){ throw Error("recorre el estado entero"); }});
  for(let k=0;k<400;k++){ const s=cartera(); s.settings=espia(s.settings,ajustes); [[11,2026,21],[12,2026,0]].forEach(a=>pura(espia(s,leidos),...a)); }
  assert.deepEqual([...ajustes],["profile"],"lee otro ajuste: a la clave");
  ["fixed","debts","flows","oneoffs","expenses","bankTx","deleted","reciboNo","accounts","settings"].forEach(k=>assert.ok(leidos.has(k),"las carteras no llegan a leer "+k));
  ["_savedAt","accountBalanceHistory"].forEach(k=>assert.ok(!leidos.has(k),"la cuenta lee "+k));
});

test("el mes, el día, el perfil, el idioma y la cartera también cuentan",()=>{
  const s=cartera();
  pide(s); assert.equal(pide(s).nueva,false);
  assert.equal(pide(s,12).nueva,true); assert.equal(pide(s,11,2027).nueva,true); assert.equal(pide(s,11,2026,22).nueva,true);
  assert.equal(pide(s).nueva,false,"caben Inicio, Plan y el mes que viene a la vez");
  assert.equal(pide({...s,settings:{...s.settings,theme:"otro"}}).nueva,false,"un ajuste que no lee no recalcula");
  assert.equal(pide({...s,settings:{...s.settings,profile:{fullName:"Otra Persona"}}}).nueva,true,"perfil");
  assert.equal(pide({...s,_historyOwner:"u2"}).nueva,true,"titular");
  const Hoy=c.Date, llave=c.mcStateKey;
  pide(s); c.Date=class extends Hoy{constructor(...a){super(...(a.length?a:[Hoy.now()+864e5]));}static now(){return Hoy.now()+864e5;}};
  assert.equal(pide(s).nueva,true,"mañana"); c.Date=Hoy;
  pide(s); c.mcStateKey=()=>"otra"; assert.equal(pide(s).nueva,true,"modo pruebas"); c.mcStateKey=llave;
  pide(s); vm.runInContext('CURLANG="en"',c); assert.equal(pide(s).nueva,true,"idioma");
  assert.equal(J(guardada(s,11,2026,21)),J(pura(s,11,2026,21))); vm.runInContext('CURLANG="es"',c);
});

test("quien lo recibe no lo modifica, y no se guardan más de cuatro",()=>{
  for(let k=0;k<60;k++){ const s=cartera(), v=guardada(s,11,2026,21), antes=J(v); c.planReparto(s); if(c.despensaOferta) c.despensaOferta(s); assert.equal(J(guardada(s,11,2026,21)),antes); }
  assert.equal(vm.runInContext("_planMemo.length",c),4);
});
