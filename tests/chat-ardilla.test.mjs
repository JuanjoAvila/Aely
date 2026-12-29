// El chat de la ardilla: cada cifra que dice es, al céntimo, la de su pantalla, y las palabras no cambian ninguna.
// Lo que se ve pintado lo compara e2e/ardilla-chat.spec.mjs. Cifras inventadas: el repo es público.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {cargarMotor,base,mov,dia,NOV,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const lee=f=>fs.readFileSync(new URL("../src/lazy/"+f,import.meta.url),"utf8");
// `--mutante=<n>`: cambia una cifra a propósito; la prueba tiene que ponerse roja (npm no lo usa).
const MUT=[
  ["&&n!==curso",""],
  ["curso:d.yms.indexOf(d.hoy.ym)","curso:-1"],
  ["queda=bud.remaining!=null?bud.remaining:lim-gastado","queda=(bud.remaining!=null?bud.remaining:lim-gastado)+0.01"],
  ["pasado:ritmo.excess","pasado:ritmo.excess+0.01"],
  ["Math.floor(queda*DISP.k/tm.left)","Math.ceil(queda*DISP.k/tm.left)"],
  ["Math.round(x.importe*100)","Math.round(x.importe)*100"],
  ["fin=new Date(y,m-1,hoy+6)","fin=new Date(y,m-1,hoy+7)"],
  ["x.day<=hoy+6) lista","x.day<=hoy+7) lista"],
  ["if(x.overdue||x.day!=null&&x.day<hoy) tarde++; else ",""],
  ["m===12?y+1:y","y"],
  ["r.spent).toFixed(2)","r.spent+0.01).toFixed(2)"],
  ["n<yms.length-1&&","" ],
  ["&&ini.d<=3",""],
  ["(hoy.m>2?hoy.m:6)","hoy.m"],
  ["if(x>0){","if(true){"],
  ['hay&&f.cue!=="help_cue_end_ok"',"false"],
  ["limite:state.budget>0?lim:null","limite:lim>0?lim:null"],
  ["d.limite===0?","false?"],
  ["if(!top&&ult)","if(false)"],
  ["d.yms[i]===d.hoy.ym","i===n"],
  ["d.yms[i]===d.medias?","v0==null||i<d.de?"],
  ["ini&&ini.d>3?ini.ym","ini?ini.ym"],
  ["ym<=hoy.ym&&",""],
  ["new Date(d.y,d.m-1,d.desde+i,12).toLocaleDateString(loc(),{weekday:largo})","new Date(Date.UTC(madridYmdParts(Date.now()).y,madridYmdParts(Date.now()).m-1,madridYmdParts(Date.now()).d+i,12)).toLocaleDateString(loc(),{weekday:largo,timeZone:\"UTC\"})"],
  ["(vals[i]-min)/(max-min)","vals[i]/max"],
  ["return v!=null; }), min","return true; }), min"],
  ["vals[i]==null||max===min?0:","vals[i]==null?0:"],
  ["vals[i]==null||max===min?0:","max===min?0:"],
  ['f.cue==="help_cue_end_warn"',"false"],
  ["ojo:ojo}","ojo:false}"],
  ["if(hay) r.tarjeta.pie","if(hay&&r.datos.limite!=null) r.tarjeta.pie"],
];
const nMut=(process.argv.find(a=>a.startsWith("--mutante="))||"").slice(10);
let cifrasJs=lee("chat-cifras.js"), pregJs=lee("chat-preguntas.js");
if(nMut!==""){ const [a,b]=MUT[+nMut]; assert.ok(cifrasJs.includes(a)||pregJs.includes(a),"el mutante "+nMut+" no encuentra su línea"); cifrasJs=cifrasJs.split(a).join(b); pregJs=pregJs.split(a).join(b); }

