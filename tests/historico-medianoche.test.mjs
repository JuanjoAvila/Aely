import assert from "node:assert/strict";
import fs from "node:fs";
import {test} from "node:test";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));

/* EL HISTÓRICO DE SALDOS CON LA MEDIANOCHE ENTRE DOS MÓVILES (22/12/2026). El día de cada móvil entra
   como dato: nada de aquí mira el reloj de la máquina. El recorrido con la app de verdad está en
   `e2e/dos-moviles-medianoche.spec.mjs`. */
const plano=x=>JSON.parse(JSON.stringify(x));
const p=(day,value)=>({day,value});
const pon=(lista,day,value)=>plano(c.recordAccountBalances({k:lista},day,[{key:"k",value}]).k);
const junta=(a,b)=>plano(c.mergeAccountBalanceHistory({k:a},{k:b}).k);
const CORTES=[["día","2026-12-22","2026-12-23","2026-12-24"],["mes","2026-11-29","2026-11-30","2026-12-01"],["año","2026-12-30","2026-12-31","2027-01-01"]];

for(const [corte,antes,vispera,hoy] of CORTES){
  test("cambio de "+corte+": el móvil que sigue en la víspera no la repite ni la pisa",()=>{
    const hist={k:[p(antes,900),p(vispera,1000),p(hoy,1234)]};
    assert.equal(c.recordAccountBalances(hist,vispera,[{key:"k",value:5678}]),hist,"misma referencia: no hay nada que subir");
  });
  test("cambio de "+corte+": si la víspera falta, entra una vez y en su sitio",()=>{
    const uno=c.recordAccountBalances({k:[p(antes,900),p(hoy,1234)]},vispera,[{key:"k",value:1234}]);
    assert.deepEqual(plano(uno.k),[p(antes,900),p(vispera,1234),p(hoy,1234)]);
    assert.equal(c.recordAccountBalances(uno,vispera,[{key:"k",value:5678}]),uno);
  });
  test("cambio de "+corte+": lo repetido por un móvil sin actualizar se ordena sin pisar la víspera",()=>{
    const limpio=[p(antes,900),p(vispera,1000),p(hoy,5678)];
    const viejo=limpio.concat(p(vispera,5678));
    assert.deepEqual(junta([],viejo),limpio,"móvil nuevo que lo baja por primera vez");
    const mio={k:limpio};
    assert.equal(c.mergeAccountBalanceHistory(mio,{k:viejo}),mio,"el que ya lo tenía no cambia nada");
    assert.deepEqual(junta(viejo,limpio),limpio,"y lo que ya quedó repetido en este móvil se arregla solo");
  });
  test("cambio de "+corte+": dos móviles que se responden acaban quietos",()=>{
    // A sigue en la víspera, B ya está en hoy. Cada vuelta: baja lo del otro, apunta lo suyo y sube si cambia.
    let nube={k:[p(antes,900),p(vispera,1000)]},A=nube,B=nube,subidas=0;
    const vuelta=(mio,day)=>{
      const n=c.recordAccountBalances(c.mergeAccountBalanceHistory(mio,nube),day,[{key:"k",value:5678}]);
      if(JSON.stringify(n)!==JSON.stringify(nube)){nube=n;subidas++;}
      return n;
    };
    for(let i=0;i<20;i++){B=vuelta(B,hoy);A=vuelta(A,vispera);}
    assert.equal(subidas,1);
    assert.deepEqual(plano(nube.k),[p(antes,900),p(vispera,1000),p(hoy,5678)]);
    assert.deepEqual(plano(A),plano(B));
  });
}

test("lo de siempre no cambia: día nuevo, saldo nuevo del día y corrección que baja de la nube",()=>{
  assert.deepEqual(pon([p("2026-12-22",1)],"2026-12-23",2),[p("2026-12-22",1),p("2026-12-23",2)]);
  assert.deepEqual(pon([p("2026-12-22",1),p("2026-12-23",2)],"2026-12-23",3),[p("2026-12-22",1),p("2026-12-23",3)]);
  assert.deepEqual(junta([p("2026-12-22",1),p("2026-12-23",2)],[p("2026-12-22",7)]),[p("2026-12-22",7),p("2026-12-23",2)],"lo último que bajó de un día sigue mandando");
});

test("un móvil con la fecha muy adelantada no deja a los demás sin apuntar sus días",()=>{
  let h={k:[p("2026-12-22",1),p("2027-12-24",2)]};
  h=c.recordAccountBalances(h,"2026-12-23",[{key:"k",value:3}]);
  h=c.recordAccountBalances(h,"2026-12-24",[{key:"k",value:4}]);
  assert.deepEqual(plano(h.k),[p("2026-12-22",1),p("2026-12-23",3),p("2026-12-24",4),p("2027-12-24",2)]);
});

test("el tope de 400 días se mantiene al meter la víspera que faltaba",()=>{
  const dia=i=>new Date(Date.UTC(2025,0,1)+i*864e5).toISOString().slice(0,10);
  const lista=Array.from({length:401},(_,i)=>p(dia(i),i)).filter((_,i)=>i!==399);
  const out=pon(lista,dia(399),7);
  assert.equal(out.length,400);
  assert.deepEqual(out.slice(-2),[p(dia(399),7),p(dia(400),400)]);
  assert.ok(out.every((x,i)=>!i||out[i-1].day<x.day));
});

