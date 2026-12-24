// 4 · CALENDARIO: mes natural y Mi ciclo, febrero, días 27 a 31, un mes con el día movido y dos plazos seguidos. La verdad se cuenta aparte, con fechas a mano.
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm"; import { Z, copia } from "./arnes.mjs"; import { cartera, rec, banco } from "./carteras.mjs";
const dias=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate(), p2=n=>String(n).padStart(2,"0"), f=(y,m,d)=>y+"-"+p2(m)+"-"+p2(Math.min(d,dias(y,m))), mas=(y,m,k)=>{ const t=y*12+m-1+k; return [Math.floor(t/12),t%12+1]; };
/* Los cargos de un recibo que caen en [ini,fin): los plazos en su día, el mes movido en el suyo y los demás en el de siempre.
   Si uno cae justo el día de la nómina y hay otro después, no se sabe cuál paga: `cierto` lo deja fuera y `dudoso` lo dice. */
export function cargos(v,r,ini,fin){
  let n=0, borde=0; const [y0,m0]=ini.split("-").map(Number); for(let k=-1;k<4;k++){ const [y,m]=mas(y0,m0,k), ym=y*12+m, pon=(d,a)=>{ const x=f(y,m,d); if(x===ini) borde+=a; else if(x>ini&&x<fin) n+=a; };
    if(r.schedule){ r.schedule.filter(x=>x.m===m).forEach(x=>pon(x.day,x.amt)); continue; } if(!v.k("occursIn")(r,m,y)) continue; const mov=(r.soloMes||{})[ym]; pon(mov&&mov.day||r.day,mov&&mov.amount!=null?mov.amount:r.amount); }
  return {cierto:n||borde,dudoso:!!(n&&borde)};
}
/* hoy, día de la nómina y recibos → la cartera y lo que de verdad toca pagar este periodo. */
export function caso(o){
  const [Y,M,DD]=o.hoy.split("-").map(Number), T=Z(o.hoy+"T11:00:00Z"), sueldo=o.sueldo||2100; let u=0; if(f(Y,M,o.nomina)>o.hoy) u=-1; const N=[0,-1,-2].map(k=>f(...mas(Y,M,u+k),o.nomina)), prox=f(...mas(Y,M,u+1),o.nomina);
  const viejo=f(...mas(Y,M,u-3),1), ini=o.ciclo?N[0]:f(Y,M,1), fin=o.ciclo?prox:f(...mas(Y,M,1),1);
  const filas=[banco("viejo",viejo,20,"Tienda Ejemplo","otros")].concat(N.map((d,i)=>banco("nom"+i,d,-sueldo,"Nómina Empresa SL","ingreso")),o.filas||[]);
  return {t:T,ini,fin,hazlo:(v,tope)=>Object.assign(cartera(v,{sinBase:true,ciclo:o.ciclo,recibos:o.recibos,filas,ajustes:{expenseBanks:["sabadell"]}}),{budget:tope}),debe:v=>{ const q=o.recibos.map(r=>cargos(v,r,ini,fin)), c=q.map(x=>x.cierto), s=c.reduce((a,b)=>a+b,0);
    /* Para proponer un límite, un recibo mensual cuenta al menos una vez aunque este periodo, por ser corto, no lo vea caer. */
    const alMenos=o.recibos.map((r,i)=>r.schedule||!/^(mes|mensual)$/.test(r.freq)?c[i]:Math.max(c[i],r.amount)).reduce((a,b)=>a+b,0); const l=Math.floor((sueldo-alMenos)/10)*10; return {rec:q.some(x=>x.dudoso)?null:s,limite:l>=100?l:null}; }};
}
export function calendario(M,base,nueva){
  const B=base, va=(que,dato,tam,o)=>{ const k=caso(o), d=k.debe(B), per=o.ciclo?"Mi ciclo":"mes natural", txt=`hoy ${o.hoy}, nómina de ${o.sueldo||2100} € el día ${o.nomina}, ${per} (${k.ini} a ${k.fin}); ${dato}`;
    M.caso({fam:"calendario",que:que+": límite sugerido",dato:txt,tam,t:k.t,verdad:{limite:d.limite},haz:v=>k.hazlo(v,0)});
    M.caso({fam:"calendario",que:que+": recibos y Libre del periodo",dato:txt+"; límite 1200 €",tam:tam+1,t:k.t,verdad:a=>d.rec==null?{}:{recibos:d.rec,...(a.recibos===d.rec?{libre:a.libre,gastado:a.gastado}:{})},haz:v=>k.hazlo(v,1200)}); };
  const R=(n,c,a,d,x)=>rec(n,c,Object.assign({amount:a,day:d},x));
  // 4.1 Las formas que ya fallaron: día movido a otro mes, febrero, plazos a los dos lados del cambio de mes, nómina que se adelanta.
  for(const ciclo of [true,false]){
    for(const fr of ["mes","mensual","bimestral"]) for(const [n,otro,a] of [[27,29,17],[28,30,5],[25,26,1],[1,31,2]]) for(const h of ["2026-07-01","2027-01-02","2027-03-01","2026-11-30"]){ const [y,m]=h.split("-").map(Number); for(const k of [0,1]){ const [yy,mm]=mas(y,m,k);
      va("un mes con el día movido",`alquiler 640 € el día 10 y agua 120 € (${fr}) el día ${otro}, que en ${p2(mm)}/${yy} pasa al ${a}`,1,{hoy:h,nomina:n,ciclo,recibos:[R("Alquiler","vivienda",640,10),R("Agua","luz",120,otro,{freq:fr,soloMes:{[yy*12+mm]:{day:a}}})]}); } }
    for(const y of [2026,2027,2028]) for(const h of [y+"-02-15",y+"-02-27",f(y,2,29),y+"-03-01"]) for(const n of [1,28,30,31]) for(const d of [27,28,29,30,31]) va("febrero",`alquiler 640 € el día ${d} y luz 80 € el día 5`,1,{hoy:h,nomina:n,ciclo,recibos:[R("Alquiler","vivienda",640,d),R("Luz","luz",80,5)]});
    for(const fr of ["año","anual","mes"]) for(const [m,d1,m2,d2,h] of [[11,30,12,1,"2026-12-05"],[11,30,12,1,"2026-11-30"],[1,31,2,1,"2027-02-02"],[2,28,3,1,"2027-03-01"],[12,31,1,1,"2027-01-04"]]) for(const n of [28,1,15]) va("dos plazos seguidos",`alquiler 640 € el día 10 y seguro (${fr}) en dos plazos: 220 € el ${d1}/${m} y 300 € el ${d2}/${m2}`,1,{hoy:h,nomina:n,ciclo,recibos:[R("Alquiler","vivienda",640,10),R("Seguro Ejemplo","seguros",520,d1,{freq:fr,schedule:[{m,day:d1,amt:220},{m:m2,day:d2,amt:300}]})]});
  }
  // 4.2 El barrido: cada día de nómina con cada día de recibo, en meses de 28, 30 y 31 días.
  for(const ciclo of [true,false]) for(const h of ["2027-01-31","2027-02-28","2027-04-30","2026-12-27","2027-03-10"]) for(const n of [1,5,26,27,28,29,30,31]) for(const d of [1,2,10,26,27,28,29,30,31]) va("días de fin de mes",`alquiler 640 € el día ${d}`,2,{hoy:h,nomina:n,ciclo,recibos:[R("Alquiler","vivienda",640,d)]});
  // 4.3 Una nómina que él se reenvía a otra cuenta suya no es otro sueldo.
  for(const [t,mas2] of [["otra cuenta del mismo banco",{obAcc:"ES2"}],["otro banco",{ent:"bbva",obAcc:"B1"}],["otra cuenta que el banco no dice",{obAcc:undefined}]]) for(const [w,imp] of [["en parte (1500 €)",1500],["entera (2100 €)",2100]]) for(const sal of [1,0]) for(const ciclo of [true,false]){
    const m=["2026-09","2026-10","2026-11"], filas=m.flatMap((x,i)=>[banco("ent"+i,x+"-06",-imp,"Transferencia recibida Nómina Titular Ejemplo","ingreso",mas2)].concat(sal?[banco("sal"+i,x+"-05",imp,"Transferencia a Titular Ejemplo","traspaso")]:[]));
    M.caso({fam:"calendario",que:"nómina reenviada: límite sugerido",dato:`nómina de 2100 € el día 5, reenviada ${w} a ${t}${sal?"":", sin que se vea la salida"}; alquiler 640 €; ${ciclo?"Mi ciclo":"mes natural"}`,tam:sal?1:2,t:Z("2026-11-20T11:00:00Z"),verdad:{limite:1460},haz:v=>Object.assign(cartera(v,{sinBase:true,ciclo,recibos:[R("Alquiler","vivienda",640,10)],filas:[banco("viejo","2026-08-01",20,"Tienda Ejemplo","otros")].concat(m.map((x,i)=>banco("nom"+i,x+"-05",-2100,"Nómina Empresa SL","ingreso")),filas),ajustes:{expenseBanks:["sabadell","bbva"]}}),{budget:0})}); }
  // 4.4 El calendario de suscripciones pide lo mismo que Plan, también cuando el cobro no es el precio del recibo (NO de Chatin del 23/12/2026).
  calendarioPlan(M,nueva);
}
/* Solo en un árbol que traiga el calendario: la publicada puede no tenerlo, y entonces no hay nada que comparar. PEOR = dice otra cosa que Plan. */
export function calendarioPlan(M,v){
  const F=path.join(v.root,"src/lazy/calendario-logica.js"); if(!fs.existsSync(F)) return; const c=v.c, r2=x=>Math.round(x*100)/100; if(!v.k("typeof csModelo==='function'")) vm.runInContext(fs.readFileSync(F,"utf8"),c);
  const T=Z("2026-12-23T11:00:00Z"), ms=["07","08","09","10","11","12"], PRE=[[12.99,12.99,12.99,12.99,13.49,13.99],[12.99,13.49,13.99],[12.99,12.99,13.99,13.99],[12.99,12.99,12.99,12.99],[13.99,13.49,12.99],[12.99,13.99,12.99,13.99],[10,20,40]];
  for(const l of PRE) for(const precio of [12.99,13.49,13.99]) for(const dia of [2,20,27]) for(const [cq,mas] of [["su cuenta",{}],["otra cuenta",{obAcc:"ES2"}],["retenido",{status:"PDNG"}]]) for(const [rq,rm] of [["",{}],[", a medias",{bankAmount:r2(precio*2),shared:true}],[", marcado pagado a mano",{pagadoAMano:{[2026*12+12]:5}}],[", bimestral",{freq:"bimestral",months:[2,4,6,8,10,12]}]]) for(const suelto of [false,true]){
    c.__ahora=T; const filas=l.map((x,i)=>banco("cs"+i,"2026-"+ms[6-l.length+i]+"-"+p2(Math.min(dia,23)),x,"NETFLIX.COM","suscripciones",i===l.length-1?mas:{})).concat(suelto?[banco("csx","2026-12-09",5,"NETFLIX.COM","suscripciones")]:[]);
    const s=cartera(v,{sinBase:true,recibos:[rec("NETFLIX.COM","suscripciones",Object.assign({amount:precio,day:dia},rm))],filas}), antes=JSON.stringify(s), m=c.csModelo(s,c.detectSubscriptions(s.expenses),T), det=[], g=r2(c.monthBudgetStats(s,null,null,"split").spent);
    [[2026,12,23],[2027,1,0],[2027,2,0]].forEach(([y,mm,d])=>{ const cal=m.mes(y*12+mm-1).cobros.filter(q=>q.item.fijo&&!q.pag), pl=c.planChargesMonth(copia(s),mm,y,d).pendingBills.filter(q=>String(q.id).startsWith("fixed_")), a=r2(pl.reduce((t,q)=>t+q.amount,0)), b=r2(cal.reduce((t,q)=>t+q.imp,0));
      if(a!==b||pl.map(q=>q.day).join()!==cal.map(q=>q.dia).join()) det.push({que:"por pagar en "+mm+"/"+y,a:"Plan "+a,b:"calendario "+b,v:a}); });
    if(JSON.stringify(s)!==antes||r2(c.monthBudgetStats(s,null,null,"split").spent)!==g) det.push({que:"mirar el calendario cambia algo",a:"no",b:"sí",v:"no"});
    const dato=`recibo NETFLIX.COM de ${precio} € el día ${dia}${rq}; cobros ${l.join(", ")} (el último: ${cq})${suelto?" y otro de 5 € el 9/12":""}; hoy 2026-12-23`; if(!M.toca("calendario y Plan",dato)) continue;
    M.apunta({fam:"calendario",que:"el calendario pide lo mismo que Plan",dato,tam:l.length+(rq?1:0)+(suelto?1:0),suelto:true},{peor:det,mejor:[],otras:[]},"Plan","calendario"); }
}
