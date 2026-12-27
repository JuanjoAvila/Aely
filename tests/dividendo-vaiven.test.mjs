// EL VAIVÉN DEL DIVIDENDO ENTRE DOS VERSIONES (24/12/2026). La versión publicada pasa sola a Inversión la salida de un dividendo
// reinvertido en cada bajada, y la de prueba la devolvía a contar: con un móvil de cada, cada vuelta a primer plano escribía en
// la nube, sin fin. Aquí corre el updater de verdad de `syncCloudExpenses` contra una nube y un móvil sin actualizar de mentira.
// Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json"));
const AHORA=Date.parse("2026-12-22T18:00:00Z"), copia=x=>JSON.parse(JSON.stringify(x));
const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");

function cargar(cambia){
  const mod=Object.fromEntries(order.map(f=>[f,source("src/modules/"+f)]));
  if(cambia){ const [f,de,a]=cambia; assert.equal(mod[f].split(de).length,2,"sin ancla: "+de); mod[f]=mod[f].replace(de,()=>a); }
  const c=loadPureLogic(source("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>mod[f]).join("\n")));
  c.__ahora=AHORA;
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[c.__ahora])); } static now(){ return c.__ahora; } };
  // Desde que casa las filas hasta que decide si hay algo que guardar: lo que corre la app, no una copia.
  const A=mod["11-app-main.js"], i=A.indexOf("        const kept=hecha?"), fin="        return rec.state;\n", j=A.indexOf(fin,i);
  assert.ok(i>0&&j>i,"sin ancla en syncCloudExpenses");
  c.baja=vm.runInContext("(function(prev,incoming,readStartedAt,trasLeer){var hecha=null,lista=null,leidas=incoming,cloudGemelos=[],identityScope=expenseIdentityScopes(prev.expenses||[],incoming);\n"+A.slice(i,j+fin.length)+"})",c);
  // Y el `setCat` de la ficha, tal cual: es quien escribe la marca de lo elegido.
  const G=mod["04-tab-gastos.js"], g=G.indexOf("  const subeCat=function("), h=G.indexOf("  // Las órdenes de «Pregúntame»",g);
  assert.ok(g>0&&h>g,"sin ancla en la ficha");
  vm.runInContext("cloud.enabled=function(){return true;};cloud.setExpenseCat=function(){return Promise.resolve(0);};",c);
  c.ficha=vm.runInContext("(function(set){const showToast=function(){},withdrawalPending={current:{}},sourceActionBusy=function(){return false;};\n"+G.slice(g,h)+"return setCat;})",c);
  return c;
}

const fila=(n,dia,amount,category,mas)=>Object.assign({id:uuid(n),ent:"trade_republic",obAcc:"TR1",date:dia+"T12:00:00.000Z",amount,merchant:"Movimiento",obName:"Movimiento",category,source:"ob",status:"BOOK"},mas);
const HOY="2026-12-22";
const estado=(filas,mas)=>copia(Object.assign({
  accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900,rewardInv:"f1"}],
  investments:[{id:"f1",ent:"trade_republic",name:"Fondo ficticio",cur:"EUR",shares:10,value:1000,cost:800}],
  fixed:[],debts:[],goals:[],oneoffs:[],flows:[],expenses:filas,bankTx:[],deleted:[],assets:[],aportaciones:[],obAccounts:[],gemelos:[],budget:500,lastSync:1,_fixMovInvasion2:true,
  settings:{expenseBanks:["trade_republic"],gTotalMode:"split"}},mas));
const cat=(l,n)=>l.find(e=>e.id===uuid(n)).category;

