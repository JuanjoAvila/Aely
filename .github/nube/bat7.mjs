// Batería C1-C4 y C7 (por-que-chatin-dice-no.md): publicada (V) contra la rama (N). Datos inventados. node bat.mjs <pub> <rama> <c1|c2|c3|c4|c7> [n]
process.env.TZ="Europe/Madrid"; import fs from "node:fs"; import assert from "node:assert/strict"; import {pathToFileURL} from "node:url";
const [,,RV,RN,modo,arg]=process.argv, T=Date.parse("2026-11-28T11:00:00Z"), J=x=>JSON.parse(JSON.stringify(x));
const {loadPureLogic}=await import(pathToFileURL(RN+"/scripts/load-pure-logic.mjs"));
const carga=(R,nom)=>{const lee=f=>fs.readFileSync(R+"/"+f,"utf8").replace(/\r\n/g,"\n");const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));c.nom=nom;c.Date=class extends Date{constructor(...a){super(...(a.length?a:[T]));}static now(){return T;}};
 const m=lee("src/modules/11-app-main.js").match(/const localDeDu=[^\n]*\n\s*const sameOwner=![^\n]*\n\s*const preferenceDeleted=[\s\S]*?if\(gem!==baseObj\.gemelos\) baseObj\.gemelos=gem;/); assert.ok(m);
 const f=new Function("prev","cloudState","freshLogin","mergeExpenses","fusionarGemelos","opts","u","cloudPack","goalSyncPull","goalSyncCopy","despensaJunta","expenseDeletedSet","planSyncPull","estadoSyncPull","du","mcSinBase","mcEncimaDeDatos",m[0]+"\nreturn baseObj;");
 const lap=(a,b,o)=>a.deleted||b.deleted?Object.assign(o,c.lapidasUnion(a,b)):o; // como 11-app-main, unas líneas después del bloque
 // Bloque REAL de la descarga, con la mezcla real de filas.
 c.baja=(prev,nube)=>c.reconcileGemelosAutomaticos(lap(prev,nube,f(J(prev),J(nube),false,(p,n,del)=>c.mergeExpensesFromCloud(p||[],n||[],T,del),c.fusionarGemelos,{},"du",{updated_at:"2026-11-16T10:59:00Z"},c.goalSyncPull,c.goalSyncCopy,c.despensaJunta,c.expenseDeletedSet,c.planSyncPull,c.estadoSyncPull,"du",c.mcSinBase,c.mcEncimaDeDatos)));
 c.sube=(s,filas)=>J(Object.assign({},c.slimForCloud(s),{expenses:filas,_savedAt:(s._savedAt||0)+1})); return c;};
const V=carga(RV,"V"),N=carga(RN,"N"),Y=2026*12+11;
const FILA={id:"b",date:"2026-11-26T10:00:00.000Z",amount:50,merchant:"Empresa Ejemplo SA",category:"otros",ent:"sabadell",obAcc:"ES1",source:"ob",extId:"paid-1"};
const RECS=[["Comunidad","vivienda"],["Gimnasio","deporte"],["Luz","luz"],["IBI","tasas"]];
const base=(c,[n,k],como,acc)=>{const v=J(c.buildEmpty());let s=Object.assign(v,{_historyOwner:"du",_savedAt:1000,onboarded:true,budget:1200,settings:Object.assign({},v.settings,{expenseBanks:["sabadell","bbva"],budgetCycle:true}),accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true},{id:"bv",ent:"bbva",name:"Otra",value:100}],
  fixed:[{id:"r1",name:n,amount:50,day:26,freq:"mes",account:"sabadell",category:k,...(como==="marca"?{paidYm:Y,paidDay:26}:{})}],
  expenses:[{id:"n1",date:"2026-11-24T10:00:00.000Z",amount:-1500,merchant:"Nómina Empresa SL",category:"ingreso",ent:"sabadell",source:"ob",extId:"n1"},{id:"g1",date:"2026-11-25T10:00:00.000Z",amount:60,merchant:"Super Ejemplo",category:"super",ent:"sabadell",source:"ob",extId:"g1"}]});
 if(como==="marca") return s;
 s.bankTx=[{ent:"sabadell",...(acc?{acc}:{}),id:"paid-1",date:"2026-11-26",amount:50,merchant:FILA.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}];
 s=c.reconcileFixedPaymentProofs(s,2026,11,28);if(!s.fixed[0].paymentProofs) throw Error("sin prueba"); return s;};
