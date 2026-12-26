// LA NÓMINA QUE LLEGA MÁS DE 7 DÍAS ANTES (orden 325, 26/12/2026): prevista el 31 y cobrada el 22, el saldo
// ya la traía y el 31 la sumaba otra vez hasta leer el banco. Los relojes son los de fin de año y las cifras,
// inventadas. Tan importante como eso: lo que NO se puede dar por cobrado (paga extra, quincenas, duda).
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json")), shell=source("src/shell.html");
const reloj={ms:0};
const cargar=(cambiar)=>{
  const c=loadPureLogic(shell.replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>{
    const s=source("src/modules/"+f); return f==="08-motor-bank.js"&&cambiar?cambiar(s):s; }).join("\n")));
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[reloj.ms])); } static now(){ return reloj.ms; } };
  return c;
};
const copia=x=>JSON.parse(JSON.stringify(x));
const ACME="NOMINA ACME SL", NOM={id:"nom",kind:"income",name:"Nómina",amount:1400,to:"sabadell",day:31};
const fila=(date,eur,merchant,extra)=>Object.assign({id:date+eur,ent:"sabadell",date:date+"T12:00:00.000Z",amount:-eur,merchant:merchant||ACME,source:"ob",status:"BOOK",category:"ingreso"},extra||{});
const tx=(date,eur,merchant,extra)=>Object.assign({id:"t"+date+eur,ent:"sabadell",date,amount:-eur,merchant:merchant||ACME,status:"BOOK"},extra||{});
const OCT=fila("2026-10-30",1400), NOV=fila("2026-11-30",1400);

