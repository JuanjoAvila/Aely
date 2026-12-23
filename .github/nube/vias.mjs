/* Los PEOR de calendario, uno a uno. VÍA 1: la vara contra sí misma, sin ningún motor. VÍA 2: una cartera que gasta justo el Libre que ve y paga los recibos en su día. */
import fs from "node:fs"; import {motor,ms} from "./motor4.mjs"; import {cargos} from "./calendario.mjs"; import {banco,rec} from "./carteras.mjs";
const L=JSON.parse(fs.readFileSync(process.argv[4],"utf8")).peor, P=await motor(process.argv[2]), W=await motor(process.argv[3]);
const dias=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate(), p2=n=>String(n).padStart(2,"0"), f=(k,d)=>{ const y=Math.floor((k-1)/12), m=(k-1)%12+1; return y+"-"+p2(m)+"-"+p2(Math.min(d,dias(y,m))); }, sig=x=>new Date(Date.parse(x+"T12:00Z")+864e5).toISOString().slice(0,10);
const v={k:()=>()=>true} /* todos mensuales */, res=[];
for(const x of L){
  const g=x.dato.match(/hoy (\S+), nómina de (\d+) € el día (\d+), (.*?) \((\S+) a (\S+)\); (.*); límite/), hoy=g[1], sueldo=+g[2], nom=+g[3], ini=g[5], fin=g[6];
  const R=[...g[7].matchAll(/(alquiler|luz) (\d+) € el día (\d+)/g)].map(z=>rec(z[1]==="luz"?"Luz":"Alquiler",z[1]==="luz"?"luz":"vivienda",{amount:+z[2],day:+z[3]})), alq=R[0], imp=alq.amount;
  const [iy,im]=ini.split("-").map(Number), K=iy*12+im, fin2=f(K+2,nom);
  // VÍA 1: el recibo que decide cae justo el día `fin`; la vara dice «cero, seguro» en este ciclo y «no se sabe» en el siguiente.
  const c1=cargos(v,alq,ini,fin), c2=cargos(v,alq,fin,fin2), caeEnFin=[K,K+1,K+2].some(k=>f(k,alq.day)===fin);
  // VÍA 2: desde un ciclo corriente (un alquiler dentro y ninguno el día de cobro) hasta tres ciclos después del caso.
  const enC=i=>[-1,0,1,2].map(j=>f(K+i+j,alq.day)).filter(d=>d>=f(K+i,nom)&&d<f(K+i+1,nom)); let i0=-1; while(enC(i0).length!==1||enC(i0)[0]===f(K+i0,nom)) i0--;
  const o={};
  for(const [q,M] of [["337",P],["rama",W]]) for(const ve of [1,0]){ const filas=[banco("viejo",f(K+i0-6,1),20,"Tienda Ejemplo","otros")], pagos=[]; let u=0; const lib=[];
    for(let i=i0-5;i<=3;i++){ const a=f(K+i,nom), b=f(K+i+1,nom); filas.push(banco("nom"+i,a,-sueldo,"Nómina Empresa SL","ingreso"));
      const del=[]; for(const r of R) for(let j=-1;j<3;j++){ const d=f(K+i+j,r.day); if(d>=a&&d<b) del.push([d,r]); }
      const mete=l=>{ if(ve) l.forEach(([d,r])=>filas.push(banco("p"+(u++),d,r.amount,r.name,r.category))); };
      mete(del.filter(z=>z[0]===a));
      if(i>=i0){ const s={budget:900,settings:{expenseBanks:["sabadell"],budgetCycle:true},accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",role:"ambos",spendFrom:true,value:2000}],expenses:filas.slice(),fixed:JSON.parse(JSON.stringify(R)),debts:[],goals:[],flows:[],oneoffs:[],reservaLog:[],aportaciones:[],deleted:[]};
        const [y,m,d]=a.split("-").map(Number), l=M.mide(s,ms(y,m,d,21)).libre/100; lib.push(l); pagos.push([a,"nom",sueldo]); del.forEach(z=>pagos.push([z[0],"rec",-z[1].amount])); if(l>0){ pagos.push([sig(a),"gasto",-l]); filas.push(banco("g"+i,sig(a),l,"Super Ejemplo","super")); } }
      mete(del.filter(z=>z[0]!==a)); }
    const juega=ord=>{ let s=0,min=0; pagos.slice().sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:ord[a[1]]-ord[b[1]]).forEach(z=>{ s+=z[2]; min=Math.min(min,s); }); return [min,s]; };
    const A=juega({nom:0,rec:1,gasto:2}), B=juega({rec:0,nom:1,gasto:2}); o[q+(ve?" con cargos":" sin cargos")]={libre:lib,min:A[0],sobra:A[1],minAntes:B[0]}; }
  res.push({hoy,nom,alq:alq.day,ini,fin,caeEnFin,v1:c1.cierto+"/"+(c1.dudoso?"dudoso":"seguro"),v2:c2.cierto+"/"+(c2.dudoso?"dudoso":"seguro"),pantalla:x.a+" → "+x.b,o});
}
const llaves=new Map(); for(const r of res){ const k=JSON.stringify([r.nom,r.alq,r.ini,r.fin,r.v1,r.v2,r.caeEnFin,r.o]); llaves.set(k,(llaves.get(k)||[]).concat(r)); }
for(const l of llaves.values()){ const r=l[0]; console.log(`\n${l.length} casos (hoy ${l.map(x=>x.hoy).join(", ")}) · nómina ${r.nom}, alquiler ${r.alq}, ciclo ${r.ini} a ${r.fin} · ${r.pantalla}\n  vía 1: cae el día de fin ${r.caeEnFin} · la vara en este ciclo ${r.v1}, en el siguiente ${r.v2}`); for(const k in r.o) console.log("  vía 2:",k.padEnd(16),"Libre",r.o[k].libre.join(" "),"| mínimo si cobra antes",r.o[k].min,"| si cargan antes",r.o[k].minAntes,"| sobra al final",r.o[k].sobra); }
const n=q=>res.filter(q).length; console.log(`\nTOTAL ${res.length} · caen el día de fin ${n(r=>r.caeEnFin)} · la vara se contradice ${n(r=>/seguro/.test(r.v1)&&/dudoso/.test(r.v2))}`);
for(const k of ["337 con cargos","rama con cargos","337 sin cargos","rama sin cargos"]) console.log(k,"· descubierto si cobra antes",n(r=>r.o[k].min<-.005),"· si cargan antes",n(r=>r.o[k].minAntes<-.005),"· sobra dinero al final",n(r=>r.o[k].sobra>.005));