function motor(ahora){
  const c=cargarMotor(null,ahora);
  vm.runInContext("var React=this.React||{createElement:function(){}};\n"+fs.readFileSync(new URL("../src/modules/16-help-assistant.js",import.meta.url),"utf8")+"\n"+lee("ayuda.js"),c);
  vm.runInContext(cifrasJs+"\nthis.eur0=eur0; this.catOf=catOf; var PREG={}, FIN=null; window.MC_CHAT={fin:function(){ return FIN; },cifras:chatCifras,estado:function(){ return ESTADO; },pregunta:function(id,texto,fn){ PREG[id]=fn; }};\n"+pregJs,c);
  return c;
}
let fallos=0;
const caso=(n,fn)=>{ try{ fn(); console.log("✓ "+n); }catch(e){ fallos++; console.log("✗ "+n+"\n    "+String(e.stack||e).split("\n").slice(0,3).join("\n    ")); } };
const ct=x=>Math.round(x*100), copia=x=>JSON.parse(JSON.stringify(x));
const c=motor(), ENE=motor(Date.parse("2027-01-28T11:00:00Z"));
const di=(id,s,m)=>{ m=m||c; m.ESTADO=s; return m.PREG[id](); };
const frase=f=>(Array.isArray(f)?f.map(x=>x&&x.b!=null?x.b:x).join(""):String(f)).replace(/\u00a0/g," ");
const euros=(s,m)=>(frase(s).match(/\d[\d.]*(?:,\d+)?(?= €)/g)||[]).map(x=>ct(+x.replace(/\./g,"").replace(",",".")));
const g=(id,mes,d,amount,category,extra)=>mov(id,d,amount,Object.assign({date:dia(d,mes),category},extra||{}));
const recibo=(id,amount,day,extra)=>Object.assign({id,name:"Recibo "+id,amount,day,freq:"mes",account:"sabadell"},extra||{});

/* ¿LLEGO?: la tarjeta de Inicio */
const comoInicio=(s,m)=>{
  m=m||c; const ms=m.Date.now(), b=m.dashboardBudgetStats(s), q=m.chatCifras.llego(s), tm=m.cycleTiming(b,ms);
  assert.equal(ct(q.queda),ct(b.remaining),"lo que queda");
  assert.equal(ct(q.pasado),ct(m.cyclePaceState(b.against,b.budget,tm.elapsed,tm.days).excess),"lo pasado");
  assert.equal(q.dia==null?null:m.eur0(q.dia),m.cycleDailyMoney(b.remaining,tm.left),"lo que da al día");
  return q;
};
const cicloNomina=over=>base(Object.assign({settings:{expenseBanks:["sabadell"],budgetCycle:true},
  expenses:[g("n0",10,28,-2000,"ingreso",{merchant:"Nómina Empresa SL"}),g("c0",10,30,41.35,"super"),g("c1",11,9,200.4,"super")]},over||{}));
