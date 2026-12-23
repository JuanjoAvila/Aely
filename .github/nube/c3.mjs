// C3. El estado lo crea la PUBLICADA (lecturas semanales, enlaces, deshacer y «No es este recibo»); la candidata lo abre sin lectura
// nueva; 8 lecturas por turnos sobre la misma nube; se vuelve a la publicada y se regresa.
import {carga,disco,deGit,azar,estado,cargo,fecha,ultimo,copia,orden,MANO,alDia,assert,saldo} from "./comun.mjs";
import {movil,nubeDe,ve,reloj} from "./nube.mjs";
const N=carga(disco),V=carga(deGit),cu={historias:0,enlaces:0,vetos:0,sueltos:0,marcas:0,conBanco:0,mejorMes:0};let mal=0;
const dice=(j,q,x)=>{ if(mal++<12) console.log("MAL",j,q,typeof x==="string"?x:JSON.stringify(x).slice(0,900)); };
const ids=v=>Object.values(v.paga).map(x=>x.split(" ").filter(q=>q!=="-"&&q!=="marca").sort().join("|")).join("#"),llenos=v=>Object.values(v.paga).map(x=>x.split(" ").filter(q=>q!=="-").length).reduce((a,b)=>a+b,0);
const n=+process.argv[2]||500,de=+process.argv[3]||1;
for(let j=de;j<de+n;j++){
  const r=azar(j*13+1),en=(a,b)=>a+Math.floor(r()*(b-a+1)),day=r()<.75?en(28,31):r()<.7?en(1,3):en(5,20),hoy=fecha(2027,1,en(1,75)),dos=r()<.35;
  let s=estado({ciclo:r()<.5,recibo:{day},otros:dos?[{id:"aca",name:"ACADEMIA INVENTADA",amount:r()<.5?50:72.5,freq:"mes",day:r()<.5?en(28,31):en(1,3),account:"sabadell",category:"deporte"}]:[]});
  const ve0=["extracto","ambos","fila"][en(0,2)],prim=en(9,12);
  s.fixed.forEach(f=>{ for(let t=2026*12+prim;t<=2027*12+3;t++){ const y=Math.floor((t-1)/12),m=(t-1)%12+1;if(r()<.12) continue;
    const d=fecha(y,m,Math.min(f.day,ultimo(y,m))+(r()<.65?f.day>5?en(1,4):-en(1,4):0));if(d<=hoy) cargo(s,d,{ve:ve0,nombre:f.name,importe:f.amount}); } });
  const nm=en(0,3);for(let i=0;i<nm;i++){ const d=fecha(2026,10,en(1,150));if(d<=hoy) cargo(s,d,{id:"man"+i,nombre:MANO,importe:50}); }
  const txs=s.bankTx;s.expenses=s.expenses.filter(e=>e.date<=hoy);
  // La publicada: lecturas semanales y después decisiones de la persona, sin red de por medio.
  reloj.pon(hoy);let q=copia(alDia(V,s,hoy));q._savedAt=1;const n0=nubeDe(V,q),A=movil(V,q,"A");A.sinc(n0);let ult=null;
  for(let i=en(1,4);i>0;i--){ const f=A.s.fixed[en(0,A.s.fixed.length-1)],e=A.s.expenses.filter(x=>x.amount>0)[en(0,Math.max(0,A.s.expenses.filter(x=>x.amount>0).length-1))];if(!e) break;
    const y=+e.date.slice(0,4),m=+e.date.slice(5,7),x=r();
    if(x<.55){ if(A.enlaza(e.id,f.id,y,m)){ cu.enlaces++;ult=["enlaza",e.id,f.id,y,m]; } } else if(x<.7&&ult&&ult[0]==="enlaza"){ if(A.suelta(...ult.slice(1))){ cu.sueltos++;ult=null; } }
    else if(x<.85){ if(A.noEs(e.id)) { cu.vetos++;ult=["noEs"]; } } else { const p=Object.values(f.paymentProofs||{});if(p.length){ A.veta(f.id,p[en(0,p.length-1)].identity,true);cu.vetos++; } } }
  A.sinc(n0);A.sinc(n0);cu.historias++;
  const v0=ve(V,A.s,hoy),off=r()<.6,C=movil(N,{...A.s,...(off?{bankTx:[]}:{})},"C"),v1=ve(N,C.s,hoy),vOff=off?ve(V,C.s,hoy):v0;
  // 1. Abrir con la candidata: mismo saldo, mismo gastado o menos, ninguna decisión perdida, ningún cargo guardado que deje de pagar.
  const compara=(a,b,donde)=>{ if(a.saldo!==b.saldo) dice(j,donde+": saldo",[a.saldo,b.saldo]);if(b.gasto>a.gasto) dice(j,donde+": más gastado",[a.gasto,b.gasto]);if(a.no!==b.no) dice(j,donde+": decisiones",[a.no,b.no]);
    if(orden(a.pruebas)!==orden(b.pruebas)) dice(j,donde+": pruebas",[a.pruebas,b.pruebas]);if(llenos(b)<llenos(a)) dice(j,donde+": menos meses pagados "+hoy+" "+day,[a.paga,b.paga]); };
  compara(vOff,v1,"al abrir");if(orden(vOff.paga)!==orden(v1.paga)) cu.mejorMes++;
  // 2. Ocho lecturas por turnos, sin banco nuevo. Nadie reescribe lo del otro.
  const antes=n0.subidas||0,fA=[],fC=[];for(let i=0;i<8;i++){ if(i%2) C.sinc(n0);else A.sinc(n0);fA.push(orden(ve(V,A.s,hoy)));fC.push(orden(ve(N,C.s,hoy))); }
  if(new Set(fA.slice(1)).size>1) dice(j,"la publicada alterna",[...new Set(fA)]);if(new Set(fC.slice(2)).size>1) dice(j,"la candidata alterna",[...new Set(fC)].join("  /  "));
  const sub=(n0.subidas||0)-antes;if(sub>1) dice(j,"subidas de más "+sub,"");
  compara(vOff,ve(N,C.s,hoy),"tras los turnos");if(orden(ve(V,A.s,hoy))!==orden(v0)) dice(j,"la publicada ve otra cosa",[v0,ve(V,A.s,hoy)]);
  // 3. Vuelta atrás y regreso con el estado de la candidata, y con lecturas del banco en las dos por turnos.
  const atras=movil(V,C.s,"atras");if(ve(V,atras.s,hoy).saldo!==vOff.saldo) dice(j,"volver mueve el saldo","");
  if(ve0!=="fila"){ cu.conBanco++;
    // El mismo paseo con dos publicadas es el control: solo cuenta como malo lo que con la candidata va peor.
    const paseo=(P,Q)=>{ const nb=copia(n0),X=movil(P,A.s,"X"),Y=movil(Q,C.s,"Y"),su=[],fx=[],fy=[];for(let i=0;i<20;i++){ const M=i%2?Y:X;M.banco(txs);const u=nb.subidas||0;M.sinc(nb);su.push((nb.subidas||0)-u);(i%2?fy:fx).push(orden({f:ve(M.V,M.s,hoy),fixed:M.s.fixed.map(f=>[f.paidYm,f.paidDay,f.wait])})); }
      return {X,Y,su,fin:su.slice(8).reduce((a,b)=>a+b,0),alterna:new Set(fx.slice(4)).size>1||new Set(fy.slice(4)).size>1,fx,fy}; };
    const m=paseo(V,N),k=paseo(V,V);if(k.fin) cu.controlVaiven=(cu.controlVaiven||0)+1;if(m.fin) cu.vaiven=(cu.vaiven||0)+1;
    if(m.fin&&process.env.VER==j) console.log(m.su.join(),"control",k.su.join(),"\n",m.fx.slice(-2).join("\n "),"\n",m.fy.slice(-2).join("\n "),JSON.stringify(txs.map(t=>[t.date,t.merchant,t.amount])),JSON.stringify(s.fixed));
    if(m.fin&&!k.fin) dice(j,"vaivén con banco que la publicada no tiene",m.su.join());if(m.alterna&&!k.alterna) dice(j,"con banco alterna",m.su.join());
    const a=ve(V,m.X.s,hoy),c=ve(N,m.Y.s,hoy);if(a.saldo!==c.saldo||c.gasto>a.gasto||a.no!==c.no) dice(j,"con banco: distinto",[a,c]);
    const E=movil(N,m.Y.s,"E");E.reinicia();if(orden(ve(N,E.s,hoy))!==orden(c)) dice(j,"reiniciar cambia",""); }
}
console.log(JSON.stringify(cu),"mal",mal);process.exitCode=mal?1:0;