function suite(c){
  const fallos=[];
  const caso=(nombre,fn)=>{ try{ fn(); }catch(e){ fallos.push(nombre+": "+e.message); } };
  const visto=s=>c.saldoCuentaMostrada(s.accounts[0],c.insumosSaldoGasto(s));
  // Se lee el banco el 23 (1.500 €) y después solo se abre la app: así se ve qué hace el calendario solo.
  const recorre=(o)=>{
    let s=copia(Object.assign({accounts:[{id:"sab",ent:"sabadell",name:"Nómina",role:"fijos",value:1500}],flows:[NOM],expenses:[OCT,NOV],bankTx:[tx("2026-12-22",1400)],
      fixed:[],debts:[],oneoffs:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],settings:{},_netoUnaCuenta:true,trAnchor:"2026-12",cierreSinDiaria:"2026-12",trasAbonoDesde:20261101},o));
    const out=[];
    ["2026-12-23","2026-12-30","2026-12-31","2027-01-01"].forEach(d=>{
      reloj.ms=Date.parse(d+"T12:00:00Z");
      const [y,m,dia]=d.split("-").map(Number);
      s=copia(c.reconcileEarlyIncomeAnchors(c.reconcileTR(copia(s)),y,m,dia));
      out.push(visto(s));
    });
    return out;
  };
  const UNA=[1500,1500,1500,1500], OTRA=[1500,1500,2900,2900];
  caso("cobrada el 22: ni el 31 ni el 1 de enero la suma otra vez",()=>assert.deepEqual(recorre(),UNA));
  caso("con el nombre de la empresa, códigos y el mes en el texto",()=>{
    assert.deepEqual(recorre({expenses:[fila("2026-11-30",1395,"NOMINA ACME SL NOV 2026 REF 88123")],bankTx:[tx("2026-12-22",1400,"NOMINA ACME SL DIC 2026 REF 90417")]}),UNA);
    // Sin decir «nómina» solo vale si la previsión se llama como el pagador.
    const sin={expenses:[fila("2026-11-30",1395,"TRANSF ACME SL NOV 2026 REF 88123")],bankTx:[tx("2026-12-22",1400,"TRANSF ACME SL DIC 2026 REF 90417")]};
    assert.deepEqual(recorre(Object.assign({flows:[Object.assign({},NOM,{name:"Acme"})]},sin)),UNA);
    assert.deepEqual(recorre(sin),OTRA);
  });
  caso("la fila renombrada en Gastos sigue siendo del mismo pagador",()=>assert.deepEqual(recorre({expenses:[fila("2026-11-30",1400,"Mi sueldo",{obName:ACME})]}),UNA));
  caso("la misma entrada en el extracto y en Gastos cuenta una vez",()=>assert.deepEqual(
    recorre({expenses:[NOV,fila("2026-12-22",1400)],bankTx:[tx("2026-11-30",1400),tx("2026-12-22",1400)]}),UNA));
  // Lo que no es la nómina de este mes: el 31 se sigue esperando, como hasta ahora.
  caso("una paga extra que lo dice no es la nómina",()=>assert.deepEqual(recorre({bankTx:[tx("2026-12-22",1400,"PAGA EXTRA ACME SL")]}),OTRA));
  caso("una paga extra de otro importe tampoco",()=>assert.deepEqual(recorre({bankTx:[tx("2026-12-22",1510)]}),OTRA));
  caso("quien paga cada quincena sigue teniendo la segunda por llegar",()=>assert.deepEqual(
    recorre({expenses:[fila("2026-11-16",1400),NOV],bankTx:[tx("2026-12-18",1400)]}),OTRA));
  caso("aunque las dos quincenas no sean iguales",()=>assert.deepEqual(
    recorre({expenses:[fila("2026-11-16",1330),NOV],bankTx:[tx("2026-12-18",1400)]}),OTRA));
  caso("si el mes pasado ingresó otra cosa, no se adivina",()=>assert.deepEqual(recorre({expenses:[fila("2026-11-30",1300)]}),OTRA));
  caso("quien ya pagó dos veces un mes (junio, con su extra) deja la duda",()=>assert.deepEqual(
    recorre({expenses:[fila("2026-06-18",1400),fila("2026-06-30",1400),OCT,NOV]}),OTRA));
  caso("dos abonos iguales este mes son una duda",()=>assert.deepEqual(recorre({bankTx:[tx("2026-12-18",1400),tx("2026-12-22",1400)]}),OTRA));
  caso("la de noviembre que llegó el 1 no es la de diciembre",()=>assert.deepEqual(
    recorre({expenses:[OCT],bankTx:[tx("2026-12-01",1400)]}),OTRA));
  caso("ni aunque noviembre trajera la suya: a 30 días no se adelanta",()=>assert.deepEqual(recorre({bankTx:[tx("2026-12-01",1400)]}),OTRA));
  caso("sin historia, o de otro pagador, no se adivina",()=>{
    assert.deepEqual(recorre({expenses:[]}),OTRA);
    assert.deepEqual(recorre({bankTx:[tx("2026-12-22",1400,"SEGUROS NORTE")]}),OTRA);
  });
  caso("un texto que no dice quién paga no prueba nada, ni con la previsión llamada igual",()=>assert.deepEqual(
    recorre({flows:[Object.assign({},NOM,{name:"Transferencia"})],expenses:[fila("2026-11-30",1400,"TRANSFERENCIA RECIBIDA")],bankTx:[tx("2026-12-22",1400,"TRANSFERENCIA RECIBIDA")]}),OTRA));
  caso("ni un traspaso tuyo ni lo pendiente del banco",()=>{
    assert.deepEqual(recorre({expenses:[fila("2026-11-30",1400,ACME,{category:"traspaso"})]}),OTRA);
    assert.deepEqual(recorre({expenses:[fila("2026-11-30",1400,ACME,{category:"traspaso"})],bankTx:[tx("2026-11-30",1400),tx("2026-12-22",1400)]}),OTRA);
    assert.deepEqual(recorre({bankTx:[tx("2026-12-22",1400,ACME,{status:"PDNG"})]}),OTRA);
  });
  // Verificador, 26/12/2026: otro ingreso fijo, sin previsión propia y de importe parecido, se tomaba por la nómina.
  caso("un alquiler de cada día 18 no es la nómina del 31",()=>{
    for(const eur of [1400,1380]) assert.deepEqual(
      recorre({expenses:[OCT,NOV,fila("2026-11-18",eur,"ALQUILER PISO NORTE")],bankTx:[tx("2026-12-18",eur,"ALQUILER PISO NORTE")]}),OTRA);
    // En noviembre la suya es el 30: a 3 días aún vale y a 4 ya no.
    assert.deepEqual(recorre({expenses:[fila("2026-11-27",1400)]}),UNA);
    assert.deepEqual(recorre({expenses:[fila("2026-11-26",1400)],bankTx:[tx("2026-12-18",1400)]}),OTRA);
    // Febrero prevé el 28 y marzo el 31: un alquiler del 25 que en marzo cae en el 23 está cerca de los dos.
    reloj.ms=Date.parse("2027-03-25T12:00:00Z");
    const s={accounts:[{id:"sab",ent:"sabadell",role:"fijos",value:100}],flows:[NOM],expenses:[fila("2027-02-25",1400)],bankTx:[tx("2027-03-23",1400)],fixed:[],debts:[],oneoffs:[],settings:{}};
    assert.equal(c.flowEarlyBankTx(s,NOM,2027,3,25),false);
    s.expenses=[fila("2027-02-26",1400)]; s.bankTx=[tx("2027-03-19",1400)];
    assert.equal(c.flowEarlyBankTx(s,NOM,2027,3,25).date,"2027-03-19");
  });
  // Tercera vuelta del verificador: un ingreso sin día fijo cae un mes cerca del 31 y el siguiente el 18.
  caso("ni un Bizum, ni un alquiler, ni la nómina de la pareja sin prevista son la suya",()=>{
    for(const [antes,dia,quien] of [["2026-11-30","2026-12-18","BIZUM MARTA LOPEZ"],["2026-11-28","2026-12-16","ALQUILER PISO LUIS GIL"],["2026-11-30","2026-12-22","NOMINA GLOBEX SA"]])
      for(const eur of [1400,1380]) assert.deepEqual(recorre({expenses:[OCT,NOV,fila(antes,eur,quien)],bankTx:[tx(dia,eur,quien)]}),OTRA,quien+" "+eur);
    // Sin la suya a la vista tampoco vale un Bizum; y si la otra solo está en el extracto, también es una duda.
    assert.deepEqual(recorre({expenses:[fila("2026-11-30",1400,"BIZUM MARTA LOPEZ")],bankTx:[tx("2026-12-18",1400,"BIZUM MARTA LOPEZ")]}),OTRA);
    assert.deepEqual(recorre({bankTx:[tx("2026-11-29",1300,"NOMINA GLOBEX SA"),tx("2026-12-22",1400)]}),OTRA);
    // Lo pequeño, un traspaso tuyo o lo de otro banco no quitan el arreglo.
    assert.deepEqual(recorre({expenses:[OCT,NOV,fila("2026-11-10",90,"BIZUM MARTA LOPEZ"),fila("2026-11-12",1400,"PEDRO SOTO",{category:"traspaso"}),fila("2026-11-14",1400,"NOMINA GLOBEX SA",{ent:"revolut"})]}),UNA);
  });
  caso("un posible repetido, este mes o el pasado, no prueba nada",()=>{
    assert.deepEqual(recorre({bankTx:[tx("2026-12-22",1400,ACME,{possibleDup:true})]}),OTRA);
    assert.deepEqual(recorre({expenses:[fila("2026-11-30",1400,ACME,{possibleDup:true})]}),OTRA);
    // Y al lado de la buena no la vuelve una duda.
    assert.deepEqual(recorre({bankTx:[tx("2026-12-22",1400),tx("2026-12-22",1400,ACME,{id:"rep",possibleDup:true})]}),UNA);
  });
  caso("dos entradas previstas del mismo importe siguen siendo ambiguas",()=>assert.deepEqual(
    recorre({flows:[NOM,{id:"n2",kind:"income",name:"Otra",amount:1400,to:"sabadell",day:31}]}),[1500,1500,4300,4300]));
  caso("ni con otra nómina prevista cuyo importe apuntado no es el que paga",()=>assert.deepEqual(
    recorre({flows:[NOM,{id:"n2",kind:"income",name:"Otra",amount:1100,to:"sabadell",day:31}]}),[1500,1500,4000,4000]));
  caso("si la de verdad llega el 28, manda la de su semana y no se deshace nada",()=>{
    reloj.ms=Date.parse("2026-12-29T12:00:00Z");
    const s={accounts:[{id:"sab",ent:"sabadell",role:"fijos",value:100}],flows:[NOM],expenses:[NOV],bankTx:[tx("2026-12-18",1400),tx("2026-12-28",1400)],fixed:[],debts:[],oneoffs:[],settings:{}};
    assert.equal(c.flowEarlyBankTx(s,NOM,2026,12,29).date,"2026-12-28");
  });
  return fallos;
}

