// Filas 31-52 de tabla-dividendo.md. `debe` = [gasto, ingreso, neto, participaciones] escrito a mano antes de programar.
// Uso: node casos2.mjs <árbol> [árbol...]   Datos inventados.
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,nubeDe,mide,cats,pares,num,AHORA} from "./lib2.mjs";
const x=0.47, X=25, luz=(f)=>({fixed:[Object.assign({id:"r1",day:22,freq:"mes",account:"trade_republic",name:"Luz Ejemplo",amount:X},f)]});
const d=(g,i,p=10)=>[+(15.1+g).toFixed(2),+(1500+i).toFixed(2),+(1484.9+i-g).toFixed(2),p];
const nuevo=c=>!!c.dividendoReinvertido, no=(m,n=1)=>{ if(nuevo(m.c)) m.no(n); else { m.cat(1,"ingreso"); m.cat(2,"otros"); } };
const uno=(v,cambios,fn)=>(c)=>{ const m=movil(c,estado([NOM,CAFE,AVISO,E(1,v),S(2,v)],cambios)); m.sinc(); const nota=fn(m); m.sinc(); m.sinc(); return [m,m,nota]; };
// Dos móviles al día. `pasos(A,B,junta)` se hace sin red; luego vuelven en `orden`. Prueba los cuatro cruces de ids y orden, con reinicio.
const dos=(v,cambios,pasos,antes)=>(c)=>{ const todos=[];
  for(const ids of [false,true]) for(const orden of ["AB","BA"]) for(const rei of [false,true]){
    c.__ahora=AHORA; const s=estado([NOM,CAFE,AVISO,E(1,v),S(2,v)],cambios), nube=nubeDe(s), b=copia(s); if(ids) b.expenses.forEach(e=>{ if(num(e.id)<3) e.id="ffffffff"+e.id.slice(8); });
    const M={A:movil(c,copia(s),nube),B:movil(c,b,nube)}, junta=()=>{ M.A.red=M.B.red=true; for(let i=0;i<3;i++){ M.A.sinc(); M.B.sinc(); } M.A.red=M.B.red=false; };
    junta(); pasos(M.A,M.B,junta,c); if(rei) for(const k of "AB") M[k].state=copia(M[k].state);
    for(const k of orden){ M[k].red=true; M[k].sinc(); } if(antes) antes(nube); for(let i=0;i<4;i++) for(const k of orden) M[k].sinc();
    todos.push([M.A,M.B,(ids?"ids distintos ":"")+orden+(rei?" reinicio":"")]);
  } return todos; };
