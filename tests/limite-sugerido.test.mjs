// EL LÍMITE DE GASTO QUE PROPONE LA HOJA DEL PRESUPUESTO: sueldos − recibos − deudas, dejando un 20 % para ahorrar (`limiteSugerido`, 23/12/2026).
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
// Un sueldo de 2.100 € al mes, 640 € de recibos y una cuota de 300 €: quedan 1.160 € y, sin los 420 € de ahorro, 740 €.
const estado=(expenses,over)=>base(Object.assign({budget:0,expenses:[vieja()].concat(expenses),fixed:[recibo(640)],debts:[deuda()]},over||{}));
const tresMeses=[nomina("ago",28,8),nomina("sep",28,9),nomina("oct",28,10)];
/* `quiero` = [lo que queda tras pagar, sueldos, recibos, deudas]. La propuesta sale de ahí sin mirar el motor: menos el 20 % de los
   sueldos, y si no cabe entero, 100 €. Metas y «Restar» tienen sus casos aparte, con la cifra escrita. */
const conAhorro=(queda,sueldos)=>Math.max(100,Math.floor((queda-sueldos/5+1e-6)/10)*10);
const pide=(c,s,quiero,msg)=>{
  const r=c.limiteSugerido(s);
  assert.deepEqual(r&&[r.sueldos,r.rec,r.deudas],quiero&&quiero.slice(1).map(x=>Math.round(x*100)),msg);
  if(quiero){ const [q,a,b,d]=quiero; assert.equal(Math.floor((a-b-d+1e-6)/10)*10,q,"la expectativa no cuadra: "+msg); assert.equal(r.c,conAhorro(a-b-d,a)*100,msg); }
};
const BIEN=[1160,2100,640,300];
const taller=(id,d,m,eur=900,extra)=>nomina(id,d,m,eur,Object.assign({merchant:"Nómina Taller SL"},extra||{}));

