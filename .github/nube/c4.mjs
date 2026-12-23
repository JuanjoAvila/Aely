// C4. A y B parten de la misma foto sin red, contestan lo contrario y corrigen dos compras; se unen en los dos órdenes, 3 vueltas y reinicio; C lo
// baja todo por primera vez. Pasa si A, B y C acaban iguales en cifras e ids y manda la última respuesta. El control es publicada con publicada.
import {carga,disco,deGit,estado,cargo,alDia,copia,orden,MANO} from "./comun.mjs";
import {movil,nubeDe,ve,reloj,mismaFila} from "./nube.mjs";
const N=carga(disco),V=carga(deGit),HOY="2027-02-28",MZ=[["VV",V,V,V],["NN",N,N,N],["NV",N,V,N],["VN",V,N,N]],res={},ej={},clases={};let casos=0;
const otro={id:"aca",name:"ACADEMIA INVENTADA",amount:50,freq:"mes",day:31,account:"sabadell",category:"deporte"};
function foto(day,vacio,ex){ const s=estado({recibo:{day},ve:"ambos",cargos:["2026-11-02","2026-12-02","2027-01-02"].concat(vacio?[]:["2027-02-02"]),otros:[otro]});cargo(s,"2027-02-28",{id:"b",nombre:MANO});cargo(s,"2027-02-27",{id:"c",nombre:MANO});
  const q=copia(alDia(V,s,HOY));q._savedAt=1;if(!ex) q.bankTx=[];return q; }
const pago=(m,f,ym)=>{ const p=(m.s.fixed.find(x=>x.id===f).paymentProofs||{})[ym];return p&&p.identity; },FEB=2027*12+2;
// [móvil, acción, comprobación de la última respuesta: (vista de cada móvil) → bien]
const en=(id,f)=>[(m,x)=>m.enlaza(x(id),f,2027,2)],su=(id,f)=>[(m,x)=>m.suelta(x(id),f,2027,2)],noe=id=>[(m,x)=>m.noEs(x(id))];
const veta=si=>[(m,x,c)=>m.veta("gim",c.auto,si)];
const CASOS={
 "A sí, B no es":[["A",en("b","gim")],["B",veta(true)]],"B no es, A sí":[["B",veta(true)],["A",en("b","gim")]],
 "dos compras para el mismo recibo":[["A",en("b","gim")],["B",en("c","gim")]],"la misma compra a dos recibos":[["A",en("b","gim")],["B",en("b","aca")]],
 "dos compras a dos recibos":[["A",en("b","gim")],["B",en("c","aca")]],"A enlaza y deshace, B enlaza antes":[["B",en("b","gim")],["A",en("b","gim")],["A",su("b","gim")]],
 "los dos lo ven, A deshace y B enlaza otra":[["A",en("b","gim")],["AB"],["A",su("b","gim")],["B",en("c","aca")]],"los dos lo ven, A deshace, B cambia":[["A",en("b","gim")],["AB"],["A",su("b","gim")],["B",su("b","gim")],["B",en("c","gim")]],
 "A veta, B quita el veto":[["A",veta(true)],["AB"],["A",veta(false)],["B",veta(true)]],"B veta, A quita el veto después":[["B",veta(true)],["AB"],["B",veta(true)],["A",veta(false)]],
 "enlace y No es este recibo":[["A",en("b","gim")],["AB"],["A",noe("b")],["B",en("c","aca")]]};
