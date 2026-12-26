// DEL EXTRACTO DEL BANCO A LAS CIFRAS (26/12/2026). Las pruebas del cuadre contra el banco dan movimientos inventados tal como
// los manda el banco y los pasan por la cadena real de una sincronización (`runBankSync`, 11-app-main.js), un día tras otro.
// Después leen cada sitio que enseña ese dinero (Inicio, los días y las categorías de Gastos, el Plan, el widget del servidor y
// otro móvil que lo baja de la nube) y todos tienen que decir lo mismo. No comprueba la pantalla ni la base de datos.
import assert from "node:assert/strict";
import fs from "node:fs";
import { transformSync } from "esbuild";
import { loadPureLogic } from "../../scripts/load-pure-logic.mjs";

export const source=f=>fs.readFileSync(new URL("../../"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json")), shell=source("src/shell.html");
export const dos=x=>+Number(x).toFixed(2);
const copia=x=>JSON.parse(JSON.stringify(x)), dia=ms=>new Date(ms).toISOString().slice(0,10);
const edge=(file,imports={})=>{
  const mod={exports:{}}, raw=source(file).replace(/^import\s[\s\S]*?from\s+"[^"]+";\n/gm,"");
  new Function("module","exports",...Object.keys(imports),transformSync(raw,{loader:"ts",format:"cjs"}).code)(mod,mod.exports,...Object.values(imports));
  return mod.exports;
};
const {mapTransaction}=edge("supabase/functions/_shared/enablebanking.ts");
const {widgetSnapshot}=edge("supabase/functions/ingest/widget.ts",edge("supabase/functions/_shared/presupuesto.ts"));

/* Lo común de los casos, todo inventado: una titular, sus bancos y un noviembre con 155,00 € de compras (90,25 + 64,75) sobre 1.000
   y la nómina del 26 de octubre, que abre «Mi ciclo». `letras` dice qué bancos tiene: compra en el primero y cobra en F, si está. */
export const TITULAR="NURIA CAMPO VEGA", EMPRESA="HILATURAS DEL SUR SA";
const BANCOS={U:{banco:"Unicaja",ent:"unicaja",uso:"ambos",inicial:4200},D:{banco:"ING",ent:"ing",uso:"diario",inicial:1850.40},
  F:{banco:"Kutxabank",ent:"kutxabank",uso:"fijos",inicial:3100.15},J:{banco:"Bankinter",ent:"bankinter",uso:"fijos",inicial:640,nombre:"CUENTA CONJUNTA"},
  O:{banco:"Openbank",ent:"openbank",uso:"fijos",inicial:512.30,nombre:"CUENTA CONJUNTA"}};
export const mov=(cta,fecha,eur,remit,contra,codigo)=>({cta,fecha,eur,remit,contra,codigo});
export function noviembre(letras,movs,extra){
  const gasta=letras[0], cobra=letras.includes("F")?"F":gasta, compra=(f,e,t)=>mov(gasta,f,e,"COMPRA TARJ. 5402XXXXXXXX7788 "+t,t);
  const nomina=f=>mov(cobra,f,-1730.55,"NOMINA "+EMPRESA,EMPRESA);
  return Object.assign({hoy:"2026-11-21",titular:TITULAR,cuentas:Object.fromEntries([...letras].map(k=>[k,BANCOS[k]])),movs:[nomina("2026-09-25"),nomina("2026-10-26"),
    compra("2026-11-03",90.25,"MERCADO SAUCE"),compra("2026-11-13",64.75,"CALZADOS PINAR")].concat(movs)},extra);
}
/** La lógica de la app con su propio reloj. `cambiar(fichero, texto)` la muta en memoria. */
export function carga(cambiar){
  const A={ms:0,c:loadPureLogic(shell.replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>{
    const s=source("src/modules/"+f); return cambiar?cambiar(f,s):s; }).join("\n")))};
  A.c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[A.ms])); } static now(){ return A.ms; } };
  A.hora=(f,h)=>{ A.ms=Date.parse(f+"T"+h+":00Z"); };
  return A;
}
// Lo que devuelve bank-sync un día: el saldo y los movimientos de cada cuenta, traducidos por el propio servidor.
function enlaces(caso,movs,hoy){
  const desde=dia(Date.parse(hoy.slice(0,8)+"01T12:00:00Z")-8*864e5);
  return Object.keys(caso.cuentas).map(k=>{
    const ct=caso.cuentas[k], suyos=movs.filter(x=>x.cta===k&&x.fecha<=hoy);
    const a={uid:"uid-"+k,iban:ibanDe(k),name:ct.nombre||"CUENTA CORRIENTE",currency:"EUR",ok:true,balanceOk:true,
      balances:[{type:"CLBD",amount:dos(suyos.reduce((t,x)=>t-x.eur,ct.inicial)),currency:"EUR"}],
      transactions:suyos.filter(x=>x.fecha>=desde).sort((p,q)=>p.fecha<q.fecha?1:-1).map(x=>mapTransaction({entry_reference:x.id,booking_date:x.fecha,status:"BOOK",
        credit_debit_indicator:x.eur<0?"CRDT":"DBIT",transaction_amount:{amount:Math.abs(x.eur).toFixed(2),currency:"EUR"},
        remittance_information:x.remit?[x.remit]:[],[x.eur<0?"debtor":"creditor"]:x.contra?{name:x.contra}:undefined,bank_transaction_code:x.codigo?{description:x.codigo}:undefined}))};
    a.count=a.transactions.length;
    return {aspsp:ct.banco,iban:a.iban,ok:true,accountPhases:1,balances:a.balances,transactions:a.transactions,count:a.count,accounts:[a],syncFrom:desde};
  });
}
const ibanDe=k=>"ES0000000000000000000"+k.charCodeAt(0);
function sincroniza(A,prev,links){
  const c=A.c, now=new c.Date(), y=now.getFullYear(), m=now.getMonth()+1, d=now.getDate(), txs=c.flattenBankTx(links,prev.bankTx);
  let inv=prev; const add=c.importObExpenses(prev,txs,links);
  const vin=c.gemelosDeImportacion(add,inv.expenses);
  if(vin.length) inv=Object.assign({},inv,{gemelos:c.pushGemelos(inv.gemelos,vin)});
  const ob=c.obDupesTrasImportar(Object.assign({},inv,{expenses:add?add.concat(inv.expenses||[]):inv.expenses}),add);
  inv=c.reconcileGemelosAutomaticos(ob.state,inv);
  const notas=c.tagObAccountsFromBankTx(c.enrichNotesFromBankTx(inv.expenses,txs),txs);
  const pr=c.reconcileFixedPaymentProofs(Object.assign({},inv,{expenses:notas,bankTx:txs}),y,m,d);
  const anc=c.reconcileEarlyIncomeAnchors(c.marcarCargosEnlazados(pr,y,m,d).state,y,m,d);
  const s=Object.assign({},c.applyBankBalances(anc,links).state,{lastBankSync:A.ms,hasBankLink:true,bankTx:txs});
  return c.marcarCargosEnlazados(s,y,m,d).state;
}
/** `caso`: hoy, titular (el nombre de Perfil), cuentas {K:{banco,ent,uso:diario|fijos|ambos,inicial}}, efectivo (lo que hay en el sobre) y
    movs {cta,fecha,eur,remit,contra,codigo}, con `eur` positivo si sale. Límite de 1.000 €. Devuelve el estado de hoy a las 10:00, tras
    una sincronización por día. */
