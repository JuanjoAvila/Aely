// EL LÍMITE DE GASTO QUE PROPONE LA HOJA DEL PRESUPUESTO: sueldos − recibos − deudas (`limiteSugerido`, 23/12/2026).
// Motor real con el reloj clavado (por defecto, el 21/11/2026) y cifras inventadas: el repo es público. Mejor no proponer nada
// que proponer una cifra falsa, así que cada caso dudoso exige null. Después, familias AL AZAR: cuando propone, ni un céntimo de
// más ni de menos en el sueldo. Al final, MUTANTES: cada uno rompe una regla y la suite tiene que caer.
import assert from "node:assert/strict";
import fs from "node:fs";
import {cargarMotor,base,NOV,mov,dia} from "./helpers/plan-reparto-fixture.mjs";

const D=864e5, DIC=Date.parse("2026-12-22T11:00:00Z");
const nomina=(id,d,m,eur=2100,extra)=>mov(id,1,-eur,Object.assign({date:dia(d,m),category:"ingreso",merchant:"Nómina Empresa SL",source:"ob:sabadell"},extra||{}));
const recibo=(amount,extra)=>Object.assign({id:"r1",name:"Alquiler sintético",amount,day:10,freq:"mes",account:"sabadell"},extra||{});
const deuda=extra=>Object.assign({id:"d1",name:"Préstamo sintético",value:12000,monthly:300,months:40,day:25,asOf:NOV-6,account:"sabadell"},extra||{});
const vieja=(d=1,m=7)=>mov("vieja",1,20,{date:dia(d,m),category:"super",source:"ob:sabadell",merchant:"Compra de prueba"});
// Un sueldo de 2.100 € al mes, 640 € de recibos y una cuota de 300 €: 1.160 €.
const estado=(expenses,over)=>base(Object.assign({budget:0,expenses:[vieja()].concat(expenses),fixed:[recibo(640)],debts:[deuda()]},over||{}));
const tresMeses=[nomina("ago",28,8),nomina("sep",28,9),nomina("oct",28,10)];
const pide=(c,s,quiero,msg)=>{ const r=c.limiteSugerido(s); assert.deepEqual(r&&[r.c,r.sueldos,r.rec,r.deudas],quiero&&quiero.map(x=>Math.round(x*100)),msg); };
const BIEN=[1160,2100,640,300];
const taller=(id,d,m,eur=900,extra)=>nomina(id,d,m,eur,Object.assign({merchant:"Nómina Taller SL"},extra||{}));

