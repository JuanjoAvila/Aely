import fs from "node:fs";
// La cuenta de un movimiento corregida por el banco: mismo id, otra cuenta (filas 108-121 de tabla-dividendo.md). `debe` escrito a mano. Datos inventados.
// Uso: node casos6.mjs <árbol> [árbol que dejó las copias guardadas]. A y B leen en cada paso; C es un móvil recién abierto al final.
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,fila,uuid,estado,nubeDe,mide,pares,num,AHORA} from "./lib2.mjs";
const c=await arbol(process.argv[2]), viejo=process.argv[3]?await arbol(process.argv[3]):null, q=()=>new Promise(r=>setImmediate(r)), x=0.47, T1="TR-001", T2="TR-002", T3="TR-003"; let mal=0,n=0;
const de=(f,acc,ref)=>Object.assign({},f,{obAcc:acc},ref?{extId:ref}:{});
const mia=e=>num(e.id)<900, filas=m=>m.state.expenses.filter(e=>mia(e)&&!c.expenseIsTombstoned(e,c.expenseDeletedSet(m.state)));
const foto=m=>({f:filas(m).map(e=>num(e.id)+(e.obAcc?"@"+e.obAcc.slice(-1):"")+":"+e.category).sort().join(" "),m:Object.values(mide(c,m.state)).slice(0,3).join("/"),p:pares(c,m.state).length/2,
 claves:new Set(filas(m).map(e=>c.expenseDeletionKey(e))).size===filas(m).length, nota:filas(m).map(e=>e.note).filter(Boolean).join()});
/* k.ini filas; k.pasos: [función(nube,A,B)…], tras cada una leen los dos; k.debe {f,m,p}. */
async function caso(id,t,k){ const h=[]; for(const ref of k.refs||[1,0]) for(const orden of ["AB","BA"]) for(const reinicio of [0,1]){
 c.__ahora=AHORA; if(viejo) viejo.__ahora=AHORA; const ini=k.ini(ref), s=estado([NOM,CAFE,AVISO].concat(ini),k.estado), nube=nubeDe(s); let M={A:movil(c,copia(s),nube),B:movil(c,copia(s),nube)};
 const leen=()=>{ for(const o of orden+orden) M[o].sinc(); if(reinicio) for(const o of "AB") M[o].state=copia(M[o].state); };
 leen(); if(k.antes){ await k.antes(M.A,M.B); await q(); leen(); }
 // Lo que ya quedó guardado dos veces con la versión publicada.
 if(k.guardado){ if(!viejo) return; for(const o of "AB"){ const v=movil(viejo,M[o].state,nube); M[o].v=v; } }
 for(const p of k.pasos||[]){ await p(nube,M.A,M.B); await q(); if(k.guardado){ for(const o of orden+orden) M[o].v.sinc(); for(const o of "AB") M[o].state=M[o].v.state; if(viejo) c.__ahora=Math.max(c.__ahora,viejo.__ahora); } else leen(); }
 if(k.guardado){ const d=filas(M.A).length; if(d<=ini.length) h.push("la semilla no quedó duplicada"); if(k.luego) await k.luego(nube,M.A,M.B); await q(); leen(); }
 const C=movil(c,estado([NOM,CAFE,AVISO],k.estado),nube); C.sinc(); C.sinc(); M.C=C;
 const que=(ref?"ref":"sin ref")+" "+orden+(reinicio?" reinicio":"");
 for(const o of "ABC"){ const m=M[o], a=foto(m), d=Object.assign({},k.debe,ref?null:k.sinRef,k["debe"+o]); for(const z in d) if(d[z]!=null&&a[z]!==d[z]) h.push(que+" "+o+" "+z+" "+a[z]);
  (globalThis.F=globalThis.F||{})[id+"|"+que+"|"+o]=[!Object.entries(d).some(([z,v])=>v!=null&&a[z]!==v)&&a.claves,a.f+" · "+a.m+" · "+a.p+" · "+a.nota]; if(!a.claves) h.push(que+" "+o+" dos filas con la misma clave de borrado");
  const ya=JSON.stringify(m.state.expenses), r=c.mergeExpensesFromCloud(m.state.expenses,copia(nube.filas),c.__ahora,c.expenseDeletedSet(m.state)); if(r.nuevos) h.push(que+" "+o+" otra lectura añade "+r.nuevos);
  m.sinc(); m.sinc(); if(JSON.stringify(m.state.expenses)!==ya) h.push(que+" "+o+" no se queda quieto"); }
 } n++; if(h.length) mal++; console.log(h.length?"MAL":"bien",id,t,h.length?"\n     "+h.slice(0,4).join("\n     ")+"\n     ... "+h.length:""); }