export function monta(A,caso){
  let s=copia({accounts:Object.keys(caso.cuentas).map(k=>{ const ct=caso.cuentas[k];
      return {id:"a"+k,ent:ct.ent,name:ct.banco,role:ct.uso,value:ct.inicial,bankIban:ibanDe(k),spendFrom:ct.uso==="fijos"?undefined:true}; }),
    fixed:[],debts:[],oneoffs:[],expenses:[],bankTx:[],deleted:[],gemelos:[],investments:[],assets:[],aportaciones:[],obAccounts:[],budget:1000,flows:caso.flows||[],
    settings:{gTotalMode:"net",lang:"es",profile:{fullName:caso.titular}}});
  s.settings.expenseBanks=s.accounts.filter(a=>a.spendFrom).map(a=>a.ent);
  if(caso.efectivo!=null) s=A.c.ensureEfectivoAccount(s,caso.efectivo);
  const movs=caso.movs.map((x,i)=>Object.assign({id:"M"+(1000+i)},x));
  [...new Set(movs.map(x=>x.fecha).filter(f=>f<caso.hoy).concat(caso.hoy))].sort().forEach(f=>{
    A.hora(f,f===caso.hoy?"10:00":"18:00"); s=sincroniza(A,s,enlaces(caso,movs,f)); });
  return s;
}
// Las columnas que sube `addExpense`: el concepto suelto y el estado del apunte no viajan.
const nube=(c,e)=>({id:e.id,fecha:e.date,importe:e.amount,comercio:e.merchant,cat:e.category,source:c.expenseSourceForCloud(e),no_card:!!e.noCard,
  nota:e.note?String(e.note).slice(0,160):null,nota_edit:!!e.noteEdited,ob_name:e.obName!=null?String(e.obName).slice(0,160):null,ingest_event_id:null});