// Lo que viaja: sin extracto del banco.
const viaja=(c,s)=>{const k=J(c.slimForCloud(s));return Object.assign({},s,{bankTx:k.bankTx||[],fixed:k.fixed,gemelos:k.gemelos||[]});};
const gas=(c,s)=>Math.round(c.planReparto(s,{}).gastado)/100;
const cuenta=(c,s)=>s.expenses.filter(e=>e.amount>0&&c.expenseCountsBudget(e,s)).map(e=>e.id).sort();
const nota=(rec,mas)=>({id:"a",date:"2026-11-28T10:00:00.000Z",amount:50,merchant:rec[0],category:rec[1],ent:"sabadell",source:"manual",...mas});
const dia=d=>"2026-11-"+String(d).padStart(2,"0")+"T10:00:00.000Z";
// Como la importación: la fila marcada y su vínculo en el registro (`gemelosDeImportacion`, igual en las dos versiones).
// La fila tal como vuelve de la nube: por las funciones reales de cada versión.
const fila=(c,e)=>(c.expenseFromRow({id:e.id,fecha:e.date,comercio:e.merchant,importe:e.amount,cat:e.category,source:c.expenseSourceForCloud(e),nota:e.note,ob_name:e.obName}));
const marca=(s,fila,de)=>{const f={...fila,possibleDup:true,possibleDupOf:de};return {...s,expenses:s.expenses.concat([f]),gemelos:N.pushGemelos(s.gemelos,V.gemelosDeImportacion([f],s.expenses))};};
const borra=(c,s,fila)=>{ const t={...s,expenses:s.expenses.filter(e=>e.id!==fila.id),gemelos:c.pushGemelos(s.gemelos,[c.bankDeletionLink(fila)])}; return {...t,...c.lapidaPon(t,c.expenseDeletionKey(fila))}; };
const dice=(c,s,id,si)=>{ const e=s.expenses.find(x=>x.id===id); if(!e||!e.possibleDup) return s; const r=c.resolvePossibleDup(s,id,si); return si?{...r,...c.lapidaPon(r,c.expenseDeletionKey(e))}:r; };
const viejos=k=>Array.from({length:k},(_,i)=>({avisoId:"h"+i,aviso:"2025-01-01|1|Aviso|h"+i,banco:"2025-01-01|1|Banco"+i}));
let casos=0,peor=0; const PASO=+(process.env.PASO||1); let celda=0; const salta=()=>celda++%PASO!==0;
const res={}, apunta=(q,ej)=>{ (res[q]=res[q]||{n:0,ej}).n++; };
const fin=()=>{ for(const [q,v] of Object.entries(res).sort()) console.log(v.n,q,v.ej?"| p. ej. "+v.ej:""); console.log(modo,"casos",casos,"peor",peor); process.exit(peor?1:0); };