/* `c` es el motor a 21/11 y `en(ms)` el mismo motor (con su mutante) a otra hora. */
const SUITE=[
  ["una nómina al mes: sueldos − recibos − deudas",c=>pide(c,estado(tresMeses),BIEN)],
  ["la nómina que salta de mes no cuenta dos veces, ni con dos meses de histórico ni con dos saltos",(c,en)=>{
    pide(c,estado([nomina("ago",28,8),nomina("sep",28,9),nomina("oct",30,10)]),BIEN);
    pide(c,estado([nomina("ago",28,8),nomina("sep",1,10),nomina("oct",30,10)]),BIEN);
    const d=en(DIC);
    const con=(d0,m0,n)=>{ const s=estado(n.map((x,i)=>nomina("n"+i,x[0],x[1],1800)),{debts:[]}); s.expenses[0]=vieja(d0,m0); return s; };
    pide(d,con(23,9,[[1,10],[30,10],[1,12]]),[1160,1800,640,0],"adelantada");
    pide(d,con(23,9,[[30,9],[2,11],[30,11]]),[1160,1800,640,0],"tardía");
    pide(d,con(1,7,[[30,7],[1,9],[30,9],[2,11],[30,11]]),[1160,1800,640,0],"dos saltos");
  }],
  ["la paga extra no sube el límite, con su nombre o sin él, la cobres en el mes que sea",c=>{
    for(const m of [8,9,10,11]) for(const eur of [2100,1400,2600]) for(const merchant of ["Nómina extra Empresa SL","Nómina paga extraordinaria","Nómina Empresa SL"])
      // Sin nombre, hace nada y por menos: puede ser una bajada, así que no se propone.
      pide(c,estado(tresMeses.concat([nomina("extra",m===11?18:15,m,eur,{merchant})])),m===11&&eur===1400&&!/extra/.test(merchant)?null:BIEN,merchant+" "+eur+" en "+m);
    // Metida en la nómina de este mes: vale la de las dos anteriores.
    pide(c,estado([nomina("ago",20,9),nomina("sep",20,10),nomina("oct",20,11,4200)]),BIEN);
    // Y en la de hace un mes o dos.
    pide(c,estado([nomina("ago",20,9),nomina("sep",20,10,4200),nomina("oct",20,11)]),BIEN);
    pide(c,estado([nomina("ago",20,9,4200),nomina("sep",20,10),nomina("oct",20,11)]),BIEN);
    // Al día siguiente de la nómina y por menos: la cadena que vale es la de los importes parecidos.
    pide(c,estado(tresMeses.concat([nomina("extra",29,10,1400)])),BIEN);
    // Una empresa que se llama «Extra» es una empresa.
    pide(c,estado(tresMeses.map(e=>Object.assign({},e,{merchant:"Nómina Extra Limpiezas SL"}))),BIEN);
  }],
  ["dos pagadores se suman; dos cobros al mes del mismo no se adivinan",c=>{
    pide(c,estado(tresMeses.concat([taller("a2",5,9),taller("s2",5,10),taller("o2",5,11)])),[2060,3000,640,300]);
    pide(c,estado([nomina("sep",28,9),nomina("oct",28,10),nomina("o2",5,11,900)]),null,"y con dos cobros más uno suelto, tampoco");
    // El mes, la referencia o la forma jurídica no hacen otro pagador.
    pide(c,estado([nomina("ago",28,8,2100,{merchant:"NOMINA AGOSTO EMPRESA, S.L."}),nomina("sep",28,9,2100,{merchant:"Nómina",concept:"Empresa SL septiembre 2026"}),nomina("oct",28,10,2100,{merchant:"Transferencia de Empresa SL",concept:"nómina 10/2026"})]),BIEN);
    pide(c,estado(tresMeses.concat([nomina("a2",5,9,900),nomina("s2",5,10,900),nomina("o2",5,11,900)])),null);
    // Cada quincena: la cadena de un mes sale limpia y diría la mitad del sueldo.
    pide(c,estado([[14,8],[28,8],[14,9],[28,9],[14,10],[28,10],[14,11]].map((x,i)=>nomina("q"+i,x[0],x[1],1050)),{fixed:[recibo(300)],debts:[]}),null,"quincenas");
  }],
  ["con un pagador a medias no se propone nada; el que acabó hace mucho no cuenta",c=>{
    pide(c,estado(tresMeses.concat([taller("o2",5,11)])),null,"un solo cobro: ¿sueldo o cosa de un día?");
    pide(c,estado(tresMeses.concat([taller("j2",20,8),taller("a2",20,9)])),null,"hace 62 días");
    pide(c,estado(tresMeses.concat([taller("j2",8,8),taller("a2",8,9)])),BIEN,"hace 74 días");
    pide(c,estado([nomina("jul",8,8),nomina("ago",8,9)]),null,"y si era el único, tampoco");
  }],
  ["la subida pequeña vale ya; la grande, cuando se repite; la bajada, también",c=>{
    pide(c,estado([nomina("a",28,8),nomina("b",28,9),nomina("c",28,10,2150)]),[1210,2150,640,300]);
    pide(c,estado([nomina("a",28,8),nomina("b",28,9),nomina("c",28,10,3000)]),BIEN);
    pide(c,estado([nomina("a",28,8),nomina("b",28,9,3000),nomina("c",28,10,3000)]),[2060,3000,640,300]);
    pide(c,estado([nomina("a",28,8),nomina("b",28,9),nomina("c",28,10,1500)]),null);
    pide(c,estado([nomina("a",28,8),nomina("b",28,9,1500),nomina("c",28,10,1500)]),[560,1500,640,300]);
    // Un mes sí y otro no con el doble: nunca se propone el alto.
    pide(c,estado([nomina("z",28,7,4200),nomina("a",28,8),nomina("b",28,9,4200),nomina("c",28,10)]),BIEN);
    pide(c,estado([nomina("z",28,7),nomina("a",28,8,4200),nomina("b",28,9),nomina("c",28,10,4200)]),null);
    pide(c,estado([nomina("b",28,9,1700),nomina("c",28,10,2100)]),null,"dos cobros que no se parecen");
  }],
  ["un solo cobro o un histórico corto no dicen el sueldo",c=>{
    pide(c,estado([nomina("oct",28,10)]),null);
    const corto=(d,m)=>{ const s=estado([nomina("a",16,10),nomina("b",14,11)]); s.expenses[0]=vieja(d,m); return s; };
    pide(c,corto(15,10),null,"37 días: el sueldo de otro pagador puede no haberse visto");
    pide(c,corto(1,10),BIEN);
  }],
  ["la nómina reenviada a otro banco tuyo no cuenta dos veces",c=>{
    const bancos={settings:{expenseBanks:["sabadell"]},accounts:base().accounts.concat([{ent:"bbva",role:"ahorro",value:900}])};
    const llega=(eur,extra)=>[8,9,10].map(m=>nomina("ll"+m,29,m,eur,Object.assign({ent:"bbva",source:"ob:bbva",merchant:"Transferencia recibida",concept:"Nómina"},extra||{})));
    const sale=eur=>[8,9,10].map(m=>mov("sa"+m,1,eur,{date:dia(28,m),category:"traspaso",source:"ob:sabadell",merchant:"Transferencia realizada"}));
    pide(c,estado(tresMeses.concat(llega(2100)),bancos),null,"entera, sin ver la salida");
    pide(c,estado(tresMeses.concat(llega(1500),sale(1500)),bancos),null,"una parte, con su salida");
    pide(c,estado(tresMeses.concat(llega(2100,{category:"traspaso"}),sale(2100)),bancos),BIEN,"ya marcada como traspaso");
    // Lo que el Plan reconoce como traspaso tuyo no es sueldo aquí: la MISMA regla (`traspasoPropioDerivado`), sin otra.
    const suya=c.traspasoPropioDerivado;
    try{ c.traspasoPropioDerivado=(e,s,seguro)=>seguro===true&&/^ll/.test(e.id); pide(c,estado(tresMeses.concat(llega(1500)),bancos),BIEN); }
    finally{ c.traspasoPropioDerivado=suya; }
    // Dos sueldos de verdad, cada uno en su banco.
    pide(c,estado(tresMeses.concat([8,9,10].map(m=>taller("t"+m,28,m,900,{ent:"bbva",source:"ob:bbva"}))),bancos),[2060,3000,640,300]);
  }],
  ["la nómina reenviada a otra cuenta del MISMO banco tampoco cuenta dos veces",c=>{
    const A={source:"ob",obAcc:"SB-A"}, B={source:"ob",obAcc:"SB-B"}, meses=[9,10,11];
    const yo={settings:{expenseBanks:["sabadell"],profile:{fullName:"Juan Ejemplo Prueba"}}};
    const cobra=x=>meses.map(m=>nomina("a"+m,5,m,2100,Object.assign({extId:"a"+m},A,x||{})));
    const llega=(eur,x,d=6)=>meses.map(m=>nomina("f"+m,d,m,eur,Object.assign({merchant:"Transferencia recibida Nómina Juan Ejemplo",extId:"f"+m},B,x||{})));
    const sale=(eur,x)=>meses.map(m=>mov("s"+m,5,eur,Object.assign({date:dia(5,m),category:"traspaso",merchant:"Transferencia realizada",extId:"s"+m},A,x||{})));
    const sinCuenta={obAcc:undefined};
    pide(c,estado(cobra()),BIEN,"sola");
    // Con otro nombre en el perfil solo queda lo que se ve: la salida, o la misma cifra.
    const otro={settings:{expenseBanks:["sabadell"],profile:{fullName:"Nadia Prueba"}}};
    pide(c,estado(cobra().concat(llega(1500),sale(1500)),otro),null,"una parte, con su salida");
    pide(c,estado(cobra().concat(llega(2100)),otro),null,"entera, y el nombre no es el tuyo");
    pide(c,estado(cobra().concat(llega(2100,{},17)),otro),null,"entera, doce días después, y el nombre no es el tuyo");
    pide(c,estado(cobra().concat(llega(1500))),null,"una parte sin salida y sin saber cómo te llamas");
    pide(c,estado(cobra().concat(llega(1500,{ent:"bbva",obAcc:"BB-1"}))),null,"lo mismo, a otro banco");
    for(const quien of ["Empresa Dos SL","Empresa Dos S.L.","Empresa Dos S.A.U.","Empresa Dos GmbH"])
      pide(c,estado(cobra().concat(llega(900,{merchant:"Transferencia recibida Nómina "+quien}))),[2060,3000,640,300],"de una sociedad: "+quien);
    pide(c,estado(cobra().concat(llega(2100))),null,"entera, sin ver la salida");
    pide(c,estado(cobra().concat(llega(2100,{},17))),null,"entera, doce días después");
    pide(c,estado(cobra().concat(llega(1500)),yo),null,"una parte sin salida, con tu nombre");
    pide(c,estado(cobra().concat(llega(1500,{merchant:"Nómina ahorro",obName:"JUAN EJEMPLO PRUEBA"})),yo),null,"con tu nombre solo en lo que dijo el banco");
    for(const merchant of ["Nómina","Transferencia recibida nómina","Transferencia inmediata nómina","Movimiento","Nómina traspaso entre mis cuentas","Transferencia desde Sabadell"])
      pide(c,estado(cobra().concat(llega(1500,{merchant,concept:"nómina"})),otro),null,"nadie dice quién paga: "+merchant);
    // Si falta la cuenta de una de las dos, el banco solo no prueba que sea la misma.
    for(const [x,y] of [[sinCuenta,{}],[{},sinCuenta],[sinCuenta,sinCuenta]]){
      pide(c,estado(cobra(x).concat(llega(1500,y),sale(1500,x)),otro),null,"con salida, sin la cuenta");
      pide(c,estado(cobra(x).concat(llega(2100,y)),otro),null,"entera, sin la cuenta");
    }
    // Lo que sacas de la cuenta donde cobras no es otro sueldo, se sepa la cuenta o no.
    for(const x of [{},sinCuenta]) pide(c,estado(cobra(x).concat(sale(2100,x))),BIEN,"la nómina entera sale y no se ve llegar");
  }],
  ["dos sueldos de verdad siguen proponiendo, en la misma cuenta, en otra o en otro banco",c=>{
    const yo={settings:{expenseBanks:["sabadell"],profile:{fullName:"Juan García Prueba"}}};
    const a=x=>[9,10,11].map(m=>nomina("a"+m,5,m,2100,Object.assign({source:"ob",obAcc:"SB-A",extId:"a"+m},x||{})));
    const b=(eur,x)=>[9,10,11].map(m=>taller("b"+m,6,m,eur,Object.assign({source:"ob",obAcc:"SB-B",extId:"b"+m},x||{})));
    const DOS=[2060,3000,640,300];
    for(const x of [{},{obAcc:"SB-A"},{obAcc:undefined},{ent:"bbva",obAcc:"BB-1"}]) pide(c,estado(a().concat(b(900,x)),yo),DOS,JSON.stringify(x));
    pide(c,estado(a().concat(b(900,{merchant:"Nómina Taller Ejemplo"}))),DOS,"sin saber cómo te llamas, si no es una transferencia");
    pide(c,estado(a().concat(b(900,{merchant:"Nómina García SL"})),yo),DOS,"una empresa que se apellida como tú");
    pide(c,estado(a().concat(b(2100,{obAcc:"SB-A"})),yo),[3260,4200,640,300],"los dos iguales y en la misma cuenta: a esa no te la reenvías");
    pide(c,estado(a().concat(b(900,{obAcc:"SB-A",merchant:"Nómina"})),yo),DOS,"en la misma cuenta, aunque una no diga quién paga");
    pide(c,estado(a({merchant:"Nómina"})),BIEN,"una sola, sin decir quién paga");
  }],
  ["lo pendiente en el banco no es sueldo cobrado",c=>{
    for(const x of [{obPending:true},{status:"PDNG"},{obPending:true,status:"PDNG"}]){
      const T=JSON.stringify(x);
      pide(c,estado(tresMeses.concat([9,10,11].map(m=>taller("p"+m,5,m,900,x)))),null,"otro pagador solo pendiente "+T);
      pide(c,estado([nomina("sep",28,9),nomina("oct",28,10,2100,x)]),null,"con una cobrada no basta "+T);
      pide(c,estado(tresMeses.concat([nomina("nov",20,11,3000,x)])),BIEN,"la subida pendiente no mueve lo cobrado "+T);
      pide(c,estado([nomina("sep",20,9),nomina("oct",20,10),nomina("nov",20,11,2150,x)]),null,"la subida pequeña, cuando se cobre "+T);
      pide(c,estado([nomina("sep",20,9),nomina("oct",20,10),nomina("nov",20,11,2100,x)]),BIEN,"la de este mes, igual que las demás "+T);
    }
    pide(c,estado(tresMeses.map(e=>Object.assign({},e,{status:"BOOK"}))),BIEN);
  }],
  ["sin nómina ninguna: los ingresos de todos los meses del Plan; la extra de junio y diciembre no",c=>{
    const flows=[{id:"f1",kind:"income",name:"Nómina Empresa SL",amount:2100,day:28,to:"sabadell"},
      {id:"f2",kind:"income",name:"Paga extra Empresa SL",amount:2100,day:15,to:"sabadell",months:[6,12]}];
    pide(c,estado([],{flows}),BIEN);
    pide(c,estado([],{flows:flows.slice(1)}),null);
    // Con nóminas de hace medio año, lo escrito en el Plan puede ser de un trabajo que ya acabó.
    const s=estado([nomina("mar",28,3),nomina("abr",28,4)],{flows}); s.expenses[0]=vieja(1,3);
    pide(c,s,null);
    pide(c,estado([nomina("oct",28,10,1500)],{flows}),null,"y si lo cobrado dice otra cosa, tampoco");
  }],
  ["sin nómina ni ingresos en el Plan no propone nada",c=>pide(c,estado([]),null)],
  ["sin recibos ni deudas no propone el sueldo entero",c=>pide(c,estado(tresMeses,{fixed:[],debts:[]}),null)],
  ["solo recibos, o solo deudas, sí",c=>{
    pide(c,estado(tresMeses,{debts:[]}),[1460,2100,640,0]);
    pide(c,estado(tresMeses,{fixed:[]}),[1800,2100,0,300]);
  }],
  ["«Restar del presupuesto»: la cuota la quita el límite, y en Inicio queda sueldos − recibos − deudas",c=>{
    const s=estado(tresMeses,{debts:[deuda({restarPres:true})]});
    pide(c,s,[1460,2100,640,0]);
    s.budget=c.limiteSugerido(s).c/100;
    const inicio=c.dashboardBudgetStats(s);
    assert.equal(inicio.reserved,300);
    assert.equal(inicio.budget,2100-640-300);
    const dos=estado(tresMeses,{debts:[deuda({restarPres:true}),deuda({id:"d2",name:"Coche sintético",monthly:120})]});
    pide(c,dos,[1340,2100,640,120]);
    dos.budget=1340;
    assert.equal(c.dashboardBudgetStats(dos).budget,2100-640-300-120);
  }],
  ["una cuota que se resta y se cobró por menos no abarata las demás",c=>{
    // 120 € de cuota con «Restar» que el banco cobró a 80 €, y otra de 300 € sin marcar: aquí se restan los 300 enteros.
    const cargo=mov("co",5,80,{category:"deudas",source:"ob",merchant:"Coche sintético",debtId:"d2",debtManual:true});
    const s=estado(tresMeses.concat([cargo]),{debts:[deuda(),deuda({id:"d2",name:"Coche sintético",monthly:120,day:5,restarPres:true})]});
    const r=c.planReparto(s,{});
    assert.equal(r.reservaDeudas,12000);
    assert.equal(r.deu,38000,"el caso tiene que tener la cuota cobrada a 80 €");
    pide(c,s,BIEN);
  }],
  ["un recibo a medias resta solo tu parte",c=>{
    const mitad=recibo(320,{bankAmount:640,reparto:[{id:"p1",n:"Ana",via:"cash",amt:320}]});
    pide(c,estado(tresMeses,{fixed:[mitad]}),[1480,2100,320,300]);
  }],
  ["con «Mi ciclo», recibos y deudas son los del ciclo",c=>{
    // La nómina del 28/10 abre un ciclo que acaba el 27/11: el seguro del 29/11 es del ciclo siguiente.
    const seguro={id:"r2",name:"Seguro sintético",amount:90,day:29,freq:"anual",months:[11],account:"sabadell"};
    const s=estado(tresMeses,{fixed:[recibo(640),seguro]});
    pide(c,s,[1070,2100,730,300]);
    s.settings=Object.assign({},s.settings,{budgetCycle:true});
    pide(c,s,BIEN);
  }],
  ["el límite es de UN mes: ni la nómina retrasada ni el recibo apuntado a mano meten dos alquileres",(c,en)=>{
    const d=en(Date.parse("2026-12-03T11:00:00Z")), ciclo={settings:{expenseBanks:["sabadell"],budgetCycle:true}};
    const s=estado(tresMeses,Object.assign({fixed:[recibo(640,{day:1})]},ciclo));
    assert.equal(d.planReparto(s,{}).rec,128000,"el Plan sí cuenta los dos que salen de esta nómina");
    pide(d,s,BIEN);
    const el23=[8,9,10].map(m=>nomina("n"+m,23,m));
    const mano=estado(el23.concat([mov("alq",20,640,{category:"vivienda",merchant:"Alquiler sintético"})]),Object.assign({fixed:[recibo(640,{day:24})]},ciclo));
    assert.equal(c.planReparto(mano,{}).rec,128000);
    pide(c,mano,BIEN);
  }],
  ["a la baja a 10 €, y la cuenta con sus céntimos",c=>pide(c,estado(tresMeses,{fixed:[recibo(643.25)]}),[1150,2100,643.25,300])],
  ["100 € es lo mínimo que se propone",c=>{
    pide(c,estado(tresMeses,{fixed:[recibo(1700)]}),[100,2100,1700,300]);
    pide(c,estado(tresMeses,{fixed:[recibo(1701)]}),null);
    pide(c,estado(tresMeses,{fixed:[recibo(2500)]}),null);
  }],
  ["solo cuentan nóminas ya cobradas: ni bizum, ni aportación de casa, ni posible duplicado, ni borradas, ni menos de 200 €, ni futuras",c=>{
    const con=(extra,eur=500)=>estado(tresMeses.concat([8,9,10].map(m=>taller("ruido"+m,9,m,eur,extra))));
    pide(c,con({}),[1660,2600,640,300]);
    for(const extra of [{category:"bizum"},{category:"hogar_aporte"},{category:"traspaso"},{possibleDup:true},{autoGemelo:"x"}]) pide(c,con(extra),BIEN,JSON.stringify(extra));
    pide(c,con({},199),BIEN);
    const s=con({});
    s.deleted=s.expenses.filter(e=>/^ruido/.test(e.id)).map(e=>c.keyOfExpense(e));
    pide(c,s,BIEN);
    pide(c,estado(tresMeses.concat([nomina("nov",28,11,2150)])),BIEN,"la del 28/11 aún no ha llegado");
  }],
  ["sin estado no revienta",c=>{ assert.equal(c.limiteSugerido(null),null); assert.equal(c.limiteSugerido({}),null); }],
];

