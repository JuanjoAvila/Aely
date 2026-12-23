// EL PRESUPUESTO GUARDADO DEL WIDGET NO PUEDE QUEDARSE VIEJO (`widgetBudgetOf`, 23/12/2026).
// App lo guarda entre pintados. Cada caso pinta dos veces con el MISMO estado y el reloj movido: lo que se manda
// al móvil tiene que ser igual que recién calculado. Importes y nombres inventados.
// `--fuente=<sha>` corre los casos contra otro commit (6679a57c0 guardaba un cuarto de hora y cae).
import assert from "node:assert/strict";
import fs from "node:fs";
import {execFileSync} from "node:child_process";
import vm from "node:vm";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const sha=(process.argv.find(x=>x.startsWith("--fuente="))||"").slice(9);
if(sha) assert.match(sha,/^[a-f0-9]{7,40}$/);
const RAIZ=new URL("../",import.meta.url);
const lee=f=>(sha?execFileSync("git",["show",sha+":"+f],{cwd:RAIZ,encoding:"utf8",maxBuffer:1e9})
  :fs.readFileSync(new URL(f,RAIZ),"utf8")).replaceAll("\r\n","\n");
const modulos=JSON.parse(lee("src/build-order.json")).map(f=>[f,lee("src/modules/"+f)]);
const T=s=>Date.parse(s), MIN=60000, DIA=864e5;

// La app de verdad: las funciones y el trozo de App que calcula y manda, con un `useMemo` que recuerda.
function app(cambio){
  const src=modulos.map(([f,t])=>{
    if(!cambio||cambio.file!==f) return [f,t];
    assert.ok(t.includes(cambio.from),"el mutante encuentra su punto: "+cambio.name);
    return [f,t.replace(cambio.from,()=>cambio.to)];
  });
  const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>src.map(x=>x[1]).join("\n")));
  const main=src.find(x=>x[0]==="11-app-main.js")[1];
  const ini=["const wBud=widgetBudgetOf(","const wCuarto=","const budW="].map(x=>main.indexOf(x)).find(i=>i>=0), fin=main.indexOf("  // Tour de bienvenida:",ini);
  assert.ok(ini>=0&&fin>ini,"el envío al widget sigue en App");
  let ahora=0, calculos=0;
  const Real=c.Date;
  c.Date=class extends Real{ constructor(...a){ super(...(a.length?a:[ahora])); } static now(){ return ahora; } };
  const suma=c.monthBudgetStats; c.monthBudgetStats=function(...a){ calculos++; return suma(...a); };
  const envia=vm.runInNewContext("(function(state,totals,wV2,useEffect,useMemo,natPlugin,cloud,uid,wR,wC,wRead,CURLANG,calendarDay,setCalendarDay,set,document){const lecturaNube=0;"+main.slice(ini,fin)+"})",c);
  const memos=[]; let k=0;
  const useMemo=(fn,deps)=>{ const i=k++, h=memos[i]; if(h&&h.deps.every((d,j)=>Object.is(d,deps[j]))) return h.v; const v=fn(); memos[i]={deps,v}; return v; };
  const pinta=(state,t,uid,v2=62)=>{
    ahora=t; k=0; const out=[];
    envia(state,{thisMonthSpent:0,bankBal:{bancob:5000},minByBank:{bancob:5000}},v2,fn=>{ const z=fn(); if(typeof z==="function") z(); },useMemo,
      ()=>({updateWidget:d=>{ out.push(JSON.parse(JSON.stringify(d))); return Promise.resolve(); }}),{enabled:()=>false},uid||null,
      {current:false},{current:[]},{current:null},"es","",()=>{},fn=>{ fn(state); },{addEventListener(){},removeEventListener(){}});
    assert.equal(out.length,1); return out[0];
  };
  return {c,pinta,calculos:()=>calculos};
}
const fila=(id,date,amount,merchant,category,extra)=>Object.assign({id,ent:"bancob",date,amount,merchant,obName:merchant,category,source:"ob",status:"BOOK"},extra);
const estado=(expenses,extra)=>Object.assign({accounts:[{id:"b",ent:"bancob",role:"diario",spendFrom:true,value:5000}],fixed:[],debts:[],oneoffs:[],flows:[],
  expenses,bankTx:[],deleted:[],reservaLog:[],investments:[],assets:[],aportaciones:[],obAccounts:[],budget:1000,
  settings:{budgetCycle:true,expenseBanks:["bancob"],widgetBank:"bancob",lang:"es"}},extra);
