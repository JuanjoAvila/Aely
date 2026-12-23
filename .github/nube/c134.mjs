// C1 (gemelo falso), C3 (lo que dejó escrito la publicada, versiones por turnos) y C4 (dos móviles sin red y un tercero) de por-que-chatin-dice-no.md,
// sobre la cuenta que corrige el banco. Cada caso se corre con todos en la publicada (base) y con la candidata; se comparan ids y cada cifra.
// Uso: node c134.mjs <candidata> <publicada> [c1|c3|c4]. Datos inventados.
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,fila,uuid,estado,mide,num,AHORA} from "./lib2.mjs";
const N=await arbol(process.argv[2]), V=await arbol(process.argv[3]), solo=process.argv[4], CADA=+process.argv[5]||1, q=()=>new Promise(r=>setImmediate(r));
let nc=0; const salta=()=>nc++%CADA!==0; let T=AHORA; const reloj=t=>{ T=t; N.__ahora=V.__ahora=t; };
const mia=e=>num(e.id)<900, sin=o=>{ for(const k in o) if(o[k]===undefined) delete o[k]; return o; }, con=(f,x)=>sin(Object.assign({},f,x));
const nube0=filas=>({filas:copia(filas),blob:{}});
// El estado viaja como en la app: slimForCloud, fusión a tres con su base, respuestas, lápidas y vínculos unidos.
function mv(c,s,nube){ const m=movil(c,s,nube); m.blob=()=>{ if(!m.red) return; const c=m.c, s=m.state, b=copia(nube.blob); let y=s;
    if(Object.keys(b).length){ if(m.base) y=Object.assign({},s,c.fusionarEstado3(m.base,s,b,{localNewer:false}).estado,{expenses:s.expenses}); else y=Object.assign({},s,b,{expenses:s.expenses});
      if(s.reciboNo||b.reciboNo) Object.assign(y,c.reciboNoUnion(s,b)); const L=c.unionPorHora(s.deleted,s.deletedAt,b.deleted,b.deletedAt); y.deleted=L.lista; y.deletedAt=L.at; y.gemelos=c.fusionarGemelos(s.gemelos,b.gemelos); }
    m.state=y; nube.blob=copia(c.slimForCloud(y)); m.base=copia(c.estadoSyncBase(nube.blob)); };
  return m; }
const paso=async(m,f)=>{ m.c.__ahora=T; const r=f(m); await q(); reloj(m.c.__ahora); return r; };
const ve=m=>{ const c=m.c, del=c.expenseDeletedSet(m.state); return m.state.expenses.filter(e=>mia(e)&&!c.expenseIsTombstoned(e,del)); };
const linea=e=>[num(e.id),e.ent.slice(0,2),e.obAcc||"-",e.merchant,e.category,e.note||"",String(e.date).slice(5,10),e.amount].join(",");
const mira=m=>{ const y=mide(m.c,m.state); return {c:[y.g,y.i,y.n,y.l],f:ve(m).map(linea).sort()}; };
const R={}, ejem=[]; const cuenta=(z,k,ej)=>{ const r=R[z]=R[z]||{casos:0,igual:0,mejor:0,PEOR:0,perdida:0,vaiven:0,distintos:0,alterna:0,solo_neto:0,cat_peor:0}; r[k]++; if(ej&&(ejem.filter(e=>e[0]===z+k).length<(+process.env.EJ||4))) ejem.push([z+k,ej]); };
/* `debe`: las filas de la nube al final son la verdad (la nube tiene un id por fila). Cifras contra las de un móvil que solo tuviera esas filas. */
function juzga(z,t,n,b,verdad){ let peor=0, mejor=0, neto=0, per=0;
  for(const o in n){ verdad.c.forEach((v,i)=>{ const x=Math.abs(n[o].c[i]-v), y=Math.abs(b[o].c[i]-v); if(x>y+.001){ if(i===2&&[0,1,3].every(j=>Math.abs(n[o].c[j]-verdad.c[j])<=Math.abs(b[o].c[j]-verdad.c[j])+.001)) neto=1; else peor=1; } else if(x<y-.001) mejor=1; });
    // Un movimiento que en la publicada se veía y aquí no; y una fila con datos que no son de nadie (mezcla de dos).
    const ids=l=>new Set(l.map(f=>f.split(",").filter((_,i)=>i!==2&&i!==4).join())); const a=ids(n[o].f); for(const f of ids(b[o].f)) if(!a.has(f)&&!ids(verdad.f).has(f)===false) per=1; const bb=ids(b[o].f), vv=ids(verdad.f); for(const f of a) if(!bb.has(f)&&!vv.has(f)) per=1; }
  const cat=l=>new Set(l.map(f=>f.split(",").filter((_,i)=>i!==2).join())); let cp=0; for(const o in n){ const a=cat(n[o].f), w=cat(b[o].f); for(const f of cat(verdad.f)) if(w.has(f)&&!a.has(f)) cp=1; } if(cp) cuenta(z,"cat_peor",t+"\n   nueva     "+JSON.stringify(n)+"\n   publicada "+JSON.stringify(b)+"\n   verdad    "+JSON.stringify(verdad));
  cuenta(z,"casos"); if(per) cuenta(z,"perdida",t+"\n   nueva     "+JSON.stringify(n)+"\n   publicada "+JSON.stringify(b)+"\n   verdad    "+JSON.stringify(verdad));
  if(neto) cuenta(z,"solo_neto",t+"\n   nueva     "+JSON.stringify(n)+"\n   publicada "+JSON.stringify(b)); cuenta(z,peor?"PEOR":mejor?"mejor":"igual",peor?t+"\n   nueva     "+JSON.stringify(n)+"\n   publicada "+JSON.stringify(b)+"\n   verdad    "+JSON.stringify(verdad):null); }