/* FAMILIAS AL AZAR (las del guion de la auditoría del 22/12): uno o dos pagadores con sueldo fijo, cobro el 28, hacia el 15, el
   último laborable, el 1 (o el viernes de antes) o bailando al final de mes; paga extra a veces, con nombre o sin él; y un
   histórico de 40 a 400 días. Cuando propone, el sueldo es EXACTO. */
const RELOJES=["2026-12-22T11:00:00Z","2026-11-03T11:00:00Z","2027-01-15T11:00:00Z","2027-02-10T11:00:00Z","2026-07-20T10:00:00Z","2026-09-10T10:00:00Z","2027-03-05T11:00:00Z"].map(x=>Date.parse(x));
function azar(a){
  const u=()=>{ a=(a+0x6D2B79F5)>>>0; let x=a; x=Math.imul(x^(x>>>15),x|1); x^=x+Math.imul(x^(x>>>7),x|61); return ((x^(x>>>14))>>>0)/4294967296; };
  return {n:k=>Math.floor(u()*k),de:l=>l[Math.floor(u()*l.length)],si:p=>u()<p,eur:(lo,hi)=>Math.round((lo+u()*(hi-lo))*100)/100};
}
const mediodia=(y,m,d)=>Date.UTC(y,m-1,d,11), finde=ms=>[0,6].includes(new Date(ms).getUTCDay());
function cobro(R,regla,y,m){
  const fin=new Date(Date.UTC(y,m,0)).getUTCDate();
  if(regla==="28") return mediodia(y,m,28);
  if(regla==="15") return mediodia(y,m,13+R.n(5));
  if(regla==="baila") return mediodia(y,m,Math.min(30,fin))+(R.n(6)-2)*D;
  let ms=mediodia(y,m,regla==="1"?1:fin);
  while(finde(ms)) ms-=D;
  return ms;
}
function familia(R,now){
  const desde=now-R.de([40+R.n(30),90,90,100+R.n(100),400])*D, hoy=new Date(now), filas=[Object.assign(vieja(),{date:new Date(desde).toISOString()})];
  let verdad=0;
  /* Una de cada tres se reenvía la primera nómina, entera o en parte, a otra cuenta del mismo banco o a otro banco. */
  const cta=ent=>R.si(.75)?{obAcc:ent}:{}, dos=R.si(.5), titular=R.si(.6), reenvia=R.si(.33)?R.de([1,1,.7,.4]):0;
  const destino=R.si(.75)?"sabadell":"bbva", conSalida=R.si(.6), quien=R.de(["Juan Ejemplo","","Empresa A"]);
  (R.si(.3)?["Empresa A","Taller B"]:["Empresa A"]).forEach((q,i)=>{
    const sueldo=R.eur(1100,2900), regla=R.de(["28","15","laborable","1","baila"]), extra=R.si(.3)?R.de(["paga extra ",""]):null;
    verdad+=Math.round(sueldo*100);
    for(let k=9;k>=-1;k--){
      const x=new Date(Date.UTC(hoy.getUTCFullYear(),hoy.getUTCMonth()-k,1)), y=x.getUTCFullYear(), m=x.getUTCMonth()+1, ms=cobro(R,regla,y,m);
      if(ms<desde||ms>now) continue;
      const pon=(id,quien)=>filas.push(nomina(id+i+"_"+y+"_"+m,1,1,sueldo,Object.assign({date:new Date(ms).toISOString(),merchant:"Nómina "+quien},cta(i&&dos?"SB-B":"SB-A"))));
      pon("n",q);
      if(!i&&reenvia){
        const eur=Math.round(sueldo*reenvia*100)/100, cuando=new Date(Math.min(now,ms+R.n(4)*D)).toISOString(), ref=y+"_"+m;
        if(eur>=200) filas.push(nomina("f"+ref,1,1,eur,Object.assign({date:cuando,merchant:"Transferencia recibida Nómina "+quien,ent:destino,source:"ob:"+destino},cta(destino==="bbva"?"BB-1":"SB-R"))));
        if(conSalida) filas.push(mov("s"+ref,1,eur,Object.assign({date:new Date(ms).toISOString(),category:R.de(["traspaso","otros"]),source:"ob:sabadell",merchant:"Transferencia realizada"},cta("SB-A"))));
      }
      if(extra!=null&&(m===6||m===12)) pon("x",extra+q);
    }
  });
  const settings={expenseBanks:["sabadell"],profile:titular?{fullName:"Juan Ejemplo Prueba"}:{}};
  return {s:estado([],{expenses:filas,debts:[],settings}),verdad,reenvia};
}
const RESUMEN={n:0,propone:0,mas:0,menos:0,reenvios:0,proponeConReenvio:0};
SUITE.push(["familias al azar: cuando propone, ni de más ni de menos",(c,en)=>{
  const R=azar(7), N=1400; Object.assign(RESUMEN,{n:N,propone:0,mas:0,menos:0,reenvios:0,proponeConReenvio:0});
  for(let i=0;i<N;i++){
    const now=RELOJES[i%RELOJES.length], f=familia(R,now), r=en(now).limiteSugerido(f.s,now);
    if(f.reenvia) RESUMEN.reenvios++;
    if(!r) continue;
    if(f.reenvia) RESUMEN.proponeConReenvio++; else RESUMEN.propone++;
    if(r.sueldos>f.verdad) RESUMEN.mas++; else if(r.sueldos<f.verdad) RESUMEN.menos++;
  }
  assert.deepEqual([RESUMEN.mas,RESUMEN.menos],[0,0]);
  // Y que no sea callar siempre: con dos cobros o más a la vista tiene que proponer en la mayoría.
  const sin=N-RESUMEN.reenvios;
  assert.ok(RESUMEN.propone>sin*.75,"solo propone en "+RESUMEN.propone+" de "+sin);
}]);

