// Cruce dividendo × «No es este recibo», 4.26.331 contra 4.26.332, con las funciones reales. Datos inventados.
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,num,uuid,fila,quien,pares,propone,AHORA} from "./lib2.mjs";
const V=await arbol(process.argv[4]||"E:/wt-beta-331"), N=await arbol(process.argv[5]||"E:/wt-beta-332"), D=V, LARGO=+(process.argv[2]||3), AZAR=+(process.argv[3]||400);
const Y=2026,M=12,HOY=22,X=25;
const REC={ninguno:null, igual:{name:"Luz Ejemplo",amount:X}, movimiento:{name:"Movimiento",amount:X}, movCompartido:{name:"Movimiento",amount:X/2,bankAmount:X}, luzCompartida:{name:"Luz Ejemplo",amount:X/2,bankAmount:X}};
const ACC=["siS","siE","catS","catE","normS","normE","noS","noE","rnoS","rsiS","rnoM","rsiM","linkS","borraS","borraE","deshaz","sinc"];
const semilla=(rec,man,ext)=>{
  const f=[NOM,CAFE,AVISO,E(1,X),S(2,X,"2026-12-22")];
  if(man) f.push(fila(3,"2026-12-22",X,man,"otros",{source:"manual",obName:undefined,status:undefined}));
  if(ext) f[4].extId="t2";
  const c={accounts:[{id:"cx",ent:"caixabank",role:"ambos",value:1000},{id:"tr",ent:"trade_republic",role:"ambos",spendFrom:true,value:900,rewardInv:"f1"}]};
  if(rec) c.fixed=[Object.assign({id:"r1",day:22,freq:"mes",account:"trade_republic"},rec)];
  if(ext) c.bankTx=[{ent:"trade_republic",id:"t2",date:"2026-12-22",amount:X,merchant:"Movimiento",status:"BOOK"}];
  return estado(f,c); };
// Toca lo que la app OFRECE. T e I: lo último que la persona dijo de la salida y de la entrada ("inv" o "norm"). `guia`: los pasos del
// candidato con lo que hizo cada uno; las otras versiones repiten la misma intención con los botones que tenían.
const corre=(c,s0,sec,guia)=>{
  c.__ahora=AHORA; const m=movil(c,copia(s0)); m.sinc(); let d={T:"norm",I:"norm",compra:false,veto:false,vetoM:false}; const pasos=[]; let antes=null;
  const div=c.dividendoReinvertido, par=()=>{ const T=m.f(2); return !!(div&&T&&div(T,m.state)); }, duda=n=>!!(c.dividendoPosible&&m.f(n)&&c.dividendoPosible(m.f(n),m.state));
  const pone=r=>{ if(r&&r.state){ m.state=r.state; return true; } return false; }, f=()=>(m.state.fixed||[])[0];
  sec.forEach((a,i)=>{ c.__ahora+=60000; const t=c.__ahora, T=m.f(2), I=m.f(1), H=m.f(3); let hizo="";
    const ofrece=n=>duda(n)||!!(c.dividendoDescartado&&m.f(n)&&c.dividendoDescartado(m.f(n),m.state));
    // El botón de la ficha (si*) y la lista de categorías (cat*, norm*) son cosas distintas: solo el botón dice «son un dividendo».
    if(a==="siS"||a==="siE"){ const n=a==="siS"?2:1;
      if(guia?guia[i]&&m.f(n):m.f(n)&&ofrece(n)){ hizo="par"; if(div) m.div(n); else [1,2].forEach(q=>{ if(m.f(q)&&m.f(q).category!=="inversion") m.cat(q,"inversion"); }); d.T=d.I="inv"; d.junta=true; } }
    else if(a==="catS"||a==="catE"){ const n=a==="catS"?2:1, x=m.f(n); if(guia?guia[i]&&x:x&&x.category!=="inversion"){ hizo="solo"; if(x.category!=="inversion") m.cat(n,"inversion"); d[n===2?"T":"I"]="inv"; d.junta=false; if(n===2&&!I) d.compra=true; } }
    else if(a==="normS"||a==="normE"){ const n=a==="normS"?2:1, x=m.f(n); if(guia?guia[i]&&x:x&&x.category==="inversion"){ hizo=d.junta?"par":"solo"; m.cat(n,n===2?"otros":"ingreso"); if(d.junta){ if(!div&&m.f(3-n)&&m.f(3-n).category==="inversion") m.cat(3-n,n===2?"ingreso":"otros"); d.T=d.I="norm"; } else d[n===2?"T":"I"]="norm"; d.junta=false; } }
    else if(a==="noS"||a==="noE"){ if(guia?guia[i]&&T&&I:T&&I&&(par()||duda(2))){ hizo="no"; if(div) m.no(a==="noS"?2:1); else { if(T.category==="inversion") m.cat(2,"otros"); if(I.category==="inversion") m.cat(1,"ingreso"); } d.T=d.I="norm"; d.junta=false; } }
    else if(a==="rnoS"&&T&&f()){ const r=T.reciboId?c.quitarCargoDeRecibo(m.state,T.id,t):(c.reciboSinMarca(T,m.state)?c.quitarPagoDelExtracto(m.state,f(),T,Y,M,HOY,t):null); if(pone(r)) d.veto=true; }
    else if(a==="rsiS"&&T&&f()&&d.veto){ if(pone(c.reponerCargoDeRecibo(m.state,T.id,"r1",Y,M,HOY,null,t))) d.veto=false; }
    else if(a==="linkS"&&T&&f()&&!d.veto&&T.category!=="inversion"){ const l=c.linkFixedPayment(m.state,T.id,"r1",Y,M,HOY); if(l!==m.state) pone({state:c.marcarCargosEnlazados(l,Y,M,HOY,T.id).state}); }
    else if(a==="rnoM"&&H&&f()&&c.reciboSinMarca(H,m.state)){ if(pone(c.quitarPagoDelExtracto(m.state,f(),H,Y,M,HOY,t))) d.vetoM=true; }
    else if(a==="rsiM"&&H&&d.vetoM){ if(pone(c.reponerCargoDeRecibo(m.state,H.id,"r1",Y,M,HOY,null,t))) d.vetoM=false; }
    else if((a==="borraS"&&T)||(a==="borraE"&&I)){ const p=guia?guia[i]==="par":par(); hizo=p?"par":"solo"; antes=Object.assign({},d); m.borra(a==="borraS"?2:1); if(p){ d.T=d.I="norm"; d.junta=false; } }
    else if(a==="deshaz"&&m.ultimo&&antes){ m.deshaz(); d=Object.assign({},antes); }
    else if(a==="sinc") m.sinc();
    if(!/^(borra|sinc)/.test(a)) m.ultimo=null;
    pasos.push(hizo); });
  m.sinc(); m.sinc(); return {s:m.state,d,pasos}; };
