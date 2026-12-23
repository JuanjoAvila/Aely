// Widget y aviso de presupuesto con la app cerrada, publicada y rama, con el servidor de hoy. Cifras inventadas.
import path from "node:path"; import {createRequire} from "node:module"; import {motor,ms,nom,estado,finDeMes as F} from "./motor4.mjs"; import {debeEstado,ciclos,num,ymd} from "./motor3.mjs";
const {buildSync}=createRequire(process.env.ESB)("esbuild");
const srv=async root=>import("data:text/javascript;base64,"+Buffer.from(buildSync({stdin:{contents:'export * from "./ingest/widget.ts"; export * from "./_shared/presupuesto.ts";',resolveDir:path.join(root,"supabase/functions"),loader:"ts"},bundle:true,format:"esm",write:false}).outputFiles[0].text+"\n//"+root).toString("base64"));
const [,,PA,PB,N,S0]=process.argv, app={pub:await motor(PA),rama:await motor(PB)}, ed={hoy:await srv(PA)}; let sem=+(S0||7);
const rnd=()=>{ sem=(sem+0x6D2B79F5)|0; let t=Math.imul(sem^sem>>>15,1|sem); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }, uno=a=>a[Math.floor(rnd()*a.length)];
const mensual=(d,j)=>{ const o=[]; for(let i=0;i<20;i++){ const y=2025+Math.floor((7+i)/12), m=(7+i)%12+1; o.push(ymd(num(y,m,Math.min(d,F(y,m)))+Math.round((rnd()*2-1)*j))); } return o; };
const real=Date.now, cta={}, casos=[], ap=k=>cta[k]=(cta[k]||0)+1, ej={};
function una(M,E,s,hoy,lim,compra){
  const t=ms(...hoy,11), c=M.c; let ini, w; M.mide(s,t); // deja el reloj del motor en `t`
  Date.now=()=>t; try{
    ini=c.dashboardBudgetStats(s); const pay=c.budgetPaydayOf(s,t), anc=pay?c.keyOfExpense(pay.inc):"", b=c.widgetBankOf(s);
    w=c.widgetPeriodOf(ini,anc,c.widgetScopeOf(s,ini,anc,b&&b.ent));
  }finally{ Date.now=real; }
  const rows=s.expenses.map(e=>({id:e.id,fecha:e.date,importe:e.amount,cat:e.category,source:e.source,comercio:e.merchant})).concat([{id:"compra",fecha:new Date(t-6e4).toISOString(),importe:compra,cat:"super",source:"macrodroid",comercio:"Compra sintética"}]);
  const d={}; let r; Date.now=()=>t; try{ r=E.widgetSnapshot(Object.assign({},s,{widgetPeriod:w}),rows,t,{id:"compra",event:"e1",key:"k1"},undefined,d); }finally{ Date.now=real; }
  const desde=E.inicioDeMesMs(t), vis=E.filasComoLaApp(rows.filter(f=>Date.parse(f.fecha)>=desde),[]), st=E.statsDelMes(vis,s,desde), sin=vis.filter(f=>!(f.importe<=-200&&f.cat!=="bizum"));
  const cIn=E.statsDelMes(sin,{...s,settings:{...s.settings,gTotalMode:"net"}},desde), av=f=>{ const a=E.alertaDePresupuesto(compra,true,f,{budget:st.budget,against:Math.max(0,cIn.against)}); return a?a.kind:"-"; };
  const c1=c.dashboardBudgetStats({...s,expenses:s.expenses.concat({id:"compra",date:new Date(t-6e4).toISOString(),amount:compra,category:"super",source:"macrodroid",merchant:"Compra sintética",ent:"sabadell"})});
  Date.now=real;
  return {app:Math.round(ini.budget*100)===lim?"bien":"mal",r:r?(Math.round(r.budget*100)===lim?"límite bien":"límite MAL"):"sin foto: "+d.motivo,b:[ini.budget,r&&r.budget],aviso:av(r),
    verdad:av({budget:lim/100,against:ini.against+compra,againstDelta:compra,counts:1}),iguala:!r||Math.round(r.budget*100)===Math.round(ini.budget*100),mes:[st.budget,cIn.against,ini.against],w,r0:r};
}
for(let i=0;i<+N;i++){
  let ab=mensual(uno([1,5,10,25,27,28,29,30,31]),uno([0,2,3])); const t=num(2026,2,1)+Math.floor(rnd()*395), hoy=ymd(t); ab=ab.filter(k=>num(...k)<=t); if(rnd()<.15) ab.pop(); if(!ciclos(ab,hoy).length) continue;
  const d={id:"d1",name:"Préstamo sintético",value:128000,monthly:640,months:200,day:uno([1,5,10,15,20,25,27,28,29,30,31]),asOf:2025*12,account:"sabadell",restarPres:rnd()<.8};
  const u=ab[ab.length-1], g=[], porDia=uno([5,15,30,45]); for(let k=num(...hoy)-35;k<=num(...hoy);k++) if(rnd()<.6) g.push({id:'g'+k,date:new Date(ms(...ymd(k),9)).toISOString(),amount:porDia,category:'super',merchant:'Super '+k,ent:'sabadell',source:'ob:sabadell'}); const compra=uno([20,60,140]);
  const mk=()=>estado([],{debts:[{...d}]},ab.map(nom).concat(g)), lim=debeEstado(mk(),ab,hoy).lim, x={}; ap("filas");
  for(const a of ["pub","rama"]) for(const e of ["hoy"]) x[a+"/"+e]=una(app[a],ed[e],mk(),hoy,lim,compra);
  for(const k in x) ap("app "+k.replace("/"," · servidor ")+" → "+x[k].r);
  const p=x["pub/hoy"], q=x["rama/hoy"]; ap("sin D2: "+p.r+" → "+q.r);
  if(p.r==="límite bien"&&q.r!=="límite bien"){ ap("PEOR sin D2"); ej.p=ej.p||JSON.stringify({hoy,ab:ab.slice(-3),d,x}); } if(q.r==="límite MAL"){ ap("rama enseña un límite falso"); ej.q=ej.q||JSON.stringify({hoy,ab:ab.slice(-3),d,x}); }
  if(!q.iguala) ap("PEOR el widget enseña otro límite que Inicio");
  if(p.aviso!==q.aviso){ ap("AVISO cambia: publicada "+(p.aviso===p.verdad?"bien":"mal")+", rama "+(q.aviso===q.verdad?"bien":"mal")); const k=p.aviso+" → "+q.aviso+" (debe "+q.verdad+")"; ap("  aviso "+k); if(p.aviso===p.verdad&&!ej.av) ej.av=JSON.stringify({hoy,ab:ab.slice(-2),compra,d,k,pub:p.mes,rama:q.mes,lim}); } else { ap("aviso igual"); if(q.r!=="límite bien") ap("  «—» y aviso igual: "+p.aviso+" (debe "+q.verdad+")"); else ap("  número y aviso: "+p.aviso); }
  if(q.r!=="límite bien"){ ap("filas «—»"); ap("  «—»: aviso publicada "+(p.aviso===p.verdad?"bien":"mal")+", rama "+(q.aviso===q.verdad?"bien":"mal")); if(casos.length<200) casos.push({ini:q.w,rama:null,pub:p.r0}); }
  else if(casos.length<400&&i%20===0) casos.push({ini:q.w,rama:q.r0,pub:p.r0});
}
console.log(cta,ej);

if(process.env.CASOS) (await import("node:fs")).writeFileSync(process.env.CASOS,JSON.stringify(casos));
process.exit(Object.keys(cta).some(k=>k.startsWith("PEOR")||k==="rama enseña un límite falso")?1:0);