caso("«¿Llego?» dice lo de la tarjeta de Inicio: mes natural, ciclo por nómina y compartidos",()=>{
  const q=comoInicio(base({expenses:[g("a",11,5,120.51,"super"),g("b",11,12,60.02,"ocio")]}));
  assert.deepEqual([ct(q.queda),q.quedan,q.dia],[71947,10,71],"900 - 180,53, y a 71 € al día los 10 días que quedan, contando hoy");
  const n=comoInicio(cicloNomina());
  assert.equal(n.ciclo,true); assert.equal(ct(n.queda),90000-4135-20040,"lo de finales de octubre es de este ciclo");
  assert.equal(n.quedan,7,"hasta el 27, contando hoy");
  const conjunta=base({settings:{expenseBanks:["sabadell"],accountShare:{[c.accountShareKey(base().accounts[0],"manual")]:50}},expenses:[g("s1",11,5,80.5,"super"),g("s2",11,6,30,"super")]});
  assert.equal(ct(comoInicio(conjunta).queda),90000-11050,"en una cuenta compartida el límite cuenta lo mismo que Inicio");
});
caso("Pasado, justo en el límite, sin límite y sin nada",()=>{
  const p=comoInicio(base({expenses:[g("a",11,5,930.27,"super")]})); assert.equal(ct(p.pasado),3027);
  assert.deepEqual(euros(di("llego",base({expenses:[g("a",11,5,930.27,"super")]})).frase),[3027],"la frase, con sus céntimos");
  assert.equal(comoInicio(base({expenses:[g("a",11,5,900,"super")]})).dia,null);
  const sin=di("llego",base({budget:0,expenses:[]})); assert.equal(sin.tarjeta.cifra,null,"sin límite no hay cifra"); assert.deepEqual(euros(sin.frase),[]);
  assert.equal(di("llego",{}).tarjeta.cifra,null);
});
caso("Con el límite puesto y todo apartado no se dice que no haya límite: lo mismo que la tarjeta de Inicio",()=>{
  const todo=[{id:"r1",goalId:"g1",amount:900,date:dia(4)}], goals=[{id:"g1",name:"Viaje",target:3000,saved:900}];
  const pasado=base({expenses:[g("a",11,5,50,"super")],reservaLog:todo,goals}), q=comoInicio(pasado), r=di("llego",pasado);
  assert.deepEqual([q.limite,ct(q.pasado)],[0,5000]); assert.deepEqual(euros(r.frase),[5000]); assert.equal(ct(r.tarjeta.cifra),5000); assert.deepEqual(euros(r.tarjeta.nota),[0]);
  // Sin gasto, Inicio pinta «0 € libres de 0 €» y nada al día.
  const quieto=base({expenses:[],reservaLog:todo,goals}), z=di("llego",quieto);
  assert.equal(comoInicio(quieto).dia,null); assert.equal(z.tarjeta.cifra,0); assert.deepEqual(euros(z.tarjeta.nota),[0]);
  assert.match(frase(z.frase),/apartado/); assert.doesNotMatch(frase(z.frase),/no tienes puesto|Has gastado/);
  assert.match(frase(di("llego",base({budget:0,expenses:[],reservaLog:todo,goals})).frase),/no tienes puesto un límite/,"sin límite, sin límite");
  // Escrita a mano contesta la ayuda, con la misma regla.
  const ayuda=s=>{ c.MC_ASIST.st={current:s}; c.MC_ASIST.tt={}; const x=c.helpAnswerFromSnap("budget_left",c.helpSnapAhora({})); c.MC_ASIST.st=null; return [x.cue,x.vars&&x.vars.x]; };
  assert.deepEqual([ayuda(pasado),ayuda(quieto),ayuda(base({budget:0}))],[["help_cue_budget_over",50],["help_cue_budget_left",0],["help_cue_budget_none",null]]);
});
caso("Las barras de «¿Llego?» salen de lo que queda y de lo que da al día, y nunca bajan de cero",()=>{
  const r=di("llego",base({expenses:[g("a",11,5,180.53,"super")]})), b=r.tarjeta.barras;
  assert.equal(b.vals.length,10); assert.equal(ct(b.al(0).cifra),71947); assert.equal(ct(b.vals[1]),71947-7100); assert.equal(ct(b.al(9).cifra),71947-7100*9);
  assert.deepEqual(euros(r.frase),[7100]);
});
caso("«¿Llego?» añade cómo acaba la cuenta de los recibos y no dice «sí» a secas si acaba en rojo o falta su saldo",()=>{
  const s=base({expenses:[g("a",11,5,180.53,"super")]}), con=(snap,x)=>{ c.FIN=c.helpAnswerFromSnap("end_of_month",snap); const r=di("llego",x||s); c.FIN=null; return r; };
  const va=con({mainProjected:4700,mainBank:"Sabadell"});
  const limpia=f=>{ assert.doesNotMatch(frase(f),/Sabadell|rojos/); };
  assert.equal(va.sigue,undefined,"una sola burbuja"); assert.deepEqual(euros(va.tarjeta.pie.texto),[470000]); assert.equal(va.tarjeta.pie.ojo,false); limpia(va.frase);
  assert.match(frase(va.frase),/^Sí, /); assert.equal(va.gesto,"contenta");
  for(const snap of [{mainProjected:-200,mainBank:"Sabadell"},{mainProjected:null,mainSinLeer:true,mainBank:"Sabadell"}]){
    const no=con(snap); assert.equal(no.sigue,undefined); assert.ok(no.tarjeta.pie.texto.includes("Sabadell")); assert.equal(no.tarjeta.pie.ojo,true); assert.match(frase(no.frase),/^Por tu límite sí, /); assert.deepEqual(euros(no.frase),[7100]);
    assert.equal(no.gesto,""); assert.equal(no.estado,""); assert.equal(no.tarjeta.barras.al(0).bien,false);
  }
  // En rojo se dice arriba, haya límite o no y también pasado; el importe, en el pie.
  const rojo={mainProjected:-200,mainBank:"Sabadell"}, sinL=base({budget:0,expenses:[]});
  for(const x of [s,sinL,base({expenses:[g("a",11,5,930.27,"super")]})]){
    const no=con(rojo,x); assert.match(frase(no.frase),/ Ojo: Sabadell acabaría en números rojos\.$/); assert.match(no.tarjeta.pie.texto.replace(/\u00a0/g," "),/-200 €/); assert.equal(no.tarjeta.pie.ojo,true);
  }
  limpia(con({mainProjected:null,mainSinLeer:true,mainBank:"Sabadell"}).frase);
  assert.equal(con({mainProjected:null}).tarjeta.pie,undefined,"sin previsión no se añade nada");
  const sl=con({mainProjected:4700,mainBank:"Sabadell"},sinL); assert.deepEqual(euros(sl.tarjeta.pie.texto),[470000],"sin límite puesto también"); assert.equal(sl.tarjeta.nota,undefined);
  c.FIN=Object.assign({apartado:96.85},c.helpAnswerFromSnap("end_of_month",{mainProjected:4700,mainBank:"Sabadell"}));
  assert.deepEqual(euros(di("llego",s).tarjeta.nota),[90000,9685],"los recibos cubiertos, solo si llegan como cubiertos"); di("llego",{}); c.FIN=null;
  assert.deepEqual(euros(di("llego",s).tarjeta.nota),[90000]);
});