const solas=(c,nube,s)=>{ const m=mv(c,Object.assign({},copia(s),copia(nube.blob),{expenses:[NOM,CAFE,AVISO].map(copia)}),nube); m.state.expenses=copia(nube.filas); return mira(m); };

/* C1. Un movimiento cuya cuenta corrige el banco y otro calcado con UN dato distinto. */
if(!solo||solo==="c1"){
  const O=fila(2,"2026-12-10",25,"Tienda Ejemplo","otros",{obAcc:"T1",extId:"r2"}), MUT={
    banco:{ent:"caixabank"}, "banco y cuenta":{ent:"caixabank",obAcc:"C1"}, "cuenta, misma referencia":{obAcc:"T2"}, "tercera cuenta, misma referencia":{obAcc:"T3"}, "sin cuenta":{obAcc:undefined}, "otra referencia":{extId:"r9"}, "sin referencia":{extId:undefined}, "referencia y cuenta":{extId:"r9",obAcc:"T2"},
    "fecha posterior":{date:"2026-12-14T12:00:00.000Z"}, "persona en el titulo":{merchant:"Persona Inventada",obName:"Persona Inventada"}, "persona en el concepto":{concept:"Persona Inventada",obConcept:"Persona Inventada"}, "persona en la nota":{note:"Persona Inventada",noteEdited:true,noteEditAt:5}, "nombre cambiado a mano":{merchant:"Persona Inventada"},
    "categoria a mano":{category:"ocio",catStale:["otros"]}, importe:{amount:30}, signo:{amount:-25,category:"ingreso"}, "a mano":{source:"manual",obAcc:undefined,extId:undefined,obName:undefined}, "aviso del movil":{source:"macrodroid",obAcc:undefined,extId:undefined,obName:undefined}, pendiente:{obPending:true,status:"PDNG"} };
  for(const t in MUT) for(const id of [3,2]) for(const quien of ["la buena","el gemelo","las dos"]) for(const dest of ["T2","T3"]) for(const lee of ["entera","falta el gemelo","falta la buena","vacia"]) for(const orden of [0,1]) for(const titular of [0,1]) for(const recibo of [0,1]){
    if(id===2&&quien!=="la buena"||salta()) continue;
    const K=con(O,Object.assign({id:uuid(id)},MUT[t])), ini=[NOM,CAFE,AVISO].concat(orden?[K,O]:[O,K]);
    const corre=async(va,vc)=>{ reloj(AHORA); const s=estado(ini,titular?{profile:{name:"Titular Ejemplo"},settings:{expenseBanks:["caixabank","trade_republic"],gTotalMode:"split",userName:"Titular Ejemplo"}}:{});
      if(recibo){ s.fixed=[{id:"f9",name:"Tienda Ejemplo",amount:25,day:10,ent:"trade_republic",active:true}]; s.expenses.forEach(e=>{ if(num(e.id)===2&&e.merchant===O.merchant&&e.ent===O.ent) e.reciboId="f9"; }); }
      // En la nube un id es una sola fila: con el mismo id, el gemelo solo está en el móvil.
      const nube=nube0(s.expenses.filter(e=>!(id===2&&num(e.id)===2&&linea(e)===linea(K)&&e.extId===K.extId&&e.source===K.source&&e.obPending===K.obPending))), M={A:mv(va,copia(s),nube)}; 
      const toca=k=>quien==="las dos"||(quien==="la buena")===(k===2); nube.filas=nube.filas.map(f=>mia(f)&&toca(num(f.id))&&f.source==="ob"?{...f,obAcc:dest}:f);
      const toda=nube.filas; if(lee!=="entera"){ nube.filas=toda.filter(f=>!mia(f)||lee==="falta el gemelo"&&num(f.id)===2||lee==="falta la buena"&&num(f.id)===3); await paso(M.A,m=>m.sinc()); await paso(M.A,m=>m.sinc()); M.parcial=mira(M.A); nube.filas=toda; }
      for(let i=0;i<3;i++) await paso(M.A,m=>m.sinc()); M.A.state=copia(M.A.state); await paso(M.A,m=>m.sinc()); M.C=mv(vc,estado([NOM,CAFE,AVISO]),nube); await paso(M.C,m=>m.sinc()); await paso(M.C,m=>m.sinc());
      const vd=solas(V,nube,s); if(id===2&&t==="persona en la nota") vd.f=vd.f.map(f=>f.replace(",otros,,",",otros,Persona Inventada,")); /* la nota que él puso en esa fila es suya: tiene que seguir */ return {r:{A:mira(M.A),C:mira(M.C)},v:vd,p:M.parcial}; };
    const n=await corre(N,N), b=await corre(V,V), z="C1 "+(id===2?"mismo id":"otro id"), tit=[t,quien,dest,lee,orden?"gemelo antes":"",titular?"titular":"",recibo?"recibo":""].join(" / "); juzga(z,tit,n.r,b.r,n.v);
    // Con la lectura a medias no se pierde nada que la publicada tuviera.
    if(n.p){ const a=new Set(n.p.f.map(f=>f.split(",").filter((_,i)=>i!==2).join())); if(b.p.f.some(f=>!a.has(f.split(",").filter((_,i)=>i!==2).join()))) cuenta(z,"perdida","A MEDIAS "+tit+"\n   "+JSON.stringify(n.p)+"\n   "+JSON.stringify(b.p)); } }
}
/* C3. El estado lo escribe la publicada con sus funciones; pasa por slimForCloud y JSON; se abre sin lectura nueva y luego se alternan versiones. */
const x=0.47, BASE=()=>[{...E(1,x),obAcc:"T1",extId:"r1"},{...S(2,x),obAcc:"T1",extId:"r2"},fila(3,"2026-12-10",25,"Tienda Ejemplo","otros",{obAcc:"T1",extId:"r3"}),fila(4,"2026-12-11",25,"Tienda Ejemplo","otros",{obAcc:"T1",extId:"r4"})];
const DICE={nada:[],si:[m=>m.div(1)],no:[m=>m.div(1),m=>m.no(1)],"no y si":[m=>m.div(1),m=>m.no(1),m=>m.div(1)],"categoria a mano":[m=>m.cat(3,"ocio")],"inversion a mano":[m=>m.cat(2,"inversion")],borra:[m=>m.borra(3)],"borra y deshace":[m=>m.borra(3),m=>m.deshaz()],fecha:[m=>m.fecha(3,"2026-12-12")],"si y fecha":[m=>m.div(1),m=>m.fecha(2,"2026-12-21")],recibo:[m=>m.enlaza(3,"f9")],"recibo y suelta":[m=>m.enlaza(3,"f9"),m=>m.suelta(3)]};
const RUTA={"1>T2":[[1,"T2"]],"2>T2":[[2,"T2"]],"2>T2>T1":[[2,"T2"],[2,"T1"]],"1 y 2>T2":[[1,"T2"],[2,"T2"]],"2>T2, 1>T3":[[2,"T2"],[1,"T3"]],"3>T2":[[3,"T2"]],"3>T2>T3":[[3,"T2"],[3,"T3"]],"3 y 4>T2":[[3,"T2"],[4,"T2"]],"3>T2>T1":[[3,"T2"],[3,"T1"]],"todas>T2":[[1,"T2"],[2,"T2"],[3,"T2"],[4,"T2"]]};
const FIJO={fixed:[{id:"f9",name:"Tienda Ejemplo",amount:25,day:10,ent:"trade_republic",active:true}]};
const corrige=(nube,[k,a])=>{ nube.filas=nube.filas.map(f=>num(f.id)===k?{...f,obAcc:a}:f); };
if(!solo||solo==="c3") for(const d in DICE) for(const r in RUTA) for(const cuando of ["antes de actualizar","actualizado"]) for(const mism of ["mismo movil","dos moviles"]) for(const sale of ["V","N"]){ if(salta()) continue;
  const corre=async(nv)=>{ reloj(AHORA); const s=estado([NOM,CAFE,AVISO,...BASE()],FIJO), nube=nube0(s.expenses), A=mv(V,copia(s),nube), B=mv(V,copia(s),nube); await paso(A,m=>m.sinc()); await paso(B,m=>m.sinc());
    for(const f of DICE[d]){ await paso(A,f); await paso(A,m=>m.sinc()); await paso(B,m=>m.sinc()); }
    if(cuando==="antes de actualizar") for(const p of RUTA[r]){ corrige(nube,p); for(let i=0;i<2;i++) for(const m of [A,B]) await paso(m,y=>y.sinc()); }
    // Abrir con la candidata, sin lectura nueva: las cifras de la publicada.
    const abre=(m,c)=>{ m.c=c; const y=mv(c,copia(Object.assign({},m.state,c.slimForCloud(m.state),{expenses:m.state.expenses})),nube); y.base=m.base; return y; };
    const antes=JSON.stringify(mira(A)); let P=abre(A,nv), Q=B; const abierto=JSON.stringify(mira(P))===antes;
    if(cuando==="actualizado") for(const p of RUTA[r]) corrige(nube,p);
    let vaiven=0, alterna=0, serie=[]; const turno=i=>((i%2===0)===(sale==="V"))?V:nv;
    for(let i=0;i<8;i++){ if(mism==="mismo movil") P=abre(P,turno(i)); const m=mism==="mismo movil"?P:turno(i)===V?Q:P, a=JSON.stringify(nube.filas), w=m.escribe||0; await paso(m,y=>y.sinc()); if(i===4) m.state=copia(m.state);
      if(i>1&&(JSON.stringify(nube.filas)!==a||(m.escribe||0)>w)) vaiven++; serie.push([mism==="mismo movil"?"P":turno(i)===V?"Q":"P",JSON.stringify(mira(m))]); }
    for(const k of "PQ"){ const l=serie.filter(y=>y[0]===k).map(y=>y[1]).slice(2); if(new Set(l).size>1) alterna=1; }
    const C=mv(nv,estado([NOM,CAFE,AVISO],FIJO),nube); await paso(C,m=>m.sinc()); await paso(C,m=>m.sinc()); return {r:{P:mira(P),Q:mira(Q),C:mira(C)},v:solas(V,nube,s),vaiven,alterna,abierto}; };
  const n=await corre(N), b=await corre(V), tit=[d,r,cuando,mism,"empieza "+sale].join(" / "); juzga("C3",tit,n.r,b.r,n.v); if(n.vaiven) cuenta("C3","vaiven",tit+" (publicada sola: "+b.vaiven+")"); if(n.alterna) cuenta("C3","alterna",tit+" (publicada sola: "+b.alterna+")"); if(!n.abierto) cuenta("C3","distintos","AL ABRIR "+tit); }
