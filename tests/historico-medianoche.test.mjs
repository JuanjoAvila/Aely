import assert from "node:assert/strict";
import fs from "node:fs";
import {test} from "node:test";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
// La app cuenta los meses con la hora de Madrid: en la nube, que va en UTC, las 23:55 de aquí ya eran el mes siguiente.
process.env.TZ="Europe/Madrid";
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
  // `luego`, el último dato, es el día que será en este móvil dentro de una hora.
  test("cambio de "+corte+": lo que ya apuntó el otro en su día no pisa la víspera",()=>{
    const hist={k:[p(antes,900),p(vispera,1000),p(hoy,1234)]};
    assert.equal(c.recordAccountBalances(hist,vispera,[{key:"k",value:1234}],hoy),hist,"misma referencia: no hay nada que subir");
    assert.equal(c.recordAccountBalances(hist,vispera,[{key:"k",value:1000}],hoy),hist);
  });
  test("cambio de "+corte+": corregida a mano en el móvil que sigue en ella, la víspera se guarda",()=>{
    const hist={k:[p(antes,900),p(vispera,1000),p(hoy,1234)]},bien=[p(antes,900),p(vispera,1050),p(hoy,1234)];
    const uno=c.recordAccountBalances(hist,vispera,[{key:"k",value:1050}],hoy);
    assert.deepEqual(plano(uno.k),bien,"en su sitio y sin tocar el día del otro");
    assert.equal(c.recordAccountBalances(uno,vispera,[{key:"k",value:1050}],hoy),uno);
    assert.deepEqual(junta(hist.k,bien),bien,"y llega al otro móvil");
    assert.deepEqual(junta(hist.k,hist.k.concat(p(vispera,1050))),bien,"también si la corrige un móvil sin actualizar");
  });
  test("cambio de "+corte+": si la víspera falta, entra una vez y en su sitio",()=>{
    const uno=c.recordAccountBalances({k:[p(antes,900),p(hoy,1234)]},vispera,[{key:"k",value:1234}],hoy);
    assert.deepEqual(plano(uno.k),[p(antes,900),p(vispera,1234),p(hoy,1234)]);
    assert.equal(c.recordAccountBalances(uno,vispera,[{key:"k",value:1234}],hoy),uno);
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
      const n=c.recordAccountBalances(c.mergeAccountBalanceHistory(mio,nube),day,[{key:"k",value:5678}],hoy);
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

test("con un día posterior de un reloj adelantado, el de hoy se sigue corrigiendo aunque coincida la cifra",()=>{
  let h={k:[p("2026-12-31",900),p("2027-01-01",1234),p("2027-02-01",4444)]};
  for(const v of [1300,4444]){
    h=c.recordAccountBalances(h,"2027-01-01",[{key:"k",value:v}],"2027-01-01");
    assert.deepEqual(plano(h.k),[p("2026-12-31",900),p("2027-01-01",v),p("2027-02-01",4444)]);
  }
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

/* QUÉ SUBE. Se ejecuta el `pushAppState` de la App: de los 14 días que viajan se comparaban 13, y una corrección
   que solo tocaba el más antiguo no llegaba nunca al otro móvil (23/12/2026). */
const app=read("src/modules/11-app-main.js").replace(/\r\n/g,"\n"),desde=app.indexOf("  const pushAppState=function("),hasta=app.indexOf("  const notifyGoalConflicts=",desde);
const empuja=async(nube,mio,sync)=>{
  const ref=current=>({current}),subidas=[],read={owner:"u",ready:true,baseData:{accountBalanceHistory:{k:nube}}};
  const dep={cloudReadRef:ref(read),sessionRef:ref({user:{id:"u"}}),cloudPullRef:ref(null),cloudUpdatedAtRef:ref("t"),cloud:{pushState:(u,data)=>{subidas.push(plano(data.accountBalanceHistory.k));return new Promise(()=>{});}}};
  for(const k of ["mcSinBase","slimForCloud","mergeAccountBalanceHistory","obConfirmedMerge","obConfirmedJoin","obConfirmedPack","obStateCanonical","planSyncEditToken","goalNubeEscribe","goalFirmaClave"])dep[k]=c[k];
  const push=new Function(...Object.keys(dep),app.slice(desde,hasta)+"\nreturn pushAppState;")(...Object.values(dep));
  const r=push("u",{accountBalanceHistory:{k:mio},...sync&&{_stateSync:sync}});
  if(!subidas.length)assert.equal((await r).unchanged,true);
  return subidas;
};
const catorce=Array.from({length:14},(_,i)=>p("2026-12-"+(11+i),100+i));
test("con 14 días limpios, corregir el más antiguo sube; sin cambios, no",async()=>{
  assert.ok(desde>0&&hasta>desde);
  assert.equal((await empuja(catorce,catorce)).length,0);
  const corregida=[p(catorce[0].day,77),...catorce.slice(1)];
  assert.deepEqual(await empuja(catorce,corregida),[corregida]);
});
/* El móvil sin actualizar repite la víspera (el eco del 24) y echa de la nube el día más antiguo, el 11. La base
   de este móvil sale de dos bajadas de verdad: la nube limpia y luego la repetida (23/12/2026). */
const repite=l=>l.slice(1).concat(p(l[12].day,l[13].value));
const baja=(prev,nube,rev)=>plano(c.estadoSyncPull(prev,{accountBalanceHistory:{k:nube}},"u",rev,true)._stateSync);
const conBase=nube=>baja({accountBalanceHistory:{k:catorce},_stateSync:baja(null,catorce,"r0")},nube,"t");
test("un día repetido por un móvil sin actualizar no provoca una subida, y una corrección sí",async()=>{
  const nube=repite(catorce),sync=conBase(nube);
  assert.equal((await empuja(nube,catorce,sync)).length,0,"ordenar lo suyo no es un cambio");
  const corregida=catorce.map((x,i)=>i===1?p(x.day,77):x);
  assert.deepEqual(await empuja(nube,corregida,sync),[corregida],"el más antiguo de los que quedan también cuenta");
});
test("corregir el día que el móvil sin actualizar echó de la nube sube una vez y luego calla",async()=>{
  const nube=repite(catorce),sync=conBase(nube),corregida=[p(catorce[0].day,77),...catorce.slice(1)];
  assert.ok(!nube.some(x=>x.day===catorce[0].day));
  assert.deepEqual(await empuja(nube,corregida,sync),[corregida]);
  const acuse=plano(c.estadoSyncAck({_stateSync:sync},"u",{accountBalanceHistory:{k:corregida}},"t","t2")._stateSync);
  assert.equal((await empuja(corregida,corregida,acuse)).length,0);
  const otra=repite(corregida),luego=baja({accountBalanceHistory:{k:corregida},_stateSync:acuse},otra,"t3");
  assert.equal((await empuja(otra,corregida,luego)).length,0,"ni aunque lo vuelva a echar");
});
test("sin base que recuerde el día echado se sube una vez, y el acuse ya lo deja apuntado",async()=>{
  const nube=repite(catorce);
  assert.deepEqual(await empuja(nube,catorce),[catorce]);
  assert.deepEqual(await empuja(nube,catorce,{owner:"otra",revision:"t",base:{accountBalanceHistory:{k:catorce}}}),[catorce],"la de otra cuenta no cuenta");
  const acuse=plano(c.estadoSyncAck({},"u",{accountBalanceHistory:{k:catorce}},"t","t2")._stateSync);
  assert.equal((await empuja(nube,catorce,baja({accountBalanceHistory:{k:catorce},_stateSync:acuse},nube,"t3"))).length,0);
});

/* LOS DOS MÓVILES ENTEROS (23/12/2026). Las pruebas de arriba mezclan dos históricos sueltos, y así no se veía
   que al bajar, con lo local más nuevo (el adelantado lleva el reloj 15 minutos por delante y eso basta), la App
   ni miraba el de la nube: la víspera que corregía el atrasado volvía a 1.000. Aquí cada móvil baja con la línea
   de la App, apunta, compara y sube con `pushAppState`. */
const iniJunta=app.indexOf("const visto=prev._stateSync"),lineaJunta=app.slice(iniJunta,app.indexOf("\n",app.indexOf("baseObj.accountBalanceHistory=",iniJunta)));
const cuenta=(corte,adelante,pasos)=>{
  const [,antes,vispera,hoy]=CORTES.find(x=>x[0]===corte),luz=+new Date(hoy+"T00:00:00+01:00")-6e5;
  let t=luz,rev=0,subidas=0,nube={rev:"r0",data:{accounts:[{id:"x",ent:"sabadell",role:"diario",spendFrom:true,value:1000}],trAnchor:vispera.slice(0,7),_dataVer:6,_savedAt:luz-6e5,_historyOwner:"u",
    accountBalanceHistory:{"acc:x":[p(antes,900),p(vispera,1000)]}}};
  const movil=n=>({n,rev:"r0",visto:nube.data,s:{...plano(nube.data),_stateSync:plano(c.estadoSyncPull(null,nube.data,"u","r0")._stateSync)}});
  const m={A:movil("A"),B:movil("B")},hora=x=>t+(x.n===adelante?9e5:0);
  const apunta=x=>{ const h=c.recordAccountBalances(x.s.accountBalanceHistory,c.netWorthDay(hora(x)),[{key:"acc:x",value:x.s.accounts[0].value}],c.netWorthDay(hora(x)+36e5)); if(h!==x.s.accountBalanceHistory)x.s={...x.s,accountBalanceHistory:h}; };
  const baja=x=>{
    const prev=x.s,cloudState=plano(nube.data),localNewer=prev._savedAt>cloudState._savedAt,baseObj=localNewer?{...prev}:{...prev,...cloudState},e=c.estadoSyncPull(prev,cloudState,"u",nube.rev,true,localNewer);
    if(e.fusion)e.fusion.claves.forEach(k=>{baseObj[k]=e.fusion.estado[k];});
    baseObj._stateSync=e._stateSync;
    new Function("prev","baseObj","cloudState","u","sameOwner","localNewer","goalState","mergeAccountBalanceHistory",lineaJunta)(prev,baseObj,cloudState,"u",true,localNewer,{_goalSync:{}},c.mergeAccountBalanceHistory);
    x.s=baseObj;x.rev=nube.rev;x.visto=cloudState;
  };
  const sube=x=>{
    const ref=current=>({current}),dep={cloudReadRef:ref({owner:"u",ready:true,baseData:x.visto}),sessionRef:ref({user:{id:"u"}}),cloudPullRef:ref(null),cloudUpdatedAtRef:ref(x.rev)};let envio=null;
    dep.cloud={pushState:(u,data)=>{envio=plano(data);return new Promise(()=>{});}};
    for(const k of ["mcSinBase","slimForCloud","mergeAccountBalanceHistory","obConfirmedMerge","obConfirmedJoin","obConfirmedPack","obStateCanonical","planSyncEditToken","goalNubeEscribe","goalFirmaClave"])dep[k]=c[k];
    new Function(...Object.keys(dep),app.slice(desde,hasta)+"\nreturn pushAppState;")(...Object.values(dep))("u",x.s);
    if(!envio)return false;
    if(nube.rev!==x.rev){baja(x);return true;}
    const r="r"+(++rev);subidas++;x.s=plano(c.estadoSyncAck(x.s,"u",envio,x.rev,r));nube={rev:r,data:envio};x.rev=r;x.visto=envio;return true;
  };
  const calla=()=>{ for(let i=0;i<20;i++){ let algo=false; for(const x of [m.A,m.B]){ t+=1000;apunta(x);if(sube(x))algo=true;else if(nube.rev!==x.rev){baja(x);apunta(x);algo=true;} } if(!algo)return; } assert.fail("los dos móviles se responden sin parar"); };
  calla();
  for(const [n,v] of pasos){ t+=2e4;m[n].s={...m[n].s,_savedAt:hora(m[n]),accounts:[{...m[n].s.accounts[0],value:v}]};calla(); }
  assert.ok(subidas<=2+2*pasos.length,"subidas: "+subidas);
  const dias=s=>{assert.deepEqual(plano(s.accountBalanceHistory["acc:x"]).map(x=>x.day),[antes,vispera,hoy]);return s.accountBalanceHistory["acc:x"].map(x=>x.value);};
  return [m.A.s,m.B.s,nube.data].map(dias);
};
for(const [corte] of CORTES) for(const [nombre,adelante,pasos,bien] of [
  ["B atrasado corrige el último","A",[["A",1234],["B",5678]],[900,5678,5678]],
  ["B atrasado corrige el primero","A",[["B",5678],["A",1234]],[900,5678,1234]],
  ["B atrasado corrige entre dos de A","A",[["A",1234],["B",5678],["A",777]],[900,5678,777]],
  ["B adelantado corrige el último","B",[["A",1234],["B",5678]],[900,1234,5678]],
  ["B adelantado corrige el primero","B",[["B",5678],["A",1234]],[900,1234,1234]],
]) test("dos móviles, cambio de "+corte+", "+nombre+": la víspera es de quien sigue en ella",()=>{
  assert.ok(iniJunta>0);
  assert.deepEqual(cuenta(corte,adelante,pasos),[bien,bien,bien]);
});
test("con lo local más nuevo, de la nube entran los días que aquí nadie ha tocado; lo corregido sin red se queda",()=>{
  const j=(mio,nube,base)=>plano(c.mergeAccountBalanceHistory({k:mio},{k:nube},{k:base}).k),d=["2026-12-20","2026-12-21","2026-12-22","2026-12-23"];
  assert.deepEqual(j([p(d[0],1),p(d[1],50)],[p(d[0],7),p(d[1],2)],[p(d[0],1),p(d[1],2)]),[p(d[0],7),p(d[1],50)]);
  assert.deepEqual(j([p(d[0],1),p(d[3],4)],[p(d[0],1),p(d[1],2)],[p(d[0],1)]),[p(d[0],1),p(d[1],2),p(d[3],4)],"y los que faltan");
  assert.deepEqual(plano(c.mergeAccountBalanceHistory({k:[p(d[0],1)]},{k:[p(d[0],7)]},{}).k),[p(d[0],1)],"sin haber visto la nube, lo de aquí");
  assert.deepEqual(j([p(d[1],2),p(d[2],3)],[p(d[1],2),p(d[2],3),p(d[1],3)],[p(d[1],2),p(d[2],3)]),[p(d[1],2),p(d[2],3)],"el eco de un móvil sin actualizar tampoco entra por aquí");
  const mio={k:[p(d[0],1)]};assert.equal(c.mergeAccountBalanceHistory(mio,{k:[p(d[0],1)]},mio),mio);
});