/* Una nube, un móvil sin actualizar y los que hagan falta con esta versión. */
function mundo(c,filas){
  const w={nube:filas.map(copia),marcas:{reciboNo:[],reciboNoAt:{}},escrituras:0};
  const pon=(id,k)=>{ w.nube.find(e=>e.id===id).category=k; w.escrituras++; };
  // Lo que hace la 4.26.330 en cada bajada con estas dos filas: la salida, a Inversión; con un aviso de Saveback, las dos.
  w.vieja=()=>{ const [a,b]=[1,2].map(n=>w.nube.find(e=>e.id===uuid(n))), sb=w.nube.some(e=>e.obName==="Saveback");
    if(sb&&a.category!=="inversion") pon(a.id,"inversion");
    if((sb||a&&a.category!=="inversion")&&b.category!=="inversion") pon(b.id,"inversion"); };
  // Lo que hace la 4.26.353: lo devuelve a contar, a «Otros», aunque él hubiera elegido otra cosa que no sea Inversión.
  w.beta=()=>[[1,"ingreso"],[2,"otros"]].forEach(([n,k])=>{ const e=w.nube.find(x=>x.id===uuid(n)); if(e&&e.category==="inversion"&&!c.dividendoRegistro(estado(w.nube,w.marcas)).mano.has(e.id)) pon(e.id,k); });
  w.movil=state=>{ const m={state,cambios:0}; m.baja=()=>{
    c.__ahora+=60000;
    const suya=w.nube.map(e=>c.expenseFromRow({id:e.id,fecha:e.date,comercio:e.merchant,importe:e.amount,cat:e.category,source:c.expenseSourceForCloud(e),ob_name:e.obName,nota:e.note}));
    const antes=m.state; let sube=null; m.state=c.baja(antes,copia(suya),c.__ahora,x=>{ sube=x; });
    sube.recat.forEach(r=>pon(r.expense.id,r.cat));
    sube.elegidas.forEach(r=>{ pon(r.expense.id,r.cat); m.state=Object.assign({},m.state,{expenses:c.ackCategoryWrite(m.state.expenses,r.expense,r.cat,c.__ahora)}); });
    if(m.state!==antes) m.cambios++;
  };
    // Las marcas viajan en el estado y las filas en su tabla: cada una puede llegar antes que la otra.
    m.marca=()=>{ m.state=Object.assign({},m.state,c.reciboNoUnion(m.state,w.marcas)); w.marcas=copia(c.reciboNoUnion(w.marcas,m.state)); };
    m.sinc=()=>{ m.marca(); m.baja(); };
    m.elige=(n,k)=>{ c.__ahora+=60000; c.ficha(u=>{ m.state=u(m.state); })(m.state.expenses.find(e=>e.id===uuid(n)),k); return ()=>pon(uuid(n),k); };
    return m; };
  w.rondas=(n,ms)=>{ const r=[]; for(let i=0;i<n;i++){ w.escrituras=0; ms.forEach(m=>m.cambios=0); w.vieja(); ms.forEach(m=>m.baja()); r.push([w.escrituras,ms.reduce((t,m)=>t+m.cambios,0)]); } return r; };
  return w;
}

