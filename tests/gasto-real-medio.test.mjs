// GASTO REAL MEDIO (diseño de Metas, trozo 4): lo que cuesta de verdad un mes, para el colchón y la
// meta de Libertad. Oráculo a mano en céntimos; el reloj es el sábado 21/11/2026 (Madrid).
// Cifras inventadas (el repo es público).
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import {cargarMotor,base,mov,dia,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
const plano=v=>JSON.parse(JSON.stringify(v));
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("gasto-real-medio");

const en=(id,d,m,amount,extra)=>Object.assign(mov(id,d,amount,extra),{date:dia(d,m)});
// Un mes «normal» de 300 € en el día a día, más todo lo que NO es gasto y no debe sumar.
function mesNormal(m,extra){
  const p="m"+m+"_";
  return [
    en(p+"s",8,m,300,{category:"super"}),
    en(p+"inv",9,m,500,{category:"inversion"}),
    en(p+"tr",10,m,400,{category:"traspaso"}),
    en(p+"dup",11,m,200,{category:"super",possibleDup:true}),
    en(p+"lap",12,m,150,{category:"ocio"}),
    en(p+"meta",13,m,120,{category:"otros",goalId:"g1"}),
    en(p+"rec",14,m,50,{category:"hogar",reciboId:"r1",merchant:"Luz"}),
    en(p+"nom",3,m,-3000,{category:"ingreso",merchant:"Nómina Empresa SL"}),
  ].concat(extra||[]);
}
const recibo={id:"r1",name:"Luz",amount:50,day:14,freq:"mes",account:"sabadell"};
const deudaPlazo={id:"d1",name:"Coche",value:9000,monthly:100,months:48,day:5,asOf:2026*12+0,account:"sabadell"};
function estado(exps,over){
  const lapidas=exps.filter(e=>/_lap$/.test(e.id)).map(e=>c.keyOfExpense(e));
  return base(Object.assign({expenses:exps,fixed:[recibo],debts:[deudaPlazo],goals:[{id:"g1",name:"Viaje",target:1000,saved:0}],deleted:lapidas},over||{}));
}
const seis=[]; for(let m=4;m<=10;m++) seis.push(...mesNormal(m));   // abril..octubre
seis.push(...mesNormal(11,[en("nov_big",15,11,5000,{category:"super"})]));  // noviembre: mes en curso

t("6 meses cerrados: día a día + recibos + cuotas; fuera inversión, traspaso, repetido, lápida, meta y cargo de recibo", ()=>{
  const r=c.gastoRealMedio(estado(seis),AHORA);
  assert.equal(r.n,6);
  assert.equal(r.provisional,false);
  assert.deepEqual(plano(r.meses.map(x=>x.m)),[10,9,8,7,6,5],"de octubre a mayo: noviembre (en curso) y abril (7.º) fuera");
  r.meses.forEach(x=>{ assert.equal(x.diario,30000); assert.equal(x.recibos,5000); assert.equal(x.cuotas,10000); });
  assert.equal(r.mes,450);
  assert.equal(r.finMes,100,"la cuota con plazo, aparte para Libertad");
});

t("el mes en curso nunca entra, aunque sea enorme", ()=>{
  const sin=c.gastoRealMedio(estado(seis.filter(e=>e.id!=="nov_big")),AHORA);
  assert.equal(c.gastoRealMedio(estado(seis),AHORA).mes,sin.mes);
});

t("primer mes con menos de 20 días de datos: fuera; con 21, dentro", ()=>{
  const desde=(d,m)=>seis.filter(e=>{ const mm=+e.date.slice(5,7); return mm>m; }).concat([en("ini",d,m,300,{category:"super"})]);
  let r=c.gastoRealMedio(estado(desde(15,5)),AHORA);   // 15/5: 17 días de mayo
  assert.deepEqual(plano(r.meses.map(x=>x.m)),[10,9,8,7,6]);
  r=c.gastoRealMedio(estado(desde(10,6)),AHORA); // 10/6: 21 días de junio
  assert.equal(r.meses[r.meses.length-1].m,6);
  assert.equal(r.meses[r.meses.length-1].diario,30000);
});

t("con 1-2 meses sale provisional; con 0, sin cifra", ()=>{
  const dos=mesNormal(9).concat(mesNormal(10));
  const r=c.gastoRealMedio(estado(dos),AHORA);
  assert.equal(r.n,2); assert.equal(r.provisional,true); assert.equal(r.mes,450);
  const solo=c.gastoRealMedio(estado(mesNormal(11)),AHORA);
  assert.equal(solo.n,0); assert.equal(solo.mes,null); assert.equal(solo.provisional,false);
  assert.equal(c.gastoRealMedio(base(),AHORA).mes,null,"estado sin movimientos de meses cerrados");
});

t("un mes atípico (más de 2× la mediana de los otros) entra como la mediana", ()=>{
  const exps=[]; for(let m=5;m<=10;m++) exps.push(en("a"+m,8,m,m===8?2000:300,{category:"super"}));
  const r=c.gastoRealMedio(base({expenses:exps}),AHORA);
  assert.equal(r.n,6);
  assert.equal(r.meses.find(x=>x.m===8).atipico,true);
  assert.equal(r.mes,300);
  // Justo 2× no es atípico: (600+5×300)/6 = 350.
  const r2=c.gastoRealMedio(base({expenses:exps.map(e=>e.id==="a8"?Object.assign({},e,{amount:600}):e)}),AHORA);
  assert.equal(r2.mes,350);
});

t("cuotas: sin plazo cuenta mientras viva; con plazo, solo dentro de él; nada de céntimos perdidos", ()=>{
  const sinPlazo={id:"d2",name:"Familiar",value:3000,monthly:33.33,day:1,asOf:2026*12+0};
  const acabada={id:"d3",name:"Móvil",value:240,monthly:20,months:12,day:1,asOf:2025*12+6}; // jul-2025..jun-2026
  const r=c.gastoRealMedio(estado(seis,{fixed:[],debts:[sinPlazo,acabada]}),AHORA);
  const cuota=m=>r.meses.find(x=>x.m===m).cuotas;
  assert.equal(cuota(6),3333+2000,"junio: última del móvil");
  assert.equal(cuota(7),3333,"julio: el móvil ya acabó");
  assert.equal(r.finMes,Math.round(2*2000/6)/100);
  // Sin el recibo en la lista, su cargo vuelve a ser un gasto normal (50 €): no hay recibo que lo cubra.
  assert.equal(r.mes,Math.round((6*35000+6*3333+2*2000)/6)/100);
});
// 13/12/2026: Metas recorría el histórico unas quince veces y, con más de 5.000 fechas distintas, cada pasada volvía
// a leerlas todas (1 s de hilo parado a CPU x6 al acabar la entrada de Inicio). Ahora se leen una vez por array.
t("las fechas se leen una vez por histórico; otro array o una fecha ilegible se vuelven a leer", ()=>{
  const uno=seis.slice(), m=c.gastosMs(uno);
  assert.deepEqual(Array.from(m),uno.map(e=>Date.parse(e.date)));
  assert.equal(c.gastosMs(uno),m,"mismo array, mismas marcas");
  const dos=uno.concat([en("x",9,10,5)]);
  assert.equal(c.gastosMs(dos).length,uno.length+1,"un gasto más es otro array");
  const rota=uno.concat([{id:"rota",date:"sin fecha",amount:1}]);
  assert.equal(c.gastosMs(rota)[uno.length],AHORA,"ilegible = ahora, como dateMs");
  assert.notEqual(c.gastosMs(rota),c.gastosMs(rota),"y no se guarda");
  assert.equal(c.gastoRealMedio(estado(rota),AHORA).mes,c.gastoRealMedio(estado(uno),AHORA).mes);
});
// Integración de la 4.26.297: `gastosMs` da «ahora» a lo ilegible, como `dateMs`; aquí esas filas nunca contaron como
// primer movimiento (ni las de fecha numérica: se leía su texto). Vacía, nula, numérica o ilegible, lo mismo que antes.
t("el primer movimiento ignora la fecha vacía, nula, numérica o ilegible, como antes de `gastosMs`", ()=>{
  const raras=["",null,undefined,"sin fecha",1700000000000,0].map((date,i)=>({id:"r"+i,merchant:"X",amount:5,category:"super",date}));
  raras.forEach(e=>assert.equal(c.grmPrimerMovimiento({expenses:[e]}),null,String(e.date)));
  const buena=en("b",5,9,10);
  assert.equal(c.grmPrimerMovimiento({expenses:raras.concat([buena])}),Date.parse(buena.date));
  // Y el saldo del mes sigue leyendo cada fecha como `parseDate`.
  const viejo=e=>+c.parseDate(e.date);
  assert.deepEqual(Array.from(c.gastosMs(raras)),raras.map(viejo));
});

t("guardar o sincronizar no rehace los seis meses; lo demás sí, y siempre da lo que daría la cuenta entera", ()=>{
  const veces=(fn)=>{ const real=c.monthBudgetStats; let n=0; c.monthBudgetStats=function(){ n++; return real.apply(this,arguments); }; try{ fn(); }finally{ c.monthBudgetStats=real; } return n; };
  // Copia profunda: ningún memo la conoce, así que es la cuenta de siempre hecha entera.
  const entera=s=>plano(c.gastoRealMedio(JSON.parse(JSON.stringify(s)),AHORA));
  const budgetByMonth={"2026-05":700,"2026-06":0,"2026-08":950,"2026-10":1100};
  let s=estado(seis,{budgetByMonth,_savedAt:1,_stateSync:{a:1},_goalSync:{g:1},_planSync:{p:1},lastSync:1});
  const val=c.gastoRealMedio(s,AHORA); assert.equal(val.n,6);
  ["_savedAt","_stateSync","_goalSync","_planSync","lastSync"].forEach(k=>{
    s=Object.assign({},s,{[k]:{otro:k}});
    let r; assert.equal(veces(()=>{ r=c.gastoRealMedio(s,AHORA); }),0,k+" rehace la cuenta"); assert.equal(r,val);
  });
  // Nadie de la cuenta lee los sellos: si algún día los lee, aquí revienta.
  const trampa=JSON.parse(JSON.stringify(s));
  ["_savedAt","_stateSync","_goalSync","_planSync","lastSync"].forEach(k=>Object.defineProperty(trampa,k,{enumerable:false,get(){ throw new Error("lee "+k); }}));
  assert.deepEqual(plano(c.gastoRealMedio(trampa,AHORA)),plano(val));
  const nuevo=en("otro",20,10,77.77,{category:"super"});
  const cambios=[{expenses:seis.concat([nuevo])},{fixed:[Object.assign({},recibo,{amount:61})]},{debts:[Object.assign({},deudaPlazo,{monthly:130})]},{deleted:[]},{budgetByMonth:{"2026-07":10}},
    {budget:1},{settings:{expenseBanks:["caixa"]}},{settings:{expenseBanks:["sabadell"]}},{reciboNo:{x:1}},{campoNuevoDeMañana:1},{debts:[]},{expenses:seis}];
  cambios.forEach(x=>{ s=Object.assign({},s,x); let r;
    assert.ok(veces(()=>{ r=c.gastoRealMedio(s,AHORA); })>0,"con "+Object.keys(x)[0]+" se queda la cuenta de antes"); assert.deepEqual(plano(r),entera(s),Object.keys(x)[0]); });
  const sin=Object.assign({},s); delete sin.campoNuevoDeMañana;
  assert.ok(veces(()=>c.gastoRealMedio(sin,AHORA))>0,"un campo que desaparece también la rehace");
});

// «Mi ciclo» y el reloj (23/12/2026): dos memos parecidos se quedaron con el periodo de antes al cambiar de día.
t("al cambiar el día se rehace, el del móvil o solo el de Madrid, y Mi ciclo no deja un periodo viejo", ()=>{
  const m=cargarMotor(), Antes=m.Date, tz=process.env.TZ;
  const reloj=iso=>{ const T=Date.parse(iso); m.Date=class extends Date{constructor(...a){super(...(a.length?a:[T]));}static now(){return T;}}; return T; };
  const veces=fn=>{ const real=m.monthBudgetStats; let n=0; m.monthBudgetStats=function(){ n++; return real.apply(this,arguments); }; try{ fn(); }finally{ m.monthBudgetStats=real; } return n; };
  let i=0;
  const mira=(s,iso,rehace,que)=>{ const T=reloj(iso), otro=Object.assign({},s,{_savedAt:++i}); let r;
    const n=veces(()=>{ r=m.gastoRealMedio(otro,T); });
    assert.equal(n>0,rehace,que); assert.deepEqual(plano(r),plano(m.gastoRealMedio(JSON.parse(JSON.stringify(otro)),T)),que);
    m.gastoRealMedio(otro,T); // La copia de comparar ha sido la última: se deja otra vez el estado bueno.
    m.gastoRealMedio(Object.assign({},s,{_savedAt:++i}),T); return r; };
  try{
    process.env.TZ="Atlantic/Canary";
    const s=estado(seis,{settings:{expenseBanks:["sabadell"],budgetCycle:true}});
    const nat=mira(s,"2026-11-21T22:50:00Z",true,"la primera");
    mira(s,"2026-11-21T22:58:00Z",false,"el mismo día no se rehace");
    mira(s,"2026-11-21T23:30:00Z",true,"en Canarias sigue siendo el 21, en Madrid ya es el 22");
    mira(s,"2026-11-22T00:30:00Z",true,"cambia el día del móvil");
    mira(s,"2026-12-01T09:00:00Z",true,"cambia el mes");
    // La app abierta de un día para otro, o una regla recién enseñada, con el MISMO estado delante: también se rehace.
    const quieta=Object.assign({},s), cuenta=(iso)=>{ const T=reloj(iso); return veces(()=>m.gastoRealMedio(quieta,T)); };
    assert.ok(cuenta("2026-11-20T10:00:00Z")>0); assert.equal(cuenta("2026-11-20T18:00:00Z"),0,"el mismo día no");
    assert.ok(cuenta("2026-11-21T10:00:00Z")>0,"otro día con el mismo estado");
    m.__otras={"tienda rara|sabadell|1":{cat:"ocio",at:1}}; vm.runInContext("USER_CAT_RULES=__otras",m);
    assert.ok(cuenta("2026-11-21T10:00:00Z")>0,"otras reglas con el mismo estado");
    // Los meses son naturales y cerrados: con Mi ciclo o sin él, la misma cifra.
    const T=reloj("2026-11-21T22:50:00Z");
    assert.deepEqual(plano(nat),plano(m.gastoRealMedio(estado(seis),T)));
  }finally{ m.Date=Antes; if(tz===undefined) delete process.env.TZ; else process.env.TZ=tz; }
});

// Abrir la app (24/12/2026): los seis meses de golpe eran un trozo de ~70 ms dentro de la vista de Metas. `GrmMes` hace uno
// por componente, que es donde React puede soltar el hilo, y la vista ya no calcula ninguno. La cifra, la misma.
t("mes a mes: cada GrmMes hace uno, la vista ninguno y la cifra no cambia", ()=>{
  const m=cargarMotor(), T=m.Date.now(); let n=0;
  m.__cuenta=()=>{ n++; }; vm.runInContext("const __cm=closedMonthBudgetStats; closedMonthBudgetStats=function(){ __cuenta(); return __cm.apply(null,arguments); }",m);
  const veces=f=>{ n=0; f(); return n; };
  // Movimientos en los seis meses cerrados antes de HOY, con un banco que no es de gasto diario.
  const exps=[], hoy=new Date(T);
  for(let k=0;k<=7;k++) for(const [d,a,x] of [[4,300,{category:"super"}],[9,70+k,{category:"ocio"}],[12,40,{category:"super",account:"bbva"}]]){
    const f=new Date(hoy.getFullYear(),hoy.getMonth()-k,d,12);
    exps.push(Object.assign(mov("k"+k+"_"+d,d,a,x),{date:f.getFullYear()+"-"+String(f.getMonth()+1).padStart(2,"0")+"-"+String(d).padStart(2,"0")}));
  }
  const s=estado(exps,{settings:{expenseBanks:["sabadell"]}}), igual=JSON.parse(JSON.stringify(s));
  for(let i=0;i<6;i++) assert.equal(veces(()=>assert.equal(m.GrmMes({state:s,i}),null)),1,"el mes "+i);
  let r; assert.equal(veces(()=>{ r=m.gastoRealMedio(s); }),0,"la vista se lo encuentra hecho");
  assert.equal(r.n,6); assert.equal(veces(()=>m.GrmMes({state:s,i:0})),0,"y no se repite");
  let entero; assert.equal(veces(()=>{ entero=m.gastoRealMedio(igual); }),6,"premisa: de una vez son seis");
  assert.deepEqual(plano(r),plano(entero));
  assert.equal(m.GrmMes({state:base(),i:5}),null,"sin meses, nada");
});
t("los segmentos de Plan se montan a trozos, y los meses van delante de la vista que los suma", ()=>{
  const lee=f=>fs.readFileSync(new URL("../src/modules/"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
  const plan=lee("14-v4-screens.js"), a=plan.indexOf("const [segMounted,setSegMounted]"), z=plan.indexOf("},[simple]);",a);
  const hueco=plan.slice(plan.indexOf("if(simple) return;",a),z);
  assert.equal((hueco.match(/setSegMounted\(/g)||[]).length,1); assert.match(hueco,/startTransition\(function\(\)\{ setSegMounted\(/);
  const g=lee("09-tab-debts-goals.js"), i=g.indexOf("createElement(GrmMes,"), v=g.indexOf("createElement(RptMetasVista,");
  assert.ok(i>0&&v>i,"los meses, antes que la vista");
});