if(modo==="c1"){ // El gemelo falso: con el par ya unido, otro movimiento DE VERDAD con un solo dato distinto, del banco y a mano; y el mismo a solas.
 const DATOS=[["igual",{}],["otro banco",{ent:"bbva"}],["otra cuenta, misma ref",{obAcc:"ES2"}],["otra ref",{extId:"otra"}],["sin ref",{extId:undefined}],["sin cuenta",{obAcc:undefined}],["día 27",{date:dia(27)}],["día 28",{date:dia(28)}],["otro mes",{date:"2026-10-28T10:00:00.000Z"}],["otro importe",{amount:49}],
  ["persona en el título",{merchant:"Bizum Ana Ejemplo"}],["persona en el concepto",{concept:"Ana Ejemplo"}],["persona en la nota",{note:"Ana Ejemplo"}],["renombrado a una persona",{obName:"Empresa Ejemplo SA",merchant:"Ana Ejemplo"}],["categoría a mano",{category:"ocio",catManual:true}],["categoría súper",{category:"super"}]];
 for(const rec of RECS) for(const como of ["extracto","nube","marca"]) for(const acc of como==="marca"?[""]:["ES1",""]) for(const titular of ["","Persona Ejemplo"]) for(const par of ["unido","marcado","borrado","sin nota"]) for(const dA of [26,28]) for(const tipo of ["banco","a mano","aviso"]) for(const [q,mas] of DATOS) for(const lleno of [0,499]){
  const rec0=rec, z0=tipo==="banco"?{...FILA,id:"z",extId:"paid-z",...mas}:{...nota(rec),id:"z",source:tipo==="aviso"?"wallet":"manual",...mas}; if(tipo!=="banco"&&(q.includes("ref")||q.includes("cuenta"))) continue;
  // La fila del banco idéntica en todo (misma referencia y cuenta) no es otro movimiento.
  const ve=(c,rec)=>{ const z=tipo!=="banco"?{...z0,merchant:z0.merchant===rec0[0]?rec[0]:z0.merchant,category:z0.category===rec0[1]?rec[1]:z0.category}:z0; let s={...base(c,rec,como,acc),gemelos:viejos(lleno)}; if(titular) s={...s,settings:{...s.settings,profile:{name:titular}},profile:{name:titular}};
   if(par!=="sin nota"){ s={...s,expenses:s.expenses.concat([nota(rec,{date:dia(dA)})])}; const b={...FILA,...(como==="marca"||acc?{}:{obAcc:undefined})}; s=par==="borrado"?borra(c,s,b):marca(s,b,"a"); if(par==="unido") s=dice(c,s,"b",true); }
   s={...s,expenses:s.expenses.concat([z])}; if(como==="nube") s=viaja(c,s); const l=cuenta(c,s); return {l,g:gas(c,s)}; }, r=[ve(V,rec),ve(N,rec)];
  casos++; const [v,n]=r, si=v.l.includes("z"), no=n.l.includes("z"); if(titular==="Persona Ejemplo"&&JSON.stringify(r[0])==="") throw 0;
  const donde=[rec[0],como,acc||"-",par,"nota "+dA,tipo,q,lleno].join(", ")+" "+v.g+"->"+n.g+" ["+v.l+"]->["+n.l+"]";
  if(si&&!no){ // Nombre corto: vale solo si la publicada ya la esconde en la MISMA celda con un nombre largo.
   const regla=tipo!=="banco"&&rec[0].length<4&&!ve(V,RECS[0]).l.includes("z"); if(!regla) peor++; apunta((regla?"regla ":"PEOR esconde z: ")+[tipo,q,par].join(", "),donde); }
  else if(!si&&no) apunta("z cuenta y antes no: "+[tipo,q].join(", "),donde); else if(v.g!==n.g) apunta("z igual; cambia la nota: "+par+(rec[0].length<4?", corto":", largo"),donde); else apunta("igual");
 } fin(); }

