// AZAR DEL 16: node azar16.mjs semilla segundos. Base contra nueva, día a día, contra un extracto y un sobre llevados aparte. Todo inventado.
import fs from "node:fs"; import {pathToFileURL} from "node:url"; import {execSync} from "node:child_process";
const B=process.argv[2]+"/",N=process.argv[3]+"/",imp=(r,p)=>import(pathToFileURL(r+p).href); process.argv.splice(2,2);
const {loadPureLogic}=await imp(N,"scripts/load-pure-logic.mjs");
const reloj={ms:0}; class FakeDate extends Date{ constructor(...a){ a.length?super(...a):super(reloj.ms); } static now(){ return reloj.ms; } }
const carga=(R,cambios)=>{ const L=p=>{ let t=fs.readFileSync(R+p,"utf8").replaceAll("\r\n","\n"); if(cambios&&p.endsWith("02-ui-shared.js")) cambios.forEach(([a,b])=>{ if(t.split(a).length!==2) throw Error("cambio: "+a); t=t.replace(a,()=>b); }); return t; }; const c=loadPureLogic(L("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(L("src/build-order.json")).map(f=>L("src/modules/"+f)).join("\n"))); c.Date=FakeDate; return c; };
const cb=carga(B),cn=carga(N,process.env.CAMBIA&&JSON.parse(process.env.CAMBIA));
let x=+process.argv[2]||1; const r=()=>{x=(x+0x6D2B79F5)|0;let t=Math.imul(x^x>>>15,1|x);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}, ent=(a,b)=>a+Math.floor(r()*(b-a+1)), si=p=>r()<p, de=l=>l[ent(0,l.length-1)];
const dia=n=>new Date(Date.UTC(2026,9,20)+n*864e5).toISOString().slice(0,10);
const TX=["REINTEGRO CAJERO 4B","RETIRADA DE EFECTIVO OF. 2231","CAJERO 0182 OF 11"];
function cartera(){
  const D=66,sobre0=de([0,5,20,45,100,300]),caj=[0,20,50,60,100,160,200][ent(1,6)],conSobre=si(.92),lleva=de(["siempre","a veces","nunca"]);
  let banco=ent(50000,900000),env=sobre0*100,k=0; const ex=[],cierres=[],real=[],pend=[]; const abre=de([0,.05,.2,.5,1]); let entradaRara=0;
  const fila=(o)=>ex.push(Object.assign({id:"x"+(k++),source:"ob",ent:"caixabank",category:"otros",extId:"e"+k,status:"BOOK"},o));
  for(let d=0;d<=D;d++){ const f=dia(d);
    if(d%30===5){ const n=ent(90000,250000); banco+=n; fila({date:f+"T12:00:00.000Z",amount:-n/100,merchant:"NOMINA TALLERES",category:"ingreso"}); }
    if(si(.35)){ const g=ent(150,9000); banco-=g; fila({date:f+"T12:00:00.000Z",amount:g/100,merchant:"SUPER SOL "+ent(1,9)}); }
    if(conSobre) pend.filter(p=>p.d===d).forEach(p=>{ env+=p.c; });
    if(si(.11)&&d>0){ const c=(si(.6)?caj:de([20,50,100,200]))*100; banco-=c; const m=de(TX), usa=conSobre&&(lleva==="siempre"||lleva==="a veces"&&si(.5)), t=si(.7)?0:ent(1,3);
      const boton=usa&&si(.25); fila({date:f+"T12:00:00.000Z",amount:c/100,merchant:m,category:si(.8)?"traspaso":"otros"});
      if(boton) ex.push({id:"m"+(k++),source:"manual",ent:"caixabank",category:"traspaso",merchant:"Cajero",date:f+"T10:00:00.000Z",amount:c/100});
      if(usa){ if(t&&d+t<=D) pend.push({d:d+t,c}); else if(!t) env+=c; } }
    if(conSobre&&si(.02)){ const c=de([20,50,100])*100; env+=c; entradaRara++; }
    if(conSobre&&env>1000&&si(.2)){ const g=ent(100,Math.min(env,4000)); env-=g; ex.push({id:"c"+(k++),source:"manual",ent:"efectivo",category:"bares",merchant:"BAR",date:f+"T13:00:00.000Z",amount:g/100}); }
    if(conSobre&&(si(abre))) cierres.push({day:f,value:env/100});
    real.push([f,banco+(conSobre?env:0)+pend.filter(p=>p.d>d).reduce((n,p)=>n+p.c,0)]); }
  return {hoy:dia(D),banco,env,conSobre,ex,cierres,real,lleva};
}
function serie(c,w){
  const s={accounts:[{id:"cx",ent:"caixabank",role:"diario",spendFrom:true,bankIban:"ES00SINTETICA",bankUid:"u1",value:0}].concat(w.conSobre?[{id:"sobre",ent:"efectivo",role:"fijos",value:0}]:[]),accountBalanceHistory:w.conSobre?{"acc:sobre":w.cierres}:{},settings:{expenseBanks:["caixabank"]},expenses:w.ex,obAccounts:[],gemelos:[],deleted:[],fixed:[],debts:[],oneoffs:[],flows:[],investments:[],goals:[],assets:[],budget:1000,bankTx:[]};
  const i=c.insumosSaldoGasto(s),o={injTR:i.injTR,spentByBank:i.spentByBank,paidNetByBank:i.paidNetByBank,roundup:i.roundup,monthlyInvest:i.monthlyInvest};
  s.accounts=s.accounts.map(a=>({...a,value:Math.round(((a.ent==="efectivo"?w.env:w.banco)/100-c.saldoCuentaMostrada(a,o))*100)/100}));
  const liquid=s.accounts.reduce((n,a)=>n+c.saldoCuentaMostrada(a,o),0); c.netWorthSeries.cache=[];
  return Object.fromEntries(Array.from(c.netWorthSeries(s,{today:w.hoy,liquid,invested:0,debtTotal:0,balanceInputs:{...i,roundupThisMonth:i.roundup,monthlyInvestThisMonth:i.monthlyInvest}}),p=>[p.day,Math.round(p.value*100)]));
}
const fin=performance.now()+1000*(+process.argv[3]||15),R={carteras:0,distintas:0,mejor:0,peor:0,igual:0,diasMejor:0,diasPeor:0,errB:0,errN:0,hoyDistinto:0,peorMax:0},ej=[];
const TOPE=+process.env.CARTERAS||0;
while(TOPE?R.carteras<TOPE:performance.now()<fin){ const w=cartera(); reloj.ms=Date.parse(w.hoy+"T18:00:00Z"); const b=serie(cb,w),n=serie(cn,w); R.carteras++; if(b[w.hoy]!==n[w.hoy]) R.hoyDistinto++;
  let eb=0,en=0,dp=0,dm=0,dpc=0; const c0=w.cierres[0]?w.cierres[0].day:'9'; w.real.forEach(([d,v])=>{ if(b[d]==null&&n[d]==null) return; const p=Math.abs((b[d]??0)-v),q=Math.abs((n[d]??0)-v); eb+=p;en+=q; if(q>p+1){ dp++; if(d>=c0) dpc++; } else if(p>q+1) dm++; });
  if(!dp&&!dm){ R.igual++; continue; } R.distintas++; R.errB+=eb; R.errN+=en; R.diasMejor+=dm; R.diasPeor+=dp; R.diasPeorConCierre=(R.diasPeorConCierre||0)+dpc; if(dpc&&ej.length<3&&process.argv.includes('--cierre')) ej.push({w,b,n,eb,en}); const salto=q=>w.real.reduce((t,[d,v],i)=>{ if(!i) return t; const a=w.real[i-1]; return q[d]==null||q[a[0]]==null?t:t+Math.abs(q[d]-q[a[0]]-(v-a[1])); },0), sb=salto(b), sn=salto(n); R.saltoB=(R.saltoB||0)+sb/100; R.saltoN=(R.saltoN||0)+sn/100;
  if(en>eb+5){ R.peor++; if(sn>sb+1) R.peorTambienEnSaltos=(R.peorTambienEnSaltos||0)+1; const q=w.cierres.length?'peorConCierres':'peorSinCierres'; R[q]=(R[q]||0)+1; if(en-eb>R.peorMax) R.peorMax=en-eb; if(ej.length<(+process.env.EJ||3)&&!process.argv.includes('--cierre')&&!process.argv.includes('--salto')) ej.push({w,b,n,eb,en}); } else R.mejor++; if(sn>sb+1){ R.saltoPeor=(R.saltoPeor||0)+1; if(process.argv.includes('--salto')&&ej.length<3) ej.push({w,b,n,eb,en}); } }
R.errB=(R.errB/100).toFixed(0);R.errN=(R.errN/100).toFixed(0);R.peorMax/=100; console.log("semilla",process.argv[2],JSON.stringify(R));
if(process.argv.includes("--ej")) ej.forEach(e=>{ console.log("---",e.w.lleva,e.eb/100,e.en/100); console.log("cierres",e.w.cierres.map(p=>p.day.slice(5)+" "+p.value).join(", ")); console.log("saques",e.w.ex.filter(q=>/CAJERO|Cajero|EFECTIVO/.test(q.merchant)).map(q=>q.date.slice(5,10)+" "+q.amount+" "+q.source).join(", ")); console.log("dif b/n",e.w.real.map(([d,v])=>d.slice(5)+" "+(e.b[d]-v)/100+"/"+(e.n[d]-v)/100).join("; ")); });