function suite(c,corta){   // a un mutante le basta con un fallo
  const fallos=[], caso=(nombre,fn)=>{ if(corta&&fallos.length) return; c.__ahora=AHORA; try{ fn(); }catch(e){ fallos.push(nombre+": "+e.message); } };
  const mes=s=>{ const b=c.monthBudgetStats(s,AHORA,null,"split"); return [Math.round(b.spent*100),Math.round(b.income*100)]; };
  const par=(x,mas)=>[fila(1,HOY,-x,"ingreso"),fila(2,HOY,x,"otros",mas)];
  const callada=r=>assert.deepEqual(r.slice(2),r.slice(2).map(()=>[0,0]),"desde la tercera ronda ni se escribe ni se repinta: "+JSON.stringify(r));

  caso("si aquí ya contaba, no se escribe nunca y la cifra no se mueve",()=>{
    for(const x of [0.01,0.47,25,199.99]) for(const k of ["otros","ocio"]){
      const w=mundo(c,par(x,{category:k})), m=w.movil(estado(par(x,{category:k}))), antes=mes(m.state), r=w.rondas(5,[m]);
      callada(r); assert.ok(r[0][0]===1&&r[1][0]===0,"solo escribe la otra, y una vez: "+JSON.stringify(r));
      assert.equal(cat(m.state.expenses,2),k,"y conserva la que él puso"); assert.deepEqual(mes(m.state),antes); assert.equal(cat(w.nube,2),"inversion");
    }
  });
  caso("dijo que no: igual, con el «no» puesto",()=>{
    for(const saveback of [false,true]){
      const f=par(25), no=c.dividendoDice(estado(f),f,"no"), sb=saveback?[fila(3,HOY,25,"inversion",{source:"macrodroid",merchant:"Saveback",obName:"Saveback",obAcc:undefined})]:[];
      const w=mundo(c,f.concat(sb)), m=w.movil(estado(f.concat(sb),no)), antes=mes(m.state);
      const r=w.rondas(5,[m]); callada(r); assert.equal(r[1][0],0);
      assert.deepEqual([cat(m.state.expenses,1),cat(m.state.expenses,2)],["ingreso","otros"]); assert.deepEqual(mes(m.state),antes);
    }
  });
  caso("un mes ya cerrado se queda como estaba en este móvil",()=>{
    c.__ahora=Date.parse("2027-01-05T18:00:00Z");
    const w=mundo(c,par(25)), m=w.movil(estado(par(25))); callada(w.rondas(5,[m])); assert.equal(cat(m.state.expenses,2),"otros");
  });
  caso("recién actualizado se corrige una vez, y si ya no queda ninguno viejo la nube se queda bien",()=>{
    const f=par(25,{category:"inversion"}), w=mundo(c,f), m=w.movil(estado(f)); m.baja();
    assert.equal(w.escrituras,1); assert.equal(cat(w.nube,2),"otros"); assert.deepEqual(mes(m.state),[2500,2500]);
    m.baja(); assert.equal(w.escrituras,1,"y no insiste");
    callada(w.rondas(5,[m,w.movil(estado(w.nube))])); assert.equal(cat(m.state.expenses,2),"otros");
  });
  caso("sin la entrada, la otra versión ya no la mueve: se corrige en la nube aunque aquí contara",()=>{
    const f=par(25), w=mundo(c,[Object.assign({},f[1],{category:"inversion"})]), m=w.movil(estado([f[1]],{deleted:[c.expenseDeletionKey(f[0])]}));
    m.baja(); assert.equal(cat(w.nube,2),"otros"); assert.equal(w.escrituras,1);
  });
  caso("lo que él decide sigue llegando del otro móvil: el «sí» y la Inversión puesta a mano",()=>{
    const f=par(25), si=f.map(e=>Object.assign({},e,{category:"inversion"})), s=estado(f), w=mundo(c,si), m=w.movil(estado(f,c.dividendoDice(s,f,"si")));
    m.baja(); m.baja(); assert.equal(w.escrituras,0); assert.deepEqual(mes(m.state),[0,0]);
    const w2=mundo(c,[f[0],si[1]]), m2=w2.movil(estado(f,c.dividendoDice(s,[f[1]],"mano")));
    m2.baja(); m2.baja(); assert.equal(w2.escrituras,0); assert.deepEqual(mes(m2.state),[0,2500]);
  });
  /* LO ELEGIDO A MANO VIAJA (24/12/2026): los dos ya tenían la fila, uno elige y el viejo la pasa a Inversión antes de que el otro
     la vea. Se quedaba «Otros» en uno y «Ocio» en el otro, según quién leyera primero. */
  const dos=(filas,previo)=>{
    const w=mundo(c,filas), nace=()=>w.movil(estado(filas,previo&&previo(filas))), A=nace(), B=nace(); A.sinc(); B.sinc(); return [w,A,B]; };
  const PREVIOS=[null,f=>c.dividendoDice(estado(f),f,"no"),f=>{ const s=estado(f); return c.dividendoDice(Object.assign({},s,c.dividendoDice(s,f,"si")),f,"no"); }];
  const ORDENES={
    "el viejo lee antes que A":(w,A,B,sube)=>{ sube(); B.marca(); w.vieja(); A.sinc(); B.sinc(); },
    "A lee antes que el viejo":(w,A,B,sube)=>{ sube(); B.marca(); A.sinc(); w.vieja(); B.sinc(); },
    "la fila llega antes que la marca":(w,A,B,sube)=>{ sube(); w.vieja(); A.baja(); A.baja(); B.sinc(); },
    "la marca llega antes que la fila, y el acuse tarde":(w,A,B,sube)=>{ B.marca(); A.sinc(); w.vieja(); A.sinc(); sube(); B.baja(); },
    "sin ninguno viejo":(w,A,B,sube)=>{ sube(); B.sinc(); A.sinc(); },
  };
  for(const o in ORDENES) for(const saveback of [false,true]) caso("lo elegido en B llega a A ("+o+(saveback?", con Saveback":"")+")",()=>{
    PREVIOS.forEach((previo,i)=>{ for(const [n,ks] of [[2,["ocio"]],[2,["ocio","super"]],[2,["ocio","otros"]],[2,["ocio","inversion","otros"]]].concat(saveback?[[1,["super"]]]:[])){
      const f=par(25).concat(saveback?[fila(3,HOY,25,"inversion",{source:"macrodroid",merchant:"Saveback",obName:"Saveback",obAcc:undefined})]:[]), [w,A,B]=dos(f,previo);
      ks.forEach(k=>ORDENES[o](w,A,B,B.elige(n,k)));
      const k=ks[ks.length-1], sin=o==="sin ninguno viejo", r=sin?[1,2,3,4,5].map(()=>{ w.escrituras=A.cambios=B.cambios=0; A.sinc(); B.sinc(); return [w.escrituras,A.cambios+B.cambios]; }):w.rondas(5,[A,B].map(m=>({baja:m.sinc,set cambios(x){ m.cambios=x; },get cambios(){ return m.cambios; }})));
      const dice="previo "+i+", "+ks.join(">")+": ";
      assert.deepEqual([cat(A.state.expenses,n),cat(B.state.expenses,n)],[k,k],dice+"los dos con lo elegido"); assert.deepEqual(r.slice(3).map(x=>x[0]),[0,0],dice+"sin escribir más");
      const otra=3-n; assert.equal(cat(A.state.expenses,otra),cat(B.state.expenses,otra),dice+"y la otra fila, igual en los dos"); assert.ok(["ingreso","otros","inversion"].includes(cat(A.state.expenses,otra)),dice+"sin heredarlo");
      assert.deepEqual(mes(A.state),mes(B.state));
    } });
  });
  caso("lo elegido manda aunque aquí la fila entre por primera vez, y en un mes ya cerrado",()=>{
    c.__ahora=Date.parse("2027-01-05T18:00:00Z");
    const f=par(25), [w,A,B]=dos(f); ORDENES["el viejo lee antes que A"](w,A,B,B.elige(2,"ocio")); assert.equal(cat(A.state.expenses,2),"ocio");
    const C=w.movil(estado([])); w.vieja(); C.sinc(); C.sinc(); assert.equal(cat(C.state.expenses,2),"ocio");
  });
  caso("otro cargo igual con otra referencia no hereda lo elegido",()=>{
    const f=[fila(1,HOY,-25,"ingreso",{extId:"e1"}),fila(2,HOY,25,"otros",{extId:"s1"}),fila(5,HOY,25,"otros",{extId:"s2",obOrdinal:2})], [w,A,B]=dos(f);
    const sube=B.elige(2,"ocio"); sube(); B.marca(); w.nube.forEach(e=>{ if(e.amount>0) e.category="inversion"; }); A.sinc(); A.sinc();
    assert.deepEqual([cat(A.state.expenses,2),cat(A.state.expenses,5)],["ocio","otros"]);
  });
  caso("tocar luego la otra fila no borra lo elegido en esta",()=>{
    const [w,A,B]=dos(par(25),PREVIOS[1]); B.elige(2,"ocio")(); B.sinc(); A.sinc(); B.elige(1,"super")(); B.marca(); w.vieja();
    const C=w.movil(estado(par(25))); C.sinc(); C.sinc(); assert.deepEqual([cat(C.state.expenses,1),cat(C.state.expenses,2)],["super","ocio"]);
  });
  // Con el eco de la vieja encima entra lo mismo que si la nube trajera la categoría buena: no se repone la fila de antes.
  caso("si la nube trae otro dato cambiado, entra con lo elegido",()=>{
    for(const [k,v] of [["note","apunte ficticio"],["amount",26],["merchant","Tienda ficticia"],["date","2026-12-21T12:00:00.000Z"]]){
      const lee=eco=>{ const [w,A,B]=dos(par(25).map((e,i)=>Object.assign(e,{extId:"ref-ficticia-"+i}))); B.elige(2,"ocio")(); B.marca(); w.vieja(); A.sinc();
        Object.assign(w.nube.find(e=>e.id===uuid(2)),{[k]:v},eco?null:{category:"ocio"}); return [A,B].map(m=>{ m.baja(); const e=m.state.expenses.find(x=>x.id===uuid(2)); assert.equal(e.category,"ocio",k); return e[k]; }); };
      const con=lee(true); assert.deepEqual(con,lee(false),k); if(k!=="date") assert.deepEqual(con,[v,v],k+": llega a los dos");
    }
  });
  /* LO ELEGIDO GANA TAMBIÉN AL ECO DE «OTROS» (24/12/2026): A en la 4.26.353 lo deja en «Otros»; al retirar el viejo y actualizar A
     ya no volvía a pasar por Inversión, y se quedaba así en los dos y en uno nuevo, con lo elegido guardado en la marca. */
  const vieja353=(w,filas)=>({state:estado(filas),sinc(){ w.beta(); this.state=estado(w.nube); }}), sinc=ms=>ms.forEach(m=>m.sinc());
  const callan=(w,ms,dice)=>{ sinc(ms); const n=w.escrituras, l=ms.map(m=>m.state.expenses); sinc(ms); sinc(ms); assert.equal(w.escrituras,n,dice+"ni una escritura más"); ms.forEach((m,i)=>assert.equal(m.state.expenses,l[i],dice+"ni un repintado")); };
  const ORDEN=["PAB","PBA","APB","ABP","BPA","BAP"];
  caso("al retirar el viejo y actualizar el otro, lo elegido vuelve en los dos y en uno nuevo",()=>{
    for(const k of ["ocio","hogar","inversion"]) for(const o of ORDEN) for(const retira of [["U","B"],["B","U"],["P","U","B"],["B","U","P"]]) for(const cerrado of k==="ocio"&&o==="PAB"?[false,true]:[false]){
      c.__ahora=cerrado?Date.parse("2027-01-05T18:00:00Z"):AHORA;
      const f=par(25), w=mundo(c,f), B=w.movil(estado(f)), A=vieja353(w,f), P={sinc:w.vieja}, dice=[k,o,retira.join(""),cerrado].join(" ")+": ";
      B.sinc(); B.elige(2,k)(); B.marca();
      for(let i=0;i<3;i++) sinc([...o].map(x=>({A,B,P})[x]));
      assert.equal(cat(B.state.expenses,2),k,dice+"B no pierde lo suyo ni con los viejos vivos");
      const U=w.movil(estado(A.state.expenses)); for(let i=0;i<3;i++) sinc(retira.map(x=>({U,B,P})[x]));
      assert.deepEqual([cat(U.state.expenses,2),cat(B.state.expenses,2)],[k,k],dice+"A y B"); assert.notEqual(cat(w.nube,2),"otros",dice+"la nube no se queda en el eco");
      const C=w.movil(estado([])); sinc([C,U,B,C]); assert.deepEqual([C,U,B].map(m=>cat(m.state.expenses,2)).concat(cat(w.nube,2)),[k,k,k,k],dice+"C y la nube");
      callan(w,[C,U,B],dice); assert.equal(cat(C.state.expenses,1),"ingreso"); assert.deepEqual(mes(C.state),mes(B.state));
    }
  });
  caso("con los dos viejos vivos no se añade ninguna escritura a las suyas",()=>{
    for(const o of ORDEN){ const f=par(25), w=mundo(c,f), B=w.movil(estado(f)), A=vieja353(w,f), P={sinc:w.vieja}; B.sinc(); B.elige(2,"ocio")(); B.marca();
      const r=[]; for(let i=0;i<6;i++){ w.escrituras=0; sinc([...o].map(x=>({A,B,P})[x])); r.push(w.escrituras); } assert.deepEqual(r.slice(2),[2,2,2,2],o); }
  });
  caso("lo que él corrige después en cualquiera gana a la marca vieja, «Otros» incluido",()=>{
    for(const de of ["ocio","hogar"]) for(const a of ["otros","super","inversion"]) for(const eco of [()=>{},w=>w.vieja(),w=>w.beta(),w=>{ w.vieja(); w.beta(); }]){
      const [w,A,B]=dos(par(25)); B.elige(2,de)(); B.marca(); sinc([A,B]);
      const sube=A.elige(2,a); sube(); A.marca(); eco(w); sinc([B,A,B,A]); const C=w.movil(estado([])); sinc([C,A,B]);
      assert.deepEqual([A,B,C].map(m=>cat(m.state.expenses,2)),[a,a,a],de+">"+a); callan(w,[A,B,C],de+">"+a+": ");
    }
    // El «no» a secas es de la 4.26.353: lo dijo después, y ahí «Otros» es lo suyo.
    const [w,A,B]=dos(par(25)); B.elige(2,"ocio")(); sinc([B,A]); c.__ahora+=60000;
    A.state=Object.assign({},A.state,c.dividendoDice(A.state,[A.state.expenses.find(e=>e.id===uuid(2))],"no")); w.nube.find(e=>e.id===uuid(2)).category="otros"; sinc([A,B,A,B]);
    assert.deepEqual([A,B].map(m=>cat(m.state.expenses,2)),["otros","otros"]);
  });
  caso("dos móviles nuevos sin red: queda lo último elegido, suba quien suba antes",()=>{
    for(const primero of ["A","B"]) for(const [a,b] of [["ocio","hogar"],["ocio","otros"],["otros","ocio"]]){
      const [w,A,B]=dos(par(25)), subeB=B.elige(2,b), subeA=A.elige(2,a);
      if(primero==="A"){ subeA(); A.marca(); subeB(); B.marca(); } else { subeB(); B.marca(); subeA(); A.marca(); }
      sinc([A,A]); assert.equal(cat(w.nube,2),a,"la nube, sin esperar a otro"); sinc([B,A,B]); const C=w.movil(estado([])); sinc([C,A,B]);
      assert.deepEqual([A,B,C].map(m=>cat(m.state.expenses,2)).concat(cat(w.nube,2)),[a,a,a,a],primero+" "+a+"/"+b); callan(w,[A,B,C],primero+" "+a+"/"+b+": ");
    }
  });
  caso("una marca ya guardada por la versión de antes vale igual, y solo para su fila y su signo",()=>{
    const f=[fila(1,HOY,-25,"ingreso",{extId:"e1"}),fila(2,HOY,25,"otros",{extId:"s1"}),fila(5,HOY,25,"otros",{extId:"s2",obOrdinal:2})];
    const w=mundo(c,f), k=c.dividendoClave([f[1]],"+ocio"); w.marcas={reciboNo:[k],reciboNoAt:{[k]:AHORA-36e5}};
    const A=w.movil(estado(f)); sinc([A,A]); assert.deepEqual([1,2,5].map(n=>cat(A.state.expenses,n)),["ingreso","ocio","otros"]); assert.equal(w.escrituras,1); callan(w,[A],"");
  });
  caso("otra categoría que nadie dijo en una marca se respeta",()=>{
    const [w,A,B]=dos(par(25)); B.elige(2,"ocio")(); sinc([B,A]); w.nube.find(e=>e.id===uuid(2)).category="super"; sinc([A,B,A,B]);
    assert.deepEqual([A,B].map(m=>cat(m.state.expenses,2)).concat(cat(w.nube,2)),["super","super","super"]);
  });
  return fallos;
}

