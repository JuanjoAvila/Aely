// Inicio, Recibos, Gastos, el chat y el widget dicen lo mismo de un recibo enlazado a mano (24/12/2026). Si se elige el cargo
// del día 5 y otro de la madrugada del 1 ocupaba el mes, cada pantalla tiene que ver el elegido; y todas con el día de España,
// aunque el móvil esté en otro huso. Los casos van enteros en fixtures/mes-recibo-mano.json. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { transformSync } from "esbuild";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const reloj={ms:0}, copia=x=>JSON.parse(JSON.stringify(x)), dos=n=>String(n).padStart(2,"0"), cent=n=>Math.round(n*100)/100;
const CASOS=JSON.parse(lee("tests/fixtures/mes-recibo-mano.json"));
function carga(cambios=[]){
  let js=JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n");
  for(const [a,b] of cambios){ assert.equal(js.split(a).length,2,"el mutante no encuentra su línea: "+a); js=js.replace(a,()=>b); }
  const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[reloj.ms])); } static now(){ return reloj.ms; } };
  // `reciboDesenlazar` vive con su pantalla, fuera de la lógica pura: se trae del fuente.
  vm.runInContext(lee("src/modules/14-v4-screens.js").match(/\nfunction reciboDesenlazar\([\s\S]*?\n\}\n/)[0],c);
  vm.runInContext(lee("src/lazy/asistente.js"),c);
  vm.runInContext(lee("src/lazy/chat-cifras.js")+"\nthis.chatCifras=chatCifras;",c);
  return c;
}
function servidor(f,con={}){
  const m={exports:{}}, src=lee(f).replace(/^import\s[\s\S]*?from\s+"[^"]+";\n/gm,"");
  new Function("module","exports",...Object.keys(con),transformSync(src,{loader:"ts",format:"cjs"}).code)(m,m.exports,...Object.values(con));
  return m.exports;
}
const WIDGET=servidor("supabase/functions/ingest/widget.ts",servidor("supabase/functions/_shared/presupuesto.ts"));
const mesAntes=([y,m])=>m===1?[y-1,12]:[y,m-1], fin=(y,m)=>new Date(y,m,0).getDate();