const mira=(c,s,d,dd)=>{ const p=s.expenses.find(e=>num(e.id)===2), i=s.expenses.find(e=>num(e.id)===1), h=s.expenses.find(e=>num(e.id)===3), k=[], b=x=>c.expenseBucket(x,s);
  const f=(s.fixed||[])[0], paga=f&&c.reciboPagadoCon(c.fixedPaymentState(s,f,Y,M,HOY));
  if(p){ /* Enlazada a mano a un recibo sigue siendo su pago aunque luego la pase a Inversión: igual que en la 331. */ if(d.T==="inv"&&b(p)!=="neutra"&&!(p.reciboId&&!d.junta&&b(p)==="recibo")) k.push("salida dicha inversion y es "+b(p)); if(d.T==="norm"&&["cuenta","recibo"].indexOf(b(p))<0) k.push("salida real sin contar: "+b(p));
    if(d.T==="norm"&&dd.veto&&b(p)!=="cuenta") k.push("salida vetada del recibo y es "+b(p)); }
  if(i&&b(i)!==(d.I==="inv"?"neutra":"ingreso")) k.push("entrada dicha "+d.I+" y es "+b(i));
  if(p&&b(p)==="recibo"&&!p.reciboId&&paga!==c.fixedPaymentIdentity("trade_republic",p)) k.push("la salida es del recibo y el recibo no lo paga ella");
  if(p&&b(p)!=="recibo"&&f&&paga===c.fixedPaymentIdentity("trade_republic",p)) k.push("la salida es "+b(p)+" y el recibo se da por pagado con ella");
  if(h&&dd.vetoM&&b(h)!=="cuenta") k.push("lo apuntado, vetado, es "+b(h));
  if(p&&h&&b(p)==="recibo"&&b(h)==="recibo") k.push("dos filas para un solo recibo");
  if(!d.compra&&s.investments[0].shares!==10) k.push("compra participaciones sola: "+s.investments[0].shares);
  // La pareja y la propuesta, por sus IDs: nunca con la fila 3 ni con otra, y pareja solo si lo dijo con el botón.
  if(c===N){ const pa=pares(c,s), of=propone(c,s); if(pa.concat(of).some(x=>x[0]+x[1]!==3)) k.push("pareja o propuesta ajena "+quien(c,s)); if(pa.length!==(d.junta&&p&&i?2:0)) k.push("pareja "+JSON.stringify(pa)+" y dijo "+(d.junta?"si":"no")); if(pa.length&&of.length) k.push("apartada y propuesta a la vez"); if(of.length===1) k.push("propuesta coja"); }
  return k; };