caso("La cola: nada en el mes más barato, del todo en el más caro, y los meses vacíos no cuentan",()=>{
  const v=[null,29.96,31.1,null,44.95], cola=(x,i)=>c.chatCifras.cola(x,i);
  assert.deepEqual([cola(v,1),cola(v,4),cola(v,0)],[0,1,0]); assert.ok(Math.abs(cola(v,2)-1.14/14.99)<1e-9);
  assert.deepEqual([cola([12,12,null],0),cola([12,12,null],2),cola([null],0),cola([0,0],1),cola([0,40,80],1)],[0,0,0,0,.5]);
  // A primeros de mes: el mes en curso, casi a cero, no hace caro al más barato.
  const m=[30,60,2], en=i=>c.chatCifras.cola(m,i,2); assert.deepEqual([en(0),en(1),en(2),c.chatCifras.cola([5],0,0)],[0,1,0,0]);
});

/* ¿QUÉ ME COBRAN?: lo pendiente de Recibos */
caso("«Esta semana» son los recibos pendientes de hoy a dentro de seis días, al céntimo",()=>{
  const s=base({fixed:[recibo("r1",19.99,21),recibo("r2",12.34,27),recibo("r3",50,28),recibo("r4",7,3),recibo("r5",9,null)]});
  const q=c.chatCifras.semana(s), pend=c.planChargesMonth(s,11,2026,21).pendingBills;
  assert.deepEqual(copia(q.lista.map(x=>[x.id,x.dia,ct(x.importe)])),[["fixed_r1",21,1999],["fixed_r2",27,1234]],"el 28 ya no");
  assert.equal(ct(q.total),pend.filter(x=>x.day>=21&&x.day<=27).reduce((a,x)=>a+ct(x.amount),0));
  assert.deepEqual([q.desde,q.hasta,q.tarde,q.sinDia],[21,27,1,1],"lo atrasado y lo que no tiene día, aparte");
  const r=di("semana",s); assert.deepEqual(copia(r.tarjeta.lista.map(x=>[x.dia,x.mes,x.sub])),[[21,"sáb","hoy"],[27,"vie","el viernes"]]); assert.equal(r.estado,"Dos cargos hasta el viernes"); assert.deepEqual(euros(r.frase),[3233]); assert.equal(ct(r.tarjeta.cifra),3233);
  assert.match(r.tarjeta.nota,/debería haberse cobrado/);
});
caso("Un cargo ya pagado no sale, la cuota de una deuda sí, y sin recibos no se inventa un cero",()=>{
  const deuda={id:"d1",name:"Préstamo sintético",value:12000,monthly:260.4,months:40,day:23,asOf:NOV-6,account:"sabadell"};
  const q=c.chatCifras.semana(base({debts:[deuda],fixed:[recibo("r1",20,22,{paidYm:2026*12+11,paidDay:20,paidBank:"sabadell",paidAmount:20}),recibo("r2",30,24)]}));
  assert.ok(q.lista.some(x=>x.id==="debt_d1"&&ct(x.importe)===26040),"la cuota");
  assert.ok(!q.lista.some(x=>x.id==="fixed_r1"),"el pagado"); assert.equal(ct(q.total),29040);
  // De un recibo compartido, tu parte: la cifra de su fila en Plan, no el cargo entero del banco.
  const comp=base({fixed:[recibo("r1",31.25,23,{bankAmount:52.5,reparto:[{id:"p1",n:"Ana",amt:21.25}]})]});
  assert.equal(ct(c.chatCifras.semana(comp).total),3125); assert.equal(ct(c.planChargesMonth(comp,11,2026,21).pendingBillsTotal),3125);
  assert.equal(c.chatCifras.semana(base()).total,null); assert.equal(di("semana",base()).tarjeta.cifra,null);
  assert.equal(ct(di("semana",base({fixed:[recibo("r1",20,3)]})).tarjeta.cifra),0,"con recibos y ninguno esta semana, cero de verdad");
});
caso("A final de mes la semana cruza al siguiente, también en diciembre",()=>{
  const DIC=motor(Date.parse("2026-12-29T11:00:00Z")), f=[recibo("r1",10.5,30),recibo("r2",20.25,2),recibo("r3",40,5),recibo("r4",8,3,{pausedFrom:2027*12+1,pausedUntil:2027*12+2})];
  const q=DIC.chatCifras.semana(base({expenses:[],fixed:f}));
  assert.deepEqual(copia(q.lista.map(x=>[x.id,x.dia,x.mes,x.en])),[["fixed_r1",30,12,1],["fixed_r2",2,1,4]]); assert.equal(ct(q.total),3075); assert.equal(q.hasta,4);
  assert.equal(ct(DIC.planChargesMonth(base({expenses:[],fixed:f}),1,2027,0).pendingBills.find(x=>x.id==="fixed_r2").amount),2025);
});

