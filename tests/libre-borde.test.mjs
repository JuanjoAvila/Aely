// «LIBRE» Y EL LÍMITE A FIN DE MES (23/12/2026): cada recibo mensual y cada cuota cuentan UNA vez por nómina, también cuando el ciclo
// y el mes no miden lo mismo (nómina el 31/01, alquiler del 30). Motor real y cifras inventadas: el repo es público. Lo esperado está
// ESCRITO A MANO, en euros, y se mira en los cuatro sitios donde se lee: Plan, Inicio, Gastos y lo que viaja al widget. Al final,
// MUTANTES: cada uno rompe una regla y tiene que caer por una cifra, no por un error.
import assert from "node:assert/strict";
import fs from "node:fs";
import {cargarMotor} from "./helpers/plan-reparto-fixture.mjs";

const ms=(y,m,d,h=11)=>Date.UTC(y,m-1,d,h), finDe=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate(), Y=(y,m)=>y*12+m;
const alq=(day,x)=>Object.assign({id:"r1",name:"Alquiler sintético",amount:640,day,freq:"mes",account:"sabadell",category:"vivienda"},x||{});
const seg=(sch,x)=>Object.assign({id:"r2",name:"Seguro sintético",amount:sch.reduce((a,s)=>a+s.amt,0),freq:"año",schedule:sch,account:"sabadell",category:"seguros"},x||{});
const pr=(day,x)=>Object.assign({id:"d1",name:"Préstamo sintético",value:128000,monthly:640,months:200,day,asOf:2025*12,account:"sabadell"},x||{});
const R=x=>Object.assign({restarPres:true},x||{});
const pago=(k,eur,x)=>Object.assign({id:"pg"+k.join(""),date:new Date(ms(...k,10)).toISOString(),amount:eur,category:"vivienda",merchant:"Alquiler sintético",ent:"sabadell",source:"ob"},x||{});
const cuota=(k,eur,x)=>pago(k,eur,Object.assign({category:"deudas",merchant:"Préstamo sintético",debtId:"d1",debtManual:true},x||{}));
// La luz: se cobra cuando quiere, y con ±15 días sigue siendo la de su mes.
const luz=(day,x)=>Object.assign({id:"r3",name:"Luz sintética",amount:120,day,freq:"mes",account:"sabadell",category:"luz",variable:true},x||{});
const kw=(k,eur,x)=>pago(k,eur,Object.assign({category:"luz",merchant:"Luz sintética"},x||{}));
const trozo=(k,eur)=>cuota(k,eur,{debtManual:undefined});
const mano=k=>pago(k,640,{source:"manual"});
// Un abono de nómina: [año, mes, día, euros (2.100 si no se dice), empresa].
const abono=(k,i)=>({id:"n"+i,date:new Date(ms(k[0],k[1],k[2],10)).toISOString(),amount:-(k[3]||2100),category:"ingreso",merchant:"Nómina "+(k[4]||"Empresa")+" SL",ent:"sabadell",source:"ob:sabadell"});
const partes=(cob,n)=>cob.flatMap(k=>({1:[2100],2:[1400,700],3:[1000,700,400]})[n].map(e=>[...k,e]));
const cada=(k,paso,n)=>Array.from({length:n},(_,i)=>{ const a=new Date(Date.UTC(k[0],k[1]-1,k[2]+paso*i)); return [a.getUTCFullYear(),a.getUTCMonth()+1,a.getUTCDate()]; });
const estado=(abonos,over,movs)=>Object.assign({budget:900,settings:{expenseBanks:["sabadell"],budgetCycle:true},accounts:[{ent:"sabadell",role:"diario",spendFrom:true,value:2380}],
  expenses:abonos.map(abono).concat(movs||[]),fixed:[],debts:[],goals:[],flows:[],oneoffs:[],reservaLog:[],aportaciones:[],deleted:[]},over||{});
// Las cifras en euros, como las lee cada pantalla. Gastos arma su propia ventana, y por eso se mide aparte.
function mide(M,s,hoy){
  const t=M.R.t=ms(...hoy), c=M.c, real=Date.now;
  Date.now=()=>t;
  try{
    const p=c.planReparto(s,{}), u=c.planReparto(s,{unMes:true}), ini=c.dashboardBudgetStats(s), cy=s.settings.budgetCycle?c.budgetPaydayOf(s):null;
    const gas=c.monthBudgetStats(s,null,null,null,cy?c.gastosPeriodOf("cycle",c.presetBoundsMs("cycle",null,cy.start),cy):undefined);
    return {plan:(p.rec+p.deu+p.gas)/100,mes:(u.rec+u.deu)/100,limite:p.presupuesto/100,inicio:ini.budget,gastos:gas.budget,queda:p.quedaPagar/100,restar:c.widgetPeriodOf(ini,"x","y").restar};
  }finally{ Date.now=real; }
}
const E31=[[2025,11,30],[2025,12,31],[2026,1,31]], F28=E31.concat([[2026,2,28]]), SM={[Y(2026,2)]:{amt:700},[Y(2026,3)]:{amt:800},[Y(2026,4)]:{amt:900}};
const N27=[[2026,9,28],[2026,10,27],[2026,11,27]], N28=[[2026,9,28],[2026,10,28],[2026,11,28]], N25=[[2025,11,25],[2025,12,25],[2026,1,25]];
const D28=cada([2025,8,6],28,15), DOS=[pago([2026,7,1],640),pago([2026,8,1],640),pago([2026,8,30],640)];
const JUN=[[2026,4,27],[2026,5,27],[2026,6,27]], JUL=JUN.concat([[2026,7,27]]);
const CH=[[2025,11,28],[2025,12,28],[2026,1,28]];
/* [nombre, abonos, hoy, estado, movimientos, lo que cuenta Plan (recibos + deudas), límite que queda, {queda, mes, nat}]
   `queda`: lo que falta por pagar; `mes`: lo que cuenta para el límite sugerido; `nat`: sin «Mi ciclo». */