const n={casos:0,"331 mal":0,"332 mal":0,PEOR:0,"PEOR y no en el dividendo solo":0,"dos moviles":0,"dos moviles, IDs":0,"pregunta y recibo a la vez":0}, ej={};
const apunta=(k,t)=>{ (ej[k]=ej[k]||{n:0,l:[]}).n++; if(ej[k].l.length<3) ej[k].l.push(t); };
// PARTE=i/n: la secuencia es la misma en todas; cada trozo prueba uno de cada n. La suma de casos tiene que dar 151.260.
const [PI,PN]=(process.env.PARTE||"0/1").split("/").map(Number); let vez=0;
const prueba=(rec,man,ext,sec)=>{ if(vez++%PN!==PI) return;
  const s0=semilla(REC[rec],man,ext), nuevo=corre(N,s0,sec), viejo=corre(V,s0,sec,nuevo.pasos), solo=corre(D,s0,sec,nuevo.pasos), q=[rec,man||"-",ext?"extracto":"-",sec.join(",")].join(" / ");
  const a=mira(N,nuevo.s,nuevo.d,nuevo.d), v=mira(V,viejo.s,nuevo.d,viejo.d), o=mira(D,solo.s,nuevo.d,solo.d); n.casos++; if(v.length) n["331 mal"]++; if(a.length){ n["332 mal"]++; a.forEach(x=>apunta((v.indexOf(x)>=0?"IGUAL ":o.indexOf(x)>=0?"PEOR, ya en el dividendo solo: ":"PEOR DEL CRUCE: ")+x,q)); if(a.some(x=>v.indexOf(x)<0)) n.PEOR++; if(a.some(x=>v.indexOf(x)<0&&o.indexOf(x)<0)) n["PEOR y no en el dividendo solo"]++; }
  const T=nuevo.s.expenses.find(e=>num(e.id)===2); if(T&&N.dividendoPosible(T,nuevo.s)&&N.expenseBucket(T,nuevo.s)==="recibo"){ n["pregunta y recibo a la vez"]++; apunta("pregunta y recibo a la vez",q); }
  // El otro móvil: mismas filas con otro id y sin lo que solo sabe el primero.
  const b=copia(nuevo.s); b.expenses.forEach(e=>{ delete e.catStale; delete e.catAckAt; if(num(e.id)<4) e.id="ffffffff-0000-4000-8000-"+String(num(e.id)).padStart(12,"0"); });
  const u=N.reciboNoUnion({reciboNo:[],reciboNoAt:{}},b), s2=N.reconcileObDupes(Object.assign({},b,u)).state;
  const cu=s=>JSON.stringify([1,2,3].map(i=>{ const e=s.expenses.find(x=>num(x.id)===i); return e?N.expenseBucket(e,s):null; }));
  if(quien(N,nuevo.s)!==quien(N,s2)){ n["dos moviles, IDs"]++; apunta("MOVIL B otra pareja o propuesta "+quien(N,nuevo.s)+" "+quien(N,s2),q); }
  if(cu(nuevo.s)!==cu(s2)){ n["dos moviles"]++; apunta("MOVIL B distinto "+cu(nuevo.s)+" "+cu(s2),q); }
};
const VAR=[]; for(const r of Object.keys(REC)) for(const man of [null,"Luz Ejemplo","Movimiento"]) for(const ext of [false,true]) VAR.push([r,man,ext]);
const secs=[[]]; let capa=[[]]; for(let i=0;i<LARGO;i++){ capa=capa.flatMap(s=>ACC.filter(a=>a!==s[s.length-1]).map(a=>s.concat(a))); if(i<LARGO) secs.push(...capa); }
const t0=Date.now(); for(const v of VAR) for(const s of secs) prueba(...v,s);
let z=7; const r=()=>{ z=(z*1103515245+12345)%2147483648; return z/2147483648; };
for(let i=0;i<AZAR;i++) for(const v of VAR) prueba(...v,Array.from({length:4+Math.floor(r()*5)},()=>ACC[Math.floor(r()*ACC.length)]));
console.log(JSON.stringify(n),"seg",(Date.now()-t0)/1000); for(const [k,x] of Object.entries(ej).sort()) console.log(x.n,k,"\n   ",x.l.join("\n    "));
process.exit(n.PEOR?1:0);
