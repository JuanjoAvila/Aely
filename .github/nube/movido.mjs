// ciclos seguidos: qué cuenta cada motor en Recibos en cada nómina, sin cargos vistos (previsión) y con los cargos reales del banco
import {motor,ms,nom,estado} from "./motor4.mjs";
const A=await motor(process.argv[2]),W=await motor(process.argv[3]), F=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate(), p2=n=>String(n).padStart(2,"0");
function serie(tit,{y,m,nomina,n,recs,off}){ // recs: {name,amount,day,soloMes}
  console.log("\n"+tit); const mes=k=>[Math.floor((k-1)/12),(k-1)%12+1]; const K=y*12+m, tot={pub:0,rama:0,real:0,pubv:0,ramav:0};
  for(let i=0;i<n;i++){ const ab=[]; for(let k=K+i-4;k<=K+i;k++){ const [a,b]=mes(k); ab.push([a,b,Math.min(nomina,F(a,b))]); }
    const [ay,am]=mes(K+i+1), ini=ab.at(-1), fin=[ay,am,Math.min(nomina,F(ay,am))], N=z=>Date.UTC(z[0],z[1]-1,z[2])/864e5;
    const cargos=[]; for(const r of recs) for(let k=K-4;k<=K+n+2;k++){ const [a,b]=mes(k), o=(r.soloMes||{})[k]||{}; cargos.push({r,k:[a,b,Math.min(o.day||r.day,F(a,b))]}); }
    const h=new Date((N(fin)-1)*864e5), hoy=[h.getUTCFullYear(),h.getUTCMonth()+1,h.getUTCDate()], h2=N(ini)+(off||1), hh=new Date(h2*864e5), hoy1=[hh.getUTCFullYear(),hh.getUTCMonth()+1,hh.getUTCDate()];
    const mio=cargos.filter(c=>N(c.k)>=N(ini)&&N(c.k)<N(fin)), real=mio.reduce((s,c)=>s+c.r.amount,0);
    const mv=t=>cargos.filter(c=>N(c.k)<=N(t)).map((c,j)=>({id:"p"+j+c.r.id,date:new Date(ms(...c.k,10)).toISOString(),amount:c.r.amount,category:"vivienda",merchant:c.r.name,ent:"sabadell",source:"ob"}));
    const f=recs.map(r=>Object.assign({freq:"mes",account:"sabadell",category:"vivienda"},r)), q=(M,t,mo)=>M.mide(estado([],JSON.parse(JSON.stringify({fixed:f})),ab.map(nom).concat(mo?mv(t):[])),ms(...t)).rec/100;
    const o={pub:q(A,hoy1),rama:q(W,hoy1),pubv:q(A,hoy,1),ramav:q(W,hoy,1)}; tot.real+=real; for(const k in o) tot[k]+=o[k];
    console.log(ini.join("-"),"a",fin.join("-"),"| salen",mio.map(c=>c.k.slice(1).reverse().join("/")+" "+c.r.amount).join(", ")||"nada","=",real,"| principio de ciclo: 337",o.pub,"rama",o.rama,"| fin de ciclo con cargos: 337",o.pubv,"rama",o.ramav); }
  console.log("SUMA real",tot.real,"| 337",tot.pub,"rama",tot.rama,"| con cargos 337",tot.pubv,"rama",tot.ramav); }
const al=(d,x)=>Object.assign({id:"r1",name:"Alquiler sintético",amount:640,day:d},x||{}), lz={id:"r2",name:"Luz sintética",amount:80,day:5}, ag=(d,x)=>Object.assign({id:"r3",name:"Agua sintética",amount:120,day:d},x||{});
const Y=(y,m)=>y*12+m;
serie("febrero: nómina 30, alquiler 28, luz 5",{y:2025,m:11,nomina:30,n:6,recs:[al(28),lz]});
serie("fin de mes: nómina 29, alquiler 28",{y:2026,m:11,nomina:29,n:6,recs:[al(28)]});
serie("fin de mes: nómina 31, alquiler 30",{y:2026,m:11,nomina:31,n:6,recs:[al(30)]});
serie("día movido: nómina 28, agua 30 que en 11/2026 pasa al 5, alquiler 10",{y:2026,m:9,nomina:28,n:6,recs:[al(10),ag(30,{soloMes:{[Y(2026,11)]:{day:5}}})]});
serie("solo febrero el 10 en vez del 30, nómina 31",{y:2025,m:11,nomina:31,n:6,recs:[al(30,{soloMes:{[Y(2026,2)]:{day:10}}})]});
serie("solo febrero el 10 en vez del 28, nómina 28",{y:2025,m:11,nomina:28,n:6,recs:[al(28,{soloMes:{[Y(2026,2)]:{day:10}}})]});
const pas=(d,ks)=>Object.fromEntries(ks.map(k=>[k,{day:d}])), A5=[];for(let k=Y(2025,1);k<Y(2026,2);k++)A5.push(k);
serie("cambia para siempre de 5 a 28, nómina 28",{y:2025,m:11,nomina:28,n:6,recs:[al(28,{soloMes:pas(5,A5)})]});
serie("cambia para siempre de 5 a 28, nómina 31",{y:2025,m:11,nomina:31,n:6,recs:[al(28,{soloMes:pas(5,A5)})]});
serie("cambia para siempre de 28 a 5, nómina 25",{y:2025,m:11,nomina:25,n:6,recs:[al(5,{soloMes:pas(28,A5)})]});
serie("cambia para siempre de 30 a 5, nómina 31",{y:2025,m:11,nomina:31,n:6,recs:[al(5,{soloMes:pas(30,A5)})]});