// El motor de cada reloj se carga una vez por mutante, y solo si algún caso lo pide.
function motores(mutar){ const M={}; const en=ms=>M[ms]||(M[ms]=cargarMotor(mutar,ms)); return {c:cargarMotor(mutar),en}; }
const correr=(m,etiqueta,esperaCaer)=>{
  let caidos=0;
  for(const [nombre,fn] of SUITE){
    try{ fn(m.c,m.en); if(!esperaCaer) console.log("ok  "+nombre); }
    catch(e){ caidos++; if(!esperaCaer) console.log("MAL "+nombre+"\n    "+String(e.message).split("\n").slice(0,14).join("\n    ")); else break; }
  }
  return caidos;
};
const fallos=correr(motores(),"motor",false);
console.log("al azar: "+JSON.stringify(RESUMEN));

const MUTANTES=[
  ["El ritmo da igual: vale cualquier separación", "if(g>=20&&g<=40&&", "if(g>=1&&g<=400&&"],
  ["Sobran los cobros que sobren", "if(sobran>1||fin.n", "if(fin.n"],
  ["Con dos cobros y uno suelto también se lanza", "(sobran?3:2)", "2"],
  ["Quien dejó de pagar sigue contando", "hoy-fin.d>45", "false"],
  ["El que acabó hace mucho lo calla todo", "hoy-v[v.length-1].d>70||", ""],
  ["Una extra suelta sin empresa lo calla todo", "||!sin.length&&v.length===1", ""],
  ["Lo parecido es cualquier cosa", ".05*Math.max(a,b)", ".5*Math.max(a,b)"],
  ["Un mes sí y otro no: propone el alto", "b>a&&cerca(a,z)", "cerca(a,z)"],
  ["Una bajada propone lo de antes", "return a>b&&cerca(b,z)?b:null;", "return cerca(b,z)?b:null;"],
  ["La subida de un mes vale entera", "return a>b&&cerca(b,z)?b:null;", "return a;"],
  ["La extra con nombre cuenta como un cobro más", "x:SUELDO_EXTRA_RE.test(", "x:/^$/.test("],
  ["El mes escrito en el nombre hace otro pagador", ".replace(SUELDO_RUIDO_RE,\" \")", ""],
  ["A igual cadena, la última sin mirar importes", "f.n===fin.n&&f.k>=fin.k", "f.n===fin.n"],
  ["Un pagador sin aclarar deja la suma a medias", "t=t==null||c==null?null:t+c;", "t=t+(c||0);"],
  ["Sin nóminas recientes, lo escrito en el Plan", "if(!hubo) return", "if(!nominas.length) return"],
  ["La paga extra del Plan cuenta todos los meses", "flowMonths(f).length===12", "true"],
  ["Un histórico de tres semanas basta", "now-primera<40*864e5", "now-primera<20*864e5"],
  ["La nómina reenviada cuenta dos veces", "return reenviada?null:total;", "return total;"],
  ["La parte reenviada cuenta como otro sueldo", "(igual&&(cobro||o.amount>0))", "(igual&&cobro)"],
  ["La salida del propio banco parece un reenvío", "if(otra===false) return false;", ""],
  ["Dos cuentas del mismo banco son la misma", "return x&&y?x!==y:expenseBankOf(a)!==expenseBankOf(b)||null;", "return expenseBankOf(a)!==expenseBankOf(b);"],
  ["Sin saber la cuenta, el mismo banco es la misma cuenta", "expenseBankOf(a)!==expenseBankOf(b)||null;", "expenseBankOf(a)!==expenseBankOf(b);"],
  ["Sin saber la cuenta, toda salida es un reenvío", "(otra||paga.size>1&&o.amount>0)", "(otra||o.amount>0)"],
  ["Sin saber la cuenta, la salida no hace dudar", "(otra||paga.size>1&&o.amount>0)", "otra"],
  ["Reenviada entera días después, otro sueldo", "(tuya||dias<20)", "tuya"],
  ["La que lleva tu nombre es de otro pagador", "return tu.filter(", "return false&&tu.filter("],
  ["Sin saber cómo te llamas, no hay duda", "if(!tu.length) return", "if(!tu.length) return false&&"],
  ["Sin saber cómo te llamas, toda nómina es tuya", "/\\btransf/.test(texto)&&", ""],
  ["La sociedad con puntos no es sociedad", '.replace(/\\bs ([al])\\b/g,"s$1")', ""],
  ["La transferencia de una sociedad puede ser tuya", "&&debenPersonaFisica(", "&&!!("],
  ["Tu nombre se mira solo en el comercio", 'const dice=(q+" "+recNorm(e.obName))', "const dice=q"],
  ["Una empresa que se apellida como tú eres tú", "Math.min(2,tu.length)", "1"],
  ["Sin decir quién paga, otro sueldo", "if(!q||", "if("],
  ["La que se llama traspaso, otro sueldo", "||/\\btraspasos?\\b/.test(texto)", ""],
  ["La que manda tu banco, otro sueldo", "if((state.accounts||[]).some(", "if([].some("],
  ["«Movimiento» es un pagador", "x&&!INGRESO_GENERICO.test(x)&&", "x&&"],
  ["«Transferencia inmediata» es un pagador", '&&!TRASPASO_SOLO_RE.test("transf "+x)', ""],
  ["Lo pendiente en el banco cuenta como cobrado", "!e.obPending&&(!e.status||String(e.status).toUpperCase()===\"BOOK\")", "true"],
  ["Pendiente es solo la marca de la app", "&&(!e.status||String(e.status).toUpperCase()===\"BOOK\")", ""],
  ["Pendiente es solo el estado del banco", "!e.obPending&&(!e.status", "(!e.status"],
  ["Lo pendiente se quita sin dudar", "new Set())!==total) return null;", "new Set())==null) return null;"],
  ["El traspaso que reconoce el Plan cuenta como sueldo", "&&!traspasoPropioDerivado(e,state,true);", ";"],
  ["Cuenta el posible duplicado", "!!e&&!e.possibleDup&&", "!!e&&"],
  ["Cuenta lo que aún no ha llegado", "if(!(ms<=now)||!repViva", "if(!repViva"],
  ["Cuenta un cobro de menos de 200 €", "e.amount<=-200&&esNomina(e,flows)&&!t", "e.amount<0&&esNomina(e,flows)&&!t"],
  ["El límite resta los dos alquileres de una nómina retrasada", "const hastaHoy=!o.unMes;", "const hastaHoy=true;"],
  ["La cuota cobrada por menos abarata las demás", "r.deudas.reduce(function(a,x){ return a+Math.max(0,x.c+x.finalC-(r.porDeuda[x.id]||0)); },0)", "Math.max(0,r.deu-r.reservaDeudas)"],
  ["«Restar del presupuesto» se resta dos veces", "-(r.porDeuda[x.id]||0)", ""],
  ["Sin recibos ni deudas propone el sueldo entero", "if(!(r.rec>0)&&!(r.deu>0)) return null;", ""],
  ["Propone menos de 100 €", "c>=10000?", "c>0?"],
  ["Redondea hacia arriba", "Math.floor((sueldos", "Math.ceil((sueldos"],
];
const fuente=fs.readFileSync(new URL("../src/modules/17-plan-reparto.js",import.meta.url),"utf8");
let vivos=0;
for(const [nombre,de,a] of MUTANTES){
  assert.ok(fuente.includes(de),"el mutante «"+nombre+"» ya no encaja con el motor: actualízalo");
  const caen=correr(motores(t=>t.replace(de,()=>a)),nombre,true);
  if(!caen) vivos++;
  console.log((caen?"mutante muerto: ":"SOBREVIVE el mutante: ")+nombre);
}
if(fallos||vivos){ console.log("\nFALLOS: "+fallos+" · mutantes vivos: "+vivos); process.exit(1); }
console.log("\nlimite-sugerido: "+SUITE.length+" casos y "+MUTANTES.length+" mutantes muertos");
