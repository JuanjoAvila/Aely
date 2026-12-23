// Arnés de categorías: funciones REALES de un árbol (335, 337 o la rama), una nube y varios móviles. Datos inventados.
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import {pathToFileURL} from "node:url";
export const J=x=>JSON.parse(JSON.stringify(x)), T0=Date.parse("2026-12-22T18:00:00Z");
export const R={t:T0};
export async function arbol(root){
  const {loadPureLogic}=await import(pathToFileURL(path.join(root,"scripts/load-pure-logic.mjs")).href), src=f=>fs.readFileSync(path.join(root,f),"utf8").replaceAll("\r\n","\n");
  const c=loadPureLogic(src("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(src("src/build-order.json")).map(f=>src("src/modules/"+f)).join("\n")));
  Object.defineProperty(c,"__ahora",{get:()=>R.t,set:v=>{R.t=v;},configurable:true}); c.Date=class extends Date{constructor(...a){super(...(a.length?a:[c.__ahora]));}static now(){return c.__ahora;}};
  const g=src("src/modules/04-tab-gastos.js"), q=g.indexOf("subRekey(rekeyFixedPaymentExpense(Object.assign({},s,{"), q0=g.lastIndexOf("    set(function(s){",q), edita=g.slice(q0,g.indexOf("    // Borrado y alta en la nube",q0));
  const i=g.indexOf("  const setSub=function("), j=g.indexOf("  // Las órdenes de «Pregúntame»",i); if(q<0||i<0||j<0) throw new Error("ancla");
  const a=src("src/modules/11-app-main.js"); c.__bajar=/subsAlBajar\(/.test(a); c.__altas=/subsAltasEstado\(/.test(a); c.__root=root;
  c.__p=vm.runInContext("(function(leer,set,sube){var showToast=function(){},withdrawalPending={current:{}},sourceActionBusy=function(){return false;},undoTimerRef={current:null},undoDeleteRef={current:null},setUndoDelete=function(){},keyOfE=keyOfExpense,setTimeout=function(){return 1;},clearTimeout=function(){};cloud.enabled=function(){return true;};cloud.setExpenseCat=function(e,cat){sube.cat(e,cat);return Promise.resolve(0);};"
    +g.slice(i,j)+"return {setSub:setSub,setCat:setCat,edita:function(orig,upd){const state=leer(),origDay=String(orig.date).slice(0,10),newDay=String(upd.date).slice(0,10),signed=upd.amount,merch=upd.merchant,esDeBanco=false,soloNombreBanco=false;"+edita+"sube.borra(orig);sube.alta(upd);}};})",c);
  // Lo que la app relee del estado en cada pintado: aquí es de cada móvil, no del árbol.
  c.__reglas=vm.runInContext("(function(s){USER_OVERRIDES=(s&&s.catOverrides)||{};USER_CAT_RULES=(s&&s.catRules)||{};})",c);
  return c;
}
let sec=0,mundo=0; export const empieza=()=>{sec=0;mundo++;R.t=T0;}; export const uuid=()=>mundo.toString(16).padStart(8,"0")+"-0000-4000-8000-"+String(++sec).padStart(12,"0");
export const vacio=()=>({accounts:[{id:"s",ent:"sabadell",role:"diario",spendFrom:true,value:2000}],investments:[],fixed:[],debts:[],goals:[],oneoffs:[],flows:[],expenses:[],bankTx:[],deleted:[],assets:[],aportaciones:[],obAccounts:[],budget:900,subcats:{},settings:{expenseBanks:["sabadell"],gTotalMode:"split"},_savedAt:T0});
export const nubeDe=s=>({filas:[],blob:null,rev:0});
const local=["catStale","catAckAt","expenseEditAt"];
export function movil(c,nube,desfase=0){
  const m={c,nube,red:true,cola:[],state:vacio()}, U="u1";
  const enc=f=>{ m.red?f():m.cola.push(f); };
  const sube={cat:(e,x)=>enc(()=>{const r=nube.filas.find(y=>y.id===e.id)||nube.filas.find(y=>c.keyOfExpense(y)===c.keyOfExpense(e)); if(r)r.category=x;}),
    borra:e=>enc(()=>{nube.filas=nube.filas.filter(y=>y.id!==e.id);}),
    alta:e=>enc(()=>{ const k=y=>y.date+"|"+y.amount+"|"+y.merchant; if(nube.filas.some(y=>y.id===e.id||k(y)===k(e)))return; const y=J(e); local.forEach(z=>delete y[z]); nube.filas.push(y); })};
  const pon=u=>{ c.__ahora+=1000; const n=u(m.state); if(n!==m.state) m.state=Object.assign({},n,{_savedAt:c.__ahora+desfase}); }, p=c.__p(()=>m.state,pon,sube);
  const mio=f=>(...a)=>{ c.__reglas(m.state); const r=f(...a); c.__reglas(m.state); return r; };
  m.f=x=>m.state.expenses.find(e=>e.merchant===x&&!c.expenseIsTombstoned(e,c.expenseDeletedSet(m.state)));
  m.sub=(x,v)=>{const e=m.f(x); if(e)p.setSub(e,v);}; m.cat=(x,v)=>{const e=m.f(x); if(e)p.setCat(e,v);};
  // Como la ficha: solo el nombre es un renombrado con acuse de la nube; fecha o importe, baja y alta con el mismo id.
  m.edita=(x,cambio)=>{const e=m.f(x); if(!e)return; const u=Object.assign({},e,cambio);
    if(u.amount===e.amount&&u.date.slice(0,10)===e.date.slice(0,10)&&u.merchant!==e.merchant){ const at=c.__ahora+=1000; pon(s=>c.expenseRenameDraft(s,e,u.merchant,at));
      return enc(()=>{ const r=nube.filas.find(y=>y.id===e.id); if(!r)return; if(r.obName==null)r.obName=r.merchant; r.merchant=u.merchant; const o=m.state.expenses.find(y=>y.id===e.id&&y.renamePending); if(!o)return;
        pon(s=>c.expenseRenameAck(s,o,o.renamePending,{id:r.id,comercio:r.merchant,importe:r.amount,fecha:r.date,ob_name:r.obName})); }); }
    if(cambio.date)u.date=cambio.date.slice(0,10); if(u.merchant!==e.merchant&&u.obName==null)u.obName=e.merchant; p.edita(e,c.ranuraLibre?c.ranuraLibre(m.state.expenses,e,u):u);};
  m.borra=x=>{const e=m.f(x); if(!e)return; pon(s=>Object.assign({},s,{expenses:s.expenses.filter(y=>y.id!==e.id)},c.lapidaPon(s,c.expenseDeletionKey(e),c.__ahora))); sube.borra(e);};
  m.banco=txs=>{ let add=[]; pon(s=>{ add=J(Array.from(c.importObExpenses(s,txs)||[])); add.forEach(e=>{e.id=uuid();}); const x=Object.assign({},s,{expenses:add.concat(s.expenses)}); return c.__altas?Object.assign(x,c.subsAltasEstado(s,add)):x; }); add.forEach(sube.alta); return add; };
  m.apunta=(e)=>{ pon(s=>Object.assign({},s,{expenses:s.expenses.concat([e])})); sube.alta(e); };
  m.estado=()=>{ const b=nube.blob; if(!b)return; const s=m.state, ln=(s._savedAt||0)>(b._savedAt||0), r=J(b), y=c.estadoSyncPull(s,r,U,nube.rev,!!s._stateSync,ln); let o=ln?Object.assign({},s):Object.assign({},s,r);
    if(y.fusion) y.fusion.claves.forEach(k=>{ if(Object.prototype.hasOwnProperty.call(y.fusion.estado,k))o[k]=y.fusion.estado[k]; else delete o[k]; });
    o._stateSync=y._stateSync; o.gemelos=c.fusionarGemelos(s.gemelos,r.gemelos); Object.assign(o,c.lapidasUnion(s,r)); o.expenses=s.expenses; m.state=o; };
  m.filas=()=>{ const s=m.state,t=c.__ahora,k=c.keepCategoryChoices(s.expenses,J(nube.filas).filter(e=>!c.expenseIsTombstoned(e,c.expenseDeletedSet(s))),t),g=c.mergeExpensesFromCloud(k.prev,k.incoming,t,c.expenseDeletedSet(s)); let n=c.reconcileGemelosAutomaticos(c.reconcileObDupes(Object.assign({},s,{expenses:g.list})).state,s); if(c.__bajar)n=c.subsAlBajar(n,s); m.state=n; };
  m.sube=()=>{ const x=J(c.slimForCloud(m.state)); delete x._stateSync; const l=y=>{const z=Object.assign({},y);delete z._savedAt;delete z.lastSync;return c.obStateCanonical(z);}; if(nube.blob&&l(nube.blob)===l(x))return 0; nube.blob=x; nube.rev++; m.state=m.state._stateSync?c.estadoSyncAck(m.state,U,x,m.state._stateSync.revision,nube.rev):Object.assign({},m.state,{_stateSync:c.estadoSyncPull(null,x,U,nube.rev)._stateSync}); return 1; };
  m.sinc=(orden="ef")=>{ if(!m.red)return 0; c.__ahora+=60000; m.cola.splice(0).forEach(f=>f()); if(orden==="ef"){m.estado();m.filas();}else{m.filas();m.estado();} return m.sube(); };
  m.reinicia=()=>{ m.state=J(m.state); };
  m.cambia=c2=>{ const o=movil(c2,nube,desfase); o.state=J(m.state); o.red=m.red; o.cola=m.cola; return o; };
  // Lo que se ve: cada gasto vivo con su principal, la de dentro, y si cuenta.
  m.ve=()=>{ const d=c.expenseDeletedSet(m.state); return m.state.expenses.filter(e=>!c.expenseIsTombstoned(e,d)).map(e=>[c.keyOfExpense(e),e.id,e.category,c.subOf(e,m.state)||"",!!c.expenseCountsBudget(e,m.state)].join(" ")).sort(); };
  ["sub","cat","edita","borra","banco","apunta","estado","filas","sube"].forEach(k=>{ m[k]=mio(m[k]); });
  m.dentro=x=>{const e=m.f(x); return e?c.subOf(e,m.state)||"":"(no está)";};
  return m;
}
export const tx=(id,date,amount,merchant,mas)=>Object.assign({ent:"sabadell",id,date,amount,merchant,status:"BOOK",acc:"A"},mas);