if(modo==="c2"){ // Al azar, con la verdad conocida por construcción.
 let sem=+process.argv[6]||20261223; const rnd=k=>{sem=(sem*1103515245+12345)&0x7fffffff;return (sem>>8)%k;}, de=l=>l[rnd(l.length)];
 for(let i=0;i<(+arg||6000);i++){ const rec=de(RECS), como=de(["extracto","nube","marca"]), acc=como==="marca"?"":de(["ES1",""]), lleno=de([0,0,0,250,497,498,499,500]), k=1+rnd(3), plan=[], verdad={}, pasos=[]; let usada=false;
  for(let j=0;j<k;j++){ const id="a"+j, copia=!usada&&rnd(2)===0; if(copia) usada=true; const d=copia?24+rnd(5):27+rnd(2);
   const a=nota(rec,{id,date:dia(d),...(!copia&&rnd(3)===0?de([{amount:49},{category:"ocio"},{ent:"bbva"},{merchant:"Otra tienda"}]):{})});
   const f=copia?{...FILA,id:"b"+j,...de([{},{obAcc:undefined},{obOrd:2}])}:{...FILA,id:"b"+j,amount:a.amount,...de([{obAcc:"ES2",extId:"r"+j},{extId:"r"+j},{obAcc:"ES2"},{ent:"bbva",obAcc:"ES9",extId:"r"+j},{obAcc:undefined,extId:"r"+j},{date:dia(27),extId:"r"+j}])};
   // Cargo de verdad distinto pero del que falta el dato que lo distingue: no se puede saber, no entra en la verdad.
   const seSabe=copia||f.extId!=="paid-1"&&como!=="marca"||f.obAcc==="ES2"&&acc&&como!=="marca"||f.ent==="bbva";
   const como2=de(["unido","marcado","distinto","nada",copia?"borrado":"nada"]); pasos.push([a,f,como2]);
   verdad[id]=copia?(como2==="unido"||como2==="marcado"?false:null):seSabe||como2==="distinto"||como2==="nada"?true:null; if(!copia&&como2==="distinto") verdad["b"+j]=true; }
  const recarga=rnd(2);
  const [v,n]=[V,N].map(c=>{ let s={...base(c,rec,como,acc),gemelos:viejos(lleno)}; for(const [a,f,q] of pasos){ s={...s,expenses:s.expenses.concat([a])}; if(q==="nada") continue; if(q==="borrado"){ s=borra(c,s,f); continue; } s=marca(s,f,a.id); if(q!=="marcado") s=dice(c,s,f.id,q==="unido"); }
   if(como==="nube") s=viaja(c,s); if(recarga) s=J(s); return cuenta(c,s); });
  casos++; for(const [id,debe] of Object.entries(verdad)){ const a=v.includes(id), b=n.includes(id); if(debe===null){ if(a!==b) apunta("sin verdad, distinta de la publicada "+(b?"cuenta":"no cuenta"),i+" "+JSON.stringify([rec[0],como,acc,lleno,pasos.map(p=>[p[0].date.slice(8,10),p[1].obAcc,p[1].extId,p[2]])])); continue; }
   if(a===debe&&b!==debe){ peor++; apunta("PEOR "+(debe?"esconde ":"dobla ")+id[0]+(rec[0].length<4?" corto":" largo"),i+" "+JSON.stringify([rec[0],como,acc,lleno,pasos.map(p=>[p[0].date.slice(8,10),p[0].amount,p[0].category,p[0].ent,p[0].merchant,p[1].obAcc,p[1].extId,p[1].ent,p[1].date.slice(8,10),p[2]])])+" ["+v+"]->["+n+"]"); } else apunta(a!==debe&&b===debe?"mejor":a===debe?"igual, bien":"igual, mal"); }
 } fin(); }