// El cierre de mes: el móvil que aún va por el mes viejo devolvía `trAnchor` atrás y el otro volvía a cerrarlo.
const conReloj=(t,fn)=>{ const D=c.Date; c.Date=class extends D{constructor(...a){super(...(a.length?a:[t]));}static now(){return t;}}; try{return fn();}finally{c.Date=D;} };
const cierra=(s,t)=>plano(conReloj(t,()=>c.reconcileTR(plano(s))));
const sinCerrar=ancla=>({accounts:[{id:"d",ent:"sabadell",role:"diario",spendFrom:true,value:1000,inject:1500},{id:"r",ent:"bbva",role:"fijos",value:800}],
  settings:{},trAnchor:ancla,budget:0,fixed:[],debts:[],oneoffs:[],flows:[],goals:[],bankTx:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],_dynBalAnchored:true,_netoUnaCuenta:true,
  expenses:[{id:"e",concept:"Compra inventada",amount:200,cat:"super",bank:"sabadell",date:ancla+"-15"}]});
for(const [corte,ancla,sig,antes,despues] of [["mes","2026-11","2026-12",new Date(2026,10,30,23,55),new Date(2026,11,1,0,5)],["año","2026-12","2027-01",new Date(2026,11,31,23,55),new Date(2027,0,1,0,5)]])
  test("cambio de "+corte+": el mes se cierra una sola vez aunque el otro móvil siga en el viejo",()=>{
    const s0=sinCerrar(ancla),uno=cierra(s0,+despues);
    assert.equal(uno.trAnchor,sig);
    assert.notEqual(uno.accounts[0].value,s0.accounts[0].value,"el cierre mueve el saldo: si no, esto no prueba nada");
    let s=uno;
    for(let i=0;i<3;i++){ s=cierra(s,+antes); assert.deepEqual(s,uno,"el atrasado no toca nada"); s=cierra(s,+despues); assert.deepEqual(s,uno,"y el adelantado no lo cierra otra vez"); }
  });
// Con el mes ya cerrado por el otro, el atrasado pinta y corrige con la cuenta del que lo cerró: si volvía a sumar
// la nómina y a restar el gasto del mes viejo, lo que él tecleaba acababa siendo otra cifra en los dos.
const pinta=(s,t)=>conReloj(t,()=>{ const i=c.insumosSaldoGasto(s); return plano(s.accounts.map(a=>+c.saldoCuentaMostrada(a,i).toFixed(2))); });
for(const [corte,ancla,antes,despues] of [["mes","2026-11",new Date(2026,10,30,23,55),new Date(2026,11,1,0,5)],["año","2026-12",new Date(2026,11,31,23,55),new Date(2027,0,1,0,5)]])
  test("cambio de "+corte+": con el mes cerrado por el otro, los dos móviles enseñan y guardan lo mismo",()=>{
    const s0={...sinCerrar(ancla),fixed:[{id:"f",name:"Recibo inventado",amount:300,day:5,account:"bbva",freq:"mes"}]};
    const s=cierra(s0,+despues);
    assert.notDeepEqual(pinta(s0,+antes),[1000,800],"el mes tiene nómina, gasto y recibo que contar: si no, esto no prueba nada");
    assert.deepEqual(pinta(s,+antes),pinta(s,+despues));
    const corregido=plano(conReloj(+antes,()=>c.manualBalanceWrite(s,["d","r"].map((id,i)=>({id,typed:[5678,432][i],expected:c.manualBalanceTarget(s.accounts[i])})))));
    assert.deepEqual(pinta(corregido,+antes),[5678,432]);
    assert.deepEqual(pinta(cierra(corregido,+despues),+despues),[5678,432],"corregido a mano desde el atrasado");
    const leido=plano(conReloj(+antes,()=>c.applyBankBalances(s,[["Banco Sabadell","sab",1234.56],["BBVA","bb",654.32]].map(([aspsp,uid,amount])=>({aspsp,ok:true,accounts:[{uid,ok:true,balances:[{type:"ITAV",amount,currency:"EUR"}],transactions:[]}]}))).state));
    assert.deepEqual(pinta(leido,+antes),[1234.56,654.32]);
    assert.deepEqual(pinta(cierra(leido,+despues),+despues),[1234.56,654.32],"leído del banco desde el atrasado");
    // El gasto del mes que se enseña sigue siendo el de su calendario: solo cambia la cuenta del saldo.
    assert.equal(conReloj(+antes,()=>c.insumosSaldoGasto(s).thisMonthExp.length),1);
  });
test("un ancla más de un mes adelantada (reloj mal puesto) sigue volviendo a su sitio",()=>{
  assert.equal(cierra(sinCerrar("2027-03"),+new Date(2026,11,10)).trAnchor,"2026-12");
  assert.equal(cierra(sinCerrar("2027-01"),+new Date(2026,10,10)).trAnchor,"2026-11");
});