const otroMovil=(c,s)=>Object.assign(copia(s),{bankTx:[],expenses:copia(s.expenses.map(e=>nube(c,e))).map(r=>c.expenseFromRow(r)).reverse()});
function lee(A,s){
  const c=A.c, p=c.budgetPeriodOf(s), b=c.dashboardBudgetStats(s), g=c.gastosCifraDias(s,s.expenses,p,p.startMs,p.todayEndMs,false).tot, r=c.planReparto(s,{nowMs:A.ms});
  assert.equal(dos(g.sp-g.dev),dos(b.gastado),"los días de Gastos no suman lo de Inicio");
  assert.equal(dos(c.categorySpentByMonth(s,A.ms,null,p).reduce((t,x)=>t+x.spent,0)-g.dev),dos(b.gastado),"las categorías no suman lo de Inicio");
  assert.equal(dos(r.gas/100),dos(b.gastado),"la fila Gastos del Plan no es la de Inicio");
  assert.equal(dos((r.presupuesto-r.contra)/100),dos(b.remaining),"lo que queda en el Plan no es lo de Inicio");
  return {desde:dia(p.startMs+432e5),gastado:dos(b.gastado),quedan:dos(b.remaining),entra:r.entra==null?null:dos(r.entra/100),libre:r.libre==null?null:dos(r.libre/100)};
}
function delWidget(A,s){
  const c=A.c, b=c.dashboardBudgetStats(s), banco=c.widgetBankOf(s), pay=b.cycle?c.budgetPaydayOf(s,A.ms):null, ancla=pay?c.keyOfExpense(pay.inc):"", d={};
  const data=copia(Object.assign({},s,{widgetPeriod:c.widgetPeriodOf(b,ancla,c.widgetScopeOf(s,b,ancla,banco&&banco.ent))})), filas=s.expenses.map(e=>nube(c,e));
  const foto=widgetSnapshot(data,filas,A.ms,{id:filas.find(f=>f.importe>0&&Date.parse(f.fecha)>=b.periodStart).id,event:"ev",key:"k"},undefined,d);
  assert.ok(foto,"el widget se queda sin cifra: "+d.motivo);
  return {gastado:foto.gastado,quedan:foto.budgetLeft};
}
/** Lo que se ve en el mes natural y en Mi ciclo, después de comprobar que el widget y otro móvil dicen lo mismo. */
export function mira(A,s){
  const out={};
  ["mes","ciclo"].forEach(v=>{
    const st=Object.assign({},s,{settings:Object.assign({},s.settings,{budgetCycle:v==="ciclo"})}), r=out[v]=lee(A,st);
    assert.deepEqual(delWidget(A,st),{gastado:r.gastado,quedan:Math.max(0,r.quedan)},v+": el widget no dice lo de Inicio");
    assert.deepEqual(lee(A,otroMovil(A.c,st)),r,v+": otro móvil no dice lo mismo");
  });
  return out;
}
/** Lo que tiene que salir: gastado, lo que queda de los 1.000 € (`margen` lo sube) y, en Mi ciclo, lo que entra en el Plan y lo que deja
    libre. En el mes natural el Plan espera a la nómina de noviembre, que aún no ha llegado, y no dice ni lo uno ni lo otro. */
export const cifra=(gastado,entra,margen=0)=>{
  const g={gastado,quedan:dos(1000+margen-gastado)};
  return {mes:Object.assign({entra:null,libre:null},g),ciclo:Object.assign({entra,libre:dos(entra-gastado)},g)};
};
/** Corre `casos` ({nombre:[caso, cifra, retoque]}) y después cada mutante, que tiene que caer en el caso que nombra. */
export function corre(casos,mutantes){
  const falla=(A,k)=>{ try{
    const [caso,esp,retoque]=casos[k], s=monta(A,caso), v=mira(A,retoque?retoque(A,s):s);
    ["mes","ciclo"].forEach(x=>{ const r=Object.assign({},v[x]); delete r.desde; assert.deepEqual(r,esp[x],x+": sale "+JSON.stringify(r)+" y son "+JSON.stringify(esp[x])); });
    return "";
  }catch(e){ return k+" · "+e.message.split("\n")[0]; } };
  const A=carga(), mal=Object.keys(casos).map(k=>falla(A,k)).filter(Boolean);
  assert.equal(mal.length,0,mal.length+" de "+Object.keys(casos).length+" casos:\n  "+mal.join("\n  "));
  mutantes.forEach(([k,fichero,de,a])=>{
    assert.ok(casos[k]&&source("src/modules/"+fichero).includes(de),"mutante sin caso o sin ancla: "+k+" · "+de);
    assert.ok(falla(carga((f,s)=>f===fichero?s.replace(de,()=>a):s),k),"mutante vivo: "+k+" · "+de);
  });
}