if(modo==="c3"){ // Lo que dejó la publicada, hecho con SUS funciones; se abre con la rama sin lectura nueva; 8 turnos sobre la misma nube; vuelta y regreso.
 for(const rec of RECS) for(const acc of ["ES1",""]) for(const d of [24,26,28]) for(const via of ["unido","marcado","distinto","borrado"]) for(const [q,mas] of [["ese",{}],["otra cuenta",{obAcc:"ES2"}],["otra ref",{extId:"otra"}],["sin datos",{obAcc:undefined,extId:undefined}],["pendiente",{extId:"pend",obPending:true,date:dia(25)}]]) for(const lleno of (arg?arg.split(",").map(Number):[0,498,499,500])) for(const quien of ["V","N"]){
  if(salta()) continue; const crea=quien==="V"?V:N, f={...FILA,...mas}; let s={...base(V,rec,"extracto",acc),gemelos:viejos(lleno)}; s={...s,expenses:s.expenses.concat([nota(rec,{date:dia(d)})])}; const hace=c=>via==="borrado"?borra(c,s,f):via==="marcado"?marca(s,f,"a"):dice(c,marca(s,f,"a"),"b",via==="unido");
  const s1=J(hace(crea)), ctl=J(hace(V)); casos++;
  const abre=(c,x)=>J({...x,...J(c.slimForCloud(x)),expenses:x.expenses,bankTx:[]}), pag=x=>JSON.stringify([x.fixed[0].paymentProofs,x.fixed[0].paidYm,x.fixed[0].paidDay]), ids=l=>(l||[]).filter(g=>!(g.at<0)).map(g=>[g.avisoId||"",g.aviso,g.banco,g.bankRef||""].join());
  const corre=(x,vers)=>{ let A=abre(vers[0],x),B=abre(vers[1],x),n=vers[0].sube(A,A.expenses); const o=[[gas(vers[0],A),cuenta(vers[0],A).join()],[gas(vers[1],B),cuenta(vers[1],B).join()]], t=[[],[]]; for(let i=0;i<8;i++){ const c=vers[i%2]; let m=i%2?B:A; m=c.baja(m,n); n=c.sube(m,m.expenses); if(i%2) B=m; else A=m; t[i%2].push(gas(c,m)+" "+cuenta(c,m)); } return {o,t,A,B,n}; };
  const w=corre(s1,[N,V]), k=corre(ctl,[V,V]), donde=[rec[0],acc||"-",d,via,q,lleno,"hecho en "+quien].join(", "), mal=x=>{peor++;apunta("PEOR "+x,donde+" "+JSON.stringify([w.o,w.t,k.t]));};
  if(new Set(w.t[0]).size>1) mal("la rama alterna"); if(new Set(w.t[1]).size>1) mal("la publicada alterna");
  if(w.t[0][0]!==w.o[0].join(" ")) mal("cambia al primer turno"); if(w.t[1][3]!==k.t[1][3]) mal("la publicada da otra cifra que sin la rama");
  if(pag(w.A)!==pag(k.A)||pag(w.B)!==pag(k.B)) mal("otros pagados"); const falta=ids(k.n.gemelos).filter(x=>!ids(w.n.gemelos).includes(x)); if(falta.length) mal("falta un vínculo"); if(w.n.gemelos.length>500) mal("pasa de 500");
  // Vuelta a la publicada con lo de la rama, y regreso.
  const r1=abre(V,w.A), r2=abre(N,V.baja(r1,w.n)); if(gas(V,r1)!==gas(V,k.A)) mal("al volver a la publicada, otra cifra"); if(gas(N,r2)!==gas(N,w.A)) mal("al regresar a la rama, otra cifra");
  apunta(w.t[0][3]===k.t[0][3]?"igual que la publicada":"la rama da "+w.t[0][3].split(" ")[0]+" y la publicada "+k.t[0][3].split(" ")[0]+" "+(rec[0].length<4?"corto":"largo")+" día "+d+" "+via+" "+q);
 } fin(); }