// Lo que hace la ficha de Gastos al enlazar: el vínculo en el mes del cargo y la marca de la fila.
function enlaza(c,s,id){
  const f=s.fixed[0], a=c.fixedMesCargo(s,f,s.expenses.find(e=>e.id===id)), l=c.linkFixedPayment(s,id,f.id,a.y,a.m,a.today);
  return l===s?s:c.marcarCargosEnlazados(l,a.y,a.m,a.today,id,s).state;
}
function dicen(c,k){
  reloj.ms=Date.parse(k.ahora);
  let s=copia(k.estado); s.budget=900; s.settings.widgetBank="revolut"; s.settings.gTotalMode="net";
  const [Y,M]=k.mes, cafe={id:"cafe",date:Y+"-"+dos(M)+"-"+dos(fin(Y,M))+"T10:00:00.000Z",amount:5,merchant:"CAFETERIA EJEMPLO",category:"bares",source:"ob",ent:"revolut",status:"BOOK",extId:"ref-cafe"};
  s.expenses.push(cafe);
  for(const id of k.enlaza) s=enlaza(c,s,id);
  const quien=([y,m])=>{ const e=c.fixedEstadoMes(s,s.fixed[0],y,m,fin(y,m)); return e.paid?(e.expense||{}).id||(e.proof||{}).expenseId||"?":null; };
  const lista=([y,m])=>{ const p=c.planChargesMonth(s,m,y,fin(y,m)); return p.pendingBillsTotal===0?"pagado":"pendiente "+p.pendingBillsTotal; };
  const gastos=s.expenses.filter(e=>{ const r=c.expensePaymentRelationUI(s,e); return r&&r.kind==="fixed"&&r.id==="r"; }).map(e=>e.id).sort();
  // El chat busca el cargo por su día: con dos del mismo comercio el mismo día contesta por el que ya paga el recibo.
  const chat=[...new Set(s.expenses.filter(e=>e.id!=="cafe").map(e=>c.diaMadrid(e.date)))].filter(d=>{
    const mes=new Date(d+"T12:00:00Z").toLocaleDateString("es",{month:"long"}), r=c.MC_ASIST.api.interpreta("enlaza el cargo OTRO COMERCIO del "+(+d.slice(8))+" de "+mes+" con RECIBO EJEMPLO",s,reloj.ms);
    assert.ok(r,"el chat entiende la frase del "+d); return !!r.frase&&r.frase.k==="as_ya_enlazado"; }).sort();
  const st=c.dashboardBudgetStats(s), filas=s.expenses.map(e=>({id:e.id,fecha:e.date,importe:e.amount,cat:e.category,source:c.expenseSourceForCloud(e),comercio:e.merchant}));
  const nube=Object.assign({},s,{widgetPeriod:c.widgetPeriodOf(st,"",c.widgetScopeOf(s,st,"","revolut"))});
  const w=WIDGET.widgetSnapshot(nube,filas,reloj.ms,{id:"cafe",event:"e",key:"k"});
  return {s,mesQueAcaba:quien(mesAntes(k.mes)),mesNuevo:quien(k.mes),recibos:[lista(mesAntes(k.mes)),lista(k.mes)],gastos,chat,
    semana:c.chatCifras.semana(s,reloj.ms).tarde,inicio:cent(st.against),widget:w&&cent(w.against),queda:cent(st.remaining),widgetQueda:w&&cent(w.budgetLeft)};
}
function mira(c){
  const mal=[];
  for(const k of CASOS){
    let d; try{ d=dicen(c,k); }catch(e){ mal.push(k.nombre+": "+e.message); continue; }
    const paga=[k.da.mesQueAcaba,k.da.mesNuevo].filter(Boolean).sort(), suelto=k.enlaza.filter(id=>!paga.includes(id));
    // El cargo suelto de octubre vuelve a ser un gasto: 650 más el café. Los dos que pagan no suman.
    const espera={mesQueAcaba:k.da.mesQueAcaba,mesNuevo:k.da.mesNuevo,recibos:["pagado","pagado"],gastos:paga,chat:[...new Set(k.estado.expenses.filter(e=>paga.includes(e.id)).map(e=>c.diaMadrid(e.date)))].sort(),semana:0,inicio:suelto.length?655:5,widget:suelto.length?655:5,queda:suelto.length?245:895,widgetQueda:suelto.length?245:895};
    delete d.s;
    try{ assert.deepEqual(copia(d),espera); }catch(e){ mal.push(k.nombre+": "+JSON.stringify(d)); }
  }
  return mal;
}
const c=carga();
test("los 40 casos a mano: el elegido paga su mes y todas las pantallas dicen lo mismo",()=>{
  assert.equal(CASOS.length,40); assert.equal(CASOS.filter(k=>k.enlaza.length===3).length,20);
  for(const k of CASOS) assert.deepEqual([k.da.mesQueAcaba,k.da.mesNuevo],[k.da330.mesQueAcaba,k.da330.mesNuevo],"ni mejor ni peor que la 4.26.330: "+k.nombre);
  assert.deepEqual(mira(c),[]);
});
// La noche del 30/9 al 1/10: a las 00:30 de Madrid, en Canarias y en Nueva York el móvil dice que aún es septiembre.
const HUSOS=["Europe/Madrid","Atlantic/Canary","America/New_York"];
function husos(c){
  const x={id:"x",date:"2026-09-30T22:15:00.000Z",amount:650,merchant:"OTRO COMERCIO",category:"vivienda",source:"ob",ent:"revolut",status:"BOOK",extId:"ref-x"}, out=[];
  for(const tz of HUSOS){
    // El «hoy» se recuerda por cuartos de hora: sin olvidarlo, los otros husos leerían el de Madrid.
    process.env.TZ=tz; reloj.ms=Date.parse("2026-09-30T22:30:00Z"); c.fixedHoyVisto=null;
    try{
      const s=copia(CASOS[0].estado); s.fixed[0].day=1; s.expenses=[x];
      const a=c.fixedMesCargo(s,s.fixed[0],x), l=enlaza(c,s,"x"), r=c.expensePaymentRelationUI(l,l.expenses[0]);
      out.push([a.y,a.m,a.today,Object.keys(l.fixed[0].paymentProofs||{}).join(),r&&r.id].join(" "));
    }finally{ process.env.TZ="Europe/Madrid"; }
  }
  return out;
}
test("al 1/10 00:30 de Madrid, el mes y el día del cargo son los de España en cualquier huso",()=>{
  const ym=2026*12+10; assert.deepEqual(husos(c),HUSOS.map(()=>"2026 10 1 "+ym+" r"));
});
test("mutantes: si una de las reglas se cae, esto se pone rojo",()=>{
  assert.notDeepEqual(husos(carga([["var p=madridYmdParts(ms);fixedHoyVisto=","var q=new Date(ms),p={y:q.getFullYear(),m:q.getMonth()+1,d:q.getDate()};fixedHoyVisto="]])),HUSOS.map(()=>"2026 10 1 "+(2026*12+10)+" r"),"el día del móvil");
  assert.ok(mira(carga([["if(fixedPaymentEvidence(st)&&(!cede||","if(fixedPaymentEvidence(st)&&(true||"]])).length>=20,"el vecino vuelve a mandar");
  assert.ok(mira(carga([["suelto=otra===con&&desmarcarCargoEnlazado(con,cede.x.id,fixedId)","suelto=null"]])).length>=20,"el que se suelta sigue marcado");
});
