// C1. El gemelo falso. Un recibo que cruza de mes y otro que no; al lado, una copia de su cargo con UN dato cambiado. Con las dos versiones,
// con el extracto y solo con la prueba guardada. Se compara por id: qué cuenta en Gastos cada movimiento y con qué se paga cada mes.
import {carga,disco,deGit,estado,cargo,fecha,ultimo,copia,mesesDe,quienPaga,saldo,alDia,orden} from "./comun.mjs";
const N=carga(disco),V=carga(deGit),G="GIMNASIO SINTETICO",T="MARINA EJEMPLO FICTICIA",OTRA="NADIE INVENTADO PRUEBAS";
const CAMBIOS={
  "igual del todo":{},"otro banco":{ent:"bbva"},"otra cuenta, misma referencia":{obAcc:"CTA-B",misma:1},"otra cuenta, otra referencia":{obAcc:"CTA-B"},"la cuenta de recibos, misma referencia":{obAcc:"CTA-A",misma:1},
  "otra referencia":{},"sin referencia":{extId:undefined},"un día después":{mas:1},"cinco días después":{mas:5},"un día antes":{mas:-1},
  "otra persona en el título":{merchant:"TRANSFERENCIA A "+OTRA,obName:"TRANSFERENCIA A "+OTRA},"otra persona en el concepto":{concept:"GIMNASIO DE "+OTRA},"otra persona en la nota":{note:"es de "+OTRA},
  "nombre cambiado a mano a otra persona":{merchant:OTRA,obName:G},"el titular en el concepto":{concept:"GIMNASIO "+T},"categoría a mano: ocio":{category:"ocio",catManual:true},"categoría a mano: super":{category:"super",catManual:true},
  "a mano, sin banco":{source:"manual",extId:undefined,ent:undefined,status:undefined,obName:undefined},"aviso del móvil":{source:"wallet",extId:undefined,status:undefined,obName:undefined},
  "pendiente":{status:"PDNG",obPending:true},"otro importe":{amount:50.01},"marcado posible copia":{possibleDup:true}};
// Lo que suma cada fila en Gastos en el mes o ciclo de su propia fecha.
function filas(M,s,hoy){ const now=M.pon(hoy),del=M.c.expenseDeletedSet(s),o={};s.expenses.forEach(e=>{ if(!(e.amount>0)) return;const d=Date.parse(e.date+"T12:00:00+01:00"),p=M.c.budgetPeriodOf(s,Math.min(now,d)),sin=M.c.repCuotasSinEnlazar(s);
  o[e.id]=sin.has(e)||M.c.reciboSinMarca(e,s)?0:Math.round(M.c.budgetRowSigned(e,s,p,del)*100); });return o; }
let n=0,dif={},mas=0,menos=0,ej=[];
for(const day of [28,30,31,1,2]) for(const ciclo of [false,true]) for(const tit of [false,true]) for(const visto of ["fila","ambos","solo prueba","prueba y filas"]) for(const cruza of [true,false]) for(const [nom,x0] of Object.entries(CAMBIOS)) for(const antes of [false,true]){
  const s=estado({recibo:{day},ciclo});s.settings.profile=tit?{fullName:T}:{};
  s.accounts=[{id:"sb",ent:"sabadell",name:"Recibos",value:3000,role:"fijos",bankIban:"CTA-A"},{id:"sd",ent:"sabadell",name:"Diaria",value:500,role:"diaria",spendFrom:true,bankIban:"CTA-B"},{id:"bb",ent:"bbva",name:"Otra",value:800,role:"diaria",spendFrom:true,bankIban:"CTA-C"}];s.settings.expenseBanks=["sabadell","bbva"];
  const tardio=day>5,ve=visto==="fila"?"fila":"ambos",dia=(y,m)=>cruza?(tardio?fecha(y,m,ultimo(y,m)+2):fecha(y,m,-1)):fecha(y,m,Math.min(day,ultimo(y,m)));
  for(const [y,m] of [[2026,10],[2026,11],[2026,12]]) cargo(s,dia(y,m),{ve,id:"o"+m});
  const ori=s.expenses.find(e=>e.id==="o12"),{mas:dd,misma,...x}=x0,c={...ori,id:"clon",extId:"r-clon",...x};if(misma) c.extId=ori.extId;if(dd) c.date=new Date(Date.parse(ori.date)+dd*864e5).toISOString().slice(0,10);
  s.expenses=antes?s.expenses.filter(e=>e!==ori).concat(c,ori):s.expenses.concat(c);if(ve==="ambos"&&c.source==="ob"&&c.extId&&!misma) s.bankTx.push({id:c.extId,ent:c.ent,date:c.date,merchant:c.obName,amount:c.amount,status:c.status,acc:c.obAcc,concept:c.concept});
  const hoy="2027-01-20";let q=copia(s);if(visto==="solo prueba"||visto==="prueba y filas"){ q=copia(alDia(V,q,hoy));q.bankTx=[];if(visto==="solo prueba") q.expenses=q.expenses.filter(e=>e.id==="clon"||e.amount<0); }
  n++;const fv=filas(V,q,hoy),fn=filas(N,q,hoy),pv=mesesDe(2026*12+9,2027*12+1).map(([y,m])=>quienPaga(V,q,"gim",y,m,hoy)),pn=mesesDe(2026*12+9,2027*12+1).map(([y,m])=>quienPaga(N,q,"gim",y,m,hoy));
  for(const id of Object.keys(fv)) if(fv[id]!==fn[id]){ const k=(cruza?"cruza":"a su día")+" · "+nom+" · "+(id==="clon"?"EL CLON":"original")+" · "+(fn[id]>fv[id]?"suma ahora":"deja de sumar");dif[k]=(dif[k]||0)+1;fn[id]>fv[id]?mas++:menos++;
    if(ej.length<400) ej.push([k,day,ciclo?"ciclo":"mes",visto,"clon "+c.date,antes?"clon antes":"clon después",id,fv,fn,pv,pn]); }
  const sv=saldo(V,q),sn=saldo(N,q);if(sv!==sn){ const k="SALDO "+nom;dif[k]=(dif[k]||0)+1; }
  const pagan=pn.filter(z=>z!=="-"&&z!=="marca");if(new Set(pagan).size<pagan.length&&!(new Set(pv.filter(z=>z!=="-"&&z!=="marca")).size<pv.filter(z=>z!=="-"&&z!=="marca").length)) dif["UNO PAGA DOS "+nom]=(dif["UNO PAGA DOS "+nom]||0)+1;
}
console.log(n,"casos;",mas,"filas suman ahora,",menos,"dejan de sumar");console.log(Object.entries(dif).sort((a,b)=>a[0]<b[0]?-1:1).map(([k,v])=>v+"  "+k).join("\n"));
if(process.env.VER) ej.filter(e=>e[0].includes(process.env.VER)).slice(0,6).forEach(e=>console.log(JSON.stringify(e)));
