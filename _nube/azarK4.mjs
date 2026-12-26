// node azarK4.mjs <base/> <nueva/> <semilla> <n> [q1,q2|todas] [--ver] [--iguales]: ventana que avanza y cambio que llega tarde. Referencia: la misma cartera con el cambio puesto desde el principio.
import {cargar,sincroniza} from "./cuadre.mjs";
const [,,RB,RN,SEM,N,QS,...OPS]=process.argv, VER=OPS.includes("--ver"), IGUALES=OPS.includes("--iguales"), SOLO=QS&&QS!=="todas"?new Set(QS.split(",").map(Number)):null, B=await cargar(RB), K=await cargar(RN), T={};
const suma=k=>{T[k]=(T[k]||0)+1;}, malos=[];
const rng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const R=rng(+SEM), pick=a=>a[Math.floor(R()*a.length)], FX={GBP:1.15,USD:.85,JPY:.006}, cl=v=>JSON.parse(JSON.stringify(v));
const D0=Date.parse("2026-09-10T00:00:00Z"), dia=n=>new Date(D0+n*864e5).toISOString().slice(0,10);
function cartera(){
  const cur=pick(["GBP","USD","JPY","EUR"]), mv=[], n=6+Math.floor(R()*16);
  for(let i=0;i<n;i++){ const cta=pick(["r","d","d"]), pend=R()<.25, d=Math.floor(R()*50);
    mv.push({i,cta,d,imp:+((1+R()*90)*(cta==="d"&&cur==="JPY"?150:1)).toFixed(cta==="d"&&cur==="JPY"?0:2)*(!pend&&R()<.1?-1:1),nom:"TIENDA "+i,pend,firme:d+1+Math.floor(R()*4),suelta:pend&&R()<.35,otraRef:R()<.6}); }
  if(IGUALES) mv.forEach((x,i)=>{ if(i%3===1) x.firme+=mv[i-1].d-x.d; if(i%3===1) ["cta","d","imp","nom"].forEach(k=>{x[k]=mv[i-1][k];}); });
  const syn=[]; let d=2+Math.floor(R()*5); while(d<64){ syn.push({d,corto:R()<.1,mudo:R()<.05,cad:R()<.04}); d+=1+Math.floor(R()*9); } syn.push({d:66},{d:67},{d:68});
  return {cur,mv,syn,llega:Math.floor(R()*(syn.length-2)),solape:pick([0,3,3,8])};
}
function links(C,y,desde){
  if(y.cad) return [{aspsp:"Revolut",ok:false,expired:true,accounts:[],transactions:[]}];
  const acc=k=>{ const cur=k==="d"?C.cur:"EUR",t=[]; C.mv.forEach(x=>{ if(x.cta!==k||x.d>y.d||x.d<desde) return; const pd=x.pend&&y.d<x.firme; if(x.suelta&&!pd) return;
      t.push({ext_id:"m"+x.i+(x.pend&&!pd&&x.otraRef?"b":""),date:dia(x.d),amount:x.imp,merchant:x.nom,note:"",card:true,status:pd?"PDNG":"BOOK"}); });
    return Object.assign({uid:"uid-"+k,iban:"ES00"+k,name:"CUENTA "+k,currency:y.mudo?null:cur,ok:true,balanceOk:!y.mudo,balances:y.mudo?[]:[{type:"CLBD",amount:500,currency:cur}],transactions:t,count:t.length},y.corto&&k==="d"?{truncated:true,readReason:"bank_cut"}:{}); };
  const a=["r","d"].map(acc); return [{aspsp:"Revolut",iban:"ES00r",ok:true,accountPhases:1,syncFrom:dia(desde),balances:a[0].balances,transactions:a[0].transactions,count:a[0].count,accounts:a}];
}
const ini=()=>({accounts:[{id:"ar",ent:"revolut",name:"Revolut",role:"diario",value:500,bankIban:"ES00r",spendFrom:true}],fixed:[],debts:[],oneoffs:[],expenses:[],bankTx:[],deleted:[],gemelos:[],investments:[],assets:[],aportaciones:[],obAccounts:[],budget:2000,flows:[],settings:{budgetCycle:false,expenseBanks:["revolut"],gTotalMode:"net",lang:"es"}});
const sube=(V,e)=>({id:e.id,fecha:e.date,importe:e.amount,comercio:e.merchant,cat:e.category,source:V.c.expenseSourceForCloud(e),importe_orig:e.origAmount,divisa:e.origCur,ob_name:e.obName});
// llega: en qué lectura aparece el cambio en cada móvil. El suelo es el del último acuse menos el solape, y el servidor pide siempre su ventana.
function corre(V,C,llegan){
  const S=llegan.map(ini), nube=new Map(); let cursor=-20;
  C.syn.forEach((y,k)=>{ V.reloj.ms=D0+y.d*864e5+18*36e5; const w=new Date(V.reloj.ms), mes=(Date.UTC(w.getUTCFullYear(),w.getUTCMonth(),1)-D0)/864e5-8;
    const quien=llegan.length===1?[0]:(C.turnos=C.turnos||C.syn.map(()=>R()<.5?[0,1]:pick([[0],[1]])))[k];
    const desde=Math.round(Math.min(mes,cursor-C.solape));
    quien.forEach(i=>{ const s=Object.assign({},S[i],{fxRates:k>=llegan[i]?Object.fromEntries(Object.entries(FX).map(([c,v])=>[c,v*(1+i*.01)])):{}});
      S[i]=cl(sincroniza(V,s,links(C,y,y.solo0?mes:desde))); });
    if(!y.cad&&!y.corto) cursor=y.d;
    if(llegan.length>1){ quien.forEach(i=>S[i].expenses.forEach(e=>nube.set(e.id,sube(V,e))));
      S.forEach((s,i)=>{ S[i]=cl(Object.assign({},s,{expenses:V.c.mergeExpensesFromCloud(s.expenses,cl([...nube.values()]).map(V.c.expenseFromRow),V.reloj.ms,V.c.expenseDeletedSet(s)).list})); }); }
  });
  return S;
}
const n=(s,x)=>s.expenses.filter(e=>e.merchant===x.nom&&!e.possibleDup).length;
const forma=s=>JSON.stringify([s.expenses.map(e=>{const o=Object.assign({},e);delete o.id;return o;}),s.bankTx]);
const fl=e=>[e.date.slice(0,10),e.merchant,e.amount,e.origCur?e.origAmount+e.origCur:"EUR",e.extId||"",e.source||"",e.obAcc||"",e.pending?"PEND":"",e.possibleDup?"posibleDup":"",e.id].join(" | ");
function ver(q,C,u,d){
  console.log("\n##### cartera",q,"moneda",C.cur,"cambio en la lectura",C.llega,"solape",C.solape,"\n syn",C.syn.map((y,k)=>k+":"+dia(y.d)+(y.corto?" corto":"")+(y.mudo?" mudo":"")+(y.cad?" cad":"")+" "+(C.turnos||[])[k]).join(", "));
  const f=s=>s.expenses.map(fl).map(l=>l.replace(/ \| [^|]*$/,""));
  const A=f(u.b),B2=f(u.k),KR=f(u.kref); console.log(" un movil: solo union"); A.filter(l=>!B2.includes(l)).forEach(l=>console.log("   - "+l)); console.log(" solo nueva"); B2.filter(l=>!A.includes(l)).forEach(l=>console.log("   + "+l+(KR.includes(l)?"   (= con cambio desde el inicio)":"   (NO sale con cambio desde el inicio)")));
  const eu=s=>s.expenses.filter(e=>!e.origCur).map(fl); console.log(" filas sin origCur, en orden: iguales como conjunto?",JSON.stringify(eu(u.b).map(l=>l.replace(/ \| [^|]*$/,"")).sort())===JSON.stringify(eu(u.k).map(l=>l.replace(/ \| [^|]*$/,"")).sort()));
  C.mv.forEach(x=>[0,1].forEach(i=>{ if(n(d.kk[i],x)>n(d.rr[i],x)&&n(d.kk[i],x)>n(d.bb[i],x)){ console.log(" DOBLE movil",i,JSON.stringify(x),dia(x.d),"firme",dia(x.firme)); [["union",d.bb],["nueva",d.kk],["ref",d.rr]].forEach(([t,S])=>S[i].expenses.filter(e=>e.merchant===x.nom).forEach(e=>console.log("   "+t+": "+JSON.stringify(e)))); } }));
}
// Las que el banco cobra de verdad (no las suelta): con compras identicas la referencia puede llevar una de mas.
const firmes=(C,x)=>C.mv.filter(m=>m.nom===x.nom&&!m.suelta).length;
for(let q=0;q<+N;q++){
  const C=cartera(); if(SOLO&&!SOLO.has(q)){ C.syn.forEach(()=>R()<.5?0:R()); continue; } suma("carteras");
  const b=corre(B,C,[C.llega])[0], k=corre(K,C,[C.llega])[0], ref=corre(B,C,[0])[0], kref=corre(K,C,[0])[0];
  if(forma(ref)!==forma(kref)){ suma("conCambioDesdeInicio_difieren"); malos.push(["ref",q]); }
  if(C.cur==="EUR"){ suma("eur"); if(forma(b)!==forma(k)){ suma("eur_difieren"); malos.push(["eur",q]); } }
  // Cuenta en euros de verdad (no «sin origCur»: en un dia mudo la union guarda 4175 JPY como 4175 euros): filas identicas y en orden.
  const enR=new Set(C.mv.filter(x=>x.cta==="r").map(x=>x.nom)), eur=s=>JSON.stringify(s.expenses.filter(e=>enR.has(e.merchant)).map(e=>{const o=Object.assign({},e);delete o.id;return o;}));
  if(eur(b)!==eur(k)){ suma("cuentaEnEuros_difieren"); malos.push(["cuentaEur",q]); }
  // Contra la verdad: importe del banco por su cambio (el segundo movil lleva un 1 % mas).
  if(C.cur!=="EUR") [["base",b],["nueva",k],["ref",ref]].forEach(([t,s])=>s.expenses.forEach(e=>{ const x=C.mv.find(m=>m.nom===e.merchant); if(!x||x.cta!=="d") return; suma(t+"_filasOtraMoneda");
    if(Math.abs(Math.abs(e.amount)-Math.abs(x.imp)*FX[C.cur])>.011+Math.abs(x.imp)*FX[C.cur]*.011){ suma(t+"_malConvertidas"); const igual=t==="nueva"&&b.expenses.some(f=>f.merchant===e.merchant&&f.extId===e.extId&&f.amount===e.amount); if(t==="nueva"&&!igual) suma("nueva_malConvertidas_noIgualQueBase"); if(t==="nueva"&&!igual) malos.push(["malConvertida",q,e.merchant,e.amount,x.imp+C.cur]); } }));
  C.mv.forEach(x=>{ if(x.cta!=="d"||C.cur==="EUR") return; suma("compras"); const nb=n(b,x),nk=n(k,x),nr=n(ref,x);
    if(nb<nr) suma("base_perdidas"); if(nb>nr) suma("base_dobles");
    const hay=Math.min(firmes(C,x),nr);
    if(nk<nr&&nk>=hay) suma("nueva_soltadasQueNoEntran"); else if(nk<hay){ suma("nueva_perdidas"); malos.push(["perdida",q,JSON.stringify(x),nk,nr]); }
    if(nk>nr){ suma("nueva_dobles"); malos.push(["doble",q,JSON.stringify(x),nk,nr]); }
    if(x.suelta&&nk>nb&&nk>nr) suma("resucitadas"); });
  const dos=[C.llega,0], bb=corre(B,C,dos), kk=corre(K,C,dos), rr=corre(B,C,[0,0]);
  if(VER) ver(q,C,{b,k,ref,kref},{bb,kk,rr});
  C.mv.forEach(x=>[0,1].forEach(i=>{ const nk=n(kk[i],x),nb=n(bb[i],x),nr=n(rr[i],x); suma("dos_vistas");
    if(nb<nr) suma("dos_base_perdidas"); if(nb>nr) suma("dos_base_dobles"); if(nk<Math.min(firmes(C,x),nr)){ suma("dos_nueva_perdidas"); malos.push(["dosPerdida",q,i,JSON.stringify(x),nk,nb,nr]); }
    if(nk>nr){ suma(nk>nb?"dos_nueva_dobles_nuevas":"dos_nueva_dobles_yaEnBase"); if(nk>nb) malos.push(["dosDoble",q,i,JSON.stringify(x),nk,nb,nr]); } }));
}
console.log("semilla",SEM,JSON.stringify(T)); malos.slice(0,12).forEach(m=>console.log(JSON.stringify(m)));