caso("Los días de «esta semana» son los de Madrid, que es el día de cada cargo, aunque el aparato vaya por la víspera",()=>{
  const antes=process.env.TZ; process.env.TZ="America/New_York";
  try{ // Sábado 21 a las 20:00 allí; en Madrid, domingo 22.
    const NY=motor(Date.parse("2026-11-22T01:00:00Z")), r=di("semana",base({fixed:[recibo("r1",10,21),recibo("r2",20,23)]}),NY);
    assert.deepEqual(copia(r.tarjeta.lista.map(x=>[x.dia,x.mes,x.sub])),[[23,"lun","mañana"]]); assert.equal(r.estado,"Un cargo hasta el sábado"); assert.equal(r.datos.tarde,1,"el del 21 ya debería estar");
  }finally{ if(antes==null) delete process.env.TZ; else process.env.TZ=antes; }
});

/* ¿EN QUÉ SE ME VA?: Categorías de Gastos */
const anyo=[g("a1",9,2,100,"super"),g("a2",9,9,29.96,"suscripciones"),g("b1",10,4,110,"super"),g("b2",10,9,44.95,"suscripciones"),g("c1",11,4,500,"super")];
const enGastos=(s,ym,id,m)=>ct(((m||c).categorySpentByMonth(s,null,null,(m||c).gastosMesVentana(ym)).find(r=>(m||c).catOf(r.id).id===id)||{spent:0}).spent);
caso("«¿En qué se me va?» compara los meses cerrados con las cifras de Categorías",()=>{
  const s=base({expenses:anyo}), q=c.chatCifras.gasto(s);
  assert.equal(q.id,"super"); assert.equal(q.subeId,"suscripciones"); assert.equal(ct(q.sube),1499);
  assert.deepEqual([q.yms[q.de],q.yms[q.en]],["2026-09","2026-10"],"noviembre va por la mitad: no se compara aunque sea lo que más sube");
  q.yms.forEach((ym,i)=>{ if(q.vals[i]!=null) assert.equal(ct(q.vals[i]),enGastos(s,ym,q.id),ym); });
  assert.deepEqual(euros(di("dinero",s).frase),[11000,50000,1499]);
  const br=di("dinero",s).tarjeta.barras; assert.equal(q.yms[br.curso],"2026-11","la cola no cuenta el mes en curso"); assert.equal(frase(di("dinero",s).frase),"En octubre, donde más se te va: Supermercado, 110,00 €. En noviembre ya llevas 500,00 €. Lo que más sube: Suscripciones (+14,99 € desde septiembre).");
  const al=x=>{ const r=di("dinero",x); return r.tarjeta.barras.al(r.datos.de).sub; };
  assert.equal(al(s),"Desde aquí comparo");
  assert.equal(al(base({expenses:[g("e0",1,2,20,"super"),g("e1",10,5,30,"super")]})),"Así empezó el año");
});
caso("Si el primer mes empieza a medias, no sirve para decir que algo ha subido",()=>{
  const s=base({expenses:[g("a1",9,20,5,"super"),g("b1",10,4,110,"super"),g("c1",11,4,20,"super")]}), q=c.chatCifras.gasto(s);
  assert.equal(q.comparados,false); assert.equal(q.sube,null); assert.deepEqual(euros(di("dinero",s).frase),[11000]);
});
caso("Un solo mes, nada subido y cartera vacía: se dice tal cual",()=>{
  const uno=di("dinero",base({expenses:[g("a",11,4,45.67,"super")]}));
  assert.equal(uno.datos.comparados,false); assert.deepEqual(euros(uno.frase),[4567]); assert.ok(!uno.tarjeta.barras);
  const nada=di("dinero",base({expenses:[g("a",9,2,50,"super"),g("b",10,2,50,"super"),g("c",11,2,90,"super")]}));
  assert.equal(nada.datos.sube,null); assert.equal(nada.datos.comparados,true); assert.match(frase(nada.frase),/Nada ha subido desde septiembre/); assert.deepEqual(euros(nada.frase),[5000,9000]);
  const cero=di("dinero",base({expenses:[]})); assert.equal(cero.tarjeta.cifra,null); assert.deepEqual(euros(cero.frase),[]);
});
caso("«Mes a medias» es solo el primero del historial si empezó después del día 3; un mes entero nunca",()=>{
  const sub=(s,ym,m)=>{ const r=di("dinero",s,m), b=r.tarjeta.barras; return b.al(r.datos.yms.indexOf(ym)).sub; };
  const oct=base({expenses:[g("a",10,2,30,"super"),g("b",11,4,20,"super")]}); assert.equal(sub(oct,"2026-10"),"Desde aquí comparo");
  const sep=base({expenses:[g("a",9,15,30,"super"),g("b",10,9,30,"super"),g("c",11,4,20,"super")]});
  assert.equal(sub(sep,"2026-10"),"Desde aquí comparo"); assert.equal(sub(sep,"2026-09"),"Mes a medias, no lo comparo");
});
caso("Con el mes en curso vacío se mira el último mes con gastos, y se dice cuál es",()=>{
  const D1=motor(Date.parse("2026-12-01T11:00:00Z")), s=base({expenses:[g("a",11,10,30.25,"super"),g("b",11,20,12.5,"ocio")]}), r=di("dinero",s,D1), b=r.tarjeta.barras;
  assert.deepEqual(euros(r.frase),[3025]); assert.match(frase(r.frase),/noviembre/); assert.equal(ct(r.datos.vals[r.datos.en]),enGastos(s,"2026-11","super",D1));
  assert.deepEqual(copia([b.al(b.sel).lado,ct(b.al(b.sel).cifra),b.al(b.sel).sub]),["noviembre",3025,"Tu último mes con gastos"]); assert.equal(b.al(b.vals.length-1).sub,"Este mes, hasta el día 1");
  // Fuera de los meses que se pintan: uno solo, con su año y sin llamarlo «este mes».
  const v=base({expenses:[g("v",3,8,77.7,"super",{date:dia(8,3,2025)}),g("f",12,24,5,"ocio")]}), w=di("dinero",v);
  assert.deepEqual(euros(w.frase),[7770]); assert.match(frase(w.frase),/marzo 2025/); assert.equal(w.tarjeta.barras,undefined);
  assert.deepEqual([w.tarjeta.lado,ct(w.tarjeta.cifra),w.tarjeta.sub],["marzo 2025",7770,"Tu último mes con gastos"]); assert.equal(ct(w.tarjeta.cifra),enGastos(v,"2025-03","super"));
  // Con meses cerrados y el último en blanco, el mismo camino: hay gastos y no se niegan.
  const h=di("dinero",base({expenses:[g("a",8,2,40,"super"),g("b",9,2,15,"super")]})); assert.deepEqual(euros(h.frase),[1500]); assert.match(frase(h.frase),/septiembre/);
  assert.equal(di("dinero",base({expenses:[g("x",11,4,-20,"ingreso")]})).tarjeta.cifra,null,"solo ingresos: no hay gastos");
});
caso("En enero se miran los seis últimos meses, no solo los del año",()=>{
  const s=base({expenses:anyo.concat([g("d1",12,4,120,"super"),mov("e1",5,30,{date:dia(5,1,2027),category:"super"})])}), q=ENE.chatCifras.gasto(s);
  assert.equal(q.yms[0],"2026-08"); assert.equal(q.yms[q.en],"2026-12"); assert.equal(ct(q.vals[q.en]),enGastos(s,"2026-12",q.id,ENE)); assert.equal(q.id,"super"); assert.equal(ct(q.sube),2000);
});
/* El cobro del día 1 a las 00:15 de España baja de la nube (`expenseFromRow`) con la fecha UTC del día anterior (4.26.349): el chat no
   puede pedirlo otra vez ni ponerlo en el mes que no es. Con el móvil en Canarias, la última hora del mes aún es la víspera, pero el
   día de un cargo es el de Madrid: el chat contesta lo mismo que allí. */
