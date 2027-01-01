import { createHash } from "node:crypto";
import { sellarCsp } from "../scripts/csp-sellar.mjs";

/* Sólo altera la respuesta local del test. Ningún byte de producto se escribe.
   Las tres anclas completas fallan cerradas si cambia el contrato observado. */
export const RECENT = 'const recent=useMemo(function(){ return gastosDePortada(state,3); },[state.expenses,state.deleted,state.obAbsorbedPending,state.obAbsorbedConfirmed,state._historyOwner,\n    state.bankTx,state.debts,state.cuotaAlias,state.flows,state.catOverrides,state.accounts,state.settings,state.fixed,state.oneoffs,state.reciboNo,state.reciboBorrado]);';
export const DASH = 'function Dashboard({state, despensaOriginal, totals, set, onOpenSettings, onOpenProfile, onGoGastos, onGoPlan, showToast}){';
export const SYNC = 'const syncCloudExpenses=function(){';

export const MEMO = RECENT;
/* La página que se publica va minificada: las mismas tres anclas sin espacios y sin `const` (funde las declaraciones).
   Salen de las de arriba, con todas las dependencias, para que ninguna de las dos páginas pueda aflojarse por su lado. */
const MIN={
  memo:MEMO.replace(/^const /,"").replace("{ return ","{return ").replace("; }","}").replace(/,\s+/g,",").replace(/;$/,""),
  dash:DASH.replace(/, /g,","),
  sync:SYNC.replace(/^const /,""),
};
export function instrumentDashboard(html, variant){
  // El memo ocupa dos líneas: con CRLF (checkout de Windows) el ancla no casaría.
  html=html.replace(/\r\n/g,"\n");
  const minificada=!html.includes(MEMO)&&html.includes(MIN.memo);
  const memo=minificada?MIN.memo:MEMO,dash=minificada?MIN.dash:DASH,sync=minificada?MIN.sync:SYNC;
  if(html.split(memo).length!==2)throw new Error("Memo recent ausente/duplicado");
  // «baseline» = la lista de Últimos movimientos recalculada en CADA render (sin useMemo); «memo» = el memo real, solo con el cálculo medido.
  const compute='window.__dashProfile.portada(state)';
  const replacement=variant==="baseline"?(minificada?'recent='+compute:'const recent='+compute+';'):memo.replace('gastosDePortada(state,3)',compute);
  const source=html;
  for(const anchor of [memo,dash,sync]){
    if(source.split(anchor).length!==2)throw new Error("Ancla ausente/duplicada");
  }
  let transformed=source
    .replace(dash,dash+'\nwindow.__dashProfile.guardBanks();window.__dashProfile.metrics.renders++;window.__dashProfile.state=state;window.__dashProfile.set=set;window.__dashProfile.totals=totals;')
    .replace(memo,function(){ return replacement; })
    .replace(sync,sync.replace('=function','=window.__dashProfile.sync=function'));
  // Con la CSP sellada, un script cambiado sin su huella nueva no se ejecuta.
  if(/'sha256-/.test(source))transformed=sellarCsp(transformed).html;
  return {html:transformed,sourceSHA256:createHash("sha256").update(html).digest("hex"),scenarioSHA256:createHash("sha256").update(source).digest("hex"),instrumentedSHA256:createHash("sha256").update(transformed).digest("hex"),anchors:3};
}

/* Se serializa con addInitScript; todo estado queda en el navegador sintético.
   La comparación oracle se ejecuta FUERA de la ventana medida para no ocultar el A/B. */
export function installDashboardProfile(){
  const p=window.__dashProfile={mode:"baseline",active:false,frames:[],longtasks:[],samples:[],writes:0,expensesWrites:0,bankCalls:[]};
  // Un doble sin red también puede esconder un sync bancario automático indebido.
  // Se observa desde el primer render, antes de efectos, sin sustituir retornos/receiver.
  p.guardBanks=function(api){
    if(p.bankOriginals) return;
    api=api||cloud;
    const names=["bankSync","bankSyncHistory"];
    if(names.some(name=>typeof api[name]!=="function"))throw new Error("Falta frontera bancaria del perfil");
    p.bankApi=api;p.bankOriginals=names.map(name=>[name,api[name]]);
    for(const [name,fn] of p.bankOriginals)api[name]=function(){p.bankCalls.push(name);return fn.apply(this,arguments);};
  };
  const metrics=()=>({renders:0,computes:0,hits:0,rows:0,comparisons:0,filterMs:0,sortMs:0,deriveMs:0});
  p.metrics=metrics();
  // La lista real de Inicio es `gastosDePortada(state,3)` (la misma que abre Gastos): se mide cuántas veces se recalcula y cuánto cuesta.
  // El orden lo decide `sortExpensesForDisplay` dentro de la función, así que no hay contador de comparaciones.
  p.portada=function(state){
    const start=performance.now(),m=p.metrics;
    m.computes++;m.rows+=(state.expenses||[]).length;
    p.rows=gastosDePortada(state,3);m.deriveMs+=performance.now()-start;
    return p.rows;
  };
  p.verify=function(){
    const state=p.state;
    const expected=gastosDePortada(state,3);
    if(expected.length!==p.rows.length||expected.some((e,i)=>e!==p.rows[i]))throw new Error("Recent cambió filas/orden/referencias");
    return {rows:expected.map(e=>({id:e.id,date:e.date,amount:e.amount,merchant:e.merchant,source:e.source})),netWorth:p.totals.netWorth,budget:state.budget,accounts:state.accounts};
  };
  p.verifyDOM=function(){
    const elements=[...document.querySelectorAll('.v4-screen:has(>.v4-inicio-head) .v4-mov')];
    if(elements.length!==p.rows.length)throw new Error("DOM recientes no tiene las filas esperadas");
    const actual=elements.map(el=>({merchant:el.querySelector('.nm').textContent,amount:el.querySelector('.am').textContent}));
    const expected=p.rows.map(e=>({merchant:e.merchant||catName(e.category),amount:(e.amount<0?"+":"")+eur(Math.abs(e.amount))}));
    if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error("DOM recientes cambió importes o textos");
    return actual;
  };
  p.begin=function(mode){p.mode=mode;p.metrics=metrics();p.frames=[];p.longtasks=[];p.prev=null;p.start=performance.now();p.active=true;p.startWrites=p.expensesWrites;};
  p.end=function(){p.active=false;return {mode:p.mode,metrics:{...p.metrics,hits:p.metrics.renders-p.metrics.computes},frames:p.frames.slice(),longtasks:p.longtasks.slice(),expensesWrites:p.expensesWrites-p.startWrites,elapsed:performance.now()-p.start};};
  const frame=function(t){if(p.active){if(p.prev!=null)p.frames.push(t-p.prev);p.prev=t;}p.raf=requestAnimationFrame(frame);};p.raf=requestAnimationFrame(frame);
  p.observer=new PerformanceObserver(list=>{if(p.active)for(const e of list.getEntries())if(e.startTime>=p.start)p.longtasks.push(e.duration);});p.observer.observe({entryTypes:["longtask"]});
  const put=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){p.writes++;if(k==="micartera_v3_exp")p.expensesWrites++;return put.apply(this,arguments);};
  p.dispose=function(){p.active=false;cancelAnimationFrame(p.raf);p.observer.disconnect();Storage.prototype.setItem=put;
    if(p.bankOriginals){for(const [name,fn] of p.bankOriginals)p.bankApi[name]=fn;p.bankOriginals=null;}
  };
}