for(const [nom,pasos] of Object.entries(CASOS)) for(const day of [1,2,30,31]) for(const vacio of [false,true]) for(const ex of [true,false]) for(const vuelta of ["AB","BA"]) for(const ids of ["iguales","distintos"]) for(const modo of ["","tarde","parcial"]) for(const rei of [false,true]){
  const s0=foto(day,vacio,ex),auto=(Object.values(s0.fixed[0].paymentProofs||{}).slice(-1)[0]||{}).identity;if(!auto) continue;const clave=[nom,day,vacio,ex,vuelta,ids,modo,rei].join("/"),sale={};casos++;
  for(const [mz,VA,VB,VC] of MZ){ reloj.pon(HOY);const n=nubeDe(V,s0),A=movil(VA,s0,"A"),B=movil(VB,s0,"B"),M={A,B},x={A:i=>i,B:i=>ids==="distintos"?i+"_otro":i};
    if(ids==="distintos") B.s.expenses.forEach(e=>{ if(e.id==="b"||e.id==="c") e.id+="_otro"; });
    let guarda=null;if(modo==="tarde"){ guarda=n.filas.filter(e=>e.id==="c");n.filas=n.filas.filter(e=>e.id!=="c"); }
    A.sinc(n);B.sinc(n);A.red=B.red=false;const hechas=[];
    for(const [q,h] of pasos){ if(q==="AB"){ A.red=B.red=true;for(let i=0;i<3;i++){ A.sinc(n);B.sinc(n); }A.red=B.red=false; } else hechas.push(h[0](M[q],i=>M[q].s.expenses.some(e=>e.id===x[q](i))?x[q](i):i,{auto})); }
    if(rei){ A.reinicia();B.reinicia(); }
    for(const k of vuelta){ M[k].red=true;M[k].sinc(n); }if(guarda) n.filas.push(...copia(guarda).filter(e=>!n.filas.some(x=>mismaFila(x,e))));
    // Lectura parcial: A lee solo las dos últimas líneas del banco; B lo lee entero.
    if(modo==="parcial"&&ex){ A.banco(s0.bankTx.slice(-2));B.banco(s0.bankTx); }
    for(let i=0;i<3;i++) for(const k of vuelta) M[k].sinc(n);A.reinicia();B.reinicia();for(const k of vuelta) M[k].sinc(n);if(modo==="parcial"&&ex){ A.s.bankTx=copia(B.s.bankTx);for(let i=0;i<2;i++) for(const k of vuelta) M[k].sinc(n); }
    const vacioC=copia(s0);const C=movil(VC,{...vacioC,...copia(n.blob),_savedAt:0,expenses:[],bankTx:copia(B.s.bankTx)},"C");for(let i=0;i<2;i++) C.sinc(n);A.sinc(n);B.sinc(n);
    const lee=m=>{ const v=ve(m.V,m.s,HOY);return JSON.parse(JSON.stringify(v).replace(/_otro/g,"")); },a=lee(A),b=lee(B),c=lee(C),v=[];
    // Con versiones mezcladas solo se comparan entre sí los de la misma versión; la vieja y la nueva pueden atribuir un cargo a otro mes.
    const cmp=(p,q,P,Q,t)=>{ const d=(P===Q?Object.keys(p):['saldo','no','pruebas']).filter(k=>orden(p[k])!==orden(q[k]));if(d.length) v.push(t+' en '+d.join('+')); };
    cmp(a,b,VA,VB,"A y B distintos");cmp(a,c,VA,VC,"A y C distintos");cmp(b,c,VB,VC,"B y C distintos");
    const fr=[A,B,C].map(m=>[pago(m,"gim",FEB),pago(m,"aca",FEB),(m.s.reciboNo||[]).includes("gim|"+auto)].map(z=>String(z)).join(" "));
    sale[mz]={v,fr,hechas,b:[a,b,c]}; }
  // Manda la última respuesta: lo que dice la última acción que se pudo hacer.
  const ult=pasos[pasos.length-1],txt=String(ult[1]&&ult[1][0]);
  for(const mz of Object.keys(sale)){ const r=sale[mz],o=res[mz]=res[mz]||{casos:0};o.casos++;r.v.forEach(q=>o[q]=(o[q]||0)+1);if(r.v.length){ const k=[mz,nom,vacio?'cajón libre':'cajón lleno','ids '+ids,r.v.join(' / '),orden(r.hechas),'VV:'+(sale.VV.v.length?'igual de distinto':'iguales '+orden(sale.VV.hechas))].join(' | ');clases[k]=(clases[k]||0)+1; }r.nuevo=mz==="VV"?[]:r.v.filter(q=>!sale.VV.v.length);
    if(r.nuevo.length){ o.soloAqui=(o.soloAqui||0)+1;(ej[mz]=ej[mz]||[]).length<4&&ej[mz].push([clave,r.nuevo,r.fr,sale.VV.fr,r.b.map(z=>[z.paga,z.saldo,z.gasto,z.plan])]); }
    if(mz!=="VV"&&orden(r.fr)!==orden(sale.VV.fr)){ const t=o.decideDistinto=o.decideDistinto||{},k=nom+" "+orden(r.hechas)+"/"+orden(sale.VV.hechas);t[k]=(t[k]||0)+1;(ej["decide "+k]=ej["decide "+k]||[]).length<1&&ej["decide "+k].push([mz,clave,r.fr,sale.VV.fr]); } }
}
console.log('casos',casos,JSON.stringify(res));Object.entries(clases).sort().forEach(([k,n])=>console.log(n,k));if(process.env.EJ) Object.entries(ej).forEach(([k,v])=>v.forEach(x=>console.log(k,JSON.stringify(x).slice(0,1500))));process.exitCode=Object.entries(res).some(([k,o])=>k!=="VV"&&o.soloAqui)?1:0;