for(const tz of ["Europe/Madrid","Atlantic/Canary"]) for(const [cuando,ahora,noche,previos,y,m] of [
  ["1 de octubre","2026-10-01T09:00:00Z","2026-09-30T22:15:00Z",[7,8,9],2026,10],
  ["1 de enero","2027-01-01T09:00:00Z","2026-12-31T23:15:00Z",[10,11,12],2027,1],
  ["Nochevieja, a las 00:30 de Madrid","2026-12-31T23:30:00Z","2026-12-31T23:15:00Z",[10,11,12],2027,1],
]) caso("El cobro de las 00:15 del día 1, en su mes y sin pedirlo otra vez: "+cuando+", "+tz,()=>{
  const antes=process.env.TZ; process.env.TZ=tz;
  try{
    const M=motor(Date.parse(ahora)), cobro=(id,fecha)=>M.expenseFromRow({id,fecha,comercio:"Música Ejemplo",importe:10,cat:"suscripciones",source:"ob:sabadell"});
    const expenses=previos.map(x=>cobro("p"+x,dia(1,x))).concat([cobro("noche",noche)]);
    const s=base({expenses,fixed:[recibo("mus",10,1,{name:"Música Ejemplo",category:"suscripciones"}),recibo("luz",20.5,3,{name:"Luz Ejemplo"})]});
    const q=M.chatCifras.semana(s), pend=M.planChargesMonth(s,m,y,1).pendingBills;
    assert.deepEqual(copia(q.lista.map(x=>[x.id,x.dia,ct(x.importe)])),copia(pend.map(x=>[x.id,x.day,ct(x.amount)])),"lo mismo que Recibos");
    assert.deepEqual(copia(q.lista.map(x=>x.id)),["fixed_luz"],"lo cobrado no se vuelve a pedir"); assert.equal(ct(q.total),2050);
    // Con recibo, el cargo no cuenta en Gastos: los meses se miran sin él.
    const ym=y+"-"+String(m).padStart(2,"0"), ant=M.gastosYmPrev(ym), sin=base({expenses}), d=M.chatCifras.gasto(sin);
    assert.equal(d.hoy.ym,ym);
    for(const x of [ant,ym]){ assert.equal(enGastos(sin,x,"suscripciones",M),1000,x+" en Gastos"); assert.equal(ct(d.vals[d.yms.indexOf(x)]),1000,x+" en el chat"); }
  }finally{ if(antes==null) delete process.env.TZ; else process.env.TZ=antes; }
});
// Enlazado a mano antes de la 4.26.349: el comercio no casa con el recibo y la prueba guarda el día UTC, en el mes anterior.
for(const [ahora,noche,y,m] of [["2026-10-01T09:00:00Z","2026-09-30T22:15:00Z",2026,10],["2027-01-01T09:00:00Z","2026-12-31T23:15:00Z",2027,1]])
caso("El cobro de madrugada que él enlazó a mano no se vuelve a pedir: "+m+"/"+y,()=>{
  const M=motor(Date.parse(ahora)), x=M.expenseFromRow({id:"n1",fecha:noche,comercio:"J GARCIA LOPEZ",importe:700,cat:"vivienda",source:"ob:sabadell"}), ym=y*12+m-1, me=m===1?12:m-1;
  const f=recibo("alq",700,1,{name:"Alquiler"}), otro=recibo("luz",20.5,3,{name:"Luz Ejemplo"}), b=M.expenseBankOf(x);
  const p=M.fixedPaymentBind({kind:"expense",key:M.fixedExpenseKey(x),identity:M.fixedPaymentIdentity(b,x),expenseId:x.id,expenseKey:M.keyOfExpense(x),date:noche.slice(0,10),bank:b,amount:700,model:M.fixedPaymentModel(f,me)},f,me);
  const lista=e=>{ const s=base({expenses:[x],fixed:[e,otro]}), q=M.chatCifras.semana(s); assert.deepEqual(copia(q.lista.map(r=>r.id)),copia(M.planChargesMonth(s,m,y,1).pendingBills.map(r=>r.id)),"lo mismo que Recibos"); return copia(q.lista.map(r=>r.id)); };
  assert.deepEqual(lista(f),["fixed_alq","fixed_luz"],"sin enlazar, se pide");
  assert.deepEqual(lista({...f,paymentProofs:{[ym]:p}}),["fixed_luz"]);
});
caso("Preguntar no toca los datos",()=>{
  const s=base({expenses:anyo,fixed:[recibo("r1",19.99,23)]}), antes=JSON.stringify(s);
  ["dinero","llego","semana"].forEach(id=>di(id,s)); assert.equal(JSON.stringify(s),antes);
});
assert.equal(AHORA,c.Date.now());
if(fallos){ console.log(fallos+" casos en rojo"); process.exit(1); }
console.log("OK chat-ardilla");
