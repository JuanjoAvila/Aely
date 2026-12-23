// Tabla de identidad del dividendo (filas 64-92 de tabla-dividendo.md): banco, cuenta, referencia, ordinal y lápidas. `debe` escrito a mano. Datos inventados.
// Uso: node casos4.mjs <árbol> [árbol 331]   Se comparan los IDs de la pareja y de lo que se ofrece, no solo los totales.
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,nubeDe,mide,cats,pares,propone,num,AHORA} from "./lib2.mjs";
const x=0.47, T1="TR-001", T2="TR-002", CX="CX-009", con=(f,acc,ref,ent)=>{ const y=Object.assign({},f); if(acc) y.obAcc=acc; if(ref) y.extId=ref; if(ent) y.ent=ent; return y; };
const c=await arbol(process.argv[2]), V=process.argv[3]?await arbol(process.argv[3]):null; let mal=0, n=0;
const orden=l=>JSON.stringify(l.slice().sort((a,b)=>a[0]-b[0])), dice=(id,t,f)=>{ n++; if(f.length) mal++; console.log(f.length?"MAL":"bien",id,t,f.length?"\n     "+Array.from(new Set(f)).slice(0,3).join("\n     ")+"\n     ... "+f.length:""); };
const nuevo=(s,nube,k=c)=>{ const m=movil(k,s,nube), b=m.blob; m.blob=()=>{ if(nube&&m.red){ const g=k.fusionarGemelos(m.state.gemelos||[],nube.blob.gemelos||[]); m.state.gemelos=g; b(); nube.blob.gemelos=copia(g); } else b(); }; return m; };
const P=[[1,2],[2,1]], quieto=()=>new Promise(q=>setImmediate(q));
/* Reserva: A dice SÍ a 1/2; a B le falta una y baja otra igual (cebo). otro: fila igual a la que falta, de otro sitio; se borra antes del SÍ (o `luego`).
   suelta: la que falta consta borrada de verdad y la otra queda libre. pasa: otra fila igual que baja en B. sin: a las filas les falta cuenta/ref. */
