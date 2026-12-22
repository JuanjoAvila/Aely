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
