// Motor real de una carpeta (331 o rama) con un reloj que se mueve, y lo que enseña cada pantalla. Cifras inventadas.
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import {pathToFileURL} from "node:url"; import {createRequire} from "node:module";
const {transformSync}=createRequire(process.env.ESB)("esbuild");
export const ms=(y,m,d,h=11)=>Date.UTC(y,m-1,d,h);
export async function motor(root){
  const L=await import(pathToFileURL(path.join(root,"scripts/load-pure-logic.mjs")).href), read=f=>fs.readFileSync(path.join(root,f),"utf8");
  const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)+(f==="17-plan-reparto.js"?"\n"+read("src/lazy/despensa-oferta.js"):"")).join("\n");
  const R={t:0}; class Reloj extends Date{constructor(...a){super(...(a.length?a:[R.t]));}static now(){return R.t;}}
  const c=L.createLogicSandbox({Date:Reloj});
  vm.runInNewContext(L.extractPureLogicSource(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)),c);
  const srv=await import("data:text/javascript;base64,"+Buffer.from(transformSync(read("supabase/functions/_shared/presupuesto.ts"),{loader:"ts",format:"esm"}).code+"\n//"+root).toString("base64"));
  const real=Date.now, C=x=>Math.round(x*100);
  return {c,mide(s,ahora){
    R.t=ahora; Date.now=()=>ahora;
    try{
      const p=c.planReparto(s,{}), ini=c.dashboardBudgetStats(s), hoy=c.madridYmdParts(ahora);
      // Gastos: la misma ventana que arma la pantalla.
      const cy=s.settings.budgetCycle?c.budgetPaydayOf(s):null;
      const gas=c.monthBudgetStats(s,null,null,null,cy?c.gastosPeriodOf("cycle",c.presetBoundsMs("cycle",null,cy.start),cy):undefined);
      const T=c.planMesDeCiclo(s,{curMonth:hoy.m,curYear:hoy.y,today:hoy.d}), k=c.planChargesMonth(s,T.curMonth,T.curYear,T.today);
      const suma=(l,deuda)=>l.filter(x=>(x.kind==="debt"||x.kind==="balloon")===deuda).reduce((a,x)=>a+C(x.amount)+(c.planChargeChanged(x)?C(x.paidAmount-x.plannedBankAmount):0),0);
      // Servidor: con lo que la app deja en la nube (`widgetPeriod`), como de verdad le llega. `viejo`: el de hoy, que ignora `restar`.
      const nube=Object.assign({},s,{widgetPeriod:c.widgetPeriodOf(ini,"x","y")}), w=srv.statsDelMes([],nube,ini.periodStart), wv=srv.statsDelMes([],Object.assign({},s),ini.periodStart);
      return {rec:p.rec,deu:p.deu,gas:p.gas,entra:p.entra,libre:p.libre,queda:p.quedaPagar,planLim:p.presupuesto,inicio:C(ini.budget),gastos:C(gas.budget),/* Con la app cerrada, el móvil solo acepta el número del servidor si es el de Inicio; si no, «—» (null). Lo comprueban widget5 y el Java. */ widget:C(w.budget)===C(ini.budget)?C(ini.budget):null,widgetViejo:C(wv.budget),
        recMes:T.curMonth,recibos:suma(k.pendingBills.concat(k.paidBills),false),recDeu:suma(k.pendingBills.concat(k.paidBills),true),recQueda:C(k.pendingBillsTotal),ciclo:p.periodo.ini,fin:p.periodo.fin};
    }finally{ Date.now=real; }
  }};
}
const F=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate(); export {F as finDeMes};
/* LO QUE DEBE DAR, escrito aparte y sin mirar el motor. `cobros`: fechas [y,m,d] de las nóminas; `coste(y,m)`: céntimos de ese mes o 0 (pausa).
   Cada mensual, una por ciclo: la que cae dentro y no contó ya otro ciclo; si no hay, la del mes en que acaba (o la siguiente, si esa ya
   se contó), y entonces el ciclo siguiente ya no la cuenta. Con la nómina retrasada entra también la que cae hasta hoy (tabla H3). `una`: para «Restar», sin ese añadido. */
export function debe(cobros, hoy, day, coste, una){
  const n=(y,m,d)=>Date.UTC(y,m-1,d)/864e5, cae=(y,m)=>n(y,m,Math.min(day==null?1:day,F(y,m))), prest=new Set(); let r=0;
  cobros.forEach((k,i)=>{
    const [y,m,d]=k, ey=m===12?y+1:y, em=m%12+1, ini=n(...k), fin=n(ey,em,Math.min(d,F(ey,em))), sig=i<cobros.length-1?n(...cobros[i+1]):n(...hoy)+1;
    const meses=[0,1,2].map(j=>[y+Math.floor((m-1+j)/12),(m-1+j)%12+1]).filter(x=>coste(...x)>0&&!prest.has(x.join()));
    let l=meses.filter(x=>cae(...x)>=ini&&(cae(...x)<fin||!una&&cae(...x)<sig));
    const enPlazo=meses.filter(x=>cae(...x)>=ini&&cae(...x)<fin);
    if(!enPlazo.length){ const x=[0,1].map(j=>[ey+(em+j>12?1:0),(em-1+j)%12+1]).find(x=>!prest.has(x.join())); if(x&&coste(...x)>0){ if(!l.some(z=>z.join()===x.join())) l.push(x); } }
    l.forEach(x=>prest.add(x.join())); // también la que el ciclo ya contaba cuando la nómina siguiente se adelantó
    r=l.reduce((a,x)=>a+coste(...x),0);
  });
  return r;
}
export const nom=(k,i)=>({id:"n"+i,date:new Date(ms(...k,10)).toISOString(),amount:-2100,category:"ingreso",merchant:"Nómina Empresa SL",ent:"sabadell",source:"ob:sabadell"});
export const estado=(cobros,over,extra)=>Object.assign({budget:900,settings:{expenseBanks:["sabadell"],budgetCycle:true},accounts:[{ent:"sabadell",role:"diario",spendFrom:true,value:2380}],
  expenses:cobros.map(nom).concat(extra||[]),fixed:[],debts:[],goals:[],flows:[],oneoffs:[],reservaLog:[],aportaciones:[],deleted:[]},over||{});