const R=[
 ["64","borrada una igual de otro banco (Caixa) con cuenta",{otro:f=>con(f,CX,"cx-5","caixabank")}],
 ["65","borrada una igual de la otra cuenta de Trade Republic",{otro:f=>con(f,T2,"tr-5")}],
 ["66","borrada una igual de la otra cuenta, sin referencia",{otro:f=>con(f,T2)}],
 ["67","lápida vieja sin alcance de otro banco, con su referencia",{oculta:1,lapida:f=>[c.keyOfExpense(f),"caixabank","cx-5"]}],
 ["67b","lo mismo, y en las filas no consta ni cuenta ni referencia",{sin:"todo",oculta:1,lapida:f=>[c.keyOfExpense(f),"caixabank","cx-5"]}],
 ["68","lápida vieja sin alcance y sin nada que diga de quién era",{oculta:1,lapida:f=>[c.keyOfExpense(f)]}],
 ["68b","lo mismo, sin cuenta en las filas y con referencia",{sin:"acc",oculta:1,lapida:f=>[c.keyOfExpense(f)]}],
 ["69","borrada la segunda igual del día, misma cuenta (ordinal 2)",{otro:f=>Object.assign(con(f,T1,"tr-5"),{obOrd:2})}],
 ["70","borrada de verdad la que falta",{borra:1,suelta:1}],
 ["71","cambiada de día y borrada de verdad la que falta",{borra:1,suelta:1,fecha:1}],
 ["72","borrada y deshecha la que falta",{borra:1,deshaz:1}],
 ["73","cambiada de día; borrada una igual al día nuevo, de otro banco",{fecha:1,otroNuevo:f=>con(f,CX,"cx-5","caixabank")}],
 ["74","cambiada de día; borrada una igual al día nuevo, de la otra cuenta",{fecha:1,otroNuevo:f=>con(f,T2,"tr-5")}],
 ["75","baja en su lugar una igual de la otra cuenta",{pasa:f=>con(f,T2,"tr-6")}],
 ["76","baja en su lugar una igual de la misma cuenta con otra referencia",{pasa:f=>con(f,T1,"tr-6")}],
 ["77","baja en su lugar una igual a la que le falta la cuenta",{pasa:f=>con(f,null,"tr-6")}],
 ["78","solo renombrada la que falta: su marca de renombrar no es un borrado",{renombra:1}],
 ["79","sin cuenta en ninguna fila; borrada una igual de otro banco con cuenta",{sin:"acc",lapida:f=>[c.expenseDeletionKey(con(f,CX,"cx-5","caixabank")),"caixabank","cx-5"]}],
 ["80","sin cuenta ni referencia; borrada una igual de otra cuenta de TR (el motor la oculta, como la 331)",{sin:"todo",oculta:1,lapida:f=>[c.expenseDeletionKey(con(f,T2,"tr-5")),"trade_republic","tr-5"]}],
 ["81","sin cuenta ni referencia; borrada de verdad la que falta",{sin:"todo",borra:1,suelta:1}],
 ["82","sin cuenta, con referencia; borrada de verdad la que falta",{sin:"acc",borra:1,suelta:1}],
];
for(const [id,t,k] of R){ const fallos=[]; for(const falta of [1,2]) for(const ids of [0,1]) for(const via of ["","reinicio","slim"]) for(const toca of [0,1]){
 c.__ahora=AHORA; const que=["falta "+falta,ids?"ids distintos":"",via,toca?"pulsa":""].filter(Boolean).join(", ");
 const viste=(f,acc,ref)=>con(f,k.sin?null:acc,k.sin==="todo"?null:ref), f0=falta===1?E:S, dia=falta===1?"2026-12-21":"2026-12-23";
 const s=estado([NOM,CAFE,AVISO,viste(E(1,x),T1,"tr-1"),viste(S(2,x),T1,"tr-2")]), nube=nubeDe(s), A=nuevo(copia(s),nube); A.sinc();
 const mete=f=>{ nube.filas.push(copia(f)); A.sinc(); const n0=(A.state.deleted||[]).length; if(A.f(5)) A.borra(5); if((A.state.deleted||[]).length===n0) fallos.push(que+" | en vacio: no se borro la 5"); A.sinc(); };
 if(k.otro) mete(k.otro(f0(5,x)));
 A.div(1); await quieto(); A.sinc(); A.sinc(); if(orden(pares(c,A.state))!==orden(P)) fallos.push(que+" | A no pudo decir que si: "+orden(pares(c,A.state))+cats(A.state));
 if(k.fecha){ A.fecha(falta,dia); await quieto(); A.sinc(); }
 let guarda=copia(nube.filas.find(e=>num(e.id)===falta));
 if(k.otroNuevo) mete(k.otroNuevo(f0(5,x,dia)));
 if(k.lapida){ const [key,ent,bankRef]=k.lapida(f0(5,x)); c.__ahora+=6e4; A.state=Object.assign({},A.state,c.lapidaPon(A.state,key),bankRef?{gemelos:c.pushGemelos(A.state.gemelos,[{aviso:"",banco:key,bankRef,ent,bankRefV:2,bankRefSign:falta===1?-1:1}])}:{}); A.sinc(); }
 if(k.borra) A.borra(falta); if(k.deshaz) A.deshaz(); await quieto(); A.sinc();
 if(k.renombra){ const o=A.f(falta), u=Object.assign({},o,{merchant:"Dividendo Ejemplo"}); A.state=Object.assign({},A.state,{expenses:A.state.expenses.map(e=>e===o?u:e)},c.lapidasAlRenombrar(A.state,o,u)); guarda=Object.assign(guarda,{merchant:"Dividendo Ejemplo"}); A.blob(); }
 nube.filas=nube.filas.filter(e=>num(e.id)!==falta&&num(e.id)!==5);
 // El cebo: otra fila con la que la que queda haría pareja si se soltara.
 const cebo=falta===1?viste(E(3,x,k.fecha?"2026-12-22":"2026-12-21"),T1,"tr-3"):viste(S(4,x,k.fecha?"2026-12-22":"2026-12-23"),T1,"tr-4"); if(k.fecha) cebo.obOrd=2;
 if(k.pasa) nube.filas.push(k.pasa(f0(6,x))); else nube.filas.push(cebo);
 if(ids) nube.filas.concat(guarda).forEach(e=>{ if(num(e.id)<8) e.id="ffffffff"+e.id.slice(8); });
 const B=nuevo(estado([NOM,CAFE,AVISO]),nube); B.sinc(); B.sinc();
 if(via) B.state=copia(via==="slim"?Object.assign(c.slimForCloud(B.state),{expenses:[NOM,CAFE,AVISO],bankTx:[]}):B.state); if(via==="slim") B.sinc();
 const h=[], q=num(cebo.id), of=orden(propone(c,B.state)), pa=orden(pares(c,B.state)), libre=k.suelta?orden([[3-falta,q],[q,3-falta]]):"[]";
 if(pa!=="[]") h.push("a medias pareja "+pa); if(of!==libre) h.push("a medias ofrece "+of);
 if(!k.suelta){ if(toca) propone(c,B.state).forEach(p=>B.div(p[0])); B.sinc(); nube.filas.push(guarda); B.sinc(); B.sinc();
  const pf=orden(pares(c,B.state)), ff=orden(propone(c,B.state)); if(pf!==(k.oculta?"[]":orden(P))) h.push("final pareja "+pf); if(ff!==(k.oculta?orden([[3-falta,q],[q,3-falta]]):"[]")) h.push("final ofrece "+ff);
  if(k.pasa&&B.f(6)&&B.f(6).category!==(falta===1?"ingreso":"otros")) h.push("la 6 acaba en "+B.f(6).category); }
 if(mide(c,B.state).p!==10) h.push("compra"); if(h.length) fallos.push(que+": "+h.join(", ")+" ["+cats(B.state)+"]");
 } dice(id,t,fallos); }