if(modo==="c4"){ // Dos móviles sin red con respuestas contrarias, los dos órdenes, 3 lecturas, reinicio, y un tercero que lo baja todo.
 const R={"es el mismo":(c,s)=>dice(c,s,"b",true),"son distintos":(c,s)=>dice(c,s,"b",false),"borra la del banco":(c,s)=>borra(c,s,s.expenses.find(e=>e.id==="b"||e.id==="bB")),"borra la suya":(c,s)=>({...s,expenses:s.expenses.filter(e=>e.id!=="a"),...c.lapidaPon(s,c.expenseDeletionKey(s.expenses.find(e=>e.id==="a")))}),"nada":(c,s)=>s,
  "otra compra: es el mismo":(c,s)=>dice(c,s,"b2",true),"otra compra: distintos":(c,s)=>dice(c,s,"b2",false)};
 const pares=[]; const k=Object.keys(R); for(const x of k) for(const y of k) if(x!==y||x!=="nada") pares.push([x,y]);
 for(const rec of RECS) for(const como of ["extracto","nube"]) for(const acc of ["ES1",""]) for(const lleno of (arg?arg.split(",").map(Number):[0,498,499])) for(const [q,mas] of [["ese",{}],["otra cuenta",{obAcc:"ES2"}],["sin cuenta",{obAcc:undefined}],["otra ref",{extId:"paid-9"}]]) for(const [x,y] of pares) for(const orden of [0,1]) for(const ids of [0,1]) for(const tarde of [0,1,2]) {
  if(salta()) continue; const flota=(cs)=>{ const c0=cs[0], f={...FILA,...mas}, dos=x.includes("otra compra")||y.includes("otra compra"); let s={...base(c0,rec,como,acc),gemelos:viejos(lleno)}; s={...s,expenses:s.expenses.concat([nota(rec)],dos?[nota(rec,{id:"a2",date:dia(27),amount:30,merchant:"Otra tienda",category:"ocio"})]:[])};
   if(dos) s=marca(s,{...FILA,id:"b2",date:dia(27),amount:30,merchant:"Otra tienda SL",extId:"r2"},"a2"); const con=marca(s,f,"a"); if(como==="nube") s=viaja(c0,s);
   const nube={filas:con.expenses.map(e=>fila(c0,e)),e:null}; let A=J(como==="nube"?viaja(c0,con):con), B=J(A); if(ids) B.expenses=B.expenses.map(e=>e.id==="b"?{...e,id:"bB"}:e);
   if(tarde===2) B.expenses=B.expenses.map(e=>{const z={...e};delete z.possibleDupOf;return z;}); if(tarde===1&&y==="nada") B=J(s); // a B la fila del banco le llega tarde, por la nube
   const haz=(c,m,r)=>{ const id=ids&&m===B; const t={...m,expenses:m.expenses.map(e=>e.id==="bB"?{...e,id:"b"}:e)}; return J(R[r](c,t)); };
   A=haz(cs[0],A,x); B=haz(cs[1],B,y); nube.e=cs[0].sube(s,nube.filas);
   // Los dos pasos de la app: baja el estado y luego la tabla. «No son el mismo» quita la marca en la fila de la nube.
   const sinc=(c,m)=>{ const del=c.expenseDeletedSet(m); nube.filas=nube.filas.filter(e=>!c.expenseIsTombstoned(e,del)); for(const e of m.expenses) if(!e.possibleDup){ const z=nube.filas.find(w=>w.id===e.id||w.id===e.id.replace("bB","b")); if(z&&z.possibleDup) z.possibleDup=undefined; }
    let r=c.baja(m,{...nube.e,expenses:[]}); const d2=c.expenseDeletedSet(r), g=c.mergeExpensesFromCloud(r.expenses,nube.filas.filter(e=>!c.expenseIsTombstoned(e,d2)).map(e=>({...e})),T,d2); r=c.reconcileGemelosAutomaticos({...r,expenses:g.list},m); nube.e=c.sube(r,[]); return J(r); };
   for(let i=0;i<3;i++){ if(orden){ B=sinc(cs[1],B); A=sinc(cs[0],A); } else { A=sinc(cs[0],A); B=sinc(cs[1],B); } }
   A=sinc(cs[0],A); const a1=gas(cs[0],A); B=sinc(cs[1],J(B)); A=sinc(cs[0],J(A));
   const ini={...base(c0,rec,"marca",""),fixed:[],expenses:[],_savedAt:0,gemelos:[],bankTx:[]}; const C=sinc(cs[2],ini); const D=J({...C,bankTx:J(A.bankTx||[]).slice(0,0)});
   const det=(c,m)=>gas(c,m)+" ["+cuenta(c,m)+"]"; return {q:[det(cs[0],A),det(cs[1],B),det(cs[2],C),det(cs[2],D)],quieto:a1===gas(cs[0],A),n:nube.e.gemelos.length}; };
  const v=flota([V,V,V]), n=flota([N,N,N]), junto=l=>new Set(l).size===1; casos++;
  const donde=[rec[0],como,acc||"-",lleno,q,x+" / "+y,orden?"BA":"AB",ids?"otro id":"mismo id",["","tarde","B sin saber cual"][tarde]].join(", ")+" "+JSON.stringify(v.q)+" -> "+JSON.stringify(n.q);
  if(n.n>500){peor++;apunta("PEOR pasa de 500",donde);} if(!n.quieto){peor++;apunta("PEOR no se queda quieto",donde);}
  if(!junto(n.q)&&junto(v.q)){ peor++; apunta("PEOR no acaban iguales: "+x+" / "+y+", "+q+(rec[0].length<4?" corto":" largo"),donde); }
  else if(!junto(n.q)) apunta("ninguna de las dos acaba igual",donde); else if(!junto(v.q)) apunta("mejor: ahora acaban iguales",donde); else if(v.q[0]!==n.q[0]) apunta("iguales entre sí, otra cifra: "+(rec[0].length<4?"corto":"largo")+" "+q+" | "+x+" / "+y+" | "+v.q[0]+" -> "+n.q[0]); else apunta("igual");
 } fin(); }