const CASOS=[
 // El borde del mes.
 ["mensual 30, ciclo 31/01-28/02",E31,[2026,2,15],{fixed:[alq(30)]},[],640,900,{queda:640}],
 ["mensual 30, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30)]},[],640,900,{queda:1280}], // el de febrero no se ha visto salir: sigue por pagar
 ["mensual 30, siguiente con la nómina retrasada a 30/03",F28,[2026,3,30],{fixed:[alq(30)]},[],640,900],
 ["cuota 30",E31,[2026,2,15],{debts:[pr(30)]},[],640,900],
 ["cuota 30 con Restar",E31,[2026,2,15],{debts:[pr(30,R())]},[],640,260],
 ["cuota 30 con Restar, ciclo siguiente",F28,[2026,3,15],{debts:[pr(30,R())]},[],640,260],
 ["ya pagado el 27/02 (vence 28)",E31,[2026,2,27],{fixed:[alq(30)]},[pago([2026,2,27],640)],640,900,{queda:0}],
 ["ya pagado el 27/02, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30)]},[pago([2026,2,27],640)],640,900],
 // El del día 1 que sale unos días antes: Recibos se lo da al mes que acaba. Por pagar queda lo que Recibos pide, no eso y además otro mes.
 ["sale el 26/03 y vence el 1/04, nóminas 11/03 y 1/04",[[2026,1,9],[2026,2,1],[2026,2,10],[2026,2,27],[2026,3,11],[2026,4,1]],[2026,4,2],{fixed:[alq(1)]},[[1,2],[1,31],[2,26],[3,26]].map(k=>pago([2026,...k],640)),640,900,{queda:640}],
 ["sale el 31/03 y vence el 1/04, nómina 30/03",[[2026,1,1],[2026,1,31],[2026,3,2],[2026,3,30]],[2026,4,11],{fixed:[alq(1)]},[[1,26],[2,26],[3,31]].map(k=>pago([2026,...k],640)),640,900,{queda:640}],
 ["sale días antes cada mes, nóminas cada 28 días",cada([2025,8,5],28,13),[2026,7,15],{fixed:[alq(1)]},[[3,26],[4,25],[5,29],[6,28]].map(k=>pago([2026,...k],640)),640,900,{queda:640}],
 ["sale en su día: el de septiembre sigue por pagar y el de octubre se aparta",cada([2025,8,5],28,15),[2026,9,1],{fixed:[alq(1)]},[pago([2026,7,1],640),pago([2026,8,1],640)],640,900,{queda:1280}],
 // La cuota sin día puesto: Recibos la pide siempre, pero su cargo dice en qué ciclo ha salido.
 ["cuota sin día: salen la de noviembre y la de diciembre, cuentan las dos",[[2026,9,2],[2026,10,1],[2026,10,31]],[2026,12,13],{debts:[pr(null)]},[[9,3],[10,1],[11,1],[12,3]].map(k=>cuota([2026,...k],640)),1280,900,{queda:640}],
 ["cuota sin día: la que ha salido no se suma a la siguiente",[[2026,4,29],[2026,6,2],[2026,6,29]],[2026,7,15],{debts:[pr(null)]},[[4,2],[5,2],[6,2],[7,1]].map(k=>cuota([2026,...k],640)),640,900,{queda:640}],
 ["cuota sin día: salió antes de la nómina y Recibos la sigue pidiendo",N28,[2026,12,10],{debts:[pr(null)]},[[8,31],[10,4],[11,2],[11,27]].map(k=>cuota([2026,...k],640)),0,900,{queda:640}],
 ["ya pagado el 28/02, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30)]},[pago([2026,2,28],640)],640,900,{queda:0}],
 ["cuota cobrada a 600 el 27/02",E31,[2026,2,27],{debts:[pr(28)]},[cuota([2026,2,27],600)],600,900],
 ["la misma con Restar (quita la cuota acordada)",E31,[2026,2,27],{debts:[pr(28,R())]},[cuota([2026,2,27],600)],600,260],
 ["atrasado: el del 25/02 cobrado el 2/03",F28,[2026,3,15],{fixed:[alq(25)]},[pago([2026,1,25],640),pago([2026,3,2],640)],1280,900,{queda:640}], // salió de esta nómina, y el del 25/03 también saldrá
 ["bisiesto 31/01-29/02/2028, cargo 29",[[2027,11,30],[2027,12,31],[2028,1,31]],[2028,2,15],{fixed:[alq(29)]},[],640,900],
 ["bisiesto 30/01-29/02/2028, cargo 31, Restar",[[2027,11,30],[2027,12,30],[2028,1,30]],[2028,2,15],{debts:[pr(31,R())]},[],640,260],
 ["cambio de año 31/12-31/01, cargo 31",[[2026,10,31],[2026,11,30],[2026,12,31]],[2027,1,15],{fixed:[alq(31)]},[],640,900],
 ["corto a largo 30/11-30/12, cargo 30",[[2026,9,30],[2026,10,31],[2026,11,30]],[2026,12,15],{fixed:[alq(30)]},[],640,900],
 ["sin Mi ciclo, febrero, cargo 30, Restar",E31,[2026,2,15],{settings:{expenseBanks:["sabadell"]},debts:[pr(30,R())]},[],640,260,{nat:true}],
 // La nómina en varios abonos.
 ["soloMes 700/800/900, 1 abono",partes([[2025,12,31],[2026,1,31]],1),[2026,2,15],{fixed:[alq(30,{soloMes:SM})]},[],700,900],
 ["lo mismo, 2 abonos el mismo día",partes([[2025,12,31],[2026,1,31]],2),[2026,2,15],{fixed:[alq(30,{soloMes:SM})]},[],700,900],
 ["lo mismo, 3 abonos el mismo día",partes([[2025,12,31],[2026,1,31]],3),[2026,2,15],{fixed:[alq(30,{soloMes:SM})]},[],700,900],
 ["2 abonos, Restar 700",partes(E31,2),[2026,2,15],{debts:[pr(30,R({monthly:700}))]},[],700,200],
 ["3 abonos, Restar 700",partes(E31,3),[2026,2,15],{debts:[pr(30,R({monthly:700}))]},[],700,200],
 ["3 abonos, ciclo siguiente",partes(F28,3),[2026,3,15],{fixed:[alq(30,{soloMes:SM})]},[],800,900],
 ["2 abonos en días seguidos (30 y 31/01)",[[2025,12,30],[2025,12,31],[2026,1,30],[2026,1,31]],[2026,2,15],{fixed:[alq(29)]},[],640,900],
 // Varios sueldos y ritmos raros.
 ["dos empresas, 28 y 1 (4 días), cargo 5",[[2025,11,28],[2025,12,1,900,"Otra"],[2025,12,28],[2026,1,1,900,"Otra"],[2026,1,28],[2026,2,1,900,"Otra"]],[2026,2,5],{fixed:[alq(5)]},[],640,900],
 ["dos empresas, 29 y 2, cargo 28 (hueco)",[[2025,11,29],[2025,12,2,900,"Otra"],[2025,12,29],[2026,1,2,900,"Otra"],[2026,1,29],[2026,2,2,900,"Otra"]],[2026,2,10],{fixed:[alq(28)]},[],640,900],
 ["dos empresas, 10 y 28 (más de 10 días), cargo 5",[[2025,12,10,900,"Otra"],[2025,12,28],[2026,1,10,900,"Otra"],[2026,1,28]],[2026,2,3],{fixed:[alq(5)]},[],640,900],
 ["las mismas, Restar",[[2025,12,10,900,"Otra"],[2025,12,28],[2026,1,10,900,"Otra"],[2026,1,28]],[2026,2,3],{debts:[pr(5,R())]},[],640,260],
 ["cambio de empresa: 28 y luego 5",[[2025,12,28],[2026,1,28],[2026,3,5,2100,"Otra"]],[2026,3,10],{fixed:[alq(1)]},[],640,900],
 ["cambio de empresa: 31 y luego 15, cargo 30",[[2025,12,31],[2026,1,31],[2026,2,15,2100,"Otra"]],[2026,2,20],{fixed:[alq(30)]},[],640,900],
 ["adicional el 20/01 y normal el 31/01, cargo 30",[[2025,12,31],[2026,1,20,900],[2026,1,31]],[2026,2,15],{fixed:[alq(30)]},[],0,900],
 ["paga extra el 15/12 y nómina el 28/12, cargo 20",[[2026,10,28],[2026,11,28],[2026,12,15,1500]],[2026,12,18],{fixed:[alq(20)]},[],640,900],
 ["la misma, ya con la del 28/12",[[2026,10,28],[2026,11,28],[2026,12,15,1500],[2026,12,28]],[2027,1,5],{fixed:[alq(20)]},[],640,900],
 ["nómina de diciembre adelantada al 20/12, cargo 25",[[2026,10,28],[2026,11,28],[2026,12,20]],[2026,12,23],{fixed:[alq(25)]},[],640,900],
 ["la misma, mirada el 26/01 (la de enero llega el 28)",[[2026,10,28],[2026,11,28],[2026,12,20]],[2027,1,26],{fixed:[alq(25)]},[],640,900],
 ["quincenal, 15/01 a 31/01, cargo 30",cada([2025,12,1],15,5),[2026,2,10],{fixed:[alq(30)]},[],640,900],
 ["quincenal que empieza el 31/01, cargo 30 (hueco)",[[2025,12,31],[2026,1,16],[2026,1,31]],[2026,2,10],{fixed:[alq(30)]},[],0,900],
 ["cada 28 días durante año y medio, cargo 5",cada([2025,1,3],28,20),[2026,6,25],{fixed:[alq(5)]},[],640,900],
 ["cada semana, cargo 5",cada([2026,1,2],7,6),[2026,2,8],{fixed:[alq(5)]},[],640,900],
 ["primera nómina conocida, 31/01, cargo 30",[[2026,1,31]],[2026,2,15],{fixed:[alq(30)]},[],0,900],
 ["primera nómina conocida, 28/02, retrasada, cargo 30",[[2026,2,28]],[2026,3,30],{fixed:[alq(30)]},[],1280,900],
 ["falta un mes de nómina (30/11 y 31/01), cargo 30",[[2025,11,30],[2026,1,31]],[2026,2,15],{fixed:[alq(30)]},[],0,900],
 // Nómina adelantada o retrasada.
 ["nómina adelantada, 30/10 y 27/11, cargo 28",[[2026,9,30],[2026,10,30],[2026,11,27]],[2026,12,23],{fixed:[alq(28)]},[],640,900],
 ["la misma, la de diciembre se retrasa",[[2026,9,30],[2026,10,30],[2026,11,27]],[2026,12,28],{fixed:[alq(28)]},[],640,900],
 ["retrasada, Restar, cargo 5, víspera del fin (26/12)",N27,[2026,12,26],{debts:[pr(5,R())]},[],640,260],
 ["la misma, pasado el fin (28/12)",N27,[2026,12,28],{debts:[pr(5,R())]},[],640,260],
 ["la misma, 5/01: Plan suma la de enero, Restar una",N27,[2027,1,5],{debts:[pr(5,R())]},[],1280,260],
 ["la misma, llega el 6/01",N27.concat([[2027,1,6]]),[2027,1,7],{debts:[pr(5,R())]},[],640,260],
 ["cobro el 20, sin nómina el 26/12, cargo 25",[[2026,9,20],[2026,10,20],[2026,11,20]],[2026,12,26],{fixed:[alq(25)]},[],1280,900],
 ["en el hueco: 31/01, sin nómina el 10/03",E31,[2026,3,10],{fixed:[alq(30)]},[],640,900],
 // Anuales, partidos y cada dos meses.
 ["anual partido 220 (30/11) + 300 (1/12), ciclo 28/11-28/12",N28,[2026,12,5],{fixed:[seg([{m:11,day:30,amt:220},{m:12,day:1,amt:300}])]},[],520,900],
 ["el mismo con un alquiler del 10 (1160)",N28,[2026,12,5],{fixed:[alq(10),seg([{m:11,day:30,amt:220},{m:12,day:1,amt:300}])]},[],1160,900],
 ["primer plazo antes del ciclo (27/11)",N28,[2026,12,5],{fixed:[seg([{m:11,day:27,amt:220},{m:12,day:1,amt:300}])]},[],300,900],
 ["segundo plazo después del ciclo (29/12)",N28,[2026,12,5],{fixed:[seg([{m:11,day:30,amt:220},{m:12,day:29,amt:300}])]},[],220,900],
 ["partido diciembre-enero, ciclo 28/12-28/01",N28.concat([[2026,12,28]]),[2027,1,5],{fixed:[seg([{m:12,day:30,amt:220},{m:1,day:3,amt:300}])]},[],520,900],
 ["partido por meses, sin plan (dos de 260)",N28,[2026,12,5],{fixed:[alq(1,{freq:"anual",months:[12,1],amount:520})]},[],260,900],
 ["anual del 28/02, ciclo 31/01-28/02",E31,[2026,2,15],{fixed:[alq(30,{freq:"anual",months:[2]})]},[],0,900],
 ["anual del 28/02, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30,{freq:"anual",months:[2]})]},[],640,900],
 ["anual dentro (20/02)",E31,[2026,2,15],{fixed:[alq(20,{freq:"anual",months:[2]})]},[],640,900],
 ["cada dos meses (pares), 31/01-28/02",E31,[2026,2,15],{fixed:[alq(30,{freq:"bimestral",months:[2,4,6,8,10,12]})]},[],0,900],
 ["cada dos meses (pares), siguiente",F28,[2026,3,15],{fixed:[alq(30,{freq:"bimestral",months:[2,4,6,8,10,12]})]},[],640,900],
 ["anual del 28/12 con la nómina del 27/11 retrasada",N27,[2026,12,29],{fixed:[alq(28,{freq:"anual",months:[12]})]},[],640,900],
 ["anual en 12 plazos iguales, día 30, 31/01-28/02",E31,[2026,2,15],{fixed:[seg([1,2,3,4,5,6,7,8,9,10,11,12].map(m=>({m,day:30,amt:50})))]},[],50,900],
 // Cambios de día, de precio y pausas.
 ["día 5 a 28 «Desde ahora», febrero pagado el 5: ciclo 31/01",E31,[2026,2,15],{fixed:[alq(28,{soloMes:{[Y(2026,2)]:{day:5,amt:640}}})]},[],640,900],
 ["el mismo, ciclo 28/02-28/03",F28,[2026,3,15],{fixed:[alq(28,{soloMes:{[Y(2026,2)]:{day:5,amt:640}}})]},[],640,900],
 ["día 5 a 28 sin pago detectado, ciclo 28/02-28/03",F28,[2026,3,15],{fixed:[alq(28)]},[],640,900],
 ["día 28 a 5, enero pagado el 28: ciclo 25/01-25/02",N25,[2026,2,10],{fixed:[alq(5,{soloMes:{[Y(2026,1)]:{day:28,amt:640}}})]},[],1280,900],
 ["solo febrero, 700",E31,[2026,2,15],{fixed:[alq(30,{soloMes:{[Y(2026,2)]:{amt:700}}})]},[],700,900],
 ["solo febrero, 700, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30,{soloMes:{[Y(2026,2)]:{amt:700}}})]},[],640,900],
 ["en pausa en febrero",E31,[2026,2,15],{fixed:[alq(30,{pausedFrom:Y(2026,2),pausedUntil:Y(2026,3)})]},[],0,900],
 ["en pausa en febrero, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30,{pausedFrom:Y(2026,2),pausedUntil:Y(2026,3)})]},[],640,900],
 ["en pausa en enero, vuelve en febrero",E31,[2026,2,15],{fixed:[alq(30,{pausedFrom:Y(2026,1),pausedUntil:Y(2026,2)})]},[],640,900],
 ["en pausa desde marzo, ciclo 28/02-28/03",F28,[2026,3,15],{fixed:[alq(30,{pausedFrom:Y(2026,3),pausedUntil:Y(2027,3)})]},[],0,900],
 ["en pausa en marzo y retrasada (30/03)",F28,[2026,3,30],{fixed:[alq(30,{pausedFrom:Y(2026,3),pausedUntil:Y(2026,4)})]},[],0,900],
 ["recibo creado el 5/03, día 30, retrasada (30/03)",F28,[2026,3,30],{fixed:[alq(30)]},[],640,900],
 ["última cuota en enero",E31,[2026,2,15],{debts:[pr(30,{months:7,asOf:Y(2025,6),value:4480})]},[],0,900],
 ["última cuota el 28/02, ciclo 31/01",E31,[2026,2,15],{debts:[pr(30,R({months:8,asOf:Y(2025,6),value:5120}))]},[],640,260],
 ["la misma, ciclo 28/02-28/03",F28,[2026,3,1],{debts:[pr(30,R({months:8,asOf:Y(2025,6),value:5120}))]},[],0,900],
 ["primera cuota en marzo, ciclo 31/01",E31,[2026,2,15],{debts:[pr(30,{asOf:2026*12+2})]},[],0,900],
 ["en pausa desde diciembre; nómina adelantada del 27/11, cargo del 28/11 aún sin salir",[[2026,9,30],[2026,10,30],[2026,11,27]],[2026,11,27],{fixed:[alq(28,{pausedFrom:Y(2026,12),pausedUntil:Y(2027,12)})]},[],0,900,{queda:640}],
 ["solo febrero el día 10 en vez del 30, ciclo 28/02-28/03",F28,[2026,3,15],{fixed:[alq(30,{soloMes:{[Y(2026,2)]:{day:10}}})]},[],640,900],
 ["agua del 30, solo en noviembre el 5, y alquiler del 10: ciclo 28/11-28/12 (la de diciembre sale el 30/12)",N28,[2026,12,15],{fixed:[alq(10),alq(30,{id:"r3",name:"Agua sintética",amount:120,soloMes:{[Y(2026,11)]:{day:5}}})]},[],640,900],
 ["cambia para siempre del 5 al 28, enero pagado el 5: ciclo 28/01-28/02",[[2025,11,28],[2025,12,28],[2026,1,28]],[2026,2,10],{fixed:[alq(28,{soloMes:{[Y(2025,11)]:{day:5},[Y(2025,12)]:{day:5},[Y(2026,1)]:{day:5}}})]},[],0,900],
 // Apuntado a mano antes de tiempo.
 ["apuntado a mano el 27/02 el del 28/02, ciclo 31/01",E31,[2026,2,27],{fixed:[alq(30)]},[mano([2026,2,27])],640,900],
 ["a mano el 23/11 el del 26, nómina el 25",[[2026,9,23],[2026,10,23],[2026,11,25]],[2026,11,28],{fixed:[alq(26)]},[mano([2026,11,23])],640,900],
 // Lo que ya acertaba y no puede empeorar.
 ["deuda sin plazo (months null), Restar",CH,[2026,2,1],{debts:[pr(5,R({months:null}))]},[],640,260],
 ["deuda sin plazo (sin months), Restar",CH,[2026,2,1],{debts:[pr(5,R({months:undefined}))]},[],640,260],
 ["deuda sin plazo, día 30, en el hueco, Restar",E31,[2026,2,15],{debts:[pr(30,R({months:null}))]},[],640,260],
 ["pago final de 1.000 el último mes, Restar",CH,[2026,2,1],{debts:[pr(5,R({months:2,asOf:2026*12,value:2280,balloon:1000}))]},[],1640,260],
 ["pago final en el hueco, Restar",E31,[2026,2,15],{debts:[pr(30,R({months:2,asOf:2026*12,value:2280,balloon:1000}))]},[],1640,260],
 ["última cuota parcial de 60, Restar",CH,[2026,2,1],{debts:[pr(5,R({months:2,asOf:2026*12,value:700,ultima:60}))]},[],60,840],
 ["última cuota parcial en el hueco, Restar",E31,[2026,2,15],{debts:[pr(30,R({months:2,asOf:2026*12,value:700,ultima:60}))]},[],60,840],
 ["prueba gratis hasta el 5/03",CH,[2026,2,1],{fixed:[alq(5,{pruebaHasta:"2026-03-05"})]},[],0,900],
 ["prueba gratis hasta el 5/03, día 30, en el hueco",E31,[2026,2,15],{fixed:[alq(30,{pruebaHasta:"2026-03-05"})]},[],0,900],
 ["la misma, ciclo siguiente (cobra el 5/03)",F28,[2026,3,2],{fixed:[alq(30,{pruebaHasta:"2026-03-05"})]},[],640,900],
 ["«mensual» heredado",CH,[2026,2,1],{fixed:[alq(5,{freq:"mensual"})]},[],640,900],
 ["«mensual» heredado en el hueco",E31,[2026,2,15],{fixed:[alq(30,{freq:"mensual"})]},[],640,900],
 ["bimestral sin meses",[[2025,10,28],[2025,11,28],[2025,12,28]],[2026,1,1],{fixed:[alq(5,{freq:"bimestral"})]},[],640,900],
 ["trimestral sin meses",[[2025,10,28],[2025,11,28],[2025,12,28]],[2026,1,1],{fixed:[alq(5,{freq:"trimestral"})]},[],640,900],
 ["semestral sin meses",[[2025,10,28],[2025,11,28],[2025,12,28]],[2026,1,1],{fixed:[alq(5,{freq:"semestral"})]},[],640,900],
 ["recibo sin día",E31,[2026,2,15],{fixed:[alq(null)]},[],640,900],
 ["queda: febrero 700 sin salir y marzo 800 el día 1",F28,[2026,2,28],{fixed:[alq(28,{soloMes:{[Y(2026,2)]:{amt:700},[Y(2026,3)]:{day:1,amt:800}}})]},[],800,900,{queda:1500}],
 ["cambio de día 5 a 28 antes de cambiarlo: enero y febrero, uno por ciclo",N25,[2026,2,10],{fixed:[alq(5)]},[],640,900],
 ["cambio de día 28 a 5: salen dos antes del sueldo, se reservan los dos",N25,[2026,2,10],{fixed:[alq(5,{soloMes:{[Y(2026,1)]:{day:28,amt:640}}})]},[],1280,900],
 ["adelantado: marzo (día 30) cobrado el 20, ciclo 25/02-25/03",[[2025,12,25],[2026,1,25],[2026,2,25]],[2026,3,22],{fixed:[alq(30)]},[pago([2026,2,28],640),pago([2026,3,20],640)],1280,900],
 ["el mismo, ciclo siguiente: marzo ya salió",[[2025,12,25],[2026,1,25],[2026,2,25],[2026,3,25]],[2026,4,2],{fixed:[alq(30)]},[pago([2026,2,28],640),pago([2026,3,20],640)],0,900],
 // Lo que ha salido cuenta en el ciclo en que salió, sea de qué mes sea.
 ["la luz de junio cobrada el 27/06 y la de julio el 17/07: las dos",JUN,[2026,7,26],{fixed:[luz(17)]},[kw([2026,6,27],120),kw([2026,7,17],130)],250,900,{queda:0}],
 ["la de julio y la de agosto adelantada al 26/07: las dos",JUN,[2026,7,26],{fixed:[luz(2)]},[kw([2026,7,2],120),kw([2026,7,26],130)],250,900,{queda:0}],
 ["la misma, cobrada en un banco que Gastos no mira: las dos",JUN,[2026,7,26],{fixed:[Object.assign(luz(2),{account:"bbva"})]},[kw([2026,7,2],120),kw([2026,7,26],130)].map(e=>Object.assign(e,{ent:"bbva"})),250,900],
 ["el ciclo siguiente no vuelve a contar la adelantada",JUL,[2026,8,5],{fixed:[luz(2)]},[kw([2026,7,2],120),kw([2026,7,26],130)],0,900,{queda:0}],
 ["un solo cobro el 30/07 paga la de agosto y casa con julio: una vez",JUL,[2026,8,5],{fixed:[luz(2)]},[kw([2026,7,30],120)],120,900,{queda:0}],
 ["la cuota de junio cobrada el 27/06 y la de julio el 25: las dos",[[2026,4,26],[2026,5,26],[2026,6,26]],[2026,7,25],{debts:[pr(25)]},[cuota([2026,6,27],640),cuota([2026,7,25],640)],1280,900,{queda:0}],
 ["alquiler del 25 cobrado el 27/06: sale de esta nómina, y el de julio también",[[2026,4,26],[2026,5,26],[2026,6,26]],[2026,7,10],{fixed:[alq(25)]},[pago([2026,5,25],640),pago([2026,6,27],640)],1280,900,{queda:640}],
 ["cobro el 1, la cuota del 28/06 cobrada el 2/07 y la de julio",[[2026,5,1],[2026,6,1],[2026,7,1]],[2026,7,10],{debts:[pr(28)]},[cuota([2026,5,28],640),cuota([2026,7,2],640)],1280,900,{queda:640}],
 ["el de enero cobrado el 31/01: ya no hace falta adelantar el de febrero",E31,[2026,2,15],{fixed:[alq(30,{soloMes:SM})]},[pago([2026,1,31],640)],640,900,{queda:0}],
 ["y el ciclo siguiente cuenta el de febrero (700), no el de marzo",F28,[2026,3,15],{fixed:[alq(30,{soloMes:SM})]},[pago([2026,1,31],640)],700,900],
 // El 1/08 sale el de julio y el 30/08 el suyo: Recibos no elige y lo da por pendiente, pero no se reserva otro mes.
 ["dos cobros en agosto, en el ciclo del segundo: uno y sin otro detrás",D28.slice(0,-1),[2026,8,31],{fixed:[alq(30)]},DOS,640,900,{queda:640}],
 ["dos cobros en agosto, ciclo siguiente: solo el de septiembre",D28,[2026,9,18],{fixed:[alq(30)]},DOS,640,900,{queda:640}],
 // Dos cargos en el mismo mes, o uno en un mes en pausa: cada uno es del vencimiento más cercano y cuenta en su ciclo.
 ["el 2/03 sale el de febrero y el 28/03 el suyo, con la nómina retrasada: los dos",[[2025,11,30],[2025,12,30],[2026,1,31],[2026,2,27]],[2026,4,10],{fixed:[alq(28)]},[pago([2026,1,30],640),pago([2026,3,2],640),pago([2026,3,28],640)],1280,900,{queda:1280}],
 ["el 1/02 sale el de enero y el 28/02 el suyo: los dos",[[2025,11,8],[2025,12,6],[2026,1,3],[2026,1,31]],[2026,3,1],{fixed:[alq(31)]},[pago([2025,12,31],640),pago([2026,2,1],640),pago([2026,2,28],640)],1280,900,{queda:1280}],
 ["en marzo salen el 1 y el 31: el de abril es el del 31 y no se reserva otro",[[2025,12,31],[2026,1,31],[2026,2,28],[2026,3,31]],[2026,4,26],{fixed:[alq(30)]},[pago([2026,1,30],640),pago([2026,3,1],640),pago([2026,3,31],640)],640,900,{queda:0}],
 ["en pausa desde febrero, el de enero sale el 1/02: el ciclo de marzo no cuenta nada",[[2025,11,30],[2026,1,1],[2026,1,30],[2026,2,28]],[2026,3,15],{fixed:[alq(31,{pausedFrom:Y(2026,2),pausedUntil:Y(2026,3)})]},[pago([2026,1,2],640),pago([2026,2,1],640)],0,900,{queda:0}],
 ["el 1/05 sale el de abril y el 30/05 el suyo; en junio, 700: los dos últimos",[[2026,2,28],[2026,3,30],[2026,4,30],[2026,5,30]],[2026,7,13],{fixed:[alq(29,{soloMes:{[Y(2026,6)]:{amt:700}}})]},[pago([2026,5,1],640),pago([2026,5,30],640),pago([2026,6,29],700)],1340,900,{queda:0}],
 ["en pausa en febrero y el banco cobra el 2/03: es el de marzo",F28,[2026,3,15],{fixed:[alq(25,{pausedFrom:Y(2026,2),pausedUntil:Y(2026,3)})]},[pago([2026,1,25],640),pago([2026,3,2],640)],640,900,{queda:0}],
 ["en prueba gratis hasta el 26/10 y el banco cobra el 2/10: el de octubre, y no se reserva otro",[[2026,6,28],[2026,7,31],[2026,8,31],[2026,9,29]],[2026,10,23],{fixed:[alq(31,{pruebaHasta:"2026-10-26"})]},[pago([2026,7,31],640),pago([2026,9,2],640),pago([2026,10,2],640)],640,900,{queda:0}],
 ["en prueba gratis hasta junio, el banco cobró el 1/02 en el ciclo de antes: este no cuenta nada",[[2025,11,25],[2025,12,26],[2026,1,25],[2026,2,26]],[2026,2,27],{fixed:[alq(30,{pruebaHasta:"2026-06-01"})]},[pago([2025,12,2],640),pago([2025,12,30],640),pago([2026,2,1],640)],0,900,{queda:0}],
 ["en prueba gratis hasta el 20/11, cobrado el 2/10: ha salido y no queda por pagar",[[2026,6,29],[2026,8,1],[2026,8,31],[2026,10,1]],[2026,10,15],{fixed:[alq(31,{pruebaHasta:"2026-11-20"})]},[pago([2026,7,31],640),pago([2026,8,31],640),pago([2026,10,2],640)],640,900,{queda:0}],
 ["el del 31/10 sale el 2/11: Recibos se lo da a noviembre, y sale uno, no dos",[[2026,8,31],[2026,9,28],[2026,10,26]],[2026,11,9],{fixed:[alq(31)]},[pago([2026,9,2],640),pago([2026,9,30],640),pago([2026,11,2],640)],640,900,{queda:640}],
 ["el de junio sale el 2/07 con su cifra, y el de julio es de 500: solo el de junio",JUN,[2026,7,9],{fixed:[alq(31,{soloMes:{[Y(2026,7)]:{amt:500}}})]},[pago([2026,5,2],640),pago([2026,6,1],640),pago([2026,7,2],640)],640,900,{queda:0}],
 ["el de abril sale el 1/05 y el de mayo está marcado a mano el 10: los dos",[[2026,2,28],[2026,3,28],[2026,4,28]],[2026,5,15],{fixed:[alq(30,{pagadoAMano:{[Y(2026,5)]:10}})]},[pago([2026,3,30],640),pago([2026,5,1],640)],1280,900,{queda:640}],
 ["salen el 28/02 y el 1/03, con la misma nómina: los dos",F28,[2026,3,15],{fixed:[alq(30)]},[pago([2026,1,30],640),pago([2026,2,28],640),pago([2026,3,1],640)],1280,900,{queda:0}],
 ["con el de marzo el día 1 salen el 2/03 y el 3/03: el de febrero y el suyo, y no queda otro",[[2025,11,28],[2025,12,28],[2026,1,28],[2026,2,27]],[2026,4,3],{fixed:[alq(30,{soloMes:{[Y(2026,3)]:{day:1}}})]},[pago([2026,2,1],640),pago([2026,3,2],640),pago([2026,3,3],640)],1280,900],
 ["en prueba gratis hasta el 4/10 y el banco cobra el 1/10 y el 31/10: en este ciclo, solo el del 31",[[2026,8,2],[2026,9,1],[2026,10,2]],[2026,11,10],{fixed:[alq(31,{pruebaHasta:"2026-10-04"})]},[pago([2026,8,31],640),pago([2026,10,1],640),pago([2026,10,31],640)],640,900,{queda:640}],
 ["la última cuota es la del 5/10 y la nómina se retrasa: las dos, la de septiembre también",[[2026,7,1],[2026,7,29],[2026,8,30]],[2026,10,6],{debts:[pr(5,{months:16,asOf:Y(2025,6),value:10240})]},[],1280,900],
 // La cuota cobrada a trozos: cada trozo, en el ciclo en que salió.
 ["trozo de 200 de la cuota del 27/07 cobrado el 26/07: cuenta ya",JUN,[2026,7,26],{debts:[pr(27)]},[cuota([2026,6,27],640),trozo([2026,7,26],200)],840,900,{queda:0}],
 ["el ciclo siguiente cuenta los 440 que faltan",JUL,[2026,7,27],{debts:[pr(27)]},[cuota([2026,6,27],640),trozo([2026,7,26],200)],440,900,{queda:440}],
 ["y los mismos 440 cuando salen",JUL,[2026,7,30],{debts:[pr(27)]},[cuota([2026,6,27],640),trozo([2026,7,26],200),trozo([2026,7,28],440)],440,900,{queda:0}],
 ["cuota del 25/06 a trozos, el segundo ya en este ciclo: solo el segundo",JUN,[2026,7,10],{debts:[pr(25)]},[trozo([2026,6,25],200),trozo([2026,6,28],440)],1080,900,{queda:640}],
 // Sin ciclos fiables detrás (nóminas a menos de 20 días o una sola) no se mueve nada: recibo, cuota y «queda», enteros en su día.
 ...[27,26].map(d=>["nóminas cada 15 días, alquiler del 31 cobrado el 1/10 y cuota del 15 cobrada el 14, a día "+d,cada([2026,8,16],15,5),[2026,10,d],{fixed:[alq(31)],debts:[pr(15)]},[pago([2026,9,1],640),pago([2026,10,1],640),cuota([2026,9,16],640),cuota([2026,10,14],640)],640,900,{queda:0}]),
 ...[3,2].map(d=>["una nómina suelta 11 días después, alquiler del 31 y cuota del 5 cobrada el 2/11, a día "+d,[[2026,8,25],[2026,9,24],[2026,10,5]],[2026,11,d],{fixed:[alq(31)],debts:[pr(5)]},[pago([2026,8,25],640),pago([2026,10,3],640),pago([2026,10,28],640),cuota([2026,9,6],640),cuota([2026,10,8],640),cuota([2026,11,2],640)],1920,900,{queda:640}]),
 ...[27,26].map(d=>["una sola nómina, alquiler y cuota del 28 cobrados antes, a día "+d,[[2026,10,28]],[2026,11,d],{fixed:[alq(28)],debts:[pr(28)]},[pago([2026,10,1],640),pago([2026,10,31],640),pago([2026,11,22],640),cuota([2026,10,1],640),cuota([2026,10,28],640),cuota([2026,11,22],640)],2560,900,{queda:640}]),
 ...[5,4].map(d=>["una nómina por semana, alquiler del 31 y cuota del 25 cobrada el 26, a día "+d,cada([2026,7,22],7,7),[2026,9,d],{fixed:[alq(31)],debts:[pr(25)]},[pago([2026,7,25],640),pago([2026,9,1],640),cuota([2026,7,22],640),cuota([2026,8,26],640)],1920,900,{queda:1280}]),
 // Aquí «queda» debería ser 0: sin ciclo se deja como estaba publicado (el trozo de otro mes no se ve), para no mover una parte sí y otra no.
 ["una sola nómina, la cuota del 31 a trozos el 31/10 y el 2/11: como antes",[[2026,10,28]],[2026,11,20],{debts:[pr(31)]},[cuota([2026,9,30],640),trozo([2026,10,31],300),trozo([2026,11,2],340)],640,900,{queda:340}],
 // El banco cobra en la prueba gratis: el cargo que no es de ningún mes también ha salido, y cuenta una vez.
 ["en prueba hasta el 26/04, cobrados el 1/04 y el 2/05: los dos",[[2026,2,28],[2026,3,29]],[2026,5,12],{fixed:[alq(29,{pruebaHasta:"2026-04-26"})]},[pago([2026,3,3],640),pago([2026,4,1],640),pago([2026,5,2],640)],1280,900,{queda:0}],
 ["la misma con el aviso del 31/03 y el banco del 1/04: es un solo cobro",[[2026,2,28],[2026,3,29]],[2026,5,12],{fixed:[alq(29,{pruebaHasta:"2026-04-26"})]},[pago([2026,3,3],640),pago([2026,3,31],640,{source:"wallet"}),pago([2026,4,1],640),pago([2026,5,2],640)],1280,900],
 ["en prueba hasta el 12/05, cobrado el 31/05: no se aparta además el de junio",[[2026,2,27],[2026,3,27],[2026,4,27],[2026,5,27]],[2026,6,23],{fixed:[alq(29,{pruebaHasta:"2026-05-12"})]},[pago([2026,3,30],640),pago([2026,5,1],640),pago([2026,5,31],640)],640,900,{queda:0}],
 ["en prueba hasta el 10/06, cobrado el 27/06: cuenta",[[2026,3,7],[2026,4,4],[2026,5,2],[2026,5,30]],[2026,7,9],{fixed:[alq(30,{pruebaHasta:"2026-06-10"})]},[pago([2026,5,1],640),pago([2026,5,29],640),pago([2026,6,27],640)],640,900,{queda:0}],
 // Una regla por caso: sin él, su mutante quedaba vivo.
 ["anotado a mano al llegar la nómina retrasada: salió de esta, y el del 2/02 también",[[2026,10,28],[2026,11,28],[2027,1,5]],[2027,1,8],{fixed:[alq(2)]},[mano([2027,1,6])],1280,900],
 ["fin de prueba en febrero, ciclo 31/01-28/02: el primer cargo no se adelanta",E31,[2026,2,15],{fixed:[alq(30,{pruebaHasta:"2026-02-28"})]},[],0,900],
 ["fin de prueba en febrero, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30,{pruebaHasta:"2026-02-28"})]},[],640,900],
 ["cobro el 1, última cuota del 31 en febrero (sale el 28)",[[2025,12,1],[2026,1,1],[2026,2,1]],[2026,2,10],{debts:[pr(31,R({months:8,asOf:Y(2025,6),value:5120}))]},[],640,260],
 ["cobrando cada 20 días no se adelantan meses: toca mayo (700), no junio (800)",cada([2025,1,10],20,6),[2025,5,2],{fixed:[alq(5,{soloMes:{[Y(2025,5)]:{amt:700},[Y(2025,6)]:{amt:800}}})]},[],700,900],
 ["nómina adelantada al 26/02: el del 28 ya contó y sale el 27",E31.concat([[2026,2,26]]),[2026,3,15],{fixed:[alq(30)]},[pago([2026,2,27],640)],640,900,{queda:0}],
 ["nómina adelantada al 26/02: la cuota del 28 aún no ha salido",E31.concat([[2026,2,26]]),[2026,2,26],{debts:[pr(30,R())]},[],640,260,{queda:1280}],
 ["la misma si era la última cuota: no hay otra detrás",E31.concat([[2026,2,26]]),[2026,2,26],{debts:[pr(30,R({months:8,asOf:Y(2025,6),value:5120}))]},[],0,900,{queda:640}],
 ["primera cuota el 28/02, vista el 31/01: no se adelanta",E31,[2026,1,31],{debts:[pr(30,R({asOf:2026*12+1}))]},[],0,900],
 ["dos abonos en días seguidos y la siguiente retrasada: «Restar» sigue",[[2025,12,30],[2025,12,31],[2026,1,30],[2026,1,31]],[2026,3,10],{debts:[pr(29,R())]},[],640,260],
 ["para proponer un límite, un solo mes aunque la nómina se retrase",[[2026,9,20],[2026,10,20],[2026,11,20]],[2026,12,26],{fixed:[alq(25)]},[],1280,900,{mes:640}],
];
const mirar=(M,[nombre,ab,hoy,over,movs,plan,limite,x])=>{
  const s=estado(ab,over,movs), r=mide(M,s,hoy), deu=(s.debts||[]).some(d=>d.restarPres), nat=!!(x&&x.nat);
  assert.deepEqual({plan:r.plan,limite:r.limite,inicio:r.inicio,gastos:r.gastos},{plan,limite,inicio:limite,gastos:limite},nombre);
  if(x&&x.queda!=null) assert.equal(r.queda,x.queda,nombre+": queda por pagar");
  if(x&&x.mes!=null) assert.equal(r.mes,x.mes,nombre+": un mes");
  // Al servidor le llega lo que quita «Restar» en este ciclo, y nada nuevo sin interruptores o en el mes natural.
  assert.equal(r.restar,deu&&!nat?900-limite:undefined,nombre+": lo que viaja al widget");
};
/* NI UNA DE MÁS NI UNA DE MENOS EN UN AÑO: trece nóminas seguidas y, en mitad de cada ciclo, un mes de alquiler y una cuota. La primera no
   tiene ciclos antes con los que comparar y no se mira. */
const seguidas=M=>{
  for(const cobro of [1,15,28,29,30,31]) for(const cargo of [1,15,28,29,30,31]){
    const ab=Array.from({length:14},(_,i)=>{ const y=2025+Math.floor((10+i)/12), m=(10+i)%12+1; return [y,m,Math.min(cobro,finDe(y,m))]; });
    for(let i=1;i<14;i++){
      const [y,m,d]=ab[i], h=new Date(Date.UTC(y,m-1,d+13)), hoy=[h.getUTCFullYear(),h.getUTCMonth()+1,h.getUTCDate()];
      const r=mide(M,estado(ab.slice(0,i+1),{fixed:[alq(cargo)],debts:[pr(cargo,R({monthly:100}))]}),hoy);
      assert.deepEqual([r.plan,r.limite,r.inicio,r.gastos],[740,800,800,800],"cobra el "+cobro+", paga el "+cargo+", a "+hoy.join("-"));
    }
  }
};
const SUITE=CASOS.map(k=>[k[0],M=>mirar(M,k)]).concat([["un año seguido: una por nómina con cualquier día de cobro y de cargo",seguidas]]);
const motor=mutar=>{ const R={t:ms(2026,2,15)}; return {R,c:cargarMotor(mutar,R)}; };
// → cuántos caen y si alguno ha caído por algo que no es una cifra.
const correr=(M,callado)=>{
  const r={caen:0,error:null};
  for(const [nombre,fn] of SUITE){
    try{ fn(M); }
    catch(e){
      r.caen++; if(!(e instanceof assert.AssertionError)) r.error=e;
      if(!callado) console.log("MAL "+nombre+"\n    "+String(e.message).split("\n").slice(0,14).join("\n    ")); else break;
    }
  }
  return r;
};
const fallos=correr(motor(),false).caen;

const M17="17-plan-reparto.js", M08="08-motor-bank.js";
const MUTANTES=[
  ["No se rellena el ciclo que se queda sin cargo", M17, "if(rellena&&!plazo.length){", "if(false){"],
  ["El que rellenó no se recuerda y se repite", M17, "if(k!==r.suelto) ya.add(k);", "if(false) ya.add(k);"],
  ["Con el día cambiado aparta el del mes siguiente", M17, "if(v&&!v.nuevo&&(v.d===antes.d||", "if(v&&!v.nuevo&&(true||"],
  ["La próxima nómina se espera el día de la última y no el de costumbre", M17, "getUTCDate(),new Date(C.ini[n-2]*864e5).getUTCDate());", "getUTCDate());"],
  ["El día cambiado cuenta como ya pagado", M17, "if(k!==r.suelto) ya.add(k);", "ya.add(k);"],
  ["Con la nómina retrasada, Plan calla el segundo", M17, "const plan=new Set(r.plazo.concat(r.tarde).filter(", "const plan=new Set(r.plazo.filter("],
  ["«Restar» quita dos cuotas con la nómina retrasada", M17, "plazo:new Set(r.plazo),dudosos", "plazo:new Set(r.plazo.concat(r.tarde)),dudosos"],
  ["Sin cadena se mueve lo que ya tiene cargo", M17, "if(!cadena||!p||p.n>hoyN) return null;", "if(!P.cycle||unMes||!p||p.n>hoyN) return null;"],
  ["Sin cadena la cuota mira los cargos de después de su mes", M17, "const st=cadena?repEstadoCuota(", "const st=P.cycle&&!unMes?repEstadoCuota("],
  ["El cobro que no es de ningún mes se pierde", M17, "recC+=q.cts; nRec++;", ""],
  ["El que no es de ningún mes no evita apartar otro", M17, "filter(function(q){ return q.k===k; })", "filter(function(q){ return false; })"],
  ["El que no es de ningún mes se cuenta también si está en Gastos", M17, "if(yaEnGastos(q.c.id)||!salioAqui(id,q.c)) return;", "if(!salioAqui(id,q.c)) return;"],
  ["El aviso y el banco del mismo cobro cuentan dos", M17, "||L.some(function(q){ return q!==r&&fixedPaymentExpenseChoice([r.z,q.z],state); })", ""],
  ["El que no es de ningún mes cuenta aunque saliera en otro ciclo", M17, "if(yaEnGastos(q.c.id)||!salioAqui(id,q.c)) return;", "if(yaEnGastos(q.c.id)) return;"],
  ["Cualquier separación hace cadena", M17, "const REP_CADENA=[20,45];", "const REP_CADENA=[1,400];"],
  ["Ninguna separación hace cadena", M17, "const REP_CADENA=[20,45];", "const REP_CADENA=[99,45];"],
  ["Con la primera nómina también se rellena", M17, "S.length>1?{ini:", "S.length>0?{ini:"],
  ["La nómina en varios abonos abre un ciclo por abono", M17, "function repInicioA(N, ms){ const p=lastPaydayOf(N.xs,ms,N.del,null,true); return p?p.start.getTime():null; }", "function repInicioA(N, ms){ const p=N.xs.filter(function(e){ return Date.parse(e.date)<=ms; }).map(function(e){ const d=new Date(e.date); return new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime(); }).sort(function(a,b){ return b-a; }); return p.length?p[0]:null; }"],
  ["La deuda no se acaba nunca", M17, "k>it.asOf+it.months", "false"],
  ["La deuda sin plazo se da por acabada", M17, "it.months!=null&&k>it.asOf", "k>it.asOf"],
  ["Adelanta el primer cargo tras la prueba gratis", M17, "nuevo:fixedEnPruebaIn(it,p.y,p.m)", "nuevo:false"],
  ["Adelanta la primera cuota", M17, "nuevo:it.asOf>ymNow()&&k===it.asOf+1", "nuevo:false"],
  ["El último día del mes no se recorta en las deudas", M17, "n:repDiaNum(y,m,Math.min(d,repDiasDe(y,m))),d:d", "n:repDiaNum(y,m,d),d:d"],
  ["El fin del ciclo no se recorta en meses cortos", M17, "Math.min(a.getUTCDate(),repDiasDe(f.y,f.m))", "a.getUTCDate()"],
  ["Con más de un mes por delante no se empieza de cero", M17, "if(ya.has(k)) return repCicloDe(", "if(false) return repCicloDe("],
  ["«Restar» caduca al pasar un mes", M17, "if(P.endMs<=Date.now()&&!abierto)", "if(P.endMs<=Date.now())"],
  ["Inicio y Gastos restan sin mirar los ciclos de antes", M17, "abierto?repCadena(state,P.startMs):null", "null"],
  ["Plan resta sin mirar los ciclos de antes", M17, "reservaDeudasPeriodo(state,P,cadena);", "reservaDeudasPeriodo(state,P);"],
  ["Los recibos anuales también se rellenan", M17, "if(e&&chargeMonths(e).length===12)", "if(e)"],
  ["El límite sugerido y Plan cuentan lo mismo", M17, "const unMes=o.unMes?", "const unMes=false?"],
  ["Lo pagado se reparte por vencimiento y no por su fecha", M17, "aqui!=null?aqui:a?a.plan.has(k)||pagado&&cae:cae;", "a?a.plan.has(k):cae;"],
  ["Lo que salió en otro ciclo cuenta en este", M17, "if(p.n<iniN||p.id", "if(p.id"],
  ["Un cobro que paga dos meses cuenta dos veces", M17, "p.id&&vistos[id+p.id]", "false"],
  ["La cuota cobrada ya en el mes siguiente no se ve", M17, "?repEstadoCuota(state,d,mm.y,mm.m,P):debt", "?debtPaymentState(state,d,mm.y,mm.m,hoyM):debt"],
  ["El mes de antes no se mira", M17, "[P.ini.y*12+P.ini.m-1,P.fin", "[P.fin"],
  ["El mes de después no se mira", M17, ",P.fin.y*12+P.fin.m+1].map(repMesDe)", "].map(repMesDe)"],
  ["Se adelanta el mes siguiente aunque el anterior haya salido aquí", M17, "if(cargosDe(k-1).some(function(p){ return p.n>=ini&&p.n<sig; })) sobra=k;", ""],
  ["El que no se adelantó cuenta como contado", M17, "if(v.d!==antes.d||sobra) suelto=k;", "if(v.d!==antes.d) suelto=k;"],
  ["La cuota pagada se reparte por vencimiento y no por su fecha", M17, "suya=aqui!=null?aqui:toca;", "suya=toca;"],
  ["El trozo cobrado antes de tiempo no cuenta", M17, "dentro>0?true:pagada?false:null", "pagada?false:null"],
  ["El trozo del ciclo anterior se cuenta otra vez", M17, "const antes=entre(0,iniN-1)", "const antes=0"],
  ["Un trozo suelto cuenta la cuota entera", M17, "const todo=trozo&&suya?dentro:", "const todo="],
  ["Queda por pagar olvida el recibo del ciclo anterior", M17, "if(!suyo){ if(!x.paid){ if(a&&a.pronto(k)) dichos[x.id]=(dichos[x.id]||0)+c; else antQ+=c; } return; }", "if(!suyo) return;"],
  ["Queda por pagar olvida la cuota del ciclo anterior", M17, "if(!suya){ antQ+=faltaC; return; }", "if(!suya) return;"],
  ["Con dos cobros en el mes se reserva otro", M17, "if(dudosos.has(k)) return dudosos.get(k);", ""],
  ["El cobro dudoso no cuenta en su ciclo", M17, "pago=dud?a.dudosos.get(k):x.cargo", "pago=x.cargo"],
  ["El cobro que cae cerca de un mes en pausa se pierde", M17, "fijo&&k!==r.j||pausa(k)?99", "fijo&&k!==r.j?99"],
  ["El cargo que ya cuenta Gastos se resta otra vez en Recibos", M17, "if(!(aqui&&pago&&yaEnGastos(pago.id)))", "if(true)"],
  ["El que salió antes y Recibos sigue pidiendo no se ve por pagar", M17, "if(!suyo&&aqui===false&&dud&&!x.paid&&cae)", "if(false)"],
  ["El segundo cargo queda suelto y se pide otra vez el mes de antes", M17, "if(de.get(r.k)!==r&&!de.has(k)&&!pausa(k)&&lejos(k,r.c.n)<=15)", "if(false)"],
  ["Acabada la deuda, la penúltima cuota desaparece del ciclo", M17, "&&!(cuotas&&cuotas.has(k)&&", "&&!(false&&"],
  ["Un mes de prueba gratis pide su cargo y se reserva otro", M17, "return fixedSinCobroIn(e,x.y,x.m); };", "return fixedPausedIn(e,x.y,x.m); };"],
  ["Dos cobros en el mes son los dos del mismo vencimiento", M17, "[r.j-1,r.j,r.j+1].forEach(function(k){\n      const l=", "[r.j].forEach(function(k){\n      const l="],
  ["Quien cede su cargo a otro mes se lo queda también", M17, "for(let n=-1;n!==usa.size;)", "for(;false;)"],
  ["El de octubre que sale el 2/11 es de noviembre", M17, "||lejos(j-1,L[L.length-1].c.n)<lejos(j,L[L.length-1].c.n)", ""],
  ["El que llega tarde con la cifra de su mes no se ve", M17, "b>0&&b!==c?filas(c)", "false?filas(c)"],
  ["El cargo prestado borra la marca a mano", M17, "mano=r?null:fixedMarcadoAMano(e,x.y,x.m)", "mano=null"],
  ["El segundo cargo del mismo vencimiento se pierde", M17, "if(de.get(r.k)!==r&&!de.has(r.j)", "if(false&&!de.has(r.j)"],
  ["Lo que Recibos da por pagado vuelve a quedar por pagar", M17, "if(!suyo){ if(!x.paid){", "if(!suyo){ if(true){"],
  ["Lo que Recibos da por pendiente no se ve por pagar", M17, "recQ+=Math.max(0,dichos[id]-(faltan[id]||0));", ""],
  ["El que sale días antes no evita apartar otro mes", M17, "return [pagoDe(k),pronto(k)].concat(", "return [pagoDe(k)].concat("],
  ["El que ha salido días antes queda por pagar además de otro mes", M17, "if(a&&a.pronto(k)) dichos", "if(false) dichos"],
  ["Cualquier cargo del mes anterior vale por el de este", M17, "&&v.n-p.n<Math.abs(p.n-a.n)?p:null", "?p:null"],
  ["El cargo de una cuota sin día no se ve", M17, "return e?Object.assign({},st,{expense:e,sinDia:true}):st;", "return st;"],
  ["Dos cuotas sin día se suman en lo que queda por pagar", M17, "vistas[d.id]=Math.max(vistas[d.id]||0,faltaC); faltaC=0;", ""],
  ["La cuota sin día que salió antes deja de quedar por pagar", M17, "aqui===false&&!st.sinDia||!cae", "aqui===false||!cae"],
  ["Las deudas no miran los ciclos de antes", M17, "const toca=a?a.plan.has(mm.y*12+mm.m):cae,", "const toca=cae,"],
  ["Al widget no le llega lo que quita «Restar»", M08, "if(stats.cycle&&stats.restar!=null) w.restar=stats.restar;", ""],
  ["Sin interruptores también viaja", M08, "restar:repHayInterruptor(state)?resDeu.euros:null", "restar:resDeu.euros"],
];
if(process.env.SIN_MUT) process.exit(fallos?1:0);
let vivos=0;
for(const [nombre,modulo,de,a] of MUTANTES){
  const fuente=fs.readFileSync(new URL("../src/modules/"+modulo,import.meta.url),"utf8").replace(/\r\n/g,"\n");
  assert.equal(fuente.split(de).length,2,"el mutante «"+nombre+"» ya no encaja (una sola vez) con el motor: actualízalo");
  const r=correr(motor(Object.assign(t=>t.replace(/\r\n/g,"\n").replace(de,()=>a),{modulo})),true);
  if(!r.caen||r.error) vivos++;
  console.log((r.error?"ROMPE el motor, no una cifra ("+r.error.message+"): ":r.caen?"mutante muerto: ":"SOBREVIVE el mutante: ")+nombre);
}
if(fallos||vivos){ console.log("\nFALLOS: "+fallos+" · mutantes vivos: "+vivos); process.exit(1); }
console.log("\nlibre-borde: "+SUITE.length+" casos y "+MUTANTES.length+" mutantes muertos");