/* C4. A y B, de la misma foto, sin red y con respuestas contrarias; el banco corrige cuentas entre medias; C lo baja todo por primera vez. */
const PLEITO={"si / no":[[m=>m.div(1)],[m=>m.div(1),m=>m.no(1)]],"no / si":[[m=>m.div(1),m=>m.no(1)],[m=>m.div(1)]],"borra / categoria":[[m=>m.borra(3)],[m=>m.cat(3,"ocio")]],"dos compras":[[m=>m.cat(3,"ocio")],[m=>m.cat(4,"casa")]],"si / dos compras":[[m=>m.div(1),m=>m.cat(3,"ocio")],[m=>m.cat(4,"casa")]],"recibo / categoria":[[m=>m.enlaza(3,"f9")],[m=>m.cat(4,"casa")]],"borra / borra otra":[[m=>m.borra(3)],[m=>m.borra(4)]],"fecha / categoria":[[m=>m.fecha(3,"2026-12-12")],[m=>m.cat(4,"casa")]]};
const MEZCLA={"nueva y nueva":["N","N","N"],"nueva y vieja":["N","V","N"],"vieja y nueva":["V","N","N"],"nueva y vieja, C vieja":["N","V","V"],"vieja y nueva, C vieja":["V","N","V"]};
if(!solo||solo==="c4") for(const p in PLEITO) for(const r in RUTA) for(const orden of ["AB","BA"]) for(const reinicio of [0,1]) for(const ids of [0,1]) for(const tarde of [0,1]) for(const parcial of [0,1]){ if(salta()) continue;
  const corre=async(mz)=>{ const de=k=>k==="N"?N:V; reloj(AHORA); const s=estado([NOM,CAFE,AVISO,...BASE()],FIJO), nube=nube0(s.expenses), b=copia(s); if(ids) b.expenses.forEach(e=>{ if(mia(e)) e.id="ffffffff"+e.id.slice(8); });
    if(tarde) b.expenses=b.expenses.filter(e=>num(e.id)!==2);
    const M={A:mv(de(mz[0]),copia(s),nube),B:mv(de(mz[1]),b,nube)}; if(!tarde) for(const o of "AB") await paso(M[o],m=>m.sinc()); M.A.red=M.B.red=false; corrige(nube,RUTA[r][0]);
    for(const f of PLEITO[p][0]) await paso(M.A,f); for(const f of PLEITO[p][1]) await paso(M.B,f); for(const y of RUTA[r].slice(1)) corrige(nube,y);
    M.A.red=M.B.red=true; const toda=()=>nube.filas; if(parcial){ const f=toda().find(e=>num(e.id)===1), g=nube.filas; nube.filas=g.filter(e=>e!==f); await paso(M[orden[0]],m=>m.sinc()); if(f&&!nube.filas.some(e=>num(e.id)===1)) nube.filas.push(f); }
    for(let i=0;i<3;i++) for(const o of orden) await paso(M[o],m=>m.sinc()); if(reinicio) for(const o of "AB") M[o].state=copia(M[o].state); let vaiven=0;
    for(let i=0;i<2;i++) for(const o of orden){ const a=JSON.stringify(nube.filas), w=M[o].escribe||0; await paso(M[o],m=>m.sinc()); if(JSON.stringify(nube.filas)!==a||(M[o].escribe||0)>w) vaiven++; }
    M.C=mv(de(mz[2]),estado([NOM,CAFE,AVISO],FIJO),nube); await paso(M.C,m=>m.sinc()); await paso(M.C,m=>m.sinc()); for(const o of orden) await paso(M[o],m=>m.sinc());
    const z=Object.fromEntries([..."ABC"].map(o=>[o,mira(M[o])])); const id=l=>JSON.stringify([l.c,l.f]); return {r:z,v:solas(V,nube,s),vaiven,iguales:id(z.A)===id(z.B)&&id(z.B)===id(z.C)}; };
  const b=await corre(["V","V","V"]); for(const mz in MEZCLA){ const n=await corre(MEZCLA[mz]), z="C4 "+mz, tit=[p,r,orden,reinicio?"reinicio":"",ids?"ids distintos":"",tarde?"fila tarde":"",parcial?"a medias":""].join(" / "); juzga(z,tit,n.r,b.r,n.v); if(n.vaiven) cuenta(z,"vaiven",tit+" (publicada sola: "+b.vaiven+")");
    if(!n.iguales) cuenta(z,"distintos",tit+(b.iguales?" (LA PUBLICADA SÍ COINCIDÍA)":" (la publicada tampoco)")+"\n   nueva     "+JSON.stringify(n.r)+"\n   publicada "+JSON.stringify(b.r)); if(!n.iguales&&b.iguales) cuenta(z,"alterna",tit+" dejan de coincidir"); } }
for(const z in R) console.log(z.padEnd(28),JSON.stringify(R[z])); for(const [k,e] of ejem) console.log("\n["+k+"] "+e);
process.exitCode=Object.values(R).some(r=>r.PEOR||r.perdida||r.vaiven||r.alterna||r.solo_neto||r.cat_peor)?1:0;