// Metas: una regla mensual (o por ingreso, con `mensual:undefined`) que aparta para un viaje.
const META={id:"g1",name:"Viaje sintético",target:90000,saved:0};
const metas=(value,x,over)=>Object.assign({goals:[META],settings:{expenseBanks:["sabadell"],reservaRules:[Object.assign({id:"k",name:"",kind:"fixed",value,goalId:"g1",mensual:true},x||{})]}},over||{});
const grande=(monthly,x)=>deuda(Object.assign({monthly,value:90000,months:200},x||{}));
/* La propuesta y, si se guarda, lo que Inicio deja para gastar ese mes, ya con las metas y «Restar» quitadas. */
const va=(c,s,propone,inicio,msg)=>{
  const r=c.limiteSugerido(s);
  assert.equal(r&&r.c,propone==null?null:propone*100,msg);
  if(r) assert.equal(c.planReparto(c.applyReservaMensual(Object.assign({},s,{budget:r.c/100})),{}).presupuestoRaw,inicio*100,msg+": Inicio");
};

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
    for(const merchant of ["Nómina","Transferencia recibida nómina","Transferencia inmediata nómina","Movimiento","Nómina traspaso entre mis cuentas","Transferencia desde Sabadell"]){
      const s=estado(cobra().concat(llega(1500,{merchant,concept:"nómina"})),otro);
      pide(c,s,null,"nadie dice quién paga: "+merchant);
      // Por la regla de quién paga, y no solo porque haya una pregunta de la nómina sin contestar.
      assert.equal(c.repSueldoHabitual(s,c.Date.now()),null,"quién paga: "+merchant);
    }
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
    assert.equal(inicio.budget,2100-640-300-420);
    const dos=estado(tresMeses,{debts:[deuda({restarPres:true}),deuda({id:"d2",name:"Coche sintético",monthly:120})]});
    pide(c,dos,[1340,2100,640,120]);
    dos.budget=c.limiteSugerido(dos).c/100;
    assert.equal(c.dashboardBudgetStats(dos).budget,2100-640-300-120-420);
  }],
  ["queda un 20 % para ahorrar; si no cabe entero, lo que quepa, sin bajar de 100 €",c=>{
    va(c,estado(tresMeses),740,740,"base");
    va(c,estado(tresMeses,{debts:[]}),1040,1040,"sin deudas");
    va(c,estado(tresMeses,{fixed:[],debts:[grande(1785)]}),100,100,"deudas del 85 %");
    va(c,estado(tresMeses,{debts:[grande(1040)]}),100,100,"recibos y deudas, el 80 % justo");
    va(c,estado(tresMeses,{debts:[grande(930)]}),110,110,"casi el 75 %");
    va(c,estado(tresMeses,{debts:[grande(1370)]}),null,null,"quedan 90 €");
    va(c,estado(tresMeses,{debts:[grande(1785)]}),null,null,"deudas del 85 % y recibos");
    va(c,estado(tresMeses,{fixed:[recibo(643.25)]}),730,730,"con céntimos");
  }],
  ["lo que ya apartan las metas va dentro de ese 20 %; si apartan más, manda lo que apartan",c=>{
    va(c,estado(tresMeses,metas(105)),840,735,"5 %");
    va(c,estado(tresMeses,metas(420)),1160,740,"20 %");
    va(c,estado(tresMeses,metas(630)),1160,530,"30 %");
    // En % del límite: se resuelve sobre la propia propuesta, y guardada no cambia.
    for(const budget of [0,820]) va(c,estado(tresMeses,metas(10,{kind:"pct"},{budget})),820,738,"10 % del límite, con "+budget);
    va(c,estado(tresMeses,metas(50,{kind:"pct"})),1160,580,"50 % del límite");
    va(c,estado(tresMeses,metas(100,{kind:"pct"})),1160,0,"todo el límite");
    const dos=metas(60,{kind:"pct"}); dos.settings.reservaRules.push(Object.assign({},dos.settings.reservaRules[0],{id:"k2"}));
    assert.equal(c.limiteSugerido(estado(tresMeses,dos)).c,116000,"dos que suman el 120 %");
    // Sin nada apartado este mes, una meta cumplida o borrada ya no aparta.
    va(c,estado(tresMeses,metas(105,{},{goals:[Object.assign({},META,{done:true})]})),740,740,"cumplida");
    va(c,estado(tresMeses,metas(105,{},{goals:[]})),740,740,"borrada");
    // La regla por ingreso baja el límite cuando la confirmas; la de otro mes, no.
    const pagada=(v,fecha)=>metas(v,{mensual:undefined},{reservaLog:[{id:"x",ruleId:"k",goalId:"g1",amount:v,date:fecha||dia(3),incomeKey:"n"}]});
    va(c,estado(tresMeses,pagada(105)),840,735,"por ingreso");
    va(c,estado(tresMeses,pagada(630)),1160,530,"por ingreso, 30 %");
    va(c,estado(tresMeses,pagada(630,dia(3,10))),740,740,"por ingreso, el mes pasado");
    va(c,estado(tresMeses,metas(630,{mensual:undefined})),740,740,"por ingreso, sin confirmar");
    // Con deudas y metas no caben ni el 20 % ni los 100 €: lo que quede.
    va(c,estado(tresMeses,metas(315,{},{debts:[grande(940)]})),410,95,"no cabe entero, con metas");
  }],
  ["lo ya apartado este mes cuenta por su apunte, siga la meta como siga (repaso del 23/12/2026)",c=>{
    /* En el orden de la app: apartar, abrir la hoja, guardar, volver a apartar y abrirla otra vez. Con la meta cumplida por ese mismo apunte
       se restaba el 20 % encima de los 630 € ya ahorrados y en Inicio quedaban 110 en vez de 530. */
    const orden=(s,propone,inicio,msg,luego)=>{
      const a=(luego||(x=>x))(c.applyReservaMensual(s)); va(c,a,propone,inicio,msg);
      const g=c.applyReservaMensual(Object.assign({},a,{budget:propone})); va(c,g,propone,inicio,msg+", guardado y reabierto");
      return a;
    };
    const llena=v=>metas(v,{},{goals:[Object.assign({},META,{target:v})]});
    assert.equal(orden(estado(tresMeses,metas(105)),840,735,"activa").goals[0].done,false);
    assert.equal(orden(estado(tresMeses,llena(105)),840,735,"105 y cumplida").goals[0].done,true,"el caso tiene que cumplir la meta");
    orden(estado(tresMeses,llena(630)),1160,530,"630 y cumplida");
    orden(estado(tresMeses,llena(900)),1160,260,"900 y cumplida");
    orden(estado(tresMeses,metas(105)),840,735,"borrada después",s=>Object.assign({},s,{goals:[]}));
    // Quitar la regla o apagar «Restar del presupuesto» en la meta devuelve lo apartado.
    orden(estado(tresMeses,metas(630)),740,740,"regla quitada",s=>c.removeReservaRule(s,"k"));
    orden(estado(tresMeses,metas(105)),840,735,"quitada y puesta otra",s=>c.addReservaRule(c.removeReservaRule(s,"k"),{id:"k2",name:"",kind:"fixed",value:105,goalId:"g1",mensual:true}));
    // Editada después de apartar: este mes vale lo apartado.
    orden(estado(tresMeses,metas(105)),840,735,"editada a 300",s=>c.editReservaRule(s,s.settings.reservaRules[0],{name:"",kind:"fixed",value:300,goalId:"g1"}));
    // En %, lo que se apartó con el límite de entonces: guardar otro no lo recalcula.
    orden(estado(tresMeses,metas(10,{kind:"pct"},{budget:5000})),1160,660,"10 % de 5.000");
    orden(estado(tresMeses,metas(10,{kind:"pct"},{budget:900})),830,740,"10 % de 900");
    // Lo apartado y lo que falta por apartar se suman una vez cada uno.
    const dos=metas(105); dos.goals.push(Object.assign({},META,{id:"g2"})); dos.settings.reservaRules.push({id:"k2",name:"",kind:"pct",value:10,goalId:"g2",mensual:true});
    orden(estado(tresMeses,dos),930,732,"una apartada y otra en % sin límite todavía");
    orden(estado(tresMeses,Object.assign(llena(630),{debts:[deuda({restarPres:true})]})),1460,530,"630 cumplida y «Restar»");
  }],
  ["en «Mi ciclo», lo apartado en el ciclo de antes no cuenta, y se prevé el del día 1 que cae dentro",(c,en)=>{
    const NOV30=en(Date.parse("2026-11-30T11:00:00Z")), DIC2=en(Date.parse("2026-12-02T11:00:00Z")), n=tresMeses.concat([nomina("nov",28,11)]), t10=Date.parse("2026-11-10T11:00:00Z");
    const s=x=>{ const e=estado(n,x); e.settings.budgetCycle=true; return NOV30.applyReservaMensual(e,t10); };
    const a=s(metas(105)), b=s(metas(630,{},{goals:[Object.assign({},META,{target:630})]}));
    assert.deepEqual([NOV30.planReparto(a,{}).reservasC,b.goals[0].done],[0,true],"el apunte tiene que ser del ciclo de antes");
    // El de noviembre ya está hecho y no se repite; el del 1 de diciembre también sale de este ciclo. Sin preverlo proponía 740 y el día 1, 840.
    va(NOV30,a,840,840,"noviembre, apartado en el ciclo de antes");
    va(DIC2,a,840,735,"diciembre, sin apartar todavía");
    va(DIC2,DIC2.applyReservaMensual(a),840,735,"apartado el de diciembre");
    va(NOV30,b,740,740,"cumplida en el ciclo de antes");
  }],
  ["en «Mi ciclo», la propuesta no cambia cuando el día 1 se aparta lo del mes nuevo (revisión del 23/12/2026)",(c,en)=>{
    /* Se abre el 31/10 y se guarda; el 1/11 la app aparta lo de noviembre en el mismo ciclo (28/10 a 28/11) y se vuelve a abrir. Previendo solo el
       mes de hoy proponía 840, dejaba 630 en Inicio el día 1 y pasaba a proponer 950. `final` es lo que queda en Inicio ese día. */
    const T=x=>Date.parse(x+"T11:00:00Z"), dia1=(n,over,hoy,luego,propone,inicio,final,msg,ciclo=true,antes=T("2026-10-30"))=>{
      const a=en(hoy), b=en(luego), s0=estado(n,over); s0.settings.budgetCycle=ciclo;
      const s=antes?a.applyReservaMensual(s0,antes):s0; va(a,s,propone,inicio,msg);
      const g=a.applyReservaMensual(Object.assign({},s,{budget:propone})); va(a,g,propone,inicio,msg+", guardado y reabierto");
      va(b,b.applyReservaMensual(g),propone,final,msg+", el día 1"); va(b,g,propone,final,msg+", el día 1 sin apartar todavía");
    };
    const O31=T("2026-10-31"), N1=T("2026-11-01"), con=(v,t)=>metas(v,{},{goals:[Object.assign({},META,{target:t})]});
    dia1(tresMeses,metas(105),O31,N1,950,845,740,"105");
    dia1(tresMeses,metas(105),O31,N1,950,845,740,"105, sin nada apartado",true,null);
    dia1(tresMeses,metas(300),O31,N1,1160,860,560,"300");
    dia1(tresMeses,metas(10,{kind:"pct"},{budget:900}),O31,N1,920,830,738,"10 % con 90 en octubre");
    dia1(tresMeses,metas(10,{kind:"pct"}),O31,N1,920,828,736,"10 %, sin nada apartado",true,null);
    // La meta se cumple con el de octubre y el día 1 ya no aparta; a medias, el de noviembre sí es entero.
    dia1(tresMeses,con(105,105),O31,N1,840,735,735,"cumplida con el primero",true,null);
    dia1(tresMeses,con(105,150),O31,N1,950,845,740,"cumplida con el segundo",true,null);
    // Mes natural: cada mes tiene el suyo y el día 1 empieza otro presupuesto.
    dia1(tresMeses,metas(105),O31,N1,840,735,735,"mes natural",false);
    // Ciclo que no pisa otro mes hasta la nómina: del 28/10 al 28/11, abierto ya en noviembre.
    dia1(tresMeses,metas(105),T("2026-11-02"),T("2026-11-20"),950,740,740,"sin día 1 por delante");
    // Nómina el día 1: el día 1 siguiente ya es de otro ciclo, también con el móvil en otra zona (Canarias, Nueva York).
    const el1=[nomina("ago",1,8),nomina("sep",1,9),nomina("oct",1,10),nomina("nov",1,11)], tz=process.env.TZ;
    try{ for(const z of ["Europe/Madrid","Atlantic/Canary","America/New_York"]){ process.env.TZ=z; const m=en(T("2026-11-21")), s=estado(el1,metas(105)); s.settings.budgetCycle=true; va(m,s,840,735,"nómina el día 1 en "+z); } }
    finally{ if(tz==null) delete process.env.TZ; else process.env.TZ=tz; }
  }],
  ["con un % y una meta a la que le falta poco, la cifra es la misma al guardar, el día 1 y al reabrir, o no hay cifra (23/12/2026)",(c,en)=>{
    /* Con el 33 % y 100 € por ahorrar proponía 300; guardada y reabierta, 410; y el día 1, 370. Guardando 300 el primer apunte no llega a la meta
       y sale un segundo; guardando 310 llega y ya no sale: ninguna cifra cuadra consigo misma. */
    const T=x=>Date.parse(x+"T11:00:00Z"), a=en(T("2026-10-31")), b=en(T("2026-11-01")), pct=v=>({kind:"pct",value:v}), fija=v=>({kind:"fixed",value:v});
    const caso=(alquiler,falta,reglas)=>base({budget:0,expenses:[vieja()].concat(tresMeses),fixed:[recibo(alquiler)],debts:[],goals:[Object.assign({},META,{target:falta})],
      settings:{expenseBanks:["sabadell"],budgetCycle:true,reservaRules:reglas.map((x,i)=>Object.assign({id:"k"+i,name:"",goalId:"g1",mensual:true},x))}});
    // [alquiler, lo que le falta a la meta, reglas, propuesta, Inicio al guardar, Inicio el día 1]
    for(const [alq,falta,reglas,propone,hoy,dia1] of [
      [1500,20,[pct(33)],260,174.2,174.2], [1500,240,[pct(33)],520,348.4,176.8], [1500,5000,[pct(33)],520,348.4,176.8],
      [640,100,[pct(10)],1150,1035,1035], [1500,150,[pct(33),fija(50)],340,177.8,177.8], [1500,100,[fija(105)],280,175,175]]){
      const s=caso(alq,falta,reglas), msg=JSON.stringify([alq,falta,reglas]);
      va(a,s,propone,hoy,msg);
      const sin=Object.assign({},s,{budget:propone}), g=a.applyReservaMensual(sin); va(a,sin,propone,hoy,msg+", guardada"); va(a,g,propone,hoy,msg+", reabierta");
      va(b,g,propone,dia1,msg+", el día 1 sin apartar todavía"); va(b,b.applyReservaMensual(g),propone,dia1,msg+", el día 1");
    }
    va(a,caso(1500,100,[pct(33)]),null,0,"ninguna cifra cuadra");
    va(a,caso(1300,115,[pct(15),pct(5)]),null,0,"570 cuadra, pero al reabrir sería otra");
    va(a,caso(1300,385,[pct(8),pct(10),fija(110)]),null,0,"en 760 cabe, pero no cuadra");
  }],
  ["con la nómina retrasada no se cuenta con el día 1 que viene",(c,en)=>{
    // Ciclo del 28/10 que tenía que acabar el 28/11; el 30/11 la nómina no ha llegado. Si llega antes del día 1, lo de diciembre es del ciclo nuevo.
    const N30=en(Date.parse("2026-11-30T11:00:00Z")), s=estado(tresMeses,metas(105)); s.settings.budgetCycle=true;
    va(N30,s,840,735,"solo noviembre");
  }],
  ["una nómina pendiente en el banco abre el ciclo aquí igual que en Inicio",(c,en)=>{
    // Cobra antes, el 20/11, y el banco aún la da por pendiente: el ciclo de Inicio ya es el del 20/11 al 20/12 y el 1/12 cae dentro.
    const d=en(Date.parse("2026-12-01T11:00:00Z"));
    for(const x of [{obPending:true,status:"PDNG"},{status:"BOOK"}]){
      const s=estado(tresMeses.concat([nomina("nov",20,11,2500,x)]),metas(105)); s.settings.budgetCycle=true;
      va(c,s,950,845,x.status);
      va(d,d.applyReservaMensual(c.applyReservaMensual(Object.assign({},s,{budget:950}))),950,740,x.status+", el día 1");
    }
  }],
  ["en «Mi ciclo», con el mes de antes ya apartado, se prevé el de este mes (revisión del 23/12/2026)",(c,en)=>{
    /* El ciclo empieza el 28/10 y hoy es 21/11: el asiento de octubre es de este ciclo y el de noviembre está por hacer. Mirando si la regla
       «ya tenía apunte en el periodo» no se preveía: proponía 840, al guardar dejaba 630 en Inicio y al reabrir proponía 950. */
    const O30=Date.parse("2026-10-30T11:00:00Z"), octubre=over=>{ const s=estado(tresMeses,over); s.settings.budgetCycle=true; return c.applyReservaMensual(s,O30); };
    const orden=(s,propone,inicio,msg)=>{
      va(c,s,propone,inicio,msg);
      va(c,c.applyReservaMensual(Object.assign({},s,{budget:propone})),propone,inicio,msg+", guardado y reabierto");
    };
    const pone=(s,value,x)=>Object.assign({},s,{settings:Object.assign({},s.settings,{reservaRules:[Object.assign({id:"k9",name:"",kind:"fixed",value,goalId:"g1",mensual:true},x||{})]})});
    const llena=metas(105,{},{goals:[Object.assign({},META,{target:105})]});
    assert.equal(c.planReparto(octubre(metas(105)),{}).reservasC,10500,"el de octubre tiene que ser de este ciclo");
    orden(octubre(metas(105)),950,740,"105");
    orden(octubre(metas(300)),1160,560,"300");
    orden(octubre(metas(10,{kind:"pct"},{budget:900})),920,738,"10 % con 90 en octubre");
    orden(octubre(metas(10,{kind:"pct"},{budget:5000})),1160,544,"10 % con 500 en octubre");
    orden(c.applyReservaMensual(octubre(metas(105))),950,740,"los dos ya apartados");
    // Entre los dos asientos: regla quitada, editada o cambiada por otra; meta borrada o cumplida.
    orden(c.removeReservaRule(octubre(metas(105)),"k"),740,740,"quitada");
    orden(pone(octubre(metas(105)),300,{id:"k"}),1140,735,"editada a 300");
    orden(pone(c.removeReservaRule(octubre(metas(105)),"k"),105),840,735,"quitada y puesta otra");
    orden(Object.assign({},octubre(metas(105)),{goals:[]}),840,735,"meta borrada");
    orden(octubre(llena),840,735,"meta cumplida en octubre");
    // Lo que una regla que ya no está apartó este mes para la misma meta se descuenta de la nueva.
    const nov=estado(tresMeses,metas(105)); nov.settings.budgetCycle=true; const ya=c.applyReservaMensual(nov);
    orden(pone(ya,300),1040,740,"ya reservado");
    orden(pone(c.removeReservaRule(ya,"k"),300),1040,740,"ya aportado y devuelto");
    // Dos reglas, fija y en %: con las dos en octubre y con una sola.
    const dos=metas(105,{},{budget:900}); dos.goals=[META,Object.assign({},META,{id:"g2"})]; dos.settings.reservaRules.push({id:"k2",name:"",kind:"pct",value:10,goalId:"g2",mensual:true});
    orden(octubre(dos),1150,735,"dos en octubre");
    const una=estado(tresMeses,dos); una.settings.budgetCycle=true; orden(c.applyReservaMensual(una,O30,"k"),1050,735,"una en octubre");
  }],
  ["con la nómina retrasada los dos apuntes salen de este ciclo y cuentan los dos",(c,en)=>{
    const now=Date.parse("2026-12-03T11:00:00Z"), d=en(now), s=estado(tresMeses,metas(105));
    s.settings.budgetCycle=true;
    const t=d.applyReservaMensual(d.applyReservaMensual(s,Date.parse("2026-11-21T11:00:00Z")),now);
    assert.equal(d.planReparto(t,{}).reservasC,21000,"el caso tiene que tener los dos apartados");
    va(d,t,950,740,"los dos");
  }],
  ["la despensa sube el límite de un mes y no mueve la propuesta",c=>{
    const s=estado(tresMeses,{reservaLog:[{id:"dp",amount:-80,date:dia(4),despensa:80}]});
    assert.equal(c.limiteSugerido(s).c,74000);
    va(c,estado(tresMeses,Object.assign(metas(105),{reservaLog:s.reservaLog})),840,735+80,"con metas");
    const ing=metas(105,{mensual:undefined}); ing.reservaLog=s.reservaLog.concat([{id:"x",ruleId:"k",goalId:"g1",amount:105,date:dia(3),incomeKey:"n"}]);
    va(c,estado(tresMeses,ing),840,735+80,"con una meta por ingreso");
  }],
  ["con «Restar», en Inicio queda lo mismo que sin él",c=>{
    va(c,estado(tresMeses,{debts:[deuda({restarPres:true})]}),1040,740,"cuota de 300");
    va(c,estado(tresMeses,metas(105,{},{debts:[deuda({restarPres:true})]})),1140,735,"y metas");
    va(c,estado(tresMeses,{fixed:[recibo(10)],debts:[grande(1785,{restarPres:true})]}),1880,95,"el 85 %: los 100 € son lo que queda en Inicio");
  }],
  ["proponer no cambia nada: ni el límite guardado ni el Plan",c=>{
    const s=estado(tresMeses,metas(105,{},{budget:900})), antes=JSON.stringify(s), plan=JSON.stringify(c.planReparto(s,{}));
    assert.equal(c.limiteSugerido(s).c,84000);
    assert.equal(JSON.stringify(s),antes); assert.equal(JSON.stringify(c.planReparto(s,{})),plan);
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
    // El seguro anual del 24 pagado el 20 ha salido de esta nómina: apuntado, cuenta ya.
    const seg=estado(el23.concat([mov("seg",20,200,{category:"seguros",merchant:"Seguro sintético"})]),Object.assign({debts:[],fixed:[recibo(640,{day:24}),recibo(200,{id:"r2",name:"Seguro sintético",category:"seguros",day:24,freq:"anual",months:[11]})]},ciclo));
    pide(c,seg,[1260,2100,840,0],"anual apuntado a mano");
  }],
  ["ningún recibo ni cuota mensual se queda fuera por dónde cae el borde del ciclo",(c,en)=>{
    /* El ciclo va del día del cobro al mismo día del mes siguiente, recortado a los que tenga: del 31/01 al 28/02, un alquiler del 30 no
       caía ni en enero ni en febrero y se proponían 640 € de más (repaso del 23/12/2026). Con 30 días pasa igual: cobro el 31 y cargo el 30. */
    const F=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate(), at=(y,m,d)=>new Date(Date.UTC(y,m-1,d,10)).toISOString();
    const luz={id:"r2",name:"Luz sintética",amount:80,day:5,freq:"mes",account:"sabadell"};
    const con=(y,m,d,over)=>{ // la última nómina, el d/m/y; las dos de antes, a fin de mes
      const fin=k=>{ const a=m-k<1?y-1:y, b=m-k<1?m-k+12:m-k; return [a,b,F(a,b)]; };
      const n=[fin(2),fin(1),[y,m,d]].map((x,i)=>nomina("n"+i,1,1,2100,{date:at(...x)}));
      const s=estado(n,Object.assign({debts:[],settings:{expenseBanks:["sabadell"],budgetCycle:true}},over)); s.expenses[0].date=at(y-1,m,1); return s;
    };
    const alq=(day,x)=>recibo(640,Object.assign({day},x||{})), pr=(day,x)=>deuda(Object.assign({day,monthly:640,value:24000,asOf:2025*12},x||{}));
    const FEB26=en(Date.parse("2026-02-27T11:00:00Z")), FEB28=en(Date.parse("2028-02-27T11:00:00Z"));
    // Todos los pasos de mes largo a corto, no solo febrero: 31/03 a 30/04, 31/05 a 30/06, 31/08 a 30/09 y 31/10 a 30/11.
    const CORTOS=[[FEB26,2026,1],[FEB28,2028,1]].concat([["2026-04-28",3],["2026-06-28",5],["2026-09-28",8],["2026-11-28",10]].map(x=>[en(Date.parse(x[0]+"T11:00:00Z")),2026,x[1]]));
    for(const [m,y,mes] of CORTOS) for(const d of [28,29,30,31]) for(const dia of [28,29,30,31]){
      const donde=y+"-"+mes+": nómina el "+d+", cargo el "+dia;
      pide(m,con(y,mes,d,{fixed:[alq(dia),luz]}),[1380,2100,720,0],donde);
      pide(m,con(y,mes,d,{fixed:[luz],debts:[pr(dia)]}),[1380,2100,80,640],"cuota, "+donde);
    }
    // Los demás meses, con la nómina a final de mes y el ciclo ya empezado o a punto de acabar.
    for(const [ms,y,mes] of [["2026-04-29",2026,3],["2026-06-02",2026,5],["2026-09-29",2026,8],["2026-11-15",2026,10],["2027-01-30",2026,12],["2026-12-31",2026,12]])
      for(const dia of [1,28,29,30,31,null]) pide(en(Date.parse(ms+"T11:00:00Z")),con(y,mes,31,{fixed:[alq(dia),luz]}),[1380,2100,720,0],ms+", cargo el "+dia);
    const pf=(over,quiero,msg)=>pide(FEB26,con(2026,1,31,over),quiero,msg);
    // Lo que no es de todos los meses sigue siendo de su ciclo: el anual del 28/02 lo paga la nómina siguiente.
    pf({fixed:[luz,alq(30,{id:"r3",freq:"anual",months:[2]})]},[2020,2100,80,0],"anual en el borde");
    pf({fixed:[luz,alq(30,{id:"r3",freq:"bimestral",months:[2,4,6,8,10,12]})]},[2020,2100,80,0],"cada dos meses, en el borde");
    pf({fixed:[luz,alq(20,{id:"r3",freq:"anual",months:[2]})]},[1380,2100,720,0],"anual dentro del ciclo");
    // El colegio de septiembre a junio es mensual aunque el mes de antes no se cobre.
    pide(en(Date.parse("2026-09-29T10:00:00Z")),con(2026,8,31,{fixed:[luz,alq(30,{id:"r3",freq:"mes",months:[1,2,3,4,5,6,9,10,11,12]})]}),[1380,2100,720,0],"primer mes del curso");
    pide(en(Date.parse("2026-06-29T10:00:00Z")),con(2026,5,31,{fixed:[luz,alq(30,{id:"r3",freq:"mes",months:[1,2,3,4,5,6,9,10,11,12]})]}),[1380,2100,720,0],"último mes del curso");
    // En pausa este mes no se cobra; en pausa solo el mes de antes, sí.
    pf({fixed:[luz,alq(30,{pausedFrom:2026*12+2,pausedUntil:2026*12+3})]},[2020,2100,80,0],"en pausa en febrero");
    pf({fixed:[luz,alq(30,{pausedFrom:2026*12+1,pausedUntil:2026*12+2})]},[1380,2100,720,0],"en pausa en enero");
    // Otro importe solo un mes: vale el del mes que paga esta nómina, no el que ya se pagó con la anterior.
    pf({fixed:[luz,alq(30,{soloMes:{[2026*12+2]:{amt:700}}})]},[1320,2100,780,0],"febrero, 700");
    pf({fixed:[luz,alq(30,{soloMes:{[2026*12+1]:{amt:700}}})]},[1380,2100,720,0],"enero, 700");
    // La que acabó en enero ya no cuesta; la que empieza en febrero, sí.
    pf({fixed:[luz],debts:[pr(30,{months:7,asOf:2025*12+6,value:4480})]},[2020,2100,80,0],"última cuota, en enero");
    pf({fixed:[luz],debts:[pr(30,{months:7,asOf:2026*12+1,value:4480})]},[1380,2100,80,640],"primera cuota, en febrero");
    // «Restar» en el hueco: este ciclo Inicio no la quita y el siguiente sí. Ninguna cifra vale para los dos.
    pf({fixed:[luz],debts:[pr(30,{restarPres:true})]},null,"con «Restar», en el hueco");
    pf({fixed:[luz],debts:[pr(20,{restarPres:true})]},[2020,2100,80,0],"con «Restar», dentro");
    // Una cuota cobrada por menos en el hueco cuenta lo cobrado, como en el mes natural.
    const s=con(2026,1,31,{fixed:[luz],debts:[pr(28)]});
    s.expenses.push(mov("cu",1,600,{date:at(2026,2,27),category:"deudas",source:"ob",merchant:"Préstamo sintético",debtId:"d1",debtManual:true}));
    pide(FEB26,s,[1420,2100,80,600],"cuota de 640 cobrada a 600");
    // El Plan de siempre no se mueve: el alquiler sigue siendo del ciclo siguiente.
    assert.equal(FEB26.planReparto(con(2026,1,31,{fixed:[alq(30),luz]}),{}).rec,8000);
  }],
  ["el recibo cobrado unos días antes, en el mes anterior, cuenta por su fecha de verdad",(c,en)=>{
    // La luz del 1/12 cobrada el 30/11 trae el día 30: se leía como 30/12 y no estaba en ningún ciclo.
    const ciclo={debts:[],settings:{expenseBanks:["sabadell"],budgetCycle:true}}, luz=x=>Object.assign({id:"r2",name:"Luz sintética",amount:80,day:1,freq:"mes",account:"sabadell",category:"luz"},x||{});
    const cargo=(d,m,eur=80)=>mov("lz"+m,1,eur,{date:dia(d,m),category:"luz",merchant:"Luz sintética",source:"ob"});
    const n=[nomina("a",28,9),nomina("b",28,10),nomina("c",28,11)], d=en(Date.parse("2026-12-05T11:00:00Z"));
    const s=estado(n.concat([cargo(30,11,78)]),Object.assign({fixed:[recibo(640),luz()]},ciclo));
    const x=d.planChargesMonth(s,12,2026,5).paidBills.find(b=>b.id==="fixed_r2");
    assert.deepEqual([x&&x.day,x&&x.dayMes],[30,11],"el caso tiene que tener la luz de diciembre cobrada en noviembre");
    pide(d,s,[1380,2100,718,0],"mensual");
    pide(d,estado(n.concat([cargo(30,11)]),Object.assign({fixed:[recibo(640),luz({freq:"anual",months:[12]})]},ciclo)),[1380,2100,720,0],"una vez al año");
    // Cobrado con la nómina de antes: el de este ciclo es el siguiente, y es uno.
    pide(d,estado(n.concat([cargo(27,11,78)]),Object.assign({fixed:[recibo(640),luz()]},ciclo)),[1380,2100,718,0],"justo antes del cobro");
    // Dos del mismo recibo dentro de un ciclo: un límite mensual resta uno.
    const uno=[nomina("a",1,9),nomina("b",1,10),nomina("c",1,11)], nov=en(Date.parse("2026-12-01T11:00:00Z"));
    pide(nov,estado(uno.concat([cargo(1,11),cargo(30,11)]),Object.assign({fixed:[recibo(640),luz()]},ciclo)),[1380,2100,720,0],"el del 1 y el del 30 de noviembre");
    // De dos con distinta cifra, la mayor.
    pide(nov,estado(uno.concat([cargo(1,11,76),cargo(30,11,85)]),Object.assign({fixed:[recibo(640),luz()]},ciclo)),[1370,2100,725,0],"76 y 85 en noviembre");
    // La de enero, cobrada en diciembre: es del año de antes.
    const nav=[nomina("a",28,10),nomina("b",28,11),nomina("c",28,12),cargo(30,12)], ene=en(Date.parse("2027-01-05T11:00:00Z"));
    pide(ene,estado(nav,Object.assign({fixed:[recibo(640),luz({freq:"anual",months:[1]})]},ciclo)),[1380,2100,720,0],"una vez al año, en enero");
    // En el mes natural es de su mes, se cobre cuando se cobre.
    pide(d,estado(n.concat([cargo(30,11,78)]),{debts:[],fixed:[recibo(640),luz()]}),[1380,2100,718,0],"mes natural");
  }],
  ["con la nómina retrasada, lo que no es mensual también sale de esta",(c,en)=>{
    const s=estado(tresMeses,{fixed:[recibo(640),recibo(200,{id:"r2",name:"Seguro sintético",day:1,freq:"anual",months:[12]})],debts:[],settings:{expenseBanks:["sabadell"],budgetCycle:true}});
    pide(en(Date.parse("2026-12-03T11:00:00Z")),s,[1260,2100,840,0]);
  }],
  ["un pago anual partido en meses seguidos no es un recibo mensual: cuenta cada plazo que sale de esta nómina",(c,en)=>{
    /* Con dos plazos en meses vecinos, el seguro anual pasaba por mensual y solo se restaba el mayor: 220 € de más (repaso del 23/12/2026). */
    const ciclo={debts:[],settings:{expenseBanks:["sabadell"],budgetCycle:true}}, d=en(Date.parse("2026-12-05T11:00:00Z"));
    const n=[nomina("a",28,9),nomina("b",28,10),nomina("c",28,11)];
    const P=(...l)=>l.map(([m,day,amt])=>({m,day,amt})), seg=(x)=>Object.assign({id:"r2",name:"Prima sintética",amount:520,day:1,freq:"año",account:"sabadell",category:"seguros"},x);
    const con=(x,mas)=>estado(n.concat(mas||[]),Object.assign({fixed:[recibo(640),seg(x)]},ciclo)), va=(x,resta,msg,mas)=>pide(d,con(x,mas),[Math.floor((1460-resta)/10)*10,2100,640+resta,0],msg);
    const DOS=P([11,30,220],[12,1,300]);
    // `año` es lo que guarda «En varios pagos»; los demás llegan de copias viejas y del asistente.
    for(const freq of ["año","anual","semestral","trimestral","bimestral","mes",undefined]){
      va({freq,schedule:DOS},520,freq+", los dos dentro");
      va({freq,schedule:P([11,27,220],[12,1,300])},300,freq+", el primero lo pagó la nómina de antes");
      va({freq,schedule:P([11,30,220],[12,29,300])},220,freq+", el segundo lo paga la siguiente");
    }
    va({schedule:P([10,30,100],[11,30,220],[12,1,300],[1,5,90])},520,"cuatro plazos seguidos, dos dentro");
    va({day:30,months:[11,12]},260,"repartido a partes iguales entre dos meses");
    va({freq:"semestral",amount:100,day:1,months:[11,12],soloMes:{[2026*12+11]:{day:30}}},200,"sin importes propios y con un plazo movido de día");
    // En pausa en diciembre, solo el de noviembre. Pagado ya, por la fecha en que se cobró.
    va({schedule:DOS,pausedFrom:2026*12+12,pausedUntil:2026*12+13},220,"en pausa en diciembre");
    const cargo=(id,dd,m,eur)=>mov(id,1,eur,{date:dia(dd,m),category:"seguros",merchant:"Prima sintética",source:"ob"});
    va({schedule:DOS},520,"los dos ya cobrados",[cargo("p1",30,11,220),cargo("p2",1,12,300)]);
    // Solo los de importe variable casan con un cargo del mes de antes; los demás siguen en su día, como en el Plan.
    va({variable:true,schedule:P([10,20,220],[12,2,300])},300,"el segundo, cobrado el 30/11",[cargo("p2",30,11,300)]);
    va({variable:true,schedule:P([10,20,220],[12,1,300])},0,"el segundo, cobrado antes de la nómina",[cargo("p2",27,11,300)]);
    // Con la nómina el día 1, el segundo se cobra antes de su mes: dos plazos son dos pagos aunque el recibo diga «cada mes».
    pide(en(Date.parse("2026-12-01T11:00:00Z")),estado([nomina("a",1,9),nomina("b",1,10),nomina("c",1,11),cargo("p2",30,11,300)],Object.assign({fixed:[recibo(640),seg({freq:"mes",variable:true,schedule:P([11,5,220],[12,2,300])})]},ciclo)),[940,2100,1160,0],"«Cada mes» con dos plazos, el segundo cobrado el 30/11");
    // De diciembre a enero.
    const e=en(Date.parse("2027-01-05T11:00:00Z")), nav=x=>estado([nomina("a",28,10),nomina("b",28,11),nomina("c",28,12)],Object.assign({fixed:[recibo(640),seg(x)]},ciclo));
    for(const freq of ["año","anual"]){
      pide(e,nav({freq,schedule:P([1,2,300],[12,30,220])}),[940,2100,1160,0],freq+", diciembre y enero");
      pide(e,nav({freq,schedule:P([1,2,300],[12,27,220])}),[1160,2100,940,0],freq+", solo enero");
      pide(e,nav({freq,schedule:P([1,29,300],[12,30,220])}),[1240,2100,860,0],freq+", solo diciembre");
    }
    // Con la nómina retrasada salen de esta los dos que ya han caído.
    pide(en(Date.parse("2026-12-03T11:00:00Z")),estado(tresMeses,Object.assign({fixed:[recibo(640),seg({schedule:P([11,5,220],[12,1,300])})]},ciclo)),[940,2100,1160,0],"nómina retrasada");
    // En el mes natural, el de su mes.
    pide(d,estado(n,{debts:[],fixed:[recibo(640),seg({schedule:DOS})]}),[1160,2100,940,0],"mes natural");
  }],
  ["lo que se cobra casi todo el año sí es mensual, se guarde como se guarde",(c,en)=>{
    // La hoja solo deja elegir meses fuera de «Cada mes»: el colegio de septiembre a junio llega como «cada dos meses» con diez meses marcados.
    const f=en(Date.parse("2026-02-15T11:00:00Z")), at=(y,m,d)=>new Date(Date.UTC(y,m-1,d,10)).toISOString(), CURSO=[1,2,3,4,5,6,9,10,11,12], TODO=CURSO.concat([7,8]).sort((a,b)=>a-b);
    const con=x=>{ const s=estado([[2025,11,30],[2025,12,31],[2026,1,31]].map((y,i)=>nomina("n"+i,1,1,2100,{date:at(...y)})),{debts:[],fixed:[recibo(80,{id:"r2",name:"Luz sintética"}),recibo(100,Object.assign({day:30},x))],settings:{expenseBanks:["sabadell"],budgetCycle:true}}); s.expenses[0].date=at(2025,1,1); return s; };
    const plan=ms=>ms.map(m=>({m,day:30,amt:100}));
    for(const freq of ["mes","bimestral","trimestral","semestral"]) pide(f,con({freq,months:CURSO}),[1920,2100,180,0],freq+", diez meses");
    for(const freq of ["año","mes"]) for(const ms of [CURSO,TODO]) pide(f,con({freq,schedule:plan(ms)}),[1920,2100,180,0],freq+", "+ms.length+" plazos");
    for(const freq of ["mes","mensual"]) pide(f,con({freq,months:[1,2]}),[1920,2100,180,0],freq+", acaba en febrero");
    pide(f,con({freq:"año",amount:1200,months:TODO}),[1920,2100,180,0],"el total del año entre doce");
    // Dos plazos y ninguno en el ciclo: no se inventa el siguiente.
    pide(f,con({freq:"año",schedule:plan([1,2])}),[2020,2100,80,0],"dos plazos, enero y febrero");
    // Con la nómina retrasada han caído dos: un límite mensual resta uno.
    const r=en(Date.parse("2026-12-03T11:00:00Z"));
    pide(r,estado(tresMeses,{debts:[],settings:{expenseBanks:["sabadell"],budgetCycle:true},fixed:[recibo(640),recibo(100,{id:"r2",name:"Colegio sintético",freq:"bimestral",months:CURSO,day:1})]}),[1360,2100,740,0],"colegio y nómina retrasada");
  }],
  ["un recibo mensual movido de día: si por eso salen dos de esta nómina, cuentan los dos",(c,en)=>{
    /* El del 29, pasado al 17 solo en julio, sale dos veces entre la nómina del 27/06 y la del 27/07. Se restaba uno: 120 € de más (repaso del 23/12/2026). */
    const ciclo={debts:[],settings:{expenseBanks:["sabadell"],budgetCycle:true}}, Y=2026*12, en1=en(Date.parse("2026-07-01T10:00:00Z")), en20=en(Date.parse("2026-07-20T10:00:00Z"));
    const n=[nomina("a",27,4),nomina("b",27,5),nomina("c",27,6)], luz=x=>recibo(120,Object.assign({id:"r2",name:"Luz sintética",day:29,category:"luz"},x||{})), mes=(m,o)=>({soloMes:{[Y+m]:o}});
    const con=(x,mas,over)=>{ const s=estado(n.concat(mas||[]),Object.assign({fixed:[recibo(640),luz(x)]},ciclo,over||{})); s.expenses[0].date="2025-01-01T10:00:00Z"; return s; };
    const va=(m,x,resta,msg,mas,over)=>pide(m,con(x,mas,over),[1460-resta,2100,640+resta,0],msg), JUL=mes(7,{day:17});
    for(const f of [{freq:"mes"},{freq:"mensual"},{freq:"bimestral",months:[1,2,3,4,5,6,7]}]){
      va(en1,Object.assign({},f,JUL),240,f.freq+", julio pasa al 17");
      va(en1,f,120,f.freq+", sin mover");
    }
    // Lo que no mete otro cargo en el ciclo no cuenta dos: solo el importe, el mismo día, otro año, otro mes, el día de la nómina siguiente.
    va(en1,mes(7,{amt:150}),120,"solo otro importe en julio");
    va(en1,mes(7,{amt:150,day:17}),270,"otro importe y otro día");
    va(en1,mes(7,{day:29}),120,"el mismo día, escrito");
    va(en1,{soloMes:{[Y-12+7]:{day:17}}},120,"movido en julio del año pasado");
    va(en1,mes(5,{day:17}),120,"movido en mayo");
    va(en1,mes(7,{day:26}),240,"al último día del ciclo");
    va(en1,mes(7,{day:27}),120,"al día de la nómina siguiente");
    va(en1,mes(6,{day:26}),120,"el de junio, a antes de la nómina");
    va(en1,Object.assign({day:26},mes(6,{day:28})),240,"el de junio, a después de la nómina");
    // «Desde ahora» deja escrito el día viejo en los meses ya pagados: el movido es junio.
    va(en1,Object.assign({day:17},mes(6,{day:29})),240,"desde ahora, el 17");
    // En pausa ese mes no hay segundo cargo; al quitarla, vuelve.
    va(en1,Object.assign({pausedFrom:Y+7,pausedUntil:Y+8},JUL),120,"en pausa en julio");
    va(en1,Object.assign({pausedFrom:Y+5,pausedUntil:Y+6},JUL),240,"la pausa acabó en mayo");
    va(en1,JUL,120,"mes natural",[],{settings:{expenseBanks:["sabadell"]}});
    // El banco lo adelanta o lo retrasa: cuenta el día en que se cobró. El mismo pago apuntado dos veces es uno.
    const ob=(id,d,m,x)=>mov(id,1,120,Object.assign({date:dia(d,m),category:"luz",merchant:"Luz sintética",source:"ob"},x||{})), dos=[ob("p6",29,6),ob("p7",17,7)];
    va(en20,{},240,"cobrado el 29/6 y el 17/7",dos);
    va(en20,JUL,240,"movido y cobrado",dos);
    va(en1,{day:26},240,"el de junio, cobrado el 28",[ob("p6",28,6)]);
    va(en20,JUL,240,"el de julio, también en el extracto",dos,{bankTx:[{id:"x7",ent:"sabadell",date:"2026-07-17",amount:120,merchant:"Luz sintética",status:"BOOK",category:"luz"}]});
    // El del 2/08, cobrado el 30/07, lo reclaman julio y agosto: un pago.
    pide(en(Date.parse("2026-08-05T10:00:00Z")),con({day:2},[nomina("d",27,7),ob("p8",30,7)]),[1340,2100,760,0],"un pago que sale en dos meses");
    va(en1,{},120,"el de junio, dos veces en Gastos",[ob("p6",29,6),ob("w6",29,6,{source:"wallet"})]);
    // Del 31/01 al 28/02 y de diciembre a enero.
    const otra=(ms,l,x,resta,msg)=>{ const s=con(x); s.expenses=[s.expenses[0]].concat(l.map((q,i)=>nomina("z"+i,1,1,2100,{date:new Date(Date.UTC(q[0],q[1]-1,q[2],10)).toISOString()}))); pide(en(Date.parse(ms+"T11:00:00Z")),s,[1460-resta,2100,640+resta,0],msg); };
    const FEB=[[2025,11,30],[2025,12,31],[2026,1,31]], f=(d,x,resta,msg)=>otra("2026-02-15",FEB,Object.assign({day:d},x||{}),resta,msg);
    f(31,mes(2,{day:20}),240,"febrero al 20");
    f(31,mes(2,{day:28}),120,"febrero al 28, que ya es de la siguiente");
    f(30,mes(1,{day:31}),120,"enero al 31: entra ese y no el de febrero");
    otra("2027-01-05",[[2026,10,27],[2026,11,27],[2026,12,27]],{soloMes:{[2027*12+1]:{day:17}}},240,"enero al 17");
    // Con la nómina retrasada solo cuenta de más el movido.
    const r=en(Date.parse("2026-07-29T10:00:00Z"));
    va(r,{day:28},120,"nómina retrasada, sin mover");
    va(r,Object.assign({day:28},JUL),240,"nómina retrasada y julio al 17");
    // Una cuota de deuda no se mueve un solo mes: una, también con su pago final.
    pide(en1,con({},[],{fixed:[recibo(640)],debts:[deuda({monthly:120,value:6000,day:29,asOf:Y+5})]}),[1340,2100,640,120],"cuota el 29");
  }],
  ["la línea suma en enteros, en euros y en otra moneda, y no llama ahorro a lo que sobra de redondear a 10 €",c=>{
    const R=azar(120), con=(eur,rec,deu,meta)=>estado([nomina("a",28,8,eur),nomina("b",28,9,eur),nomina("c",28,10,eur)],metas(meta,{},{fixed:[recibo(rec)],debts:[deuda({monthly:deu})]}));
    let conAho=0, sinAho=0;
    for(let i=0;i<400;i++){
      const r=c.limiteSugerido(con(2100.4,R.eur(300,900),R.eur(50,300),R.eur(100,700))), k=[1,1.2453,.83,157.3][i%4], l=c.limiteCuenta(r,k), dice=JSON.stringify([r,k,l]), va=x=>x/100*k;
      assert.ok([[l.s,r.sueldos],[l.r,r.rec],[l.d,r.deudas],[l.q,r.sueldos-r.rec-r.deudas]].every(x=>Number.isInteger(x[0])&&Math.abs(x[0]-va(x[1]))<1.5),"una cifra se aleja: "+dice);
      assert.equal(l.s-l.r-l.d,l.q,"no suma: "+dice);
      const sobra=l.q-Math.round(va(r.c)); assert.ok(sobra>=0,"queda menos de lo que propone: "+dice);
      if(l.a){ conAho++; assert.equal(l.a,sobra,dice); assert.ok(l.a>=9.5*k,"llama ahorro al redondeo: "+dice); } else{ sinAho++; assert.ok(sobra<10*k+1,"calla un ahorro: "+dice); }
    }
    assert.ok(conAho>50&&sinAho>50,"poca muestra: "+conAho+" y "+sinAho);
    // Se corrige la cifra que más se movió al redondear: 2.100 − 640 − 301 serían 1.159, y 2.101 − 640 − 300, 1.161.
    const linea=(...x)=>{ const l=c.limiteCuenta(c.limiteSugerido(con(...x)),1); return [l.s,l.r,l.d,l.a,l.q]; };
    assert.deepEqual(linea(2100.4,639.7,300.55,630),[2100,640,300,0,1160]);
    assert.deepEqual(linea(2100.55,640.3,300.2,630),[2100,640,300,0,1160]);
    assert.deepEqual(linea(2100,635,300,630),[2100,635,300,0,1165]);
    assert.deepEqual(linea(2100,640,300,105),[2100,640,300,320,1160]);
    // Con las metas por encima del 20 %, lo que queda justo: redondear la línea quitaba 10 € a la propuesta.
    va(c,con(2100.4,639.9,300.5,630),1160,530,"por un euro");
    va(c,con(2615.49,490.56,424.6,817.38),1700,882.62,"céntimos");
    va(c,con(2188.43,521.54,226.69,650.8),1440,789.2,"más céntimos");
  }],
  ["dos recibos o dos deudas con el mismo identificador: no se sabe cuál es cuál",c=>{
    pide(c,estado(tresMeses,{fixed:[recibo(640),recibo(200,{name:"Garaje sintético"})]}),null);
    pide(c,estado(tresMeses,{debts:[deuda(),deuda({name:"Coche sintético"})]}),null);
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

/* CICLOS AL AZAR DE 27 A 34 DÍAS, con los bordes a los dos lados (repaso del 23/12/2026): cobros a final o a principio de mes, cargos de
   cualquier día, meses naturales de control, recibos anuales, la luz cobrada antes de su día y deudas. La verdad se calcula aquí sin el
   motor: cada mensual, UNA vez; el anual, si su día cae en el ciclo. La propuesta nunca puede restar menos que eso. */
const BORDES={n:0,propone:0,deMas:0,huecos:0,sinCuadrar:0,partidos:0,movidos:0};
SUITE.push(["ciclos al azar de 27 a 34 días: cada recibo y cada cuota mensual, una vez",(c,en)=>{
  const R=azar(2312), Q=azar(104), Z=azar(109), N=1600; Object.assign(BORDES,{n:N,propone:0,deMas:0,huecos:0,sinCuadrar:0,partidos:0,movidos:0});
  const iso=ms=>new Date(ms).toISOString(), fin=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
  let peor="";
  for(let i=0;i<N;i++){
    // El reloj, de una lista corta: cargar el motor en cada familia sería eterno.
    const y0=2026+i%3, borde=R.si(.35), mes=borde?R.de([1,1,3,5,8,10]):1+i%12, cobroMs=mediodia(y0,mes,Math.min(fin(y0,mes),borde?R.de([30,31,31]):R.de([27,28,29,30,31,1,2,15])));
    const now=mediodia(y0,mes,1)+R.de([20,34,45,58])*D; if(cobroMs>now||now-cobroMs>40*D) continue;
    const ini=new Date(cobroMs), y=ini.getUTCFullYear(), m=ini.getUTCMonth()+1, d=ini.getUTCDate(), y2=m===12?y+1:y, m2=m%12+1;
    const a=cobroMs-(27+R.n(8))*D, b=a-(27+R.n(8))*D, natural=R.si(.15), hoy=new Date(now);
    const k=(yy,mm,dd)=>yy*400+mm*32+Math.min(dd,fin(yy,mm)), desde=k(y,m,d), hasta=k(y2,m2,d), hoyK=k(hoy.getUTCFullYear(),hoy.getUTCMonth()+1,hoy.getUTCDate());
    const fixed=[], debts=[]; let mensual=0, anual=0, huecos=0;
    for(let j=0,t=1+R.n(3);j<t;j++){
      const day=borde&&R.si(.5)?R.de([28,29,30]):R.si(.7)?R.de([28,29,30,31,1,2]):R.si(.1)?null:1+R.n(31), eur=R.eur(20,180), c=Math.round(eur*100);
      if(R.si(.25)){
        const mm=R.si(.5)?m:m2, yy=mm===m?y:y2; fixed.push({id:"f"+j,name:"Seguro "+"ABC"[j]+" sintético",amount:eur,day,freq:"anual",months:[mm],account:"sabadell"});
        if(natural){ if(mm===hoy.getUTCMonth()+1) anual+=c; }
        else{ const x=k(yy,mm,day||1); if(x>=desde&&(x<hasta||x<=hoyK)) anual+=c; }
      }else{
        fixed.push({id:"f"+j,name:"Recibo "+"ABC"[j]+" sintético",amount:eur,day,freq:"mes",account:"sabadell"}); mensual+=c;
        if(!natural&&k(y,m,day||1)<desde&&k(y2,m2,day||1)>=hasta) huecos++;
      }
    }
    if(R.si(.6)){ const day=R.de([28,29,30,31,1,5,20]), eur=R.eur(50,300); debts.push(deuda({day,monthly:eur,value:eur*60,months:60,asOf:y*12+m-1-R.n(6)})); mensual+=Math.round(eur*100); }
    const filas=[Object.assign(vieja(),{date:iso(b-9*D)}),nomina("a",1,1,2500,{date:iso(b)}),nomina("b",1,1,2500,{date:iso(a)}),nomina("c",1,1,2500,{date:iso(cobroMs)})];
    // La luz del día 1 al 4, cobrada de uno a seis días antes: puede caer en el mes, y en el ciclo, de antes.
    if(R.si(.4)){
      const day=1+R.n(4), due=mediodia(y2,m2,day), cuando=due-(1+R.n(6))*D;
      fixed.push({id:"luz",name:"Luz sintética",amount:80,day,freq:"mes",account:"sabadell",category:"luz"}); mensual+=8000;
      // Si el de este mes también cae en el ciclo y el adelanto mete el siguiente sin cambiar de mes, son dos pagos.
      const real=new Date(cuando).getUTCDate(); if(cuando<=now&&!natural&&new Date(cuando).getUTCMonth()+1===m2&&k(y2,m2,real)<hasta&&k(y2,m2,day)>=hasta&&k(y,m,day)>=desde) mensual+=8000;
      if(cuando<=now) filas.push(mov("luz1",1,80,{date:iso(cuando),category:"luz",merchant:"Luz sintética",source:"ob"}));
    }
    /* Un pago anual partido en dos, tres o cuatro meses seguidos, cada plazo con su día y su importe: los que salen de esta nómina. Va con otro
       generador para que las familias de antes sigan siendo las mismas. */
    let dentro=0;
    if(Q.si(.5)){
      const k0=y*12+m-1-Q.n(3), schedule=[];
      for(let j=0,t=2+Q.n(3);j<t;j++){
        const yy=Math.floor((k0+j)/12), mm=(k0+j)%12+1, day=Q.si(.7)?Q.de([28,29,30,31,1,2]):1+Q.n(31), amt=Q.eur(20,180), x=k(yy,mm,day);
        schedule.push({m:mm,day,amt});
        if(natural?yy===hoy.getUTCFullYear()&&mm===hoy.getUTCMonth()+1:x>=desde&&(x<hasta||x<=hoyK)){ anual+=Math.round(amt*100); dentro++; }
      }
      fixed.push({id:"plazos",name:"Prima sintética",amount:Math.round(schedule.reduce((q,x)=>q+x.amt,0)*100)/100,day:schedule[0].day,freq:Q.de(["año","anual","semestral"]),schedule:schedule.sort((p,q)=>p.m-q.m),account:"sabadell"});
    }
    // Un recibo de cada mes con el día cambiado solo en uno: dos si los dos caen en el ciclo y con su día de siempre no caían.
    let movido=0;
    if(Z.si(.5)){
      const day=1+Z.n(31), nuevo=1+Z.n(31), enEste=Z.si(.5), eur=Z.eur(20,180), dias=[[y,m,enEste],[y2,m2,!enEste]].map(q=>[k(q[0],q[1],day),k(q[0],q[1],q[2]?nuevo:day)]), cae=x=>x>=desde&&x<hasta;
      movido=!natural&&dias.every(x=>cae(x[1]))&&dias.some(x=>!cae(x[0]))?1:0; mensual+=Math.round(eur*100)*(1+movido);
      fixed.push({id:"movido",name:"Gimnasio sintético",amount:eur,day,freq:"mes",account:"sabadell",soloMes:{[enEste?y*12+m:y2*12+m2]:{day:nuevo}}});
    }
    const s=estado([],{expenses:filas,fixed,debts,settings:{expenseBanks:["sabadell"],budgetCycle:!natural}});
    const r=en(now).limiteSugerido(s); if(!r) continue;
    BORDES.propone++; BORDES.huecos+=huecos; if(dentro>1) BORDES.partidos++; BORDES.movidos+=movido;
    const resta=r.rec+r.deudas, justo=mensual+anual;
    if(resta!==justo) BORDES.sinCuadrar++;
    if(resta<justo){ BORDES.deMas++; peor=peor||JSON.stringify({now:iso(now),cobro:iso(cobroMs),natural,resta,justo,fixed,debts}); }
  }
  assert.equal(BORDES.deMas,0,"propone de más: "+peor);
  assert.equal(BORDES.sinCuadrar,0,"y ni de menos");
  assert.ok(BORDES.propone>300&&BORDES.huecos>40&&BORDES.partidos>40&&BORDES.movidos>40,"poca muestra: "+JSON.stringify(BORDES));
}]);

// El motor de cada reloj se carga una vez por mutante, y solo si algún caso lo pide.
function motores(mutar){ const M={}; const en=ms=>M[ms]||(M[ms]=cargarMotor(mutar,ms)); return {c:cargarMotor(mutar),en}; }
const correr=(m,etiqueta,esperaCaer)=>{
  let caidos=0;
  for(const [nombre,fn] of SUITE){
    try{ fn(m.c,m.en); if(!esperaCaer) console.log("ok  "+nombre); }
    catch(e){ if(esperaCaer&&e.code!=="ERR_ASSERTION") throw new Error("el mutante «"+etiqueta+"» revienta en vez de fallar una prueba: "+e.message); caidos++; if(!esperaCaer) console.log("MAL "+nombre+"\n    "+String(e.message).split("\n").slice(0,14).join("\n    ")); else break; }
  }
  return caidos;
};
const fallos=correr(motores(),"motor",false);
console.log("al azar: "+JSON.stringify(RESUMEN)+" · bordes: "+JSON.stringify(BORDES));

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
  ["El traspaso que reconoce el Plan cuenta como sueldo", "const nom=e.amount<=-200&&esNomina(e,flows)&&!traspasoPropioDerivado(e,state,true);", "const nom=e.amount<=-200&&esNomina(e,flows);"],
  ["Cuenta el posible duplicado", "!!e&&!e.possibleDup&&", "!!e&&"],
  ["Cuenta lo que aún no ha llegado", "if(!(ms<=now)||!repViva", "if(!repViva"],
  ["Cuenta un cobro de menos de 200 €", "e.amount<=-200&&esNomina(e,flows)&&!t", "e.amount<0&&esNomina(e,flows)&&!t"],
  ["El límite resta los dos alquileres de una nómina retrasada", "const unMes=o.unMes?repCargosDeUnMes(state,P,aMano):null;", "const unMes=null;"],
  ["El mensual que no cae en ningún mes del ciclo se olvida", "(en.length?en:v.filter(function(x){ return x.i>0; }))", "en"],
  ["Del que no cae, vale el que pagó la nómina anterior", "v.filter(function(x){ return x.i>0; })", "v"],
  ["El anual que no cae también se resta", "const mensual=!!seguido[x.id]&&seguido[x.id](mm.m);", "const mensual=!!seguido[x.id];"],
  ["Dos meses seguidos hacen un recibo mensual", 'casi=f.freq==="mes"||', "casi=true||"],
  ["El colegio apuntado fuera de «Cada mes» no es mensual", "||ms.length>6;", ";"],
  ["Hacen falta los doce meses", "ms.length>6", "ms.length>11"],
  ["«Mensual» no es «mes»", '||f.freq==="mensual"', ""],
  ["De dos plazos en el ciclo, solo el mayor", "&&(!x.mensual||plazos[id]||dos)", "&&!x.mensual"],
  ["De dos plazos con importes propios, solo el mayor", "||plazos[id]||dos)", "||dos)"],
  ["El movido de día no cuenta aparte", "||plazos[id]||dos)", "||plazos[id])"],
  ["Dos del mismo mensual en el ciclo cuentan siempre los dos", "x.mensual&&!x.previo; }).length>1", "x.mensual; }).length>1"],
  ["Con uno en el ciclo ya se cuentan todos", "}).length>1;", "}).length>0;"],
  ["Mensual es solo el que también se cobra el mes de antes", "ms.indexOf(m%12+1)>=0||", ""],
  ["Mensual es solo el que también se cobra el mes siguiente", "||ms.indexOf((m+10)%12+1)>=0", ""],
  ["El cobrado en el mes anterior se lee con el mes de su recibo", "P.cycle&&x.dayMes||mm.m", "mm.m"],
  ["El cobrado en diciembre es del año de su recibo", "mm.y+(m-mm.m>6?-1:m-mm.m<-6?1:0)", "mm.y"],
  ["De dos iguales en el ciclo, el más barato", "return b.c-a.c; })[0]", "return a.c-b.c; })[0]"],
  ["Con la nómina retrasada, el anual que ya ha caído no cuenta", "x.day,!mensual)", "x.day,false)"],
  ["Lo que no es mensual y se apuntó a mano no cuenta", "||!mensual&&!!aMano[x.id+mm.m]", ""],
  ["Con «Restar» y la cuota en el borde, propone igual", "if(r.deudas.some(function(x){ return x.restar&&x.c>0&&!(r.porDeuda[x.id]>0); })) return null;", ""],
  ["Dos con el mismo identificador, y propone igual", 'return ids.indexOf("")>=0||new Set(ids).size<ids.length;', "return false;"],
  ["La cuota cobrada por menos abarata las demás", "r.deudas.reduce(function(a,x){ return a+Math.max(0,x.c+x.finalC-(r.porDeuda[x.id]||0)); },0)", "Math.max(0,r.deu-r.reservaDeudas)"],
  ["«Restar del presupuesto» se resta dos veces", "-(r.porDeuda[x.id]||0)", ""],
  ["Sin recibos ni deudas propone el sueldo entero", "if(!(r.rec>0)&&!(r.deu>0)) return null;", ""],
  ["Propone menos de 100 €", "if(!(c>=10000)) return null;", "if(!(c>0)) return null;"],
  ["Redondea hacia arriba", "Math.floor(x/1000)", "Math.ceil(x/1000)"],
  ["Propone gastarlo todo, sin ahorro", "queda-sueldos/5", "queda"],
  ["Si el 20 % no cabe, no deja los 100 €", "Math.max(queda-sueldos/5,10000+restar)", "(queda-sueldos/5)"],
  ["Los 100 € sin mirar «Restar»", "10000+restar", "10000"],
  ["El día 1 que cae dentro del ciclo no se prevé", "if(fin&&fin.d>1&&hoy", "if(false&&hoy"],
  ["Solo se prevé el día 1, no lo de hoy", "asientos=[now]", "asientos=[]"],
  ["Se prevé un mes de más, ya fuera del periodo", "if(fin&&fin.d>1&&hoy.y*12+hoy.m<fin.y*12+fin.m)", "if(true)"],
  ["Con la nómina retrasada también se prevé", "hoy.y*12+hoy.m<fin.y*12+fin.m)", "(hoy.y*12+hoy.m<fin.y*12+fin.m||now>=r.periodo.endMs))"],
  ["El ciclo del 1 al 1 mete el mes siguiente", "fin.d>1&&", ""],
  ["El fin del ciclo se mira en la hora del móvil", "fin.d>1&&hoy.y*12+hoy.m<fin.y*12+fin.m", "inicioDeMesMs(inicioDeMesMs(now)+35*864e5)<r.periodo.endMs"],
  ["Cada mes se prevé sin el de antes", "return applyReservaMensual(a,m); }", "const y=applyReservaMensual(Object.assign({},s,{budget:x/100}),m); return Object.assign({},a,{reservaLog:(a.reservaLog||[]).concat((y.reservaLog||[]).slice((s.reservaLog||[]).length))}); }"],
  ["Lo que falta por apartar este mes no se prevé", "tope+nuevos.reduce(function(a,y){ return a+repCts(y.amount); },0)", "tope"],
  ["Con un apunte en el periodo ya no se prevé el de este mes", ".slice(log);", ".slice(log).filter(function(x){ return !(state.reservaLog||[]).some(function(y){ return y.ruleId===x.ruleId&&new Date(y.date).getTime()>=r.periodo.startMs; }); });"],
  ["Con algo ya apartado, las demás reglas no se prevén", ".slice(log);", ".slice(r.reservasC>0?1e9:log);"],
  ["Lo ya apuntado se cuenta otra vez como previsto", ".slice(log);", ";"],
  ["El % se prevé con el límite guardado, no con la propuesta", "Object.assign({},s,{budget:x/100})", "s"],
  ["El % se prevé con todo lo que queda, sin volver a mirar", "guarda(s,asientos,x)", "guarda(s,asientos,c)"],
  ["No se mira qué propondrá al reabrir", "if(otra===x) return", "return"],
  ["Vale una cifra que no cuadra si al reabrir cuadra", "if(!cuadra(state,x)) continue;", ""],
  ["Se propone la primera en la que cabe, cuadre o no", "return Math.min(c,diez(tope+nuevos.reduce(function(a,y){ return a+repCts(y.amount); },0)))===x;", "return diez(tope+nuevos.reduce(function(a,y){ return a+repCts(y.amount); },0))>=x;"],
  ["Al reabrir se mira sin lo que se aparta hoy", "guarda(state,[now],x)", "Object.assign({},state,{budget:x/100})"],
  ["Lo ya apartado solo cuenta si la meta sigue activa", "r.reservasC+r.despensa)", "(state.reservaLog||[]).reduce(function(a,x){ return a+(x.date>=new Date(r.periodo.startMs).toISOString()&&!esDespensa(x)&&reservaMetaActiva(state,x.goalId)?repCts(x.amount):0); },0))"],
  ["Lo devuelto al quitar la regla sigue contando", "r.reservasC+r.despensa)", "(state.reservaLog||[]).reduce(function(a,x){ return a+(x.date>=new Date(r.periodo.startMs).toISOString()&&!esDespensa(x)&&!x.releaseOf?repCts(x.amount):0); },0))"],
  ["Lo ya apartado se resta otra vez", "+Math.max(0,r.reservasC+r.despensa)", ""],
  ["La regla por ingreso confirmada se resta dos veces", "r.reservasC+r.despensa)", "(state.reservaLog||[]).reduce(function(a,x){ return a+(x.date>=new Date(r.periodo.startMs).toISOString()&&x.mensual?repCts(x.amount):0); },0))"],
  ["La despensa cuenta como si no se apartara", "r.reservasC+r.despensa", "r.reservasC"],
  ["Lo apartado otros meses también cuenta", "r.reservasC+r.despensa)", "repCts(reservedSince({reservaLog:(state.reservaLog||[]).filter(function(x){ return !esDespensa(x); })},0,r.periodo.gastoEndMs)))"],
  ["La línea llama ahorro al redondeo", "queda-sug.c<1000?0:", ""],
  ["La línea no suma por un euro", "n[i]+=u;", "break;"],
  ["El euro se corrige siempre en los sueldos", "n[i]+=u;", "n[0]+=u;"],
  ["El euro se corrige siempre en las deudas", "n[i]+=u;", "n[2]+=u;"],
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