const pon=(k,acc,mas)=>nube=>{ nube.filas=nube.filas.map(f=>num(f.id)===k?Object.assign({},f,{obAcc:acc},mas):f); };
const COMPRA=ref=>[de(S(2,25),T1,ref&&"r2")], C1={f:"2@2:otros",m:"40.1/1500/1459.9"};
await caso("108","compra, la cuenta se corrige una vez",{ini:COMPRA,pasos:[pon(2,T2)],debe:C1});
await caso("108b","dos veces",{ini:COMPRA,pasos:[pon(2,T2),pon(2,T3)],debe:{...C1,f:"2@3:otros"}});
await caso("108c","y vuelve a la original",{ini:COMPRA,pasos:[pon(2,T2),pon(2,T1)],debe:{...C1,f:"2@1:otros"}});
await caso("108d","B no lee entre las dos",{ini:COMPRA,pasos:[(nu,A,B)=>{ B.red=false; pon(2,T2)(nu); },(nu,A,B)=>{ B.red=true; pon(2,T3)(nu); }],debe:{...C1,f:"2@3:otros"}});
await caso("108e","un ingreso",{ini:ref=>[de(E(1,25),T1,ref&&"r1")],pasos:[pon(1,T2)],debe:{f:"1@2:ingreso",m:"15.1/1525/1509.9"}});
const DIV=ref=>[de(E(1,x),T1,ref&&"r1"),de(S(2,x),T1,ref&&"r2")], SI=A=>A.div(1), DIS={f:"1@1:ingreso 2@2:otros",m:"15.57/1500.47/1484.9",p:0}, PAR={f:"1@1:inversion 2@1:inversion",m:"15.1/1500/1484.9",p:1};
await caso("109","dividendo aceptado; la salida pasa a otra cuenta",{ini:DIV,antes:SI,pasos:[pon(2,T2)],debe:DIS});
await caso("109b","y luego vuelve a la original",{ini:DIV,antes:SI,pasos:[pon(2,T2),pon(2,T1)],debe:PAR});
await caso("109c","se corrigen las dos, una detrás de otra",{ini:DIV,antes:SI,pasos:[pon(2,T2),pon(1,T2)],debe:{...PAR,f:"1@2:inversion 2@2:inversion"}});
await caso("109d","aceptado sin saber la cuenta; llega distinta y se corrige (Chatin)",{ini:ref=>[E(1,x),S(2,x)],antes:SI,pasos:[nu=>{ pon(1,T1,{extId:"r1"})(nu); pon(2,T2,{extId:"r2"})(nu); },pon(2,T1)],debe:PAR});
await caso("109e","sin contestar",{ini:DIV,pasos:[pon(2,T2)],debe:DIS});
await caso("109f","sin contestar y vuelve: cuentan las dos",{ini:DIV,pasos:[pon(2,T2),pon(2,T1)],debe:{...DIS,f:"1@1:ingreso 2@1:otros"}});
await caso("109g","dijo que no antes",{ini:DIV,antes:async A=>{ A.div(1); await q(); A.no(1); },pasos:[pon(2,T2),pon(2,T1)],debe:{...DIS,f:"1@1:ingreso 2@1:otros"}});
await caso("110","categoría a mano antes, ya subida",{ini:COMPRA,antes:A=>A.cat(2,"ocio"),pasos:[pon(2,T2)],debe:{...C1,f:"2@2:ocio"}});
await caso("110b","categoría a mano sin red y se corrige mientras",{ini:COMPRA,pasos:[(nu,A)=>{ A.red=false; A.cat(2,"ocio"); A.red=true; pon(2,T2)(nu); }],debe:{...C1,f:"2@2:ocio"}});
await caso("110c","categoría a mano después, en B, y otra corrección",{ini:COMPRA,pasos:[pon(2,T2),(nu,A,B)=>B.cat(2,"ocio"),pon(2,T3)],debe:{...C1,f:"2@3:ocio"}});
await caso("110d","categoría en A sin red, dos correcciones y vuelve",{ini:COMPRA,pasos:[(nu,A)=>{ A.red=false; A.cat(2,"ocio"); pon(2,T2)(nu); },(nu,A)=>{ A.red=true; pon(2,T1)(nu); }],debe:{...C1,f:"2@1:ocio"}});
await caso("110e","nota puesta a mano",{ini:COMPRA,pasos:[(nu,A,B)=>{ for(const m of [A,B]) m.state=Object.assign({},m.state,{expenses:m.state.expenses.map(e=>num(e.id)===2?Object.assign({},e,{note:"regalo",noteEdited:true}):e)}); pon(2,T2)(nu); }],debe:{...C1,nota:"regalo"},debeC:{nota:""}});
await caso("111","la salida puesta en Inversión a mano",{ini:DIV,antes:A=>A.cat(2,"inversion"),pasos:[pon(2,T2)],debe:{f:"1@1:ingreso 2@2:inversion",m:"15.1/1500.47/1485.37",p:0}});
await caso("111b","y vuelve a la original",{ini:DIV,antes:A=>A.cat(2,"inversion"),pasos:[pon(2,T2),pon(2,T1)],debe:{f:"1@1:ingreso 2@1:inversion",m:"15.1/1500.47/1485.37",p:0}});
await caso("111c","la salida corregida y después a mano en Inversión, y otra vez",{ini:DIV,antes:SI,pasos:[pon(2,T2),(nu,A)=>A.cat(2,"inversion"),pon(2,T3)],debe:{f:"1@1:ingreso 2@3:inversion",m:"15.1/1500.47/1485.37",p:0}});
const DOS=ref=>[de(S(2,25),T1,ref&&"r2"),de(S(3,25),T2,ref&&"r3")], D2={f:"2@1:otros 3@2:otros",m:"65.1/1500/1434.9"};
await caso("112","dos cargos iguales de verdad en dos cuentas",{ini:DOS,pasos:[()=>{}],debe:D2});
await caso("112b","y el segundo se corrige a la del primero",{ini:DOS,pasos:[pon(3,T1)],refs:[1],debe:{...D2,f:"2@1:otros 3@1:otros"}});
await caso("112c","y se intercambian las cuentas",{ini:DOS,pasos:[nu=>{ pon(2,T2)(nu); pon(3,T1)(nu); }],debe:{...D2,f:"2@2:otros 3@1:otros"}});
await caso("112d","el primero pasa a una tercera",{ini:DOS,pasos:[pon(2,T3)],debe:{...D2,f:"2@3:otros 3@2:otros"}});
await caso("112e","con categorías distintas a mano y se intercambian",{ini:DOS,antes:async A=>{ A.cat(2,"ocio"); await q(); A.cat(3,"super"); },pasos:[nu=>{ pon(2,T2)(nu); pon(3,T1)(nu); }],debe:{...D2,f:"2@2:ocio 3@1:super"}});
const REF=()=>[de(S(2,25),T1,"misma"),de(S(3,25),T2,"misma")];
await caso("113","la misma referencia en dos cuentas, ids distintos",{ini:REF,refs:[1],pasos:[()=>{}],debe:D2});
await caso("113b","y una pasa a una tercera cuenta",{ini:REF,refs:[1],pasos:[pon(3,T3)],debe:{...D2,f:"2@1:otros 3@3:otros"}});
await caso("113c","y una pasa a la cuenta de la otra: como un móvil recién abierto",{ini:REF,refs:[1],pasos:[pon(3,T1)],debe:{m:"40.1/1500/1459.9"}});
const G={guardado:true,refs:[1]};
await caso("114","las dos copias ya guardadas en A y B: se curan al leer",{...G,ini:COMPRA,pasos:[pon(2,T2)],debe:C1});
await caso("114b","tres copias guardadas",{...G,ini:COMPRA,pasos:[pon(2,T2),pon(2,T3)],debe:{...C1,f:"2@3:otros"}});
await caso("114c","dos guardadas y la nube ha vuelto a la primera",{...G,ini:COMPRA,pasos:[pon(2,T2),pon(2,T1)],debe:{...C1,f:"2@1:otros"}});
await caso("114d","guardadas, y la categoría cambió en la nube",{...G,ini:COMPRA,pasos:[pon(2,T2)],luego:pon(2,T2,{category:"ocio"}),debe:{...C1,f:"2@2:ocio"}});
await caso("114e","guardadas con categorías distintas, y la nube cambia después a otra",{...G,ini:COMPRA,antes:A=>A.cat(2,"super"),pasos:[pon(2,T2),pon(2,T2,{category:"otros"})],luego:pon(2,T2,{category:"ocio"}),debe:{...C1,f:"2@2:ocio"}});
await caso("114f","guardadas y la elegida a mano sin subir está en la vieja",{...G,ini:COMPRA,pasos:[pon(2,T2)],luego:(nu,A)=>{ A.state=Object.assign({},A.state,{expenses:A.state.expenses.map(e=>num(e.id)===2&&e.obAcc===T1?Object.assign({},e,{category:"ocio",catStale:["otros"]}):e)}); },debe:{...C1,f:"2@2:ocio"}});
await caso("114g","dividendo con la salida guardada dos veces (Chatin)",{...G,ini:DIV,antes:SI,pasos:[pon(2,T2),pon(2,T1)],debe:PAR});
await caso("114n","dividendo aceptado, la salida guardada en dos cuentas",{...G,ini:DIV,antes:SI,pasos:[pon(2,T2)],debe:DIS});
await caso("114o","la entrada guardada en dos cuentas",{...G,ini:DIV,antes:SI,pasos:[pon(1,T2)],debe:{m:"15.1/1500/1484.9"},debeC:{f:"1@2:ingreso 2@1:otros",m:"15.57/1500.47/1484.9",p:0}});
await caso("114p","las dos guardadas en dos cuentas",{...G,ini:DIV,antes:SI,pasos:[pon(1,T2),pon(2,T2)],debe:{}});
await caso("114q","sin contestar, la salida guardada en dos cuentas",{...G,ini:DIV,pasos:[pon(2,T2)],debe:{}});
await caso("114r","dijo que no, la salida guardada en dos cuentas",{...G,ini:DIV,antes:async A=>{ A.div(1); await q(); A.no(1); },pasos:[pon(2,T2),pon(2,T1)],debe:{}});
await caso("114s","guardada dos veces y el banco corrige otra vez",{...G,ini:DIV,antes:SI,pasos:[pon(2,T2)],luego:pon(2,T3),debe:{m:"15.1/1500/1484.9"},debeC:{f:"1@1:ingreso 2@3:otros",m:"15.57/1500.47/1484.9",p:0}});
await caso("114t","guardada dos veces y después dice que sí",{...G,ini:DIV,pasos:[pon(2,T2),pon(2,T1)],luego:(nu,A)=>A.div(1),debe:{}});
await caso("114u","guardada dos veces y después dice que no",{...G,ini:DIV,antes:SI,pasos:[pon(2,T2),pon(2,T1)],luego:(nu,A)=>A.no(1),debe:{m:"15.57/1500.47/1484.9"}});
await caso("114v","aceptado sin saber la cuenta y guardada en dos",{...G,ini:()=>[E(1,x),S(2,x)],antes:SI,pasos:[nu=>{ pon(1,T1,{extId:"r1"})(nu); pon(2,T2,{extId:"r2"})(nu); },pon(2,T1)],debe:{}});
await caso("114h","guardadas sin referencia: no se quita ninguna a ciegas",{guardado:true,refs:[0],ini:COMPRA,pasos:[pon(2,T2)],debe:{f:"2@1:otros 2@2:otros"},debeC:{f:"2@2:otros"}});
const enVieja=(m,p)=>{ m.state=Object.assign({},m.state,{expenses:m.state.expenses.map(e=>num(e.id)===2&&e.obAcc===T1?Object.assign({},e,p):e)}); };
await caso("114i","guardadas; la vieja sigue en una deuda que ya se soltó: no vuelve",{...G,estado:{debts:[{id:"d1",name:"Coche",balance:1000,monthly:25}]},ini:COMPRA,pasos:[pon(2,T2)],luego:(nu,A,B)=>[A,B].forEach(m=>enVieja(m,{category:"deudas",debtId:"d1"})),debe:C1});
await caso("114j","guardadas; la nota a mano está en la vieja",{...G,ini:COMPRA,pasos:[pon(2,T2)],luego:(nu,A,B)=>[A,B].forEach(m=>enVieja(m,{note:"regalo",noteEdited:true})),debe:{...C1,nota:"regalo"},debeC:{nota:""}});
await caso("114k","tres guardadas, la nube en una cuarta cuenta",{...G,ini:COMPRA,pasos:[pon(2,T2),pon(2,T3)],luego:pon(2,"TR-004",{category:"ocio"}),debe:{...C1,f:"2@4:ocio"}});
await caso("114l","dos iguales de verdad y uno guardado dos veces: queda uno de cada",{...G,ini:DOS,pasos:[pon(2,T3)],debe:{...D2,f:"2@3:otros 3@2:otros"}});
await caso("114m","guardadas de la misma id con otra referencia o importe: esas no se tocan",{...G,ini:COMPRA,pasos:[pon(2,T2)],luego:(nu,A,B)=>[A,B].forEach(m=>{ m.state=Object.assign({},m.state,{expenses:m.state.expenses.map(e=>num(e.id)===2&&e.obAcc===T2?Object.assign({},e,{extId:"otra",amount:30}):e)}); }),debe:{f:"2@2:otros 2@2:otros",m:"70.1/1500/1429.9"},debeC:C1});
await caso("115","la referencia llega a la vez que la cuenta corregida",{ini:()=>[de(S(2,25),T1)],refs:[0],pasos:[pon(2,T2,{extId:"r2"})],debe:C1});
await caso("115b","pendiente que se asienta con otra referencia y otra cuenta",{ini:()=>[Object.assign(de(S(2,25),T1,"p2"),{obPending:true})],refs:[1],pasos:[pon(2,T2,{extId:"r2",obPending:undefined,obPendingRef:"p2"})],debe:C1});
await caso("115c","mismo id y otra referencia sin nada que las una: son dos",{ini:COMPRA,refs:[1],pasos:[pon(2,T2,{extId:"otra"})],debe:{m:"65.1/1500/1434.9"},debeC:{m:"40.1/1500/1459.9"}});
await caso("116","cambia la cuenta y el importe a la vez",{ini:COMPRA,refs:[1],pasos:[pon(2,T2,{amount:27})],debe:{f:"2@2:otros",m:"42.1/1500/1457.9"}});
await caso("117","corregida y borrada en A: no vuelve en ninguno",{ini:COMPRA,pasos:[pon(2,T2),(nu,A)=>A.borra(2)],debe:{f:"",m:"15.1/1500/1484.9"}});
await caso("117b","y se deshace el borrado",{ini:COMPRA,pasos:[pon(2,T2),(nu,A)=>{ A.borra(2); A.deshaz(); }],debe:C1});
await caso("117c","dos iguales, el segundo corregido a la cuenta del primero y borrado: queda el primero",{ini:DOS,refs:[1],pasos:[pon(3,T1),(nu,A)=>A.borra(3)],debe:{f:"2@1:otros",m:"40.1/1500/1459.9"}});
await caso("117d","lo mismo y se borra el primero: queda el segundo",{ini:DOS,refs:[1],pasos:[pon(3,T1),(nu,A)=>A.borra(2)],debe:{f:"3@1:otros",m:"40.1/1500/1459.9"},
  // Heredado (la 334 igual): la nube no lleva número de orden y la lápida del primero tapa al segundo en un móvil recién abierto.
  debeC:{f:"",m:"15.1/1500/1484.9"}});
const LUZ={fixed:[{id:"luz",name:"Luz",amount:25,day:22,freq:"mes",account:"trade_republic"}]};
await caso("118","cargo enlazado a un recibo",{ini:COMPRA,estado:LUZ,antes:A=>A.enlaza(2,"luz"),pasos:[pon(2,T2)],debe:{f:"2@2:otros"}});
await caso("119","aviso del móvil sin cuenta y su fila del banco corregida",{ini:ref=>[de(S(2,25),T1,ref&&"r2"),fila(7,"2026-12-22",25,"Movimiento","otros",{source:"macrodroid"})],pasos:[pon(2,T2)],debe:{m:"40.1/1500/1459.9"}});
//console.log("MAL",mal,"de",n); process.exitCode=mal?1:0;
fs.writeFileSync(process.argv[4],JSON.stringify(globalThis.F));
