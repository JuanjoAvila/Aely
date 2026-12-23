/* Al azar contra el motor publicado: hábitos de cobro raros × recibos y cuotas. Comprueba lo que la regla promete.
   uso: TZ=Europe/Madrid node azar3.mjs <carpeta> <cuántos> [semilla] */
import {motor,ms,nom,estado,finDeMes as F} from "./motor4.mjs"; import {debe2,debeEstado,vencimientos,ciclos,num,ymd} from "./motor3.mjs";
const M=await motor(process.argv[2]), N=+process.argv[3]; let sem=+(process.argv[4]||11); const rnd=()=>{ sem=(sem+0x6D2B79F5)|0; let t=Math.imul(sem^sem>>>15,1|sem); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }, uno=a=>a[Math.floor(rnd()*a.length)];
const HAB={"un pagador, ±3 días":j=>mensual(uno([1,5,10,25,27,28,29,30,31]),3),"dos pagadores":()=>mensual(uno([25,28,30,31]),1).concat(mensual(uno([1,2,5,10,15]),1)),
  "cada 28 días":()=>paso(28),"cada 14 o 15":()=>paso(uno([14,15])),"cada 7":()=>paso(7),"con pagas extra":()=>mensual(uno([25,28,30,31]),1).concat([[2026,6,uno([10,15,20])],[2026,12,uno([10,15,20])]]),
  "cambio de empresa":()=>{ const a=mensual(uno([25,28,31]),1), b=mensual(uno([1,5,10,15]),1), c=num(2026,uno([4,7,10]),1); return a.filter(k=>num(...k)<c).concat(b.filter(k=>num(...k)>=c)); }};
function mensual(d,j){ const o=[]; for(let i=0;i<18;i++){ const y=2025+Math.floor((9+i)/12), m=(9+i)%12+1; o.push(ymd(num(y,m,Math.min(d,F(y,m)))+Math.round((rnd()*2-1)*j))); } return o; }
function paso(p){ const o=[]; let t=num(2025,10,1+Math.floor(rnd()*28)); while(t<num(2027,3,28)){ o.push(ymd(t)); t+=p; } return o; }
const cuenta={}, ap=(h,k)=>{ (cuenta[h]=cuenta[h]||{})[k]=(cuenta[h][k]||0)+1; }, ej={}, falla=(k,x)=>{ (ej[k]=ej[k]||[0,x])[0]++; };
for(let i=0;i<N;i++){
  const h=uno(Object.keys(HAB)); let ab=HAB[h]().sort((a,b)=>num(...a)-num(...b)); const t=num(2026,3,1)+Math.floor(rnd()*365), hoy=ymd(t); ab=ab.filter(k=>num(...k)<=t);
  if(rnd()<.15) ab.pop(); if(!ciclos(ab,hoy).length) continue; // nómina retrasada
  const tipo=uno(["mes","mes","cuota","restar","restar","anual","bimestral","partido"]), day=uno([1,5,10,15,20,25,27,28,29,30,31]), o={}, m1=1+Math.floor(rnd()*12);
  const f=x=>({fixed:[Object.assign({id:"r1",name:"Alquiler sintético",amount:640,day,freq:"mes",account:"sabadell"},x)]});
  Object.assign(o,tipo==="mes"?f({}):tipo==="anual"?f({freq:"anual",months:[m1]}):tipo==="bimestral"?f({freq:"bimestral",months:[2,4,6,8,10,12]}):tipo==="partido"?f({freq:"año",amount:520,schedule:[{m:m1,day,amt:220},{m:m1%12+1,day:uno([1,5,15,30]),amt:300}]})
    :{debts:[{id:"d1",name:"Préstamo sintético",value:128000,monthly:640,months:200,day,asOf:2025*12,account:"sabadell",restarPres:tipo==="restar"}]});
  const s=estado([],o,ab.map(nom)), x=M.mide(s,ms(...hoy)), q=debeEstado(s,ab,hoy), plan=x.rec+x.deu, fila=JSON.stringify({h,tipo,day,hoy,ab:ab.slice(-4).map(k=>k.join("-")),pub:plan/100,debe:q.plan/100,m1});
  const men=["mes","cuota","restar"].includes(tipo); ap(h,"filas"); ap(h,plan===q.plan?"igual":plan<q.plan?"publicada de menos":"publicada de más"); if([x.inicio,x.gastos,x.widget].some(v=>v!=null&&v!==q.lim)) ap(h,"límite cambia"); if(x.queda<q.queda) ap(h,"queda sube");
  if(!men&&plan!==q.plan) falla("anual o partido distinto de la publicada",fila);
  if(men&&q.plan<64000) falla("mensual por debajo de uno",fila);
  if(tipo==="restar"&&q.lim!==26000) falla("Restar no quita exactamente una",fila);
  if(x.queda>q.queda) falla("queda por pagar baja frente a la publicada",fila);
  if(men&&plan>q.plan){ // lo que la publicada cuenta de más, ¿lo contó de verdad un ciclo anterior? (cobrando cada 28 días puede ser el de dos atrás)
    const S=ciclos(ab,hoy), v=vencimientos((s.fixed.concat(s.debts))[0],tipo!=="mes",hoy), ahora=debe2(ab,hoy,v).meses, ant=S.slice(1).flatMap((x,i)=>debe2(ab.filter(k=>num(...k)<x),ymd(x-1),v).meses);
    const [y,m]=ymd(S[S.length-1]); let sobra=[]; for(let k=y*12+m-1;k<=y*12+m+3;k++){ const z=v.de(k); if(z.n>=S[S.length-1]&&z.n<=t&&!ahora.includes(k)) sobra.push(k); }
    if(!sobra.length||!sobra.every(k=>ant.includes(k))) falla("quita uno que ningún ciclo anterior contó",fila);
  }
}
console.log(cuenta); console.log("promesas rotas:",ej);