const ofrece=m=>nuevo(m.c)?m.state.expenses.filter(e=>m.c.dividendoPosible(e,m.state)||m.c.dividendoDescartado(e,m.state)).map(e=>num(e.id)):[];
export const CASOS=[
 ["31","Salida de 25,00 enlazada al recibo de la luz",d(0,X),{par:0,ofrece:0},uno(X,luz(),m=>m.enlaza(2,"r1"))],
 ["32","Enlazada a la luz y luego puesta en Inversión con las categorías",d(0,X),{par:0,ofrece:0,recibo:"r1"},uno(X,luz(),m=>{ m.enlaza(2,"r1"); m.cat(2,"inversion"); })],
 ["33","Enlazada a la luz y se intenta el botón del dividendo",d(0,X),{par:0,ofrece:0,recibo:"r1"},uno(X,luz(),m=>{ m.enlaza(2,"r1"); m.div(2); })],
 ["34","Enlazada y luego «No es este recibo»; Plan sigue esperando la luz",d(X,X),{par:0,ofrece:0},uno(X,luz(),m=>{ m.enlaza(2,"r1"); m.suelta(2); })],
 ["35","SÍ y «No es un dividendo», con céntimos",d(x,x),{par:0,ofrece:2},uno(x,{},m=>{ m.div(2); no(m); })],
 ["36","SÍ, «No es un dividendo» y SÍ otra vez",d(0,0),{par:2},uno(x,{},m=>{ m.div(2); no(m); m.div(1); })],
 ["37","Sin contestar: la salida a Inversión con las categorías, no con el botón",d(0,x),{par:0},uno(x,{},m=>m.cat(2,"inversion"))],
 ["38","Sin contestar: la entrada a Inversión con las categorías",d(x,0),{par:0},uno(x,{},m=>m.cat(1,"inversion"))],
 ["39","SÍ, se borra la salida y se deshace",d(0,0),{par:2},uno(x,{},m=>{ m.div(2); m.borra(2); m.deshaz(); })],
 ["40","Enlazada a la luz, se borra y se deshace",d(0,X),{par:0,ofrece:0,recibo:"r1"},uno(X,luz(),m=>{ m.enlaza(2,"r1"); m.borra(2); m.deshaz(); })],
 ["41","SÍ y se cambia la fecha de la entrada al día anterior",d(0,0),{par:2},uno(x,{},m=>{ m.div(2); m.fecha(1,"2026-12-21"); })],
 ["42","Dos móviles: SÍ en A y, después, NO en B",d(x,x),{par:0,ofrece:2},dos(x,{},(A,B)=>{ A.div(1); B.div(1); no(B); })],
 ["43","Dos móviles: SÍ y NO en B y, después, SÍ en A",d(0,0),{par:2},dos(x,{},(A,B)=>{ B.div(1); no(B); A.div(1); })],
 ["44","Dos móviles: contestan lo contrario a la misma hora",d(x,x),{par:0,ofrece:2},dos(x,{},(A,B,j,c)=>{ B.div(1); const t=c.__ahora; A.div(1); c.__ahora=t; no(B); })],
 ["45","Dos móviles: SÍ en A y la nube devuelve la entrada con la categoría vieja",d(0,0),{par:2},dos(x,{},(A,B)=>{ A.div(1); },n=>{ n.filas.find(e=>num(e.id)===1).category="ingreso"; })],
 ["46","Dos móviles: SÍ en A y, después, la salida a Súper en B",d(x,x),{par:0},dos(x,{},(A,B)=>{ A.div(1); B.cat(2,"super"); })],
 ["47","Dos móviles: SÍ en A y la salida enlazada a la luz en B",d(0,X),{par:0,ofrece:0,recibo:"r1"},dos(X,luz({amount:X/2,bankAmount:X}),(A,B,j)=>{ const f=A.state.fixed; A.state.fixed=[]; A.div(1); A.state.fixed=f; B.enlaza(2,"r1"); })],
 ["48","Lo mismo y luego «No es este recibo»: el SÍ viejo no vuelve solo",d(X,X),{par:0,ofrece:0},dos(X,luz(),(A,B,j)=>{ const f=A.state.fixed; A.state.fixed=[]; A.div(1); A.state.fixed=f; B.enlaza(2,"r1"); j(); B.suelta(2); })],
 ["49","Dos móviles: SÍ, cambio de fecha en A y, después, NO en B sin haberlo visto",d(x,x),{par:0,fecha:1},dos(x,{},(A,B,j)=>{ A.div(1); j(); A.fecha(1,"2026-12-21"); no(B); })],
 ["50","Dos móviles: SÍ y NO vistos por los dos y, después, cambio de fecha en A",d(x,x),{par:0,fecha:1},dos(x,{},(A,B,j)=>{ A.div(1); j(); no(B); j(); A.fecha(1,"2026-12-21"); })],
 ["51","Recibo compartido «Movimiento»: tu parte 12,50 y el banco cobra 25,00",d(0,X),{par:0,ofrece:0},uno(X,luz({name:"Movimiento",amount:X/2,bankAmount:X}),()=>{})],
 ["52","Dos móviles: SÍ en A y, después, la salida a Inversión a mano en B, que ya lo había quitado",d(0,x),{par:0},dos(x,{},(A,B,j)=>{ A.div(1); j(); no(B); B.cat(2,"inversion"); })],
];
let total=0; const RES={};
for(const r of process.argv.slice(2)){ const c=await arbol(r); let mal=0; console.log("==",r);
 for(const [n,t,debe,mas,fn] of CASOS){ c.__ahora=AHORA; let v=fn(c); if(!Array.isArray(v[0])) v=[v]; const fallos=[]; let uv="";
  for(const [A,B,que] of v) for(const m of A===B?[A]:[A,B]){
   // Fallo ya publicado y ajeno al dividendo: al cambiar la fecha en un móvil, el otro deja de contar esa fila si tiene el mismo id. Ahí solo se miran las categorías.
   if(mas.fecha&&m===B&&!que.startsWith("ids")){ if(!cats(m.state).includes("1:ingreso")||!cats(m.state).includes("2:otros")) fallos.push(que+" B: "+cats(m.state)); continue; }
   const q=mide(c,m.state), y=[q.g,q.i,q.n,q.p], k=[]; uv=y.map(z=>z.toFixed(2)).join(" / ");
   if(JSON.stringify(y)!==JSON.stringify(debe)) k.push(y.join("/")); if(nuevo(c)){ if(mas.par!=null&&pares(c,m.state).length!==mas.par) k.push("pareja "+pares(c,m.state).length); if(mas.ofrece!=null&&ofrece(m).length!==mas.ofrece) k.push("ofrece "+ofrece(m).length); }
   if(mas.recibo&&(m.f(2)||{}).reciboId!==mas.recibo) k.push("sin recibo"); if(k.length) fallos.push((A===B?"":que+" "+(m===A?"A":"B")+": ")+k.join(", ")+" ["+cats(m.state)+"]"); }
  if(fallos.length) mal++; (RES[n]=RES[n]||[]).push(uv+(fallos.length?" MAL":"")); console.log(fallos.length?"MAL":"bien",n,t,"| debe",debe.join("/"),fallos.length?"\n     "+Array.from(new Set(fallos)).slice(0,4).join("\n     ")+(fallos.length>4?"\n     ... "+fallos.length:""):""); }
 console.log("MAL",mal,"de",CASOS.length); total+=mal; }
process.exitCode=total?1:0;
import fs from "node:fs"; if(process.env.FILAS) fs.writeFileSync(process.env.FILAS,JSON.stringify(CASOS.map(k=>[k[0],k[1],k[2],k[3],RES[k[0]]])));
