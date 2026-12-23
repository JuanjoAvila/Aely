// Tope de 500 contra la 335 REAL. node tope.mjs <arbol 335> <arbol nuevo>
process.env.TZ="Europe/Madrid"; import fs from "node:fs"; import {pathToFileURL} from "node:url";
const [,,RV,RN]=process.argv, T=Date.parse("2026-11-28T11:00:00Z"), J=x=>JSON.parse(JSON.stringify(x));
const {loadPureLogic}=await import(pathToFileURL(RN+"/scripts/load-pure-logic.mjs"));
const carga=R=>{const lee=f=>fs.readFileSync(R+"/"+f,"utf8").replace(/\r\n/g,"\n");const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));c.Date=class extends Date{constructor(...a){super(...(a.length?a:[T]));}static now(){return T;}};return c;};
const V=carga(RV),N=carga(RN);
const esC=g=>/^expense-account\|%5B[^|]*\|/.test(g.banco)&&JSON.parse(decodeURIComponent(g.banco.split("|")[1])).length>2;
const fir=g=>[g.avisoId||"",g.aviso,g.banco].join("\u0001"), siem=l=>(l||[]).filter(g=>!esC(g)), comp=l=>(l||[]).filter(esC);
// Desde el pedido 10: el tope es para lo que no es respuesta, y sale lo de fecha de cargo más vieja. Lo que falte frente a la publicada tiene que ser más viejo que todo lo que queda sin hora.
const dia=(c,g)=>c.bankDeletionLegacyKey(g).slice(0,10), malFuera=(v,w)=>{ const t=new Set(w.map(fir)), f=siem(v).filter(g=>!t.has(fir(g))); if(!f.length) return []; const q=siem(w).filter(g=>!(g.at>1)).map(g=>dia(N,g)).sort()[0]; return siem(w).length===500 ? f.filter(g=>!(g.at>1)&&dia(N,g)>q) : f; };
let mal=0,n=0; const cuenta={}; const falla=(q,...x)=>{mal++;cuenta[q]=(cuenta[q]||0)+1;if(cuenta[q]<=3)console.log("MAL",q,...x);};
let sem=7; const rnd=k=>{sem=(sem*1103515245+12345)&0x7fffffff;return sem%k;};
// Un «es el mismo» sobre un apunte a mano (tipo 0), una noti (1), un borrado (2), o un emparejado con hora (3)
const accion=(i,tipo,acc,ref,dia)=>({i,tipo,acc,ref,dia});
const hace=(c,l,a)=>{const d="2026-"+String(1+a.dia%11).padStart(2,"0")+"-"+String(1+a.dia%28).padStart(2,"0")+"T10:00:00.000Z";
 const x={id:"m"+a.i,date:d,amount:1+a.i,merchant:"Apunte "+a.i,category:"otros",ent:"sabadell",source:a.tipo===1?"wallet":"manual"}, b={id:"b"+a.i,date:d,amount:1+a.i,merchant:"Cargo "+a.i,category:"otros",ent:"sabadell",source:"ob",extId:a.ref,obAcc:a.acc,possibleDup:true,possibleDupOf:x.id};
 if(a.tipo===2) return c.pushGemelos(l,[c.bankDeletionLink({...b,obAcc:undefined})]);
 if(a.tipo===3) return c.pushGemelos(l,[Object.assign(c.gemeloDe(x,b),{auto:true,ent:"sabadell",at:T-a.dia*1000,separado:!!(a.i%2)})]);
 return c.resolvePossibleDup({...c.buildEmpty(),expenses:[x,b],gemelos:l},b.id,true).gemelos;};
const relleno=(k,mas="h")=>Array.from({length:k},(_,i)=>({aviso:"2025-01-01|1|Aviso"+i+"|"+mas+i,banco:"2025-01-01|1|Banco"+mas+i,avisoId:mas+i}));
// 1. un móvil: 498..501 y todas con complemento
for(const k of [0,1,250,251,498,499,500,501,700]) for(const como of ["viejos","todos"]){ let v=como==="viejos"?relleno(k):[],w=J(v);
 const ac=[...(como==="todos"?Array.from({length:k},(_,i)=>accion(i,0,"ES1","r"+i,i)):[]),accion(9001,0,"ES1","z",330),accion(9002,1,"ES1","y",331),accion(9003,0,"ES2","x",332)];
 for(const a of ac){v=J(hace(V,v,a));w=J(hace(N,w,a));}
 n++; if(malFuera(v,w).length||v.length!==siem(w).length) falla("1 pierde",k,como,v.length,siem(w).length); if(siem(w).length>500) falla("1 tope",k,como,w.length); }
// 2. azar: varios móviles, unas veces la nueva y otras la 335 en medio. Lado a lado con TODOS en la 335.
for(const flota of [["N","N"],["N","V"],["V","N"],["N","V","N"],["N","N","V"]]) for(let s=0;s<40;s++){
 const k0=[480,490,495,498,499,500][rnd(6)], ini=relleno(k0); const re=flota.map(()=>J(ini)), pu=flota.map(()=>J(ini)); let nr=J(ini),np=J(ini),id=0;
 for(let p=0;p<30;p++){ const q=rnd(flota.length), c=flota[q]==="N"?N:V;
  if(rnd(3)){ const a=accion(rnd(5)?id++:rnd(id+1),rnd(4),["ES1","ES2"][rnd(2)],"r"+rnd(3),rnd(300)); re[q]=J(hace(c,re[q],a)); pu[q]=J(hace(V,pu[q],a)); }
  else { re[q]=J(c.fusionarGemelos(re[q],nr)); pu[q]=J(V.fusionarGemelos(pu[q],np)); nr=J(re[q]); np=J(pu[q]); }
  n++; const f=malFuera(pu[q],re[q]); if(f.length){falla("2 pierde "+flota.join(""),s,p,k0,f.length,f[0].banco);break;}
  if(siem(re[q]).length>500){falla("2 tope",siem(re[q]).length);break;} } }
// 3. la unión en el tope: mismos complementos en los dos órdenes, repetida no cambia, y ninguna decisión cruzada a medias
for(const k of [490,496,497,498,499,500]) for(let s=0;s<30;s++){ let A=relleno(k),B=J(A); const m=rnd(12)+1;
 for(let i=0;i<m;i++){const d=rnd(4)?i:rnd(3); A=J(hace(N,A,accion(i,0,"ES1","r",d))); B=J(hace(N,B,accion(i,0,"ES2","r",d)));}
 let ab=J(N.fusionarGemelos(A,B)),ba=J(N.fusionarGemelos(B,A)); const o=l=>JSON.stringify(comp(l).map(fir).sort()); n++;
 if(o(ab)!==o(ba)) falla("3 orden",k,m); if(N.fusionarGemelos(ab,ba)!==ab&&siem(ab).length<500) falla("3 repetida cambia",k,m);
 const x2=J(N.fusionarGemelos(ab,ba)); if(N.fusionarGemelos(x2,ba)!==x2) falla("3 sigue cambiando",k,m);
 const por={}; comp(ab).forEach(g=>por[g.avisoId]=(por[g.avisoId]||0)+1); if(Object.values(por).some(x=>x!==2)) falla("3 a medias",k,m); }
console.log("comprobaciones",n,"mal",mal,JSON.stringify(cuenta)); process.exit(mal?1:0);