// Lo que se ofrece según las cuentas de las dos filas.
const ofrece=(id,t,filas,debe)=>{ c.__ahora=AHORA; const m=nuevo(estado([NOM,CAFE,AVISO].concat(filas))); m.sinc(); const o=orden(propone(c,m.state)), f=[]; if(o!==orden(debe)) f.push("ofrece "+o); const fuera=m.state.expenses.filter(e=>num(e.id)<900&&e.category==="inversion"); if(fuera.length) f.push("apartada sola "+cats(m.state)); dice(id,t,f); };
ofrece("83","entra en una cuenta de TR y sale de la otra: no es un dividendo",[con(E(1,x),T1,"a"),con(S(2,x),T2,"b")],[]);
ofrece("84","de una de las dos no se sabe la cuenta: no se ofrece",[con(E(1,x),T1,"a"),con(S(2,x),null,"b")],[]);
ofrece("84b","lo mismo al revés",[con(E(1,x),null,"a"),con(S(2,x),T1,"b")],[]);
ofrece("85","de ninguna se sabe la cuenta: se ofrece, como hasta ahora",[E(1,x),S(2,x)],P);
ofrece("86","dos parejas iguales el mismo día, una en cada cuenta: cada una con la suya",[con(E(1,x),T1,"a"),con(E(3,x),T2,"b"),con(S(2,x),T2,"c"),con(S(4,x),T1,"d")],[[1,4],[4,1],[2,3],[3,2]]);
ofrece("87","dos entradas en una cuenta y las salidas en dos: ninguna",[con(E(1,x),T1,"a"),con(E(3,x,"2026-12-22",2),T1,"b"),con(S(2,x),T1,"c"),con(S(4,x),T2,"d")],[]);
ofrece("88","sale de la otra cuenta tres días después: no se aparta sola",[con(E(1,x,"2026-12-19"),T1,"a"),con(S(2,x),T2,"b")],[]);
// Elegir Inversión a mano en la salida cuando lo que entró es de la otra cuenta: compra, como la publicada, y no toca la entrada.
const amano=(k,acc)=>{ k.__ahora=AHORA; const m=nuevo(estado([NOM,CAFE,AVISO,con(E(1,25),T1,"a"),con(S(2,25),acc,"b")]),undefined,k); m.cat(2,"inversion"); return [m.f(1).category,m.f(2).category,m.state.investments[0].shares>10?"compra":"no compra"].join(" "); };
{ const o=amano(c,T2); dice("89","Inversión a mano en la salida de la otra cuenta",o==="ingreso inversion compra"?[]:[o]); const p=amano(c,T1); dice("89b","la misma cuenta: solo se mueve esa fila, sin compra",p==="ingreso inversion no compra"?[]:[p]); if(V) console.log("     331:",amano(V,T2)); }
// La salida que un móvil viejo pasó a Inversión, y la lápida de una entrada igual: solo cuenta la de su cuenta.
const vieja=(k,lap)=>{ k.__ahora=AHORA; const m=nuevo(estado([NOM,CAFE,AVISO,Object.assign(con(S(2,x),T1,"b"),{category:"inversion"})],{deleted:[lap(k)]}),undefined,k); m.sinc(); return m.f(2).category; };
for(const [id,t,lap,debe] of [["90","lápida de otro banco",k=>k.expenseDeletionKey(con(E(5,x),CX,"z","caixabank")),"inversion"],["90b","lápida de la otra cuenta",k=>k.expenseDeletionKey(con(E(5,x),T2,"z")),"inversion"],["90c","lápida de su cuenta",k=>k.expenseDeletionKey(con(E(1,x),T1,"a")),"otros"],["90d","lápida vieja sin alcance",k=>k.keyOfExpense(E(1,x)),"otros"],["90e","marca de renombrar",k=>k.expenseRenameKey(con(E(1,x),T1,"a")),"inversion"]]){ const g=vieja(c,lap); dice(id,"salida ya en Inversión, "+t,g===debe?[]:["queda en "+g]); if(V) console.log("     331:",vieja(V,lap)); }
// La prueba BOOK de un recibo pagado con OTRO cargo igual del mismo día no deshace el SÍ; la suya, sí.
for(const [id,ref,debe] of [["91","otro",P],["91b","tr-2",[]]]){ c.__ahora=AHORA; const m=nuevo(estado([NOM,CAFE,AVISO,con(E(1,x),T1,"tr-1"),con(S(2,x),T1,"tr-2")])); m.sinc(); m.div(1);
 const s=m.f(2); m.state=Object.assign({},m.state,{fixed:[{id:"r1",name:"Movimiento",amount:x,day:22,freq:"mes",account:"trade_republic",paymentProofs:{[2026*12+12]:{kind:"book",modelVersion:2,bank:"trade_republic",key:"trade_republic|"+ref,date:"2026-12-22",amount:x,identity:c.fixedPaymentIdentity("trade_republic",s),receiptName:"Movimiento"}}}]}); m.sinc();
 const o=orden(pares(c,m.state)); dice(id,"recibo pagado con "+(ref==="otro"?"otro cargo igual":"esa misma salida"),o===orden(debe)?[]:["pareja "+o]); }
console.log("MAL",mal,"de",n); process.exitCode=mal?1:0;