if(modo==="c7"){ // Lista llena contando DECISIONES: n apuntes confirmados, cada uno con su cargo, en la rama; la publicada en el mismo caso. Y lo mismo con el estado hecho en la publicada.
 for(const n of [249,250,251,498,499,500,501,502]) for(const hecho of ["rama","publicada","mitad"]) for(const cruza of [0,1]){
  const hace=(c0,c1)=>{ let s={...J(N.buildEmpty()),gemelos:[],deleted:[]}; for(let i=0;i<n;i++){ const c=i<n/2?c0:c1, d=new Date(Date.UTC(2026,0,1+i%330,10)).toISOString(), a={id:"m"+i,date:d,amount:1+i,merchant:"Apunte "+i,category:"otros",ent:"sabadell",source:"manual"}, b={...FILA,id:"q"+i,date:d,amount:1+i,merchant:"Cargo "+i,extId:"e"+i};
    s=J({...dice(c,marca({...s,expenses:[a]},b,a.id),b.id,true),expenses:[]}); } return s; };
  const v=hace(V,V), w=hecho==="rama"?hace(N,N):hecho==="publicada"?hace(V,V):hace(V,N); let g=w.gemelos, gv=v.gemelos; if(cruza) for(let i=0;i<3;i++){ g=J(N.fusionarGemelos(g,J(V.fusionarGemelos(J(g),g)))); g=J(N.pushGemelos(g,[])); }
  const suyos=(c,l)=>Object.keys(c.avisosEmparejados({gemelos:l,expenses:[]}).ids||{}).sort().join(); casos++;
  const dec=new Set(g.map(x=>x.avisoId)).size, decV=new Set(gv.map(x=>x.avisoId)).size; const falta=(x,y)=>{ const t=new Set(y.split(",")); return x.split(",").some(q=>q&&!t.has(q)); };
  if(g.filter(x=>!(x.at<0)).length>500||falta(suyos(V,gv),suyos(N,g))||dec<decV){peor++;apunta("PEOR",[n,hecho,cruza,dec,decV].join());} else apunta(n+" decisiones, "+hecho+": quedan "+dec+" (publicada "+decV+"), entradas "+g.length);
  const sl=N.slimForCloud({...w,gemelos:g}).gemelos; if(falta(suyos(V,V.slimForCloud({...v,gemelos:gv}).gemelos),suyos(N,sl))){peor++;apunta("PEOR en lo que viaja",[n,hecho].join());}
 } fin(); }