// Nómina que caduca el 23/12 a las 12:07 de Madrid, 500 € gastados en noviembre dentro del ciclo y 100 € en diciembre.
const CADUCA=T("2026-12-23T11:07:00Z"), iso=ms=>new Date(ms).toISOString();
const NOMINA=fila("n1",iso(CADUCA-45*DIA),-2100,"NOMINA EMPRESA A","ingreso");
const GASTOS=[fila("g1","2026-11-20T12:00:00.000Z",500,"Super Ejemplo","super"),fila("g2","2026-12-05T12:00:00.000Z",100,"Super Ejemplo","super")];
const base=()=>estado([NOMINA,...GASTOS]);

/* Pinta en `t0`, vuelve a pintar en cada instante y compara con una app recién abierta, que no recuerda nada. */
function igual(mk,s,t0,ts,v2){
  const a=mk(); a.pinta(s,t0,null,v2);
  let ult; for(const t of ts){ ult=a.pinta(s,t,null,v2); assert.deepEqual(ult,app().pinta(s,t,null,v2),"viejo a las "+iso(t)); }
  return ult;
}
const casos={
  "nómina que caduca a las 12:07, a las 12:08: de 400 a 900 dentro del cuarto de hora"(mk){
    const a=mk(), s=base(), antes=a.pinta(s,CADUCA-MIN), despues=a.pinta(s,CADUCA+MIN);
    assert.deepEqual([antes.budgetLeft,antes.spent,antes.periodKind,antes.periodStart],[400,600,"ciclo",T("2026-11-08T00:00:00+01:00")]);
    assert.deepEqual([despues.budgetLeft,despues.spent,despues.periodKind,despues.periodStart],[900,100,"mes",T("2026-12-01T00:00:00+01:00")]);
    assert.equal(JSON.parse(despues.scope)[2],"mes"); assert.notEqual(despues.scope,antes.scope);
    igual(mk,s,CADUCA-MIN,[CADUCA+MIN]);
  },
  "el borde es inclusivo: en su milisegundo aún abre el ciclo y al siguiente ya no"(mk){
    const a=mk(), s=base(); a.pinta(s,CADUCA-MIN);
    assert.equal(a.pinta(s,CADUCA).periodKind,"ciclo"); assert.equal(a.pinta(s,CADUCA+1).periodKind,"mes");
  },
  "dos nóminas agrupadas: al caducar la más antigua el ciclo pasa a la otra"(mk){
    const s=estado([NOMINA,fila("n2",iso(CADUCA-41*DIA),-900,"NOMINA EMPRESA B","ingreso"),fila("g0",iso(CADUCA-43*DIA),300,"Super Ejemplo","super"),...GASTOS]);
    const a=mk(), antes=a.pinta(s,CADUCA-MIN), despues=a.pinta(s,CADUCA+MIN);
    assert.equal(antes.budgetLeft,100); assert.equal(despues.budgetLeft,400); assert.equal(despues.periodKind,"ciclo");
    assert.equal(despues.periodStart,T("2026-11-12T00:00:00+01:00")); igual(mk,s,CADUCA-MIN,[CADUCA+MIN]);
  },
  "dos nóminas del mismo día: al caducar la primera cambia el ancla aunque el inicio sea el mismo"(mk){
    const s=estado([NOMINA,fila("n2",iso(CADUCA-45*DIA+3*MIN),-900,"NOMINA EMPRESA B","ingreso"),...GASTOS]);
    const a=mk(), antes=a.pinta(s,CADUCA-MIN), despues=a.pinta(s,CADUCA+MIN);
    assert.equal(antes.periodStart,despues.periodStart); assert.notEqual(antes.scope,despues.scope); igual(mk,s,CADUCA-MIN,[CADUCA+MIN,CADUCA+4*MIN]);
  },
  "medianoche con «Mi ciclo»: lo apuntado para mañana empieza a contar"(mk){
    const s=estado([fila("n1","2026-12-10T12:00:00.000Z",-2100,"NOMINA EMPRESA A","ingreso"),fila("g1","2026-12-16T09:00:00.000Z",40,"Super Ejemplo","super")]);
    const t=T("2026-12-16T00:00:00+01:00"), a=mk();
    assert.equal(a.pinta(s,t-1).spent,0); assert.equal(a.pinta(s,t).spent,40); igual(mk,s,t-1,[t]);
  },
  "fin de mes sin ciclo, también con el móvil en Canarias"(mk){
    const s=estado(GASTOS,{settings:{expenseBanks:["bancob"],widgetBank:"bancob",budgetCycle:false}}), t=T("2027-01-01T00:00:00+01:00");
    for(const tz of ["Europe/Madrid","Atlantic/Canary"]){ process.env.TZ=tz; try{
      const a=mk(); assert.equal(a.pinta(s,t-1).spent,100); assert.equal(a.pinta(s,t).spent,0);
      igual(mk,s,t-1,[t,t+59*MIN,t+60*MIN]); igual(mk,s,t-1,[t],false);
    }finally{ process.env.TZ="Europe/Madrid"; } }
  },
  "medianoche de Canarias con «Mi ciclo», una hora después de la de Madrid"(mk){
    process.env.TZ="Atlantic/Canary"; try{
      const s=estado([fila("n1","2026-12-10T12:00:00.000Z",-2100,"NOMINA EMPRESA A","ingreso"),fila("g1","2026-12-16T09:00:00.000Z",40,"Super Ejemplo","super")]);
      const t=T("2026-12-16T00:00:00Z"), a=mk();
      assert.equal(a.pinta(s,t-1).spent,0); assert.equal(a.pinta(s,t).spent,40); igual(mk,s,t-61*MIN,[t-MIN,t,t+MIN]);
    }finally{ process.env.TZ="Europe/Madrid"; }
  },
  "cambia el huso del móvil sin que pase el tiempo"(mk){
    const s=estado([fila("n1","2026-12-10T12:00:00.000Z",-2100,"NOMINA EMPRESA A","ingreso"),fila("g1","2026-12-16T09:00:00.000Z",40,"Super Ejemplo","super")]);
    const t=T("2026-12-15T23:20:00Z"), a=mk(); assert.equal(a.pinta(s,t).spent,40);
    process.env.TZ="Atlantic/Canary"; try{ assert.equal(a.pinta(s,t+1).spent,0); }finally{ process.env.TZ="Europe/Madrid"; }
  },
  "el reloj hacia atrás devuelve el ciclo que había"(mk){
    const a=mk(), s=base(); assert.equal(a.pinta(s,CADUCA+MIN).budgetLeft,900); assert.equal(a.pinta(s,CADUCA-MIN).budgetLeft,400);
  },
  "ingreso, gasto, límite, ajustes y titular nuevos se notan en el acto"(mk){
    const a=mk(), s=base(), t=CADUCA-MIN; assert.equal(a.pinta(s,t,"u1").budgetLeft,400);
    assert.equal(a.pinta({...s,expenses:s.expenses.concat(fila("g3","2026-12-22T12:00:00.000Z",50,"Super Ejemplo","super"))},t+1,"u1").budgetLeft,350);
    assert.equal(a.pinta({...s,expenses:s.expenses.concat(fila("n2","2026-12-22T12:00:00.000Z",-2100,"NOMINA EMPRESA A","ingreso"))},t+2,"u1").budgetLeft,1000);
    assert.equal(a.pinta({...s,budget:700},t+3,"u1").budgetLeft,100);
    assert.equal(a.pinta({...s,settings:{...s.settings,budgetCycle:false}},t+4,"u1").budgetLeft,900);
    assert.equal(a.pinta(estado([fila("z1","2026-12-22T12:00:00.000Z",30,"Super Ejemplo","super")]),t+5,"u2").budgetLeft,970);
    assert.equal(a.pinta(s,t+6,"u1").budgetLeft,400);
  },
  "con una fecha ilegible se calcula siempre"(mk){
    const a=mk(), s=estado([...base().expenses,fila("r1","sin fecha",10,"Super Ejemplo","super")]);
    a.pinta(s,CADUCA-3*MIN); const n=a.calculos(); a.pinta(s,CADUCA-2*MIN); assert.ok(a.calculos()>n);
  },
  "recibo, cuota que resta del límite y reserva: minuto a minuto alrededor de cada cambio"(mk){
    const s=estado([NOMINA,...GASTOS,fila("r1","2026-12-22T12:00:00.000Z",60,"Luz Ejemplo","luz")],{
      fixed:[{id:"f1",name:"Luz Ejemplo",freq:"mes",amount:60,day:22,account:"bancob"}],
      debts:[{id:"d1",name:"Coche Ejemplo",amount:90,months:12,asOf:2026*12+11,day:24,account:"bancob",restarPres:true}],
      reservaLog:[{id:"x1",amount:20,date:"2026-12-03T10:00:00.000Z"}]});
    const h=T("2026-12-24T00:00:00+01:00"), m=T("2027-01-01T00:00:00+01:00");
    igual(mk,s,CADUCA-20*MIN,[CADUCA-1,CADUCA,CADUCA+1,CADUCA+53*MIN,h-1,h,h+1,m-1,m,m+60*MIN]);
  },
};
// Sin guardar nada también daría verde todo lo de arriba: esto es lo que se gana.
const guarda=mk=>{ const a=mk(), s=base(); a.pinta(s,CADUCA-5*MIN); const n=a.calculos(); a.pinta(s,CADUCA-4*MIN); a.pinta(s,CADUCA-MIN); assert.equal(a.calculos(),n,"abrir Ajustes no recalcula el presupuesto"); };

