// Orden de llegada: el primer móvil habla de 1/2 y el segundo recibe las filas de una en una, en todos los órdenes, con otras dos iguales.
// En cada parada: 1. no se ofrece una pata de lo dicho mientras la otra falte y no conste borrada; 2. si se pulsa todo lo que se ofrece,
// al final la pareja 1/2 es la que dijo; 3. sin pulsar, los dos móviles acaban con las mismas parejas, propuestas y totales. Datos inventados.
// Uso: node llegadas.mjs <árbol>
import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,nubeDe,mide,cats,pares,propone,quien,num,AHORA} from "./lib2.mjs";
const c=await arbol(process.argv[2]), x=0.47, perm=l=>l.length<2?[l]:l.flatMap((a,i)=>perm(l.filter((_,j)=>j!==i)).map(p=>[a].concat(p)));
const DICE={ si:A=>A.div(1), "si,no":A=>{ A.div(1); A.no(1); }, "si,no,si":A=>{ A.div(1); A.no(1); A.div(2); }, "si,fecha1":A=>{ A.div(1); A.fecha(1,"2026-12-21"); }, "si,fecha2":A=>{ A.div(1); A.fecha(2,"2026-12-23"); }, "si,ida y vuelta":A=>{ A.div(1); A.fecha(1,"2026-12-21"); A.fecha(1,"2026-12-22"); },
 "si,borra1":A=>{ A.div(1); A.borra(1); }, "si,borra2":A=>{ A.div(1); A.borra(2); }, "si,borra1,deshaz":A=>{ A.div(1); A.borra(1); A.deshaz(); }, "si,fecha1,borra1":A=>{ A.div(1); A.fecha(1,"2026-12-21"); A.borra(1); }, "si,super2":A=>{ A.div(1); A.cat(2,"super"); } };
const n={pasadas:0,paradas:0,"ofrece pata reservada":0,"guarda otra pareja":0,"pareja a medias ajena":0,"moviles distintos":0,compra:0}, ej={}, mal=(k,t)=>{ n[k]++; (ej[k]=ej[k]||[]).length<4&&ej[k].push(t); };
const OTRAS=[]; for(const a of [null,"2026-12-20","2026-12-21","2026-12-22"]) for(const b of [null,"2026-12-22","2026-12-23","2026-12-25"]) if(a||b) OTRAS.push([a,b]);
for(const [dn,dice] of Object.entries(DICE)) for(const [a,b] of OTRAS){
 c.__ahora=AHORA; const s=estado([NOM,CAFE,AVISO,E(1,x),S(2,x)]), nube=nubeDe(s), A=movil(c,copia(s),nube); A.sinc(); dice(A); await new Promise(q=>setImmediate(q)); A.sinc(); A.sinc();
 // Las otras dos llevan su ordinal si caen el mismo día que las de verdad: con la misma identidad literal no se distinguen.
 const ocupa=(dia,sg)=>[["2026-12-22"]].concat(nube.filas.filter(e=>num(e.id)<3).map(e=>[e.date.slice(0,10)])).some(d=>d[0]===dia), otras=[]; if(a) otras.push(E(3,x,a,ocupa(a)||dn.includes("fecha")?2:1)); if(b) otras.push(S(4,x,b,ocupa(b)||dn.includes("fecha")?2:1));
 const mias=nube.filas.filter(e=>num(e.id)<3), dosvivas=mias.length===2, resto=nube.filas.filter(e=>num(e.id)>=3), vigente=dn==="si"||dn==="si,no,si"||/fecha.$|vuelta$|deshaz$/.test(dn), hora=c.__ahora;
 for(const vieja of [0,1]) for(const ids of [0,1]) for(const orden of perm(mias.concat(otras).map(e=>num(e.id)))) for(const via of ["","slim"]) for(const toca of [0,1]){
  c.__ahora=hora; const cada=copia(mias.concat(otras)); cada.forEach(e=>{ if(vieja&&num(e.id)<3&&e.category==="inversion") e.category=e.amount<0?"ingreso":"otros"; if(ids) e.id="ffffffff"+e.id.slice(8); });
  const nb={filas:copia(resto),blob:copia(nube.blob)}, A2=movil(c,copia(A.state),nb), B=movil(c,estado([NOM,CAFE,AVISO]),nb), q=[dn,"otras "+a+"/"+b,vieja?"vieja":"",ids?"ids":"",orden.join(""),via,toca?"pulsa":""].join(" "); n.pasadas++; B.sinc();
  let ajeno=false;
  for(const k of orden){ nb.filas.push(cada.find(e=>num(e.id)===k)); B.sinc(); if(via){ B.state=Object.assign(c.slimForCloud(B.state),{expenses:copia(B.state.expenses),bankTx:[]}); B.sinc(); } n.paradas++;
   const falta=dosvivas&&mias.some(e=>!B.f(num(e.id))), of=propone(c,B.state), pa=pares(c,B.state);
   if(falta&&dn!=="si,super2"&&of.some(p=>p[0]<3||p[1]<3)) mal("ofrece pata reservada",q+" "+JSON.stringify(of));
   if(pa.some(p=>(p[0]<3)!==(p[1]<3))&&!ajeno) mal("pareja a medias ajena",q+" "+JSON.stringify(pa));
   if(toca) for(const [p1,p2] of of) if(propone(c,B.state).some(w=>w[0]===p1)&&(falta||p1>2&&p2>2)){ B.div(p1); if(dn==="si,super2"||!dosvivas) ajeno=ajeno||p1<3||p2<3; }
   if(mide(c,B.state).p!==10) mal("compra",q);
  }
  for(let i=0;i<2;i++) B.sinc();
  const fin=pares(c,B.state);
  if(vigente&&!(fin.some(p=>p[0]===1&&p[1]===2))) mal("guarda otra pareja",q+" "+JSON.stringify(fin)+" "+cats(B.state));
  if(!vigente&&dosvivas&&!ajeno&&fin.some(p=>p[0]<3)) mal("guarda otra pareja",q+" "+JSON.stringify(fin));
  if(!toca&&!ids){ for(let i=0;i<3;i++){ A2.sinc(); B.sinc(); } const u=quien(c,A2.state), w=quien(c,B.state); if(u!==w||(!/fecha|vuelta/.test(dn)&&JSON.stringify(mide(c,A2.state))!==JSON.stringify(mide(c,B.state)))) mal("moviles distintos",q+" "+u+" "+w+" "+JSON.stringify([mide(c,A2.state),mide(c,B.state)])+cats(A2.state)+" / "+cats(B.state)); }
 }
}
console.log(JSON.stringify(n)); for(const [k,l] of Object.entries(ej)) console.log(k+"\n   "+l.join("\n   "));
process.exitCode=Object.entries(n).some(([k,v])=>k!=="pasadas"&&k!=="paradas"&&v)?1:0;
