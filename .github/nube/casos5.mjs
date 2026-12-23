// Dividendo aceptado sin saber la cuenta, y el banco la aporta después (filas 92-112 de tabla-dividendo.md). `debe` escrito a mano. Datos inventados.
// Uso: node casos5.mjs <árbol>   Compara IDs de pareja y de propuesta, categorías, los cuatro totales, que se quede quieto y que lo guardado siga guardado.
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,nubeDe,mide,cats,pares,propone,num,AHORA} from "./lib2.mjs";
const c=await arbol(process.argv[2]), q=()=>new Promise(r=>setImmediate(r)), x=0.47, T1="TR-001", T2="TR-002"; let mal=0, n=0, pasadas=0;
const orden=l=>JSON.stringify(l.slice().sort((a,b)=>a[0]-b[0])), P=[[1,2],[2,1]], PAR={p:P,o:[],c:"1:inversion 2:inversion",m:"15.1/1500/1484.9/10"}, CTA={p:[],o:[],c:"1:ingreso 2:otros",m:"15.57/1500.47/1484.9/10"};
const foto=m=>({p:orden(pares(c,m.state)),o:orden(propone(c,m.state)),c:cats(m.state).split(" ").sort().join(" "),m:Object.values(mide(c,m.state)).join("/")});
const frases=s=>(s.reciboNo||[]).filter(k=>k.includes("|dividendo|"));
const viejas=(...os)=>os.forEach(o=>{ const f=k=>{ if(!k.includes("|dividendo|")) return k; const i=k.indexOf("["); return k.slice(0,i)+JSON.stringify(JSON.parse(k.slice(i)).map(y=>Array.isArray(y)?y.slice(0,2):y)); }; if(o.reciboNo){ o.reciboNo=o.reciboNo.map(f); o.reciboNoAt=Object.fromEntries(Object.entries(o.reciboNoAt||{}).map(([a,b])=>[f(a),b])); } });
/* k.acc: cuenta que llega de cada fila. antes(A,nube): entre el SÍ y la cuenta. luego(A,B,nube): después. debe: lo que han de acabar enseñando los dos. */
async function fila(id,t,k){ const fallos=[]; for(const ref of [0,1]) for(const ids of [0,1]) for(const v2 of [0,1]) for(const via of ["","reinicio","slim"]) for(const primero of ["B","A"]){
 if(k.solo&&!k.solo({ref,ids,v2,via})) continue; pasadas++; c.__ahora=AHORA;
 const que=[ref?"ref antes":"sin ref",ids?"ids distintos":"",v2?"2 campos":"",via,primero+" lee antes"].filter(Boolean).join(", "), con=f=>ref?{...f,extId:"tr-"+num(f.id)}:f;
 const s=estado([NOM,CAFE,AVISO].concat([E(1,x),S(2,x)].concat(k.mas||[]).map(con)),k.estado), nube=nubeDe(s), A=movil(c,copia(s),nube), h=[];
 A.sinc(); if(k.di) await k.di(A); else A.div(1); await q(); A.sinc();
 if(k.antes){ await k.antes(A,nube); await q(); A.sinc(); }
 if(v2) viejas(A.state,nube.blob);
 const dichas=frases(A.state), sabe=l=>{ l.forEach(f=>{ const a=(k.acc||{})[num(f.id)]; if(a){ f.obAcc=a; f.extId="tr-"+num(f.id); } }); };
 // La cuenta la trae el banco a las MISMAS filas de la nube.
 sabe(nube.filas); if(k.nube) k.nube(nube);
 if(ids) nube.filas.forEach(e=>{ if(num(e.id)<8) e.id="ffffffff"+e.id.slice(8); });
 const B=movil(c,estado([NOM,CAFE,AVISO],k.estado),nube);
 const vuelve=()=>{ if(via) B.state=copia(via==="slim"?Object.assign(c.slimForCloud(B.state),{expenses:[NOM,CAFE,AVISO],bankTx:[]}):B.state); };
 if(k.aparte) await k.aparte(A,B,nube,h,{ref,ids,v2});
 else{ const lee=primero==="B"?[B,B,A,B,A]:[A,B,B,A]; lee.forEach(m=>m.sinc()); vuelve(); B.sinc(); }
 if(k.luego){ await k.luego(A,B,nube,h,{ref,ids,v2}); await q(); [A,B,A,B].forEach(m=>m.sinc()); }
 for(const [m,nom] of [[A,"A"],[B,"B"]]){ let d=typeof k.debe==="function"?k.debe({ref,ids,v2,nom}):k.debe; if(!d) continue;
  // Con otro id, sin referencia y lo dicho sin cuenta no se afirma que sea la pareja: conserva la categoría, sin rótulo.
  if(d===PAR&&nom==="B"&&ids&&(v2?ref||Object.keys(k.acc).length:!ref&&Object.keys(k.acc).length)) d={...PAR,p:[]};
  const f=foto(m); for(const z of ["p","o","c","m"]) if(d[z]!=null&&f[z]!==(typeof d[z]==="string"?d[z]:orden(d[z]))) h.push(nom+" "+z+" "+f[z]); if(d.o&&k.pulsa!==0&&f.o==="[]"&&f.p==="[]"){ /* nada que pulsar */ }
  const ya=foto(m); let r=0; for(let i=0;i<3;i++) r=m.sinc(); if(r||JSON.stringify(foto(m))!==JSON.stringify(ya)) h.push(nom+" no se queda quieto ("+r+")"); }
 const hay=new Set(frases(A.state)); if(dichas.some(y=>!hay.has(y))) h.push("se ha borrado algo dicho");
 if(h.length) fallos.push(que+": "+h.join(" · "));
 } n++; if(fallos.length) mal++; console.log(fallos.length?"MAL":"bien",id,t,fallos.length?"\n     "+fallos.slice(0,3).join("\n     ")+"\n     ... "+fallos.length:""); }