let mal=0;
const corre=(nombre,fn)=>{ try{ fn(()=>app()); console.log("  ✓ "+nombre); }catch(e){ mal++; console.log("  ✗ "+nombre+"\n    "+String(e.message).split("\n").slice(0,6).join(" ")); } };
for(const [n,fn] of Object.entries(casos)) corre(n,fn);
corre("el mismo estado no se recalcula mientras nada pueda cambiar",guarda);
if(!sha){
  const f="08-motor-bank.js", mutantes=[
    {name:"plazo fijo de un cuarto de hora",from:"if(pay) hasta=Math.min(hasta,dateMs(pay.inc.date)+NOMINA_VIGE_MS+1);",to:""},
    {name:"caduca un segundo tarde",from:"+NOMINA_VIGE_MS+1)",to:"+NOMINA_VIGE_MS)-0+1e3"},
    {name:"sin la hora en punto",from:"Math.min((Math.floor(now/36e5)+1)*36e5,manana.getTime())",to:"manana.getTime()"},
    {name:"sin el huso",from:"c.huso===huso",to:"true"},
    {name:"sin reloj hacia atrás",from:"now>=c.desde && ",to:""},
    {name:"guarda con fecha ilegible",from:"!_gastosMs.has(state.expenses)",to:"false"},
    {name:"no guarda nunca",from:"  WIDGET_BUDGET.set(state,r);",to:""},
  ];
  for(const m of mutantes){
    const roto=()=>app({file:f,...m}); let cae=0;
    for(const fn of Object.values(casos).concat(guarda)) try{ fn(roto); }catch(e){ if(e instanceof assert.AssertionError) cae++; else throw e; }
    if(!cae){ mal++; console.log("  ✗ mutante sin detectar: "+m.name); } else console.log("  ✓ mutante detectado ("+cae+"): "+m.name);
  }
}
console.log("widget-presupuesto-al-dia: "+(mal?mal+" fallos":"todo correcto"));
if(mal) process.exitCode=1;