assert.deepEqual(suite(cargar()),[],"la suite pasa sobre el código real");
const B="08-motor-bank.js", G="04-tab-gastos.js";
const MUTANTES=[
  ["11-app-main.js","reconcileObDupes(fixMovInvasion(promo.state),prev)","reconcileObDupes(fixMovInvasion(promo.state))"],
  [B,"if(!seQueda(e)) recat.push(","recat.push("],
  [B,"&&!seQueda(g)&&","&&"],
  [B,"const p=antes&&laMueve(e)&&","const p=antes&&"],
  [B,"||p.category});","||\"otros\"});"],
  [B,"JSON.stringify(y)===JSON.stringify(p)?p:y","y"],
  [B,"quedan=antes.expenses;","quedan=quedan;"],
  [B,"if(recompensaDe(x)===\"saveback\") return Math.abs","if(false) return Math.abs"],
  [B,"?p.category!==\"inversion\":","?true:"],
  [B,"category:div.elige.get(String(e.id))||p.category","category:p.category"],
  [B,"return div.elige.get(String(e.id))||neutra(e);","return neutra(e);"],
  [B,"if(d.que[0]===(x.amount<0?\"-\":\"+\")) r.elige","if(/^[-+]/.test(d.que)) r.elige"],
  [B,"k&&k!==x.category&&(suya(x)||","k&&k!==x.category&&(false||"],
  [B,"k&&k!==x.category&&(suya(x)||","k&&k!==x.category&&(true||"],
  [B,"d.que===signo+x.category&&d.filas.indexOf(x)>=0","false"],
  [B,"e.category===neutra(e)&&p.category===contar(e))","false)"],
  [B,"e.category===neutra(e)&&p.category===contar(e))","e.category===neutra(e))"],
  [B,"e.category===neutra(e)&&p.category===contar(e))","p.category===contar(e))"],
  [G,"nombrada||conQuien||iguales?","nombrada||conQuien?"],
  [G,"(fila.amount<0?\"-\":\"+\")+newCat:null","\"no\":null"],
  [G,"&&!div.elige.has(String(conQuien.id))",""],
];
assert.deepEqual(MUTANTES.filter(m=>!suite(cargar(m),true).length).map(m=>m[1]),[],"mutantes vivos");
console.log("dividendo-vaiven OK ("+MUTANTES.length+" mutantes cazados)");