const D={1:T1,2:T2};
await fila("92","no llega ninguna cuenta",{acc:{},debe:PAR});
await fila("93","llega la de la entrada y no la de la salida",{acc:{1:T1},debe:PAR});
await fila("93b","llega la de la salida y no la de la entrada",{acc:{2:T1},debe:PAR});
await fila("94","llegan las dos y son la misma",{acc:{1:T1,2:T1},debe:PAR});
await fila("95","llegan las dos y son distintas",{acc:D,debe:CTA});
await fila("95b","distintas, y llegan de una en una",{acc:{1:T1},luego:(A,B,nube)=>{ nube.filas.forEach(f=>{ if(num(f.id)===2){ f.obAcc=T2; f.extId="tr-2"; } }); },debe:CTA});
await fila("96","B lee la cuenta y A sigue sin releer: A no lo sabe y no cambia; al leer, igual que B",{acc:D,aparte:async(A,B,nube,h)=>{ A.red=false; A.sinc(); B.sinc(); B.sinc(); if(foto(A).p!==orden(P)) h.push("A sin red cambia"); if(foto(B).m!==CTA.m) h.push("B "+foto(B).m); A.red=true; A.sinc(); B.sinc(); },debe:CTA});
await fila("96b","lo mismo, y sin red A dice que no y otra vez que sí",{acc:D,aparte:async(A,B,nube)=>{ A.red=false; B.sinc(); A.no(1); await q(); A.div(1); await q(); A.red=true; A.sinc(); B.sinc(); A.sinc(); B.sinc(); },debe:CTA});
await fila("97","cambio de fecha antes de saberse, distintas",{acc:D,antes:A=>A.fecha(1,"2026-12-21"),debe:CTA});
await fila("97b","cambio de fecha después de saberse, distintas",{acc:D,luego:A=>A.fecha(1,"2026-12-21"),debe:o=>o.nom==="A"?CTA:{...CTA,m:null}});
await fila("97c","cambio de fecha antes de saberse, la misma",{acc:{1:T1,2:T1},antes:A=>A.fecha(1,"2026-12-21"),debe:{...PAR,p:null}});
for(const [id,acc] of [["97d",{1:T1}],["97e",{2:T1}]]) await fila(id,"cambio de fecha antes de saberse, y solo llega la de la "+(acc[1]?"entrada":"salida"),{acc,antes:A=>A.fecha(1,"2026-12-21"),debe:{...PAR,p:null}});
await fila("98","la salida puesta en Súper antes de saberse, distintas",{acc:D,antes:A=>A.cat(2,"super"),debe:{p:[],o:[],c:"1:ingreso 2:super",m:"15.57/1500.47/1484.9/10"}});
await fila("98b","la salida puesta en Súper después de saberse, distintas",{acc:D,luego:(A,B)=>B.cat(2,"super"),debe:{p:[],o:[],c:"1:ingreso 2:super",m:"15.57/1500.47/1484.9/10"}});
await fila("98c","la salida llega en Súper de la nube, sin que conste quién: distintas",{acc:D,nube:nu=>nu.filas.forEach(f=>{ if(num(f.id)===2) f.category="super"; }),debe:{p:[],o:[],c:"1:ingreso 2:super",m:"15.57/1500.47/1484.9/10"}});
await fila("99","la entrada puesta en Inversión a mano después de saberse que son distintas: manda él",{acc:D,luego:(A,B)=>B.cat(1,"inversion"),debe:{p:[],o:[],c:"1:inversion 2:otros",m:"15.57/1500/1484.43/10"}});
await fila("100","dijo que no; se sabe que son distintas: el botón no vuelve",{acc:D,di:async A=>{ A.div(1); await q(); A.no(1); },debe:CTA});
await fila("100b","dijo que no; son la misma: el botón sigue",{acc:{1:T1,2:T1},di:async A=>{ A.div(1); await q(); A.no(1); },solo:o=>!o.ids,debe:{...CTA,o:P}});
const CUATRO=[E(3,x,"2026-12-22",2),S(4,x,"2026-12-22",2)], C4={1:T1,2:T2,3:T2,4:T1};
await fila("101","dos parejas iguales, SÍ a 1/2; se sabe que son 1/4 y 2/3: se ofrecen las buenas",{mas:CUATRO,acc:C4,debe:o=>o.nom==="B"&&o.ids&&(!o.ref||o.v2)?{p:[],c:"1:ingreso 2:otros 3:ingreso 4:otros",m:"16.04/1500.94/1484.9/10"}:{p:[],o:[[1,4],[4,1],[2,3],[3,2]],c:"1:ingreso 2:otros 3:ingreso 4:otros",m:"16.04/1500.94/1484.9/10"}});
await fila("101b","lo mismo y acepta 1/4: esa queda, y 2/3 se sigue preguntando",{mas:CUATRO,acc:C4,luego:A=>{ if(!A.f(1)) return; A.div(1); },debe:o=>o.nom==="A"?{p:[[1,4],[4,1]],o:[[2,3],[3,2]],c:"1:inversion 2:otros 3:ingreso 4:inversion",m:"15.57/1500.47/1484.9/10"}:{p:[[1,4],[4,1]],c:"1:inversion 2:otros 3:ingreso 4:inversion",m:"15.57/1500.47/1484.9/10"}});
await fila("101c","SÍ a las dos, 1/2 y 3/4, y las dos estaban cruzadas",{mas:CUATRO,acc:C4,di:async A=>{ A.div(1); await q(); A.div(3); },debe:{p:[],c:"1:ingreso 2:otros 3:ingreso 4:otros",m:"16.04/1500.94/1484.9/10"}});
await fila("101d","SÍ a las dos y cada una es de su cuenta: no cambia nada",{mas:CUATRO,acc:{1:T1,2:T1,3:T2,4:T2},di:async A=>{ A.div(1); await q(); A.div(3); },debe:{c:"1:inversion 2:inversion 3:inversion 4:inversion",m:"15.1/1500/1484.9/10"}});
await fila("102","distintas, y cinco días antes entró lo mismo en la cuenta de la salida: ni va ni viene en cada lectura",{mas:[E(6,x,"2026-12-17")],acc:{1:T1,2:T2,6:T2},di:async A=>{ A.div(1); },debe:{p:[],c:"1:ingreso 2:otros 6:ingreso",m:"15.57/1500.94/1485.37/10"}});
const falta=(nube,k)=>{ const i=nube.filas.findIndex(f=>num(f.id)===k); return nube.filas.splice(i,1)[0]; };
for(const [id,k] of [["103",2],["103b",1]]) await fila(id,"a B le falta la "+(k===2?"salida":"entrada")+"; no se ofrece nada; al llegar es de otra cuenta",{acc:D,aparte:async(A,B,nube,h)=>{ const g=falta(nube,k); B.sinc(); B.sinc(); const f=foto(B); if(f.p!=="[]"||f.o!=="[]") h.push("a medias "+f.p+f.o); nube.filas.push(g); B.sinc(); A.sinc(); B.sinc(); },debe:CTA});
await fila("104","a B le falta la salida y baja antes otra igual de otra cuenta; la suya es de la misma: vuelve la pareja",{acc:{1:T1,2:T1},aparte:async(A,B,nube,h,o)=>{ const g=falta(nube,2), otra={...S(5,x),obAcc:T2,extId:"tr-5",id:(o.ids?"ffffffff":"00000000")+S(5,x).id.slice(8)}; nube.filas.push(otra); B.sinc(); B.sinc(); const f=foto(B); if(f.p!=="[]"||f.o!=="[]") h.push("a medias "+f.p+f.o); if(!/5:otros/.test(f.c)) h.push("la 5 "+f.c); nube.filas=nube.filas.filter(z=>num(z.id)!==5); B.state.expenses=B.state.expenses.filter(z=>num(z.id)!==5); nube.filas.push(g); B.sinc(); A.sinc(); B.sinc(); A.sinc(); B.sinc(); },debe:PAR});
await fila("105","distintas y luego el banco corrige: son la misma. Lo dicho seguía guardado y vuelve a valer",{acc:D,luego:(A,B,nube)=>{ [A.state.expenses,B.state.expenses,nube.filas].forEach(l=>l.forEach(f=>{ if(num(f.id)===2) f.obAcc=T1; })); },debe:o=>o.nom==="B"&&o.ids&&(!o.ref||o.v2)?{p:[]}:PAR});
await fila("106","distintas y la salida borrada: la entrada cuenta y no se pregunta",{acc:D,luego:A=>A.borra(2),debe:{p:[],o:[],c:null,m:"15.1/1500.47/1485.37/10"}});
await fila("107","distintas; se enlaza la salida a un recibo y se suelta: el sí viejo no vuelve",{acc:D,estado:{fixed:[{id:"luz",name:"Luz",amount:x,day:22,freq:"mes",account:"trade_republic"}]},di:async A=>{ const f=A.state.fixed; A.state=Object.assign({},A.state,{fixed:[]}); A.div(1); A.state=Object.assign({},A.state,{fixed:f}); },luego:A=>{ A.enlaza(2,"luz"); A.suelta(2); },debe:{p:[],o:[],c:"1:ingreso 2:otros",m:null}});
console.log("MAL",mal,"de",n,"pasadas",pasadas); process.exitCode=mal?1:0;
