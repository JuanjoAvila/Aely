/* Casos sueltos. Lo esperado va ESCRITO A MANO (euros) y además se compara con el oráculo de motor3.mjs: si no coinciden, lo dice.
   uso: TZ=Europe/Madrid node casos3.mjs <carpeta> */
import {motor,ms,estado,nom} from "./motor4.mjs"; import {debeEstado,PARTES} from "./motor3.mjs";
const M=await motor(process.argv[2]);
const alq=(day,x)=>Object.assign({id:"r1",name:"Alquiler sintético",amount:640,day,freq:"mes",account:"sabadell",category:"vivienda"},x||{});
const seg=(sch,x)=>Object.assign({id:"r2",name:"Seguro sintético",amount:sch.reduce((a,s)=>a+s.amt,0),freq:"año",schedule:sch,account:"sabadell",category:"seguros"},x||{});
const pr=(day,x)=>Object.assign({id:"d1",name:"Préstamo sintético",value:128000,monthly:640,months:200,day,asOf:2025*12,account:"sabadell"},x||{});
const pago=(k,eur,x)=>Object.assign({id:"pg"+k.join(""),date:new Date(ms(...k,10)).toISOString(),amount:eur,category:"vivienda",merchant:"Alquiler sintético",ent:"sabadell",source:"ob"},x||{});
const cuota=(k,eur,x)=>pago(k,eur,Object.assign({category:"deudas",merchant:"Préstamo sintético",debtId:"d1",debtManual:true},x||{}));
const mano=k=>pago(k,640,{source:"manual"});
const Y=(y,m)=>y*12+m, E31=[[2025,11,30],[2025,12,31],[2026,1,31]], F28=E31.concat([[2026,2,28]]), SM={[Y(2026,2)]:{amt:700},[Y(2026,3)]:{amt:800},[Y(2026,4)]:{amt:900}};
const N27=[[2026,9,28],[2026,10,27],[2026,11,27]], N28=[[2026,9,28],[2026,10,28],[2026,11,28]], N25=[[2025,11,25],[2025,12,25],[2026,1,25]];
const CH=[[2025,11,28],[2025,12,28],[2026,1,28]];
const partes=(cob,n)=>cob.flatMap(k=>PARTES[n].map(e=>[...k,e])), R=x=>Object.assign({restarPres:true},x||{});
const cada=(k,paso,n)=>Array.from({length:n},(_,i)=>{ const a=new Date(Date.UTC(k[0],k[1]-1,k[2]+paso*i)); return [a.getUTCFullYear(),a.getUTCMonth()+1,a.getUTCDate()]; });
const luz=(day,x)=>Object.assign({id:"r3",name:"Luz sintética",amount:120,day,freq:"mes",account:"sabadell",category:"luz",variable:true},x||{});
const kw=(k,eur,x)=>pago(k,eur,Object.assign({category:"luz",merchant:"Luz sintética"},x||{}));
const D28=cada([2025,8,6],28,15), DOS=[pago([2026,7,1],640),pago([2026,8,1],640),pago([2026,8,30],640)];
const JUN=[[2026,4,27],[2026,5,27],[2026,6,27]], JUL=JUN.concat([[2026,7,27]]);
const trozo=(k,eur)=>cuota(k,eur,{debtManual:undefined});
/* [grupo, nombre, abonos [y,m,d(,euros,empresa)], hoy, estado, movimientos, Plan, límite, extra {cobrado:{ym:céntimos}, marcas, nat:true (mes natural)}] */
const L=[
 ["A","mensual 30, ciclo 31/01-28/02",E31,[2026,2,15],{fixed:[alq(30)]},[],640,900],
 ["A","mensual 30, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30)]},[],640,900],
 ["A","mensual 30, siguiente con la nómina retrasada a 30/03",F28,[2026,3,30],{fixed:[alq(30)]},[],640,900],
 ["A","cuota 30",E31,[2026,2,15],{debts:[pr(30)]},[],640,900],
 ["A","cuota 30 con Restar",E31,[2026,2,15],{debts:[pr(30,R())]},[],640,260],
 ["A","cuota 30 con Restar, ciclo siguiente",F28,[2026,3,15],{debts:[pr(30,R())]},[],640,260],
 ["A","ya pagado el 27/02 (vence 28)",E31,[2026,2,27],{fixed:[alq(30)]},[pago([2026,2,27],640)],640,900],
 ["A","ya pagado el 27/02, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30)]},[pago([2026,2,27],640)],640,900],
 ["A","ya pagado el 28/02, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30)]},[pago([2026,2,28],640)],640,900],
 ["A","cuota cobrada a 600 el 27/02",E31,[2026,2,27],{debts:[pr(28)]},[cuota([2026,2,27],600)],600,900,{cobrado:{[Y(2026,2)]:60000}}],
 ["A","la misma con Restar (quita la cuota acordada)",E31,[2026,2,27],{debts:[pr(28,R())]},[cuota([2026,2,27],600)],600,260,{cobrado:{[Y(2026,2)]:60000},limAcordado:true}],
 ["A","atrasado: el del 25/02 cobrado el 2/03",F28,[2026,3,15],{fixed:[alq(25)]},[pago([2026,1,25],640),pago([2026,3,2],640)],1280,900],
 ["A","bisiesto 31/01-29/02/2028, cargo 29",[[2027,11,30],[2027,12,31],[2028,1,31]],[2028,2,15],{fixed:[alq(29)]},[],640,900],
 ["A","bisiesto 30/01-29/02/2028, cargo 31, Restar",[[2027,11,30],[2027,12,30],[2028,1,30]],[2028,2,15],{debts:[pr(31,R())]},[],640,260],
 ["A","cambio de año 31/12-31/01, cargo 31",[[2026,10,31],[2026,11,30],[2026,12,31]],[2027,1,15],{fixed:[alq(31)]},[],640,900],
 ["A","corto a largo 30/11-30/12, cargo 30",[[2026,9,30],[2026,10,31],[2026,11,30]],[2026,12,15],{fixed:[alq(30)]},[],640,900],
 ["A","sin Mi ciclo, febrero, cargo 30, Restar",E31,[2026,2,15],{settings:{expenseBanks:["sabadell"]},debts:[pr(30,R())]},[],640,260,{nat:true}],

 ["B","Chatin: soloMes 700/800/900, 1 abono",partes([[2025,12,31],[2026,1,31]],1),[2026,2,15],{fixed:[alq(30,{soloMes:SM})]},[],700,900],
 ["B","Chatin: lo mismo, 2 abonos el mismo día",partes([[2025,12,31],[2026,1,31]],2),[2026,2,15],{fixed:[alq(30,{soloMes:SM})]},[],700,900],
 ["B","Chatin: lo mismo, 3 abonos el mismo día",partes([[2025,12,31],[2026,1,31]],3),[2026,2,15],{fixed:[alq(30,{soloMes:SM})]},[],700,900],
 ["B","2 abonos, Restar 700",partes(E31,2),[2026,2,15],{debts:[pr(30,R({monthly:700}))]},[],700,200],
 ["B","3 abonos, Restar 700",partes(E31,3),[2026,2,15],{debts:[pr(30,R({monthly:700}))]},[],700,200],
 ["B","3 abonos, ciclo siguiente",partes(F28,3),[2026,3,15],{fixed:[alq(30,{soloMes:SM})]},[],800,900],
 ["B","2 abonos en días seguidos (30 y 31/01)",[[2025,12,30],[2025,12,31],[2026,1,30],[2026,1,31]],[2026,2,15],{fixed:[alq(29)]},[],640,900],

 ["C","dos empresas, 28 y 1 (4 días), cargo 5",[[2025,11,28],[2025,12,1,900,"Otra"],[2025,12,28],[2026,1,1,900,"Otra"],[2026,1,28],[2026,2,1,900,"Otra"]],[2026,2,5],{fixed:[alq(5)]},[],640,900],
 ["C","dos empresas, 29 y 2, cargo 28 (hueco)",[[2025,11,29],[2025,12,2,900,"Otra"],[2025,12,29],[2026,1,2,900,"Otra"],[2026,1,29],[2026,2,2,900,"Otra"]],[2026,2,10],{fixed:[alq(28)]},[],640,900],
 ["C","dos empresas, 10 y 28 (más de 10 días), cargo 5",[[2025,12,10,900,"Otra"],[2025,12,28],[2026,1,10,900,"Otra"],[2026,1,28]],[2026,2,3],{fixed:[alq(5)]},[],640,900],
 ["C","las mismas, Restar",[[2025,12,10,900,"Otra"],[2025,12,28],[2026,1,10,900,"Otra"],[2026,1,28]],[2026,2,3],{debts:[pr(5,R())]},[],640,260],
 ["C","cambio de empresa: 28 y luego 5",[[2025,12,28],[2026,1,28],[2026,3,5,2100,"Otra"]],[2026,3,10],{fixed:[alq(1)]},[],640,900],
 ["C","cambio de empresa: 31 y luego 15, cargo 30",[[2025,12,31],[2026,1,31],[2026,2,15,2100,"Otra"]],[2026,2,20],{fixed:[alq(30)]},[],640,900],
 ["C","adicional el 20/01 y normal el 31/01, cargo 30",[[2025,12,31],[2026,1,20,900],[2026,1,31]],[2026,2,15],{fixed:[alq(30)]},[],0,900],
 ["C","paga extra el 15/12 y nómina el 28/12, cargo 20",[[2026,10,28],[2026,11,28],[2026,12,15,1500]],[2026,12,18],{fixed:[alq(20)]},[],640,900],
 ["C","la misma, ya con la del 28/12",[[2026,10,28],[2026,11,28],[2026,12,15,1500],[2026,12,28]],[2027,1,5],{fixed:[alq(20)]},[],640,900],
 ["C","nómina de diciembre adelantada al 20/12, cargo 25",[[2026,10,28],[2026,11,28],[2026,12,20]],[2026,12,23],{fixed:[alq(25)]},[],640,900],
 ["C","la misma, mirada el 26/01 (la de enero llega el 28)",[[2026,10,28],[2026,11,28],[2026,12,20]],[2027,1,26],{fixed:[alq(25)]},[],640,900],
 ["C","quincenal, 15/01 a 31/01, cargo 30",cada([2025,12,1],15,5),[2026,2,10],{fixed:[alq(30)]},[],640,900],
 ["C","quincenal que empieza el 31/01, cargo 30 (hueco)",[[2025,12,31],[2026,1,16],[2026,1,31]],[2026,2,10],{fixed:[alq(30)]},[],0,900],
 ["C","cada 28 días durante año y medio, cargo 5",cada([2025,1,3],28,20),[2026,6,25],{fixed:[alq(5)]},[],640,900],
 ["C","cada semana, cargo 5",cada([2026,1,2],7,6),[2026,2,8],{fixed:[alq(5)]},[],640,900],
 ["C","primera nómina conocida, 31/01, cargo 30",[[2026,1,31]],[2026,2,15],{fixed:[alq(30)]},[],0,900],
 ["C","primera nómina conocida, 28/02, retrasada, cargo 30",[[2026,2,28]],[2026,3,30],{fixed:[alq(30)]},[],1280,900],
 ["C","falta un mes de nómina (30/11 y 31/01), cargo 30",[[2025,11,30],[2026,1,31]],[2026,2,15],{fixed:[alq(30)]},[],0,900],

 ["D","nómina adelantada, 30/10 y 27/11, cargo 28",[[2026,9,30],[2026,10,30],[2026,11,27]],[2026,12,23],{fixed:[alq(28)]},[],640,900],
 ["D","la misma, la de diciembre se retrasa",[[2026,9,30],[2026,10,30],[2026,11,27]],[2026,12,28],{fixed:[alq(28)]},[],640,900],
 ["D","retrasada, Restar, cargo 5, víspera del fin (26/12)",N27,[2026,12,26],{debts:[pr(5,R())]},[],640,260],
 ["D","la misma, pasado el fin (28/12)",N27,[2026,12,28],{debts:[pr(5,R())]},[],640,260],
 ["D","la misma, 5/01: Plan suma la de enero, Restar una",N27,[2027,1,5],{debts:[pr(5,R())]},[],1280,260],
 ["D","la misma, llega el 6/01",N27.concat([[2027,1,6]]),[2027,1,7],{debts:[pr(5,R())]},[],640,260],
 ["D","H3 fila 2: cobro el 20, sin nómina el 26/12, cargo 25",[[2026,9,20],[2026,10,20],[2026,11,20]],[2026,12,26],{fixed:[alq(25)]},[],1280,900],
 ["D","H3 en el hueco: 31/01, sin nómina el 10/03",E31,[2026,3,10],{fixed:[alq(30)]},[],640,900],

 ["E","anual partido 220 (30/11) + 300 (1/12), ciclo 28/11-28/12",N28,[2026,12,5],{fixed:[seg([{m:11,day:30,amt:220},{m:12,day:1,amt:300}])]},[],520,900],
 ["E","el mismo con un alquiler del 10 (Chatin: 1160)",N28,[2026,12,5],{fixed:[alq(10),seg([{m:11,day:30,amt:220},{m:12,day:1,amt:300}])]},[],1160,900],
 ["E","primer plazo antes del ciclo (27/11)",N28,[2026,12,5],{fixed:[seg([{m:11,day:27,amt:220},{m:12,day:1,amt:300}])]},[],300,900],
 ["E","segundo plazo después del ciclo (29/12)",N28,[2026,12,5],{fixed:[seg([{m:11,day:30,amt:220},{m:12,day:29,amt:300}])]},[],220,900],
 ["E","partido diciembre-enero, ciclo 28/12-28/01",N28.concat([[2026,12,28]]),[2027,1,5],{fixed:[seg([{m:12,day:30,amt:220},{m:1,day:3,amt:300}])]},[],520,900],
 ["E","partido por meses, sin plan (dos de 260)",N28,[2026,12,5],{fixed:[alq(1,{freq:"anual",months:[12,1],amount:520})]},[],260,900],
 ["E","anual del 28/02, ciclo 31/01-28/02",E31,[2026,2,15],{fixed:[alq(30,{freq:"anual",months:[2]})]},[],0,900],
 ["E","anual del 28/02, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30,{freq:"anual",months:[2]})]},[],640,900],
 ["E","anual dentro (20/02)",E31,[2026,2,15],{fixed:[alq(20,{freq:"anual",months:[2]})]},[],640,900],
 ["E","cada dos meses (pares), 31/01-28/02",E31,[2026,2,15],{fixed:[alq(30,{freq:"bimestral",months:[2,4,6,8,10,12]})]},[],0,900],
 ["E","cada dos meses (pares), siguiente",F28,[2026,3,15],{fixed:[alq(30,{freq:"bimestral",months:[2,4,6,8,10,12]})]},[],640,900],
 ["E","anual del 28/12 con la nómina del 27/11 retrasada",N27,[2026,12,29],{fixed:[alq(28,{freq:"anual",months:[12]})]},[],640,900],
 ["E","anual en 12 plazos iguales, día 30, 31/01-28/02",E31,[2026,2,15],{fixed:[seg([1,2,3,4,5,6,7,8,9,10,11,12].map(m=>({m,day:30,amt:50})))]},[],50,900],

 ["F","día 5 a 28 «Desde ahora», febrero pagado el 5: ciclo 31/01",E31,[2026,2,15],{fixed:[alq(28,{soloMes:{[Y(2026,2)]:{day:5,amt:640}}})]},[],640,900],
 ["F","el mismo, ciclo 28/02-28/03",F28,[2026,3,15],{fixed:[alq(28,{soloMes:{[Y(2026,2)]:{day:5,amt:640}}})]},[],640,900],
 ["F","día 5 a 28 sin pago detectado, ciclo 28/02-28/03",F28,[2026,3,15],{fixed:[alq(28)]},[],640,900],
 ["F","día 28 a 5, enero pagado el 28: ciclo 25/01-25/02",N25,[2026,2,10],{fixed:[alq(5,{soloMes:{[Y(2026,1)]:{day:28,amt:640}}})]},[],1280,900],
 ["F","solo febrero, 700",E31,[2026,2,15],{fixed:[alq(30,{soloMes:{[Y(2026,2)]:{amt:700}}})]},[],700,900],
 ["F","solo febrero, 700, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30,{soloMes:{[Y(2026,2)]:{amt:700}}})]},[],640,900],
 ["F","en pausa en febrero",E31,[2026,2,15],{fixed:[alq(30,{pausedFrom:Y(2026,2),pausedUntil:Y(2026,3)})]},[],0,900],
 ["F","en pausa en febrero, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30,{pausedFrom:Y(2026,2),pausedUntil:Y(2026,3)})]},[],640,900],
 ["F","en pausa en enero, vuelve en febrero",E31,[2026,2,15],{fixed:[alq(30,{pausedFrom:Y(2026,1),pausedUntil:Y(2026,2)})]},[],640,900],
 ["F","en pausa desde marzo, ciclo 28/02-28/03",F28,[2026,3,15],{fixed:[alq(30,{pausedFrom:Y(2026,3),pausedUntil:Y(2027,3)})]},[],0,900],
 ["F","en pausa en marzo y retrasada (30/03)",F28,[2026,3,30],{fixed:[alq(30,{pausedFrom:Y(2026,3),pausedUntil:Y(2026,4)})]},[],0,900],
 ["F","recibo creado el 5/03, día 30, retrasada (30/03)",F28,[2026,3,30],{fixed:[alq(30)]},[],640,900],
 ["F","última cuota en enero",E31,[2026,2,15],{debts:[pr(30,{months:7,asOf:Y(2025,6),value:4480})]},[],0,900],
 ["F","última cuota el 28/02, ciclo 31/01",E31,[2026,2,15],{debts:[pr(30,R({months:8,asOf:Y(2025,6),value:5120}))]},[],640,260],
 ["F","la misma, ciclo 28/02-28/03",F28,[2026,3,1],{debts:[pr(30,R({months:8,asOf:Y(2025,6),value:5120}))]},[],0,900],
 ["F","primera cuota en marzo, ciclo 31/01",E31,[2026,2,15],{debts:[pr(30,{asOf:2026*12+2})]},[],0,900],

 ["F","en pausa desde diciembre; nómina adelantada del 27/11, cargo del 28/11 aún sin salir",[[2026,9,30],[2026,10,30],[2026,11,27]],[2026,11,27],{fixed:[alq(28,{pausedFrom:Y(2026,12),pausedUntil:Y(2027,12)})]},[],0,900,{queda:640}],
 ["F","solo febrero el día 10 en vez del 30, ciclo 28/02-28/03",F28,[2026,3,15],{fixed:[alq(30,{soloMes:{[Y(2026,2)]:{day:10}}})]},[],640,900],

 ["G","apuntado a mano el 27/02 el del 28/02, ciclo 31/01",E31,[2026,2,27],{fixed:[alq(30)]},[mano([2026,2,27])],640,900,{marcas:[[Y(2026,2),[2026,2,27]]]}],
 ["G","H3 27: a mano el 23/11 el del 26, nómina el 25",[[2026,9,23],[2026,10,23],[2026,11,25]],[2026,11,28],{fixed:[alq(26)]},[mano([2026,11,23])],640,900,{marcas:[[Y(2026,11),[2026,11,23]]]}],
 // Las objeciones de Chatin (2.º NO), con la cifra que da la publicada donde ya acertaba.
 ["H","deuda sin plazo (months null), Restar",CH,[2026,2,1],{debts:[pr(5,R({months:null}))]},[],640,260],
 ["H","deuda sin plazo (sin months), Restar",CH,[2026,2,1],{debts:[pr(5,R({months:undefined}))]},[],640,260],
 ["H","deuda sin plazo, día 30, en el hueco, Restar",E31,[2026,2,15],{debts:[pr(30,R({months:null}))]},[],640,260],
 ["H","pago final de 1.000 el último mes, Restar",CH,[2026,2,1],{debts:[pr(5,R({months:2,asOf:2026*12,value:2280,balloon:1000}))]},[],1640,260],
 ["H","pago final en el hueco, Restar",E31,[2026,2,15],{debts:[pr(30,R({months:2,asOf:2026*12,value:2280,balloon:1000}))]},[],1640,260],
 ["H","última cuota parcial de 60, Restar",CH,[2026,2,1],{debts:[pr(5,R({months:2,asOf:2026*12,value:700,ultima:60}))]},[],60,840],
 ["H","última cuota parcial en el hueco, Restar",E31,[2026,2,15],{debts:[pr(30,R({months:2,asOf:2026*12,value:700,ultima:60}))]},[],60,840],
 ["H","prueba gratis hasta el 5/03",CH,[2026,2,1],{fixed:[alq(5,{pruebaHasta:"2026-03-05"})]},[],0,900],
 ["H","prueba gratis hasta el 5/03, día 30, en el hueco",E31,[2026,2,15],{fixed:[alq(30,{pruebaHasta:"2026-03-05"})]},[],0,900],
 ["H","la misma, ciclo siguiente (cobra el 5/03)",F28,[2026,3,2],{fixed:[alq(30,{pruebaHasta:"2026-03-05"})]},[],640,900],
 ["H","«mensual» heredado",CH,[2026,2,1],{fixed:[alq(5,{freq:"mensual"})]},[],640,900],
 ["H","«mensual» heredado en el hueco",E31,[2026,2,15],{fixed:[alq(30,{freq:"mensual"})]},[],640,900],
 ["H","bimestral sin meses",[[2025,10,28],[2025,11,28],[2025,12,28]],[2026,1,1],{fixed:[alq(5,{freq:"bimestral"})]},[],640,900],
 ["H","trimestral sin meses",[[2025,10,28],[2025,11,28],[2025,12,28]],[2026,1,1],{fixed:[alq(5,{freq:"trimestral"})]},[],640,900],
 ["H","semestral sin meses",[[2025,10,28],[2025,11,28],[2025,12,28]],[2026,1,1],{fixed:[alq(5,{freq:"semestral"})]},[],640,900],
 ["H","recibo sin día",E31,[2026,2,15],{fixed:[alq(null)]},[],640,900],
 ["H","queda: febrero 700 sin salir y marzo 800 el día 1",F28,[2026,2,28],{fixed:[alq(28,{soloMes:{[Y(2026,2)]:{amt:700},[Y(2026,3)]:{day:1,amt:800}}})]},[],800,900,{queda:1500}],
 ["H","cambio de día 5 a 28 antes de cambiarlo: enero y febrero, uno por ciclo",N25,[2026,2,10],{fixed:[alq(5)]},[],640,900],
 ["H","cambio de día 28 a 5: salen dos antes del sueldo, se reservan los dos",N25,[2026,2,10],{fixed:[alq(5,{soloMes:{[Y(2026,1)]:{day:28,amt:640}}})]},[],1280,900],
 ["H","adelantado: marzo (día 30) cobrado el 20, ciclo 25/02-25/03",[[2025,12,25],[2026,1,25],[2026,2,25]],[2026,3,22],{fixed:[alq(30)]},[pago([2026,2,28],640),pago([2026,3,20],640)],1280,900,{pub:1}],
 ["H","el mismo, ciclo siguiente: marzo ya salió",[[2025,12,25],[2026,1,25],[2026,2,25],[2026,3,25]],[2026,4,2],{fixed:[alq(30)]},[pago([2026,2,28],640),pago([2026,3,20],640)],0,900,{pub:1}],
 ["I","la luz de junio cobrada el 27/06 y la de julio el 17/07: las dos",JUN,[2026,7,26],{fixed:[luz(17)]},[kw([2026,6,27],120),kw([2026,7,17],130)],250,900],
 ["I","la de julio y la de agosto adelantada al 26/07: las dos",JUN,[2026,7,26],{fixed:[luz(2)]},[kw([2026,7,2],120),kw([2026,7,26],130)],250,900],
 ["I","el ciclo siguiente no vuelve a contar la adelantada",JUL,[2026,8,5],{fixed:[luz(2)]},[kw([2026,7,2],120),kw([2026,7,26],130)],0,900],
 ["I","un solo cobro el 30/07 paga la de agosto y casa con julio: una vez",JUL,[2026,8,5],{fixed:[luz(2)]},[kw([2026,7,30],120)],120,900],
 ["I","la cuota de junio cobrada el 27/06 y la de julio el 25: las dos",[[2026,4,26],[2026,5,26],[2026,6,26]],[2026,7,25],{debts:[pr(25)]},[cuota([2026,6,27],640),cuota([2026,7,25],640)],1280,900],
 ["I","alquiler del 25 cobrado el 27/06: sale de esta nómina, y el de julio también",[[2026,4,26],[2026,5,26],[2026,6,26]],[2026,7,10],{fixed:[alq(25)]},[pago([2026,5,25],640),pago([2026,6,27],640)],1280,900],
 ["I","cobro el 1, la cuota del 28/06 cobrada el 2/07 y la de julio",[[2026,5,1],[2026,6,1],[2026,7,1]],[2026,7,10],{debts:[pr(28)]},[cuota([2026,5,28],640),cuota([2026,7,2],640)],1280,900],
 ["I","el de enero cobrado el 31/01: ya no hace falta adelantar el de febrero",E31,[2026,2,15],{fixed:[alq(30,{soloMes:SM})]},[pago([2026,1,31],640)],640,900],
 ["I","y el ciclo siguiente cuenta el de febrero (700), no el de marzo",F28,[2026,3,15],{fixed:[alq(30,{soloMes:SM})]},[pago([2026,1,31],640)],700,900],
 ["I","dos cobros en agosto, en el ciclo del segundo: uno y sin otro detrás",D28.slice(0,-1),[2026,8,31],{fixed:[alq(30)]},DOS,640,900],
 ["I","dos cobros en agosto, ciclo siguiente: solo el de septiembre",D28,[2026,9,18],{fixed:[alq(30)]},DOS,640,900],
 ["I","el 2/03 sale el de febrero y el 28/03 el suyo, con la nómina retrasada: los dos",[[2025,11,30],[2025,12,30],[2026,1,31],[2026,2,27]],[2026,4,10],{fixed:[alq(28)]},[pago([2026,1,30],640),pago([2026,3,2],640),pago([2026,3,28],640)],1280,900],
 ["I","el 1/02 sale el de enero y el 28/02 el suyo: los dos",[[2025,11,8],[2025,12,6],[2026,1,3],[2026,1,31]],[2026,3,1],{fixed:[alq(31)]},[pago([2025,12,31],640),pago([2026,2,1],640),pago([2026,2,28],640)],1280,900],
 ["I","en marzo salen el 1 y el 31: el de abril es el del 31 y no se reserva otro",[[2025,12,31],[2026,1,31],[2026,2,28],[2026,3,31]],[2026,4,26],{fixed:[alq(30)]},[pago([2026,1,30],640),pago([2026,3,1],640),pago([2026,3,31],640)],640,900],
 ["I","en pausa desde febrero, el de enero sale el 1/02: el ciclo de marzo no cuenta nada",[[2025,11,30],[2026,1,1],[2026,1,30],[2026,2,28]],[2026,3,15],{fixed:[alq(31,{pausedFrom:Y(2026,2),pausedUntil:Y(2026,3)})]},[pago([2026,1,2],640),pago([2026,2,1],640)],0,900],
 ["I","el 1/05 sale el de abril y el 30/05 el suyo; en junio, 700: los dos últimos",[[2026,2,28],[2026,3,30],[2026,4,30],[2026,5,30]],[2026,7,13],{fixed:[alq(29,{soloMes:{[Y(2026,6)]:{amt:700}}})]},[pago([2026,5,1],640),pago([2026,5,30],640),pago([2026,6,29],700)],1340,900],
 ["I","en pausa en febrero y el banco cobra el 2/03: es el de marzo",F28,[2026,3,15],{fixed:[alq(25,{pausedFrom:Y(2026,2),pausedUntil:Y(2026,3)})]},[pago([2026,1,25],640),pago([2026,3,2],640)],640,900],
 ["I","el del 31/10 sale el 2/11: Recibos se lo da a noviembre, y sale uno, no dos",[[2026,8,31],[2026,9,28],[2026,10,26]],[2026,11,9],{fixed:[alq(31)]},[pago([2026,9,2],640),pago([2026,9,30],640),pago([2026,11,2],640)],640,900],
 ["I","el de junio sale el 2/07 con su cifra, y el de julio es de 500: solo el de junio",JUN,[2026,7,9],{fixed:[alq(31,{soloMes:{[Y(2026,7)]:{amt:500}}})]},[pago([2026,5,2],640),pago([2026,6,1],640),pago([2026,7,2],640)],640,900],
 ["I","el de abril sale el 1/05 y el de mayo está marcado a mano el 10: los dos",[[2026,2,28],[2026,3,28],[2026,4,28]],[2026,5,15],{fixed:[alq(30,{pagadoAMano:{[Y(2026,5)]:10}})]},[pago([2026,3,30],640),pago([2026,5,1],640)],1280,900],
 ["I","salen el 28/02 y el 1/03, con la misma nómina: los dos",F28,[2026,3,15],{fixed:[alq(30)]},[pago([2026,1,30],640),pago([2026,2,28],640),pago([2026,3,1],640)],1280,900],
 ["I","trozo de 200 de la cuota del 27/07 cobrado el 26/07: cuenta ya",JUN,[2026,7,26],{debts:[pr(27)]},[cuota([2026,6,27],640),trozo([2026,7,26],200)],840,900],
 ["I","el ciclo siguiente cuenta los 440 que faltan",JUL,[2026,7,27],{debts:[pr(27)]},[cuota([2026,6,27],640),trozo([2026,7,26],200)],440,900],
 ["I","y los mismos 440 cuando salen",JUL,[2026,7,30],{debts:[pr(27)]},[cuota([2026,6,27],640),trozo([2026,7,26],200),trozo([2026,7,28],440)],440,900],
 ["I","cuota del 25/06 a trozos, el segundo ya en este ciclo: solo el segundo",JUN,[2026,7,10],{debts:[pr(25)]},[trozo([2026,6,25],200),trozo([2026,6,28],440)],1080,900],
 ["I","anotado a mano al llegar la nómina retrasada: salió de esta, y el del 2/02 también",[[2026,10,28],[2026,11,28],[2027,1,5]],[2027,1,8],{fixed:[alq(2)]},[mano([2027,1,6])],1280,900],
 ["I","fin de prueba en febrero, ciclo 31/01-28/02: el primer cargo no se adelanta",E31,[2026,2,15],{fixed:[alq(30,{pruebaHasta:"2026-02-28"})]},[],0,900],
 ["I","fin de prueba en febrero, ciclo siguiente",F28,[2026,3,15],{fixed:[alq(30,{pruebaHasta:"2026-02-28"})]},[],640,900],
 ["I","cobro el 1, última cuota del 31 en febrero (sale el 28)",[[2025,12,1],[2026,1,1],[2026,2,1]],[2026,2,10],{debts:[pr(31,R({months:8,asOf:Y(2025,6),value:5120}))]},[],640,260],
 ["I","cobrando cada 20 días no se adelantan meses: toca mayo (700), no junio (800)",cada([2025,1,10],20,6),[2025,5,2],{fixed:[alq(5,{soloMes:{[Y(2025,5)]:{amt:700},[Y(2025,6)]:{amt:800}}})]},[],700,900],
 ["I","nómina adelantada al 26/02: el del 28 ya contó y sale el 27",E31.concat([[2026,2,26]]),[2026,3,15],{fixed:[alq(30)]},[pago([2026,2,27],640)],640,900],
 ["I","nómina adelantada al 26/02: la cuota del 28 aún no ha salido",E31.concat([[2026,2,26]]),[2026,2,26],{debts:[pr(30,R())]},[],640,260],
 ["I","la misma si era la última cuota: no hay otra detrás",E31.concat([[2026,2,26]]),[2026,2,26],{debts:[pr(30,R({months:8,asOf:Y(2025,6),value:5120}))]},[],0,900],
 ["I","primera cuota el 28/02, vista el 31/01: no se adelanta",E31,[2026,1,31],{debts:[pr(30,R({asOf:2026*12+1}))]},[],0,900],
 ["I","dos abonos en días seguidos y la siguiente retrasada: «Restar» sigue",[[2025,12,30],[2025,12,31],[2026,1,30],[2026,1,31]],[2026,3,10],{debts:[pr(29,R())]},[],640,260],
 ["I","para proponer un límite, un solo mes aunque la nómina se retrase",[[2026,9,20],[2026,10,20],[2026,11,20]],[2026,12,26],{fixed:[alq(25)]},[],1280,900,{mes:640}],
 ["I","agua del 30, solo en noviembre el 5, y alquiler del 10: ciclo 28/11-28/12 (la de diciembre sale el 30/12)",N28,[2026,12,15],{fixed:[alq(10),alq(30,{id:"r3",name:"Agua sintética",amount:120,soloMes:{[Y(2026,11)]:{day:5}}})]},[],640,900],
 ["I","cambia para siempre del 5 al 28, enero pagado el 5: ciclo 28/01-28/02",[[2025,11,28],[2025,12,28],[2026,1,28]],[2026,2,10],{fixed:[alq(28,{soloMes:{[Y(2025,11)]:{day:5},[Y(2025,12)]:{day:5},[Y(2026,1)]:{day:5}}})]},[],0,900],
];
const e=x=>x/100, dia=k=>k.slice(0,3), rec={}; let raro=0, cambia=0;
for(const [g,n,ab,hoy,over,movs,q,lim,x={}] of L){
  const filas=ab.map((k,i)=>({...nom(dia(k),i),amount:-(k[3]||2100),merchant:k[4]?"Nómina "+k[4]+" SL":"Nómina Empresa SL"})), s=estado([],over,filas.concat(movs)), r=M.mide(s,ms(...hoy));
  if(!x.nat){
    const mm=x.marcas&&x.marcas.map(([k,d])=>[k,Math.round(Date.UTC(d[0],d[1]-1,d[2])/864e5)]), o=debeEstado(s,ab.map(dia),hoy,{...x,marcas:mm}); if(x.limAcordado) o.lim=debeEstado(s,ab.map(dia),hoy,{}).lim;
    x.o=o; if(x.queda!=null&&e(o.queda)!==x.queda) console.log("!! QUEDA",n,e(o.queda));
    if(!x.pub&&(e(o.plan)!==q||e(o.lim)!==lim)){ raro++; console.log("!! A MANO Y ORÁCULO NO COINCIDEN:",n,q,lim,"oráculo",e(o.plan),e(o.lim)); }
  }
  const plan=e(r.rec+r.deu), f=[]; if(plan!==q) f.push(plan<q?"Plan de menos":"Plan de más");
  for(const [k,v] of [["límite de Plan",r.planLim],["Inicio",r.inicio],["Gastos",r.gastos],["widget",r.widget]]) if(v!=null&&e(v)!==lim) f.push(k);
  const G=rec[g]=rec[g]||[0,0]; G[0]++; if(f.length){ G[1]++; cambia++; }
  console.log(["",g,n,q+" / "+lim,plan+" / "+e(r.planLim),e(r.libre),[r.inicio,r.gastos,r.widget].map(v=>v==null?"—":e(v)).join(" / "),e(r.queda)+(x.o&&!movs.length&&x.o.queda!==r.queda?" -> "+e(x.o.queda):""),"mes "+r.recMes+": "+e(r.recibos+r.recDeu),f.join(", ")||"igual",""].join(" | ").trim());
}
console.log(L.length+" casos, cambian "+cambia+", a mano≠oráculo "+raro,JSON.stringify(rec));
