// C5. Rejilla de calendario y tipos, por las dos versiones y con el oráculo de C2. Uso: c5.mjs <trozo> <de cuántos> [cada]
import {estado,cargo,NOMINA,fecha,ultimo,copia,alDia,lectura,mesesDe,unoSolo} from "./comun.mjs";
import {revisa,fin,N,V} from "./oraculo.mjs";
const [tr,de,cada]=[+process.argv[2]||1,+process.argv[3]||1,+process.argv[4]||1],DIAS=[1,2,5,17,28,29,30,31],ym=(y,m)=>y*12+m;
const deuda=(day,x)=>({debts:[{id:"co",name:"COCHE INVENTADO",value:3000,monthly:120,day,account:"sabadell",asOf:ym(2026,9),...x}]});
const TIPOS={mes:d=>({}),bi:d=>({freq:"bi",month:12}),biNov:d=>({freq:"bi",month:11}),tri:d=>({freq:"tri",month:12}),sem:d=>({freq:"sem",month:1}),anual:d=>({freq:"anual",month:1}),anualFeb:d=>({freq:"anual",month:2}),
  pausa:d=>({pausedFrom:ym(2027,1),pausedUntil:ym(2027,2)}),pausaDic:d=>({pausedFrom:ym(2026,12),pausedUntil:ym(2027,1)}),prueba:d=>({pruebaHasta:fecha(2026,12,d)}),pruebaFeb:d=>({pruebaHasta:fecha(2027,2,Math.min(d,28))}),
  soloDicPronto:d=>({soloMes:{[ym(2026,12)]:{day:d>15?2:30}}}),soloEneTarde:d=>({soloMes:{[ym(2027,1)]:{day:d>15?1:31,amt:55}}}),soloImporte:d=>({soloMes:{[ym(2026,12)]:{amt:60}}}),
  plazos:d=>({freq:"anual",schedule:[{m:12,amt:60,day:d},{m:1,amt:45,day:d}]}),plazosCruz:d=>({freq:"anual",schedule:[{m:12,amt:50,day:d>15?d:31},{m:1,amt:50,day:d>15?1:d}]}),
  abonos2:d=>({}),abonos3:d=>({}),dos:d=>({}),deudaSinPlazo:d=>({}),pagoFinal:d=>({}),ultimaCuota:d=>({}),restar:d=>({})};
const MAS={deudaSinPlazo:d=>deuda(d,{}),pagoFinal:d=>deuda(d,{months:4,balloon:500}),ultimaCuota:d=>deuda(d,{value:300,months:3}),restar:d=>deuda(d,{months:20,restarPres:true})};
const HOY=["2026-11-30","2026-12-02","2026-12-29","2026-12-31","2027-01-01","2027-01-03","2027-01-31","2027-02-01","2027-02-28","2027-03-02"],DESF=[-3,0,1,2,4],VE=["fila","extracto","ambos","aviso"],LEE=["","antes","despues"];
let i=0,casos=0;const tipos={};
for(const ciclo of [false,true]) for(const nom of [27,28,29,30,31]) for(const day of DIAS) for(const tipo of Object.keys(TIPOS)) for(const desf of DESF) for(const hoy of HOY){
  i++;if(i%de!==tr-1||Math.floor(i/de)%cada) continue;const h=Math.imul(i,2654435761)>>>0,ve=VE[h%4],lee=LEE[(h>>>4)%3];
  const s=estado({ciclo,recibo:{day,...TIPOS[tipo](day)},mas:MAS[tipo]?MAS[tipo](day):{},otros:tipo==="dos"?[{id:"aca",name:"ACADEMIA INVENTADA",amount:50,freq:"mes",day,account:"sabadell",category:"deporte"}]:[]});
  s.flows[0].day=nom;const nominas=mesesDe(ym(2026,10),ym(2027,2)).map(([y,m])=>fecha(y,m,Math.min(nom,ultimo(y,m)))).filter(d=>d<=hoy);s.expenses=nominas.map(NOMINA);
  // Dos o tres abonos el mismo día.
  if(tipo==="abonos2"||tipo==="abonos3") nominas.forEach((d,k)=>{ for(let q=1;q<(tipo==="abonos3"?3:2);q++) s.expenses.push({...NOMINA(d,k+"b"+q),amount:-1500+q}); });
  s.fixed.forEach(f=>mesesDe(ym(2026,10),ym(2027,3)).forEach(([y,m])=>{ N.pon(hoy);if(N.c.chargeMonths(f).indexOf(m)<0||N.c.fixedSinCobroIn(f,y,m)) return;
    const d=fecha(y,m,Math.min(N.c.dayIn(f,m,y)||1,ultimo(y,m))+desf);if(d<=hoy) cargo(s,d,{ve,nombre:f.name,importe:N.c.occAmountIn(f,m,y)}); }));
  s.debts.forEach(d=>mesesDe(ym(2026,10),ym(2027,2)).forEach(([y,m])=>{ const f=fecha(y,m,Math.min(d.day,ultimo(y,m))+Math.max(0,desf));if(f<=hoy) cargo(s,f,{ve,nombre:d.name,importe:120,cat:"coche",id:"co"+m}); }));
  // El banco leído ese mismo día, antes o después del cargo.
  let q=s;if(lee) q=Object.assign(q,{obBalAt:lectura(hoy+(lee==="antes"?"T08:00":"T11:59"),s).obBalAt,accounts:s.accounts.map(a=>({...a,bankIban:"ES00SINT"}))});
  if((h>>>8)%3===0) q=copia(alDia(V,q,hoy));else if((h>>>8)%3===1) q=copia(alDia(N,q,hoy));
  const nota=[tipo,"día",day,"nómina",nom,ciclo?"ciclo":"mes","desf",desf,ve,lee].join(" ");
  try{ revisa(nota,q,hoy);unoSolo(N,q,hoy,nota); }catch(e){ console.log("REVIENTA",nota,hoy,String(e.message).slice(0,300));process.exitCode=1; }
  casos++;tipos[tipo]=(tipos[tipo]||0)+1;
}
const antes=process.exitCode;fin({casos,tipos});if(antes) process.exitCode=1;