const reales=suite(cargar());
assert.deepEqual(reales,[],"el motor de verdad pasa todos los casos");
console.log("ingreso-adelantado-325: casos OK");
// Cada valla, rota a propósito, tiene que tumbar algún caso.
const mutantes=[
  ["sin mirar el mes pasado","||pasado.length!==1||!recAmtClose(eur,-Number(pasado[0].amount))) return false;",") return false;"],
  ["mes pasado de otro importe","||!recAmtClose(eur,-Number(pasado[0].amount))",""],
  ["mes pasado lejos de su día","Math.abs(antes-dia)>3","false"],
  ["con otra entrada prevista",'o&&o!==f&&Number(o.amount)>0&&o.kind==="income"',"false"],
  ["casi el mismo día que el mes pasado","||antes-recDay(tx.date)<5",""],
  ["quincenas solo si son iguales","Math.abs(v-eur)<=eur*0.1","recAmtClose(eur,v)"],
  ["sin mirar los demás meses","if(suyos(v[0],v[1]).length>1) return false;",""],
  ["sin tope de días","planned-day>FLOW_ADELANTO_PAGADOR","false"],
  ["cualquier pagador","&&flowPagador(texto)===quien",""],
  ["sin límite de una lejana","lejos.length!==1||flowMismo","flowMismo"],
  ["texto genérico","||(/\\bnomina\\b/.test(n)?\"nomina\":\"\")","||\"x\""],
  ["cualquier texto","||!esNomina(Object.assign({},tx,{category:\"ingreso\"}),[f])",""],
  ["otro pagador en Gastos","||meses.some(","||[].some("],
  ["otro pagador en el extracto","if((s.bankTx||[]).some(function(x){ return x&&x.ent===bank&&meses","if([].some(function(x){ return x&&x.ent===bank&&meses"],
  ["cualquier importe es otro pagador","-Number(x.amount)>=eur*0.5","-Number(x.amount)>0"],
  ["un traspaso es otro pagador","!CAT_NEUTRAS[x.category]&&otro","otro"],
  ["otro pagador en otro banco","return expenseBankOf(x)===bank&&!CAT","return !CAT"],
  ["un repetido de este mes","f.kind===\"income\"&&!tx.possibleDup&&","f.kind===\"income\"&&"],
  ["un repetido del mes pasado","return v>0&&!x.possibleDup&&","return v>0&&"],
  ["traspasos incluidos","if(filas.some(function(x){ return CAT_NEUTRAS[x.category]; })) return [];",""],
];
mutantes.forEach(([nombre,a,b])=>{
  const f=suite(cargar(s=>{ assert.equal(s.split(a).length,2,"mutante no aplicable: "+nombre); return s.replace(a,()=>b); }));
  assert.ok(f.length,"mutante vivo: "+nombre);
});
console.log("ingreso-adelantado-325: "+mutantes.length+" mutantes detectados");
