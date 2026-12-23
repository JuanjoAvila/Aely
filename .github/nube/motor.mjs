// Motor real de una carpeta y lo que enseña cada pantalla. Solo lectura. Datos inventados.
// `dec` simula la regla SIN quitar filas ni tocar datos: `fuera` entra en el mapa de traspasos (el que leen todas las pantallas),
// `nomina` es la que él confirma por su id, y el ancla de Mi ciclo deja de ver lo que esté en el mapa.
import fs from "node:fs"; import path from "node:path"; import {pathToFileURL} from "node:url"; import {createRequire} from "node:module";
const {transformSync}=createRequire(process.env.ESB)("esbuild");
export const TITULAR="Nadia Prueba Ejemplo", HOY=Date.parse("2026-11-21T11:00:00Z");
export async function motor(root){
  const read=f=>fs.readFileSync(path.join(root,f),"utf8").replaceAll("\r\n","\n");
  const L=await import(pathToFileURL(path.join(root,"scripts/load-pure-logic.mjs")).href);
  const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
  const c=L.loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)), R={t:HOY};
  c.Date=class extends Date{constructor(...a){super(...(a.length?a:[R.t]));}static now(){return R.t;}};
  const edge=(f,imp={})=>{const m={exports:{}};new Function("module","exports",...Object.keys(imp),transformSync(read(f).replace(/^import\s[\s\S]*?from\s+"[^"]+";\n/gm,""),{loader:"ts",format:"cjs"}).code)(m,m.exports,...Object.values(imp));return m.exports;};
  const W=edge("supabase/functions/ingest/widget.ts",edge("supabase/functions/_shared/presupuesto.ts"));
  let D=null;
  const calc=c.traspasosPropiosCalc, nom=c.esNomina, pay=c.budgetPaydayOf;
  c.traspasosPropiosCalc=s=>{const p=calc(s); if(D) for(const e of s.expenses) if(D.fuera.includes(e.id)){const v=Math.round(e.amount*100);p.set(String(e.id),v);p.seguros.set(String(e.id),v);} return p;};
  c.esNomina=(e,f)=>nom(e,f)||!!D&&D.nomina===e.id;
  c.budgetPaydayOf=(s,n,x)=>D?c.lastPaydayOf(x||s.expenses,n,c.expenseDeletedSet(s),e=>c.esNomina(e,c.nominaFlowsOf(s))&&!c.traspasoPropioDerivado(e,s),true):pay(s,n,x);
  const r=x=>typeof x==="number"?Math.round(x*100)/100:x;
  const nube=e=>({id:e.id,importe:e.amount,cat:e.category,source:(e.source==="ob"?"ob:"+e.ent+(e.obPending?"#pdng":"")+(e.obOrd>1?"#n"+e.obOrd:""):e.source==="manual"?"manual:"+e.ent:e.source),fecha:e.date,comercio:e.merchant,ingest_event_id:null});
  return {c,mide(s0,ahora,dec){ D=dec||null;
    R.t=ahora||HOY; const s=JSON.parse(JSON.stringify(s0)), real=Date.now; Date.now=()=>R.t; s.settings.widgetBank="trade_republic";
    try{
      const p=c.planReparto(s,{}), ini=c.dashboardBudgetStats(s), cy=s.settings.budgetCycle?c.budgetPaydayOf(s):null;
      const gas=c.monthBudgetStats(s,R.t,null,s.settings.gTotalMode,c.budgetPeriodOf(s,R.t));
      const anc=cy?c.keyOfExpense(cy.inc):"", sc=c.widgetScopeOf(s,ini,anc,"trade_republic"), d={};
      const w=W.widgetSnapshot({...s,widgetPeriod:c.widgetPeriodOf(ini,anc,sc)},s.expenses.map(nube),R.t,{id:"g",event:"ev",key:"k"},undefined,d);
      const sg=c.limiteSugerido?c.limiteSugerido(s,R.t):null; const id=k=>s.expenses.filter(e=>c.keyOfExpense(e)===k).map(e=>e.id).join("=");
      const fotoIgual=JSON.stringify(s)===JSON.stringify(Object.assign(JSON.parse(JSON.stringify(s0)),{settings:{...s0.settings,widgetBank:"trade_republic"}}));
      return {fotoIgual,entra:r(p.entra/100),libre:p.libre==null?null:r(p.libre/100),gasIng:r(gas.income),gastado:r(gas.gastado),cabecera:r(gas.shown),inicio:r(ini.budget-ini.against),sug:sg?sg.c/100:null,inNom:r(ini.nomina),
        widget:w?r(w.budget-w.against):"sin foto ("+d.motivo+")",
        cobro:cy?r(cy.incs.reduce((a,e)=>a-e.amount,0)):null,ancla:cy?cy.inc.id+" "+cy.start.toLocaleDateString("es-ES",{timeZone:"Europe/Madrid"}):null,incs:cy?cy.incs.map(e=>e.id).join("+"):null,
        pares:Array.from(c.traspasosPropiosDe(s).keys()).sort().join("+"),nominas:ini.nominas.map(id).join("+"),tras:ini.traspasos.map(id).join("+"),grandes:ini.grandes.map(id).join("+")};
    }finally{Date.now=real;D=null;}
  }};
}
export const fila=(id,ent,f,amount,merchant,category,x)=>Object.assign({id,ent,date:f+"T12:00:00Z",amount,merchant,obName:merchant,category,source:"ob",status:"BOOK"},x||{});
export const estado=(filas,ciclo,modo,over)=>Object.assign({budget:900,settings:{expenseBanks:["caixabank","trade_republic"],gTotalMode:modo,budgetCycle:ciclo,profile:{fullName:TITULAR}},
  accounts:[{id:"cx",ent:"caixabank",role:"ambos",spendFrom:true,value:1000},{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:1000}],
  expenses:filas,fixed:[{id:"r",name:"Fibra",amount:40,day:25,freq:"mes",account:"caixabank"}],debts:[],oneoffs:[],flows:[],deleted:[],investments:[],assets:[],aportaciones:[],reservaLog:[],goals:[],obAccounts:[],bankTx:[]},
  over?over(modo,ciclo):{});
