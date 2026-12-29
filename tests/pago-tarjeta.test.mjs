// EL PAGO DE LA TARJETA DE CRÉDITO NO CUENTA DOS VECES (decisión del dueño, 21/12/2026): la compra cuenta en su mes y el
// cargo que la liquida no suma si es SEGURO; con duda, o si el banco no pasa las compras, cuenta como siempre.
// Importes, comercios y cuentas inventados. Los textos de Santander y «T. VISA CLASSIC» son literales; «RECIBO TARJETA» no.
import assert from "node:assert/strict";
import fs from "node:fs";
import { transformSync } from "esbuild";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json")), shell=source("src/shell.html");
const AHORA=Date.parse("2026-12-20T20:00:00+01:00");
const cargar=cambiar=>{
  const c=loadPureLogic(shell.replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>{ const s=source("src/modules/"+f); return cambiar?cambiar(f,s):s; }).join("\n")));
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };
  return c;
};
const CC="ES0000000000000000000001", TJ="uid-tarjeta-sintetica", LIQ="LIQUIDACION CONTRATO TARJETA";
const fila=(id,date,amount,texto,acc,extra)=>Object.assign({id,ent:"sabadell",date:date+"T12:00:00.000Z",amount,merchant:texto,obName:texto,category:amount<0?"ingreso":"otros",source:"ob",extId:id,obAcc:acc},extra||{});
const compra=(id,date,amount,acc)=>fila(id,date,amount,(amount<0?"DEVOLUCION ":"")+"COMPRA TARJ. 0000XXXXXXXX0000 TIENDA "+id,acc);
const compras=acc=>[compra("t1","2026-11-05",120,acc),compra("t2","2026-11-14",60.5,acc),compra("t3","2026-11-25",49.5,acc),compra("t4","2026-12-03",40,acc)];
const liq=(importe,texto,extra)=>fila("liq","2026-12-05",importe,texto||LIQ,CC,extra);
const estado=(expenses,cambios)=>JSON.parse(JSON.stringify(Object.assign({accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:3000,role:"ambos",spendFrom:true}],
  settings:{expenseBanks:["sabadell"]},budget:1000,debts:[],oneoffs:[],deleted:[],bankTx:[],goals:[],aportaciones:[],reservaLog:[],investments:[],assets:[],obAccounts:[],fixed:[],flows:[],expenses},cambios||{})));

// El servidor de verdad: con la app cerrada, el widget lo rehace con la ventana que ella dejó en la nube.
const edge=(file,imports={})=>{
  const mod={exports:{}}, raw=source(file).replace(/^import\s[\s\S]*?from\s+"[^"]+";\n/gm,"");
  new Function("module","exports",...Object.keys(imports),transformSync(raw,{loader:"ts",format:"cjs"}).code)(mod,mod.exports,...Object.values(imports));
  return mod.exports;
};
const presupuesto=edge("supabase/functions/_shared/presupuesto.ts"), widget=edge("supabase/functions/ingest/widget.ts",presupuesto);
const NOMINA=fila("nom","2026-11-28",-1500,"NOMINA SINTETICA",CC);
/* Todo lo que dice «gastado» y «ha entrado» de diciembre, o del ciclo que abre la nómina del 28/11: cada cifra tiene que ser la misma. */
function cifras(c,filas,ciclo,cambios){
  const s=estado([NOMINA].concat(filas),Object.assign({settings:{expenseBanks:["sabadell"],budgetCycle:ciclo}},cambios));
  const mes=c.dashboardBudgetStats(s), gastos=ciclo?c.monthBudgetStats(s):c.monthBudgetStats(s,AHORA), per=c.budgetPeriodOf(s), plan=c.planReparto(s,{nowMs:AHORA});
  const ancla=ciclo?c.keyOfExpense(c.budgetPaydayOf(s,AHORA).inc):"", ventana=c.widgetPeriodOf(mes,ancla,c.widgetScopeOf(s,mes,ancla,"sabadell"));
  const nube=s.expenses.map(e=>({id:e.id,importe:e.amount,cat:e.category,source:c.expenseSourceForCloud(e),fecha:e.date,comercio:e.merchant,ingest_event_id:null}));
  const data=JSON.parse(JSON.stringify(Object.assign({},s,{widgetPeriod:ventana})));
  const dentro=nube.filter(f=>Date.parse(f.fecha)>=per.startMs&&f.id!=="nom"), srv=presupuesto.statsDelMes(dentro,data,per.startMs);
  const foto=widget.widgetSnapshot(data,nube,AHORA,{id:"t4",event:"ev",key:"k"})||{};
  // Los días de Gastos (`budgetRowSigned`) y las categorías, por el mismo recorrido que la pantalla.
  const dias=s.expenses.filter(e=>Date.parse(e.date)>=per.startMs).map(e=>c.budgetRowSigned(e,s,per,c.expenseDeletedSet(s)));
  const suma=l=>+l.reduce((t,x)=>t+x,0).toFixed(2);
  return {gastado:{gastos:gastos.gastado,inicio:mes.gastado,plan:plan.gastado/100,dias:suma(dias.filter(x=>x>0)),categorias:suma(c.categorySpentByMonth(s).map(x=>x.spent)),servidor:srv.spent,widget:foto.gastado},
    entrado:{gastos:gastos.otrosIngresos,inicio:mes.otrosIngresos,dias:-suma(dias.filter(x=>x<0))||0,servidor:srv.income,widget:foto.entrado},entranPlan:plan.entra/100,margen:mes.against};
}

function suite(c){
  const fallos=[], caso=(nombre,fn)=>{ try{ fn(); }catch(e){ fallos.push(nombre+": "+e.message.split("\n")[0]); } };
  const es=(nombre,filas,esperado,id="liq")=>caso(nombre,()=>{ const s=estado(filas), e=s.expenses.find(x=>x.id===id); assert.equal(c.pagoDeTarjeta(e,s),esperado); });
  es("a) cuenta aparte",compras(TJ).concat(liq(230)),"seguro");
  const a2=compras(TJ).concat(liq(230),fila("abo","2026-12-05",-230,LIQ,TJ));
  es("a2) el cargo",a2,"seguro"); es("a2) y su abono",a2,"seguro","abo");
  es("a2) el abono de un cargo dudoso cuenta como hoy",compras(TJ).concat(liq(99),fila("abo","2026-12-05",-99,LIQ,TJ)),null,"abo");
  es("a3) cierre el día 20",compras(TJ).concat(liq(180.5)),"seguro");
  es("b) el banco solo pasa la liquidación",[liq(230)],null);
  es("b2) la cobra una financiera",compras(TJ).concat(liq(230,"ADEUDO RECIBO SEPA FINANCIERA SINTETICA")),null);
  es("tienda: un cargo al mes y sin compras",[liq(230.5,"FINANCIERA EL CORTE INGLES")],null);
  es("c) todo en la corriente",compras(CC).concat(liq(230)),"seguro");
  es("con una devolución dentro del periodo",compras(TJ).concat(compra("dv","2026-11-20",-60.5,TJ),liq(169.5)),"seguro");
  const grandes=[compra("g1","2026-11-05",300,TJ),compra("g2","2026-11-14",200,TJ),compra("g3","2026-11-25",100,TJ)];
  es("d) aplazado",grandes.concat(liq(108.5)),"duda");
  const d2=grandes.concat(liq(100),fila("int","2026-12-05",8.5,"INTERESES TARJETA",CC));
  es("d2) los intereses en su línea son gasto",d2,null,"int");
  es("e) débito: una compra no es un pago",compras(CC),null,"t1");
  es("débito a la vista y crédito que el banco no pasa",compras(CC).concat(liq(412.3)),"duda");
  es("débito en la corriente y crédito en su cuenta",compras(TJ).concat(compra("deb","2026-11-12",33.3,CC),liq(230)),"seguro");
  es("primer mes a medias",compras(TJ).slice(1).concat(liq(230)),"duda");
  es("dos periodos que dan lo mismo",[compra("p1","2026-11-01",30,TJ),compra("p2","2026-11-10",100,TJ),compra("p3","2026-12-01",30,TJ),liq(130)],"duda");
  es("dos meses de compras no son un recibo",[compra("o1","2026-10-10",100,TJ),compra("o2","2026-11-20",130,TJ),liq(230)],"duda");
  es("un periodo de hace tres meses, tampoco",[compra("s1","2026-08-20",230,TJ),compra("n1","2026-11-20",15,TJ),liq(230)],"duda");
  es("antes del estreno no se toca",[compra("o1","2026-10-10",100,TJ),compra("o2","2026-10-20",130,TJ),fila("liq","2026-11-30",230,LIQ,CC)],null);
  es("una compra de otro banco no cuadra el recibo",compras(TJ).map(x=>Object.assign({},x,{ent:"santander"})).concat(liq(230)),null);
  for(const marca of [{reciboId:"r"},{debtId:"d"},{goalId:"g"}]) es("manda la marca "+Object.keys(marca)[0],compras(TJ).concat(liq(230,LIQ,marca)),null);
  // Los textos, siempre con el importe que cuadra: aquí decide solo S1.
  for(const si of ["LIQUIDACION DE LA TARJETA DE CREDITO","RECOBRO DE LIQUIDACIÓN CONTRATO TARJETA","T. VISA CLASSIC","RECIBO TARJETA 0000XXXXXXXX0000"]) es("SÍ «"+si+"»",compras(TJ).concat(liq(230,si)),"seguro");
  for(const no of ["LIQUIDACION CUENTA 123","LIQUIDACION PERIODICA PRESTAMO","COMISION DE EMISION Y RENOVACION","CUOTA IMPAGADA PRESTAMO","LIQUIDACION","CARGO TARJETA COMISION DE EMISION Y RENOVACION","PAGO CON TARJETA TIENDA"]) es("NO «"+no+"»",compras(TJ).concat(liq(230,no)),null);
  es("lo que escribe la persona no decide",compras(TJ).concat(liq(230,"ADEUDO SINTETICO",{note:"pago tarjeta",noteEdited:true})),null);
  es("devuelto y reintentado: los tres apuntes",compras(TJ).concat(liq(230),fila("dev","2026-12-06",-230,LIQ,CC),fila("rec","2026-12-09",230,"RECOBRO DE "+LIQ,CC)),"seguro","dev");
  caso("se calcula una vez por lista",()=>{ const s=estado(compras(TJ).concat(liq(230))); assert.equal(c.pagosTarjetaDe(s),c.pagosTarjetaDe(Object.assign({},s,{budget:1}))); });
  // LAS SUMAS: [gastado, ha entrado] en Gastos, Inicio, Plan, los días, las categorías, el servidor y el widget.
  const ABONO=fila("abo","2026-12-05",-230,LIQ,TJ);
  for(const ciclo of [false,true]) for(const [nombre,filas,gastado,entrado] of [
    ["a) cuenta aparte",compras(TJ).concat(liq(230)),40,0],["a2) con su abono",compras(TJ).concat(liq(230),ABONO),40,0],
    ["c) todo en la corriente",compras(CC).concat(liq(230)),40,0],["a3) cierre el día 20",compras(TJ).concat(liq(180.5)),40,0],
    ["a3) con su abono, de menos de 200 €",compras(TJ).concat(liq(180.5),Object.assign({},ABONO,{amount:-180.5})),40,0],
    ["b) solo la liquidación",[compra("t4","2026-12-05",40,TJ),liq(230)],270,0],
    ["d) aplazado: con duda, como hoy",[compra("g1","2026-11-05",300,TJ),compra("g2","2026-11-14",300,TJ),compra("t4","2026-12-06",40,TJ),liq(108.5)],148.5,0],
    ["e) débito",compras(CC),40,0]]) caso("sumas "+nombre+(ciclo?" (Mi ciclo)":" (mes)"),()=>{
      const x=cifras(c,filas,ciclo), igual=(o,v)=>Object.fromEntries(Object.keys(o).map(k=>[k,v]));
      assert.equal(JSON.stringify([x.gastado,x.entrado]),JSON.stringify([igual(x.gastado,gastado),igual(x.entrado,entrado)]));
      assert.equal(x.margen,gastado,"lo que se compara con el límite");
      assert.equal(x.entranPlan,cifras(c,filas.filter(f=>f.id!=="abo"),ciclo).entranPlan,"el abono no es dinero que entra en el Plan");
    });
  const cajones=(filas,cambios)=>{ const s=estado([NOMINA].concat(filas),cambios); return id=>{ const e=s.expenses.find(x=>x.id===id); return [c.expenseBucket(e,s),c.expenseCountsBudget(e,s),c.expenseCountsCash(e,s)].join(); }; };
  caso("el cajón: ni gasto ni ingreso, y el dinero sí sale de la cuenta",()=>{
    const x=cajones(compras(TJ).concat(liq(230),ABONO));
    assert.equal([x("liq"),x("abo"),x("t4")].join(" "),"tarjeta,false,true tarjeta,false,true cuenta,true,true");
    assert.equal(cajones(compras(TJ).concat(liq(99)))("liq"),"cuenta,true,true","con duda, un gasto como siempre");
  });
  caso("el cajón: antes van la deuda, el recibo, la meta, lo neutro y el banco que no es del día a día",()=>{
    const rt={id:"rt",name:"Tarjeta",amount:230,freq:"mes",day:5,account:"sabadell",category:"recibos"};
    const x=(extra,cambios)=>cajones(compras(TJ).concat(liq(230,LIQ,extra)),cambios)("liq").split(",")[0];
    assert.equal([x({debtId:"d"}),x({reciboId:"rt"},{fixed:[rt]}),x({goalId:"g"}),x({category:"traspaso"}),x({},{accounts:[{id:"sb",ent:"sabadell",value:1,role:"fijos"},{id:"tr",ent:"trade_republic",value:1,role:"diario",spendFrom:true}],settings:{expenseBanks:["trade_republic"]}})].join(),"deuda,recibo,meta,neutra,otrobanco");
    assert.equal(x({},{fixed:[Object.assign({},rt,{name:LIQ})]}),"recibo","el recibo que el Plan da por pagado con él, aunque la fila no lleve marca");
  });
  caso("el abono no abre tu mes ni es otro ingreso",()=>{
    const con=n=>estado([NOMINA].concat(compras(TJ),liq(n),Object.assign({},ABONO,{amount:-n})),{settings:{expenseBanks:["sabadell"],budgetCycle:true}});
    const s=con(230), t=con(180.5), pay=c.budgetPaydayOf(t,AHORA);
    assert.equal(c.lastPaydayOf(s.expenses,AHORA,c.expenseDeletedSet(s),c.noEsTraspasoDerivado(s)).inc.id,"nom");
    // De menos de 200 €: uno grande ya lo aparta `esIngresoGrandeDeCiclo`.
    assert.equal(c.esOtroIngresoDeGastos(t.expenses.find(e=>e.id==="abo"),t,c.nominaFlowsOf(t),pay.inc,pay),false);
  });
  caso("enlazado a mano a un recibo del Plan, gana su marca y el saldo no lo resta dos veces",()=>{
    const s=estado([NOMINA].concat(compras(TJ),liq(230,LIQ,{obAcc:CC})),{fixed:[{id:"rt",name:"Plastico",amount:230,freq:"mes",day:5,account:"sabadell",category:"recibos"}]});
    const l=c.linkFixedPayment(s,"liq","rt",2026,12,20);
    assert.notEqual(l,s,"se enlaza");
    const r=c.marcarCargosEnlazados(l,2026,12,20,"liq"), x=r.state.expenses.find(e=>e.id==="liq");
    assert.equal([r.subir.length,x.reciboId,c.expenseBucket(x,r.state),c.expenseCountsCash(x,r.state)].join(),"1,rt,recibo,false");
    assert.equal(c.monthBudgetStats(r.state,AHORA).gastado,40);
  });
  // LO QUE RESPONDE LA PERSONA EN LA FICHA («Sí, es el pago», «No», «No es esto») manda sobre la cuenta.
  const de=(s,id="liq")=>s.expenses.find(e=>e.id===id), v=(s,id="liq")=>c.pagoDeTarjeta(de(s,id),s);
  const dice=(s,si,ahora=AHORA,id="liq")=>Object.assign({},s,c.pagoTarjetaPon(s,de(s,id),si,ahora));
  const DUDA=grandes.concat(liq(108.5),Object.assign({},ABONO,{amount:-108.5})), SEGURO=compras(TJ).concat(liq(230),ABONO);
  const claves=s=>s.reciboNo.map(k=>k.split("|")[0]).join();
  caso("«Sí» hace seguro lo dudoso, con su abono; «No», un gasto normal",()=>{
    const s=estado(DUDA), si=dice(s,true), no=dice(si,false,AHORA+1);
    assert.equal([v(s),v(s,"abo"),v(si),v(si,"abo"),v(no),v(no,"abo")].join(),"duda,,seguro,seguro,,");
    assert.equal([claves(si),claves(no)].join(" "),"tarjetaSi tarjetaNo","una respuesta quita la otra");
  });
  caso("«No es esto» en lo seguro lo devuelve a Gastos, y en el abono solo a él",()=>{
    const s=estado(SEGURO), no=dice(s,false), abo=dice(s,false,AHORA,"abo");
    assert.equal([v(no),v(no,"abo"),v(abo),v(abo,"abo")].join(),",,seguro,");
    assert.equal(c.expenseBucket(de(no),no),"cuenta");
  });
  for(const ciclo of [false,true]) caso("la respuesta, en todas las sumas"+(ciclo?" (Mi ciclo)":" (mes)"),()=>{
    const d=[compra("g1","2026-11-05",300,TJ),compra("t4","2026-12-06",40,TJ),liq(108.5)], g=(filas,si)=>Object.values(cifras(c,filas,ciclo,(({reciboNo,reciboNoAt})=>({reciboNo,reciboNoAt}))(dice(estado(filas),si))).gastado).join();
    assert.equal(g(d,true),Array(7).fill(40).join(),"«Sí»: como si lo hubiera sabido sola");
    assert.equal(g(d,false),Array(7).fill(148.5).join(),"«No» a una duda");
    assert.equal(g(compras(TJ).concat(liq(230)),false),Array(7).fill(270).join(),"«No» a uno seguro");
  });
  caso("la respuesta viaja: gana lo último que se dijo, en el móvil que sea",()=>{
    const A=dice(estado(DUDA),true), B=estado(DUDA.map(e=>Object.assign({},e,{id:e.id+"-b"}))); // la misma fila, con otro id
    const B1=Object.assign({},B,c.reciboNoUnion(B,A)), B2=dice(B1,false,AHORA+5,"liq-b"), solo=dice(B,false,AHORA+5,"liq-b");
    assert.equal(v(B1,"liq-b"),"seguro");
    // `solo` dijo «No» sin haber recibido el «Sí» de A.
    for(const [x,y] of [[A,B2],[B2,A],[A,solo],[solo,A]]){ const u=Object.assign({},x,c.reciboNoUnion(x,y)); assert.equal([claves(u),v(u,x===A?"liq":"liq-b")].join(),"tarjetaNo,"); }
  });
  caso("la respuesta no caduca aunque después se veten 500 recibos",()=>{
    let s=dice(dice(estado(DUDA.concat(fila("liq2","2026-12-09",77,LIQ,CC))),true),false,AHORA,"liq2");
    s=Object.assign({},s,c.reciboNoPon(s,Array.from({length:500},(_,i)=>"r"+i+"|x"),true,AHORA+9));
    assert.equal([v(s),v(s,"liq2"),s.reciboNo.length].join(),"seguro,,400");
  });
  caso("«Sí» aguanta un nombre y una nota nuevos, y que falten las compras",()=>{
    const s=dice(estado([fila("liq","2026-12-05",108.5,"BANCO SINTETICO",CC,{note:LIQ})].concat(grandes)),true);
    assert.equal(v(s),"seguro");
    const e=Object.assign({},de(s),{merchant:"Mi visa",note:"la de casa",noteEdited:true});
    assert.equal(v(Object.assign({},s,{expenses:[e].concat(s.expenses.slice(1))})),"seguro");
    assert.equal(v(Object.assign({},s,{expenses:[e]})),"seguro");
  });
  caso("dos cargos iguales el mismo día: responder a uno no toca al otro",()=>{
    const dos=estado(DUDA.concat(Object.assign(liq(108.5),{id:"liq2",obOrd:2,extId:"liq2"})));
    assert.equal(["liq","liq2"].map(id=>{ const s=dice(dos,true,AHORA,id); return [v(s),v(s,"liq2")].join(); }).join(" "),"seguro,duda duda,seguro");
  });
  caso("la lista: el seguro va en gris y ningún filtro lo suma; la duda suma y lo pregunta",()=>{
    const s=estado(SEGURO), d=estado(DUDA), suma=(x,caj)=>{ const f=c.gastosFilaVista(x.expenses,caj); return ["liq","abo"].map(id=>f(de(x,id),x)).join(); };
    const f=(x,id)=>{ const i=c.gxFilaInfo(de(x,id),x,"es"); return [i.bucket,i.gris,i.recibo].join("/"); };
    assert.equal([suma(s,[]),suma(s,["cuenta","ingreso"])].join(" "),"0,0 0,0");
    assert.equal(suma(d,[]),"108.5,-108.5");
    assert.equal([f(s,"liq"),f(s,"abo"),f(s,"t4")].join(" "),"tarjeta/tarjeta/ tarjeta/tarjeta/ cuenta//");
    assert.equal(f(d,"liq"),"cuenta//¿Pago de tarjeta?");
    assert.ok(c.gxPlegada("tarjeta"),"«Últimos movimientos» de Inicio deja fuera lo mismo que la lista");
    const fijos={accounts:[{id:"sb",ent:"sabadell",value:1,role:"fijos"},{id:"tr",ent:"trade_republic",value:1,role:"diario",spendFrom:true}],settings:{expenseBanks:["trade_republic"]}};
    assert.equal([f(estado(SEGURO,fijos),"liq"),f(estado(DUDA,fijos),"liq")].join(" "),"otrobanco// otrobanco//","de un banco que no es del día a día no suma: ni gris ni pregunta");
  });
  return fallos;
}
assert.deepEqual(suite(cargar()),[]);

const I="01-i18n.js", G="04-tab-gastos.js", M="08-motor-bank.js", P="17-plan-reparto.js";
const MUTANTES=[
  ["sin S3",M,"const seguro=k.si||vistas.size===1;","const seguro=true;"],
  ["dos periodos valen",M,"const seguro=k.si||vistas.size===1;","const seguro=k.si||vistas.size>=1;"],
  ["sin S1",M,"    if(!si&&!esTextoPagoTarjeta(pagoTarjetaTexto(x))) return;\n",""],
  ["sin las palabras que lo niegan",M,"&&!PAGO_TARJETA_NO_RE.test(n); }\n","; }\n"],
  ["periodo sin principio",M,"return p.d>=ini&&p.d<=fin;","return p.d<=fin;"],
  ["cierre sin límite",M,"const PAGO_TARJETA_CIERRE_DIAS=31,","const PAGO_TARJETA_CIERRE_DIAS=400,"],
  ["sin la fecha de estreno",M,'const PAGO_TARJETA_DESDE="2026-12-01";','const PAGO_TARJETA_DESDE="2000-01-01";'],
  ["sin mirar la cuenta",M,"[banco].concat(cuentas.map(","[banco].concat([].map("],
  ["sin mirar las marcas",M,"    if(x.reciboId||x.debtId||x.goalId||x.metaPend) return;\n    const c=ownTransferCents(x), d=diaCivilDe(x);\n    if(!c||!isFinite(d)||dijo(","    const c=ownTransferCents(x), d=diaCivilDe(x);\n    if(!c||!isFinite(d)||dijo("],
  // Las sumas: cada sitio que lo deja fuera, por separado.
  ["la clave no viaja al servidor",M,'if(pagoDeTarjeta(e,state)==="seguro"){ traspasos.push(keyOfExpense(e)); return; }','if(pagoDeTarjeta(e,state)==="seguro") return;'],
  ["el cargo cuenta en el presupuesto",I,' && pagoDeTarjeta(e, s)!=="seguro";',';'],
  ["el cargo, en el cajón de siempre",I,'return pagoDeTarjeta(e, s)==="seguro" ? "tarjeta" : "cuenta";','return "cuenta";'],
  ["el abono, en el cajón de siempre",I,'return pagoDeTarjeta(e, s)==="seguro" ? "tarjeta" : "ingreso";','return "ingreso";'],
  ["la tarjeta antes que el recibo",I,'  if(reciboSinMarca(e, s)) return "recibo";\n  return pagoDeTarjeta(','  if(reciboSinMarca(e, s)&&!pagoDeTarjeta(e, s)) return "recibo";\n  return pagoDeTarjeta('],
  ["el abono suma en los días del ciclo",M,'    if(pagoDeTarjeta(e,state)==="seguro") return 0;\n',""],
  ["el abono es otro ingreso del ciclo",M,'&&pagoDeTarjeta(e,state)!=="seguro";',";"],
  ["el abono entra en el Plan",P,'if(pagoDeTarjeta(e,state)==="seguro") return;',""],
  ["el abono abre el mes",M,'&&pagoDeTarjeta(e,s)!=="seguro"; }; }',"; }; }"],
  ["el recibo enlazado a mano, sin su marca",M,'&&!(pagoDeTarjeta(x, s)==="seguro"&&expenseCountsCash(x, s))',""],
  // Lo que responde la persona.
  ["el «Sí» no vale",M,"const seguro=k.si||vistas.size===1;","const seguro=vistas.size===1;"],
  ["el «Sí», solo si el banco lo sigue llamando así",M,"if(!si&&!esTextoPagoTarjeta(","if(!esTextoPagoTarjeta("],
  ["el «Sí», solo con las compras delante",M,"if(!k.si&&!banco.length) return;","if(!banco.length) return;"],
  ["ignorar el «No»",M,"||dijo(x,PAGO_TARJETA_NO)) return;",") return;"],
  ["una respuesta no quita la otra",M,"const sin=Object.assign({},s,reciboNoPon(s,[(si?PAGO_TARJETA_NO:PAGO_TARJETA_SI)+id],false,t));","const sin=s;"],
  ["la respuesta vale para todos los cargos iguales",M,'const id="|"+reciboNoIdentidad(e), t=','const id="|"+fixedPaymentIdentity(expenseBankOf(e),e), t='],
  ["el «Sí» caduca",M,"/^tarjeta(?:Si|No)\\|/.test(k)","/^tarjetaNo\\|/.test(k)"],
  ["el «No» caduca",M,"/^tarjeta(?:Si|No)\\|/.test(k)","/^tarjetaSi\\|/.test(k)"],
  ["responder no recalcula",M,"&&c.no===s.reciboNo) return c.pagos;",") return c.pagos;"],
  // La lista.
  ["un filtro suma el pago",G,"recibo:1, meta:1, tarjeta:1};","recibo:1, meta:1};"],
  ["sin fila gris",G,'||bucket==="meta"||bucket==="tarjeta") return bucket;','||bucket==="meta") return bucket;'],
  ["la duda no lo pregunta",G,'bucket==="cuenta"&&pagoDeTarjeta(e,s)==="duda"?t("g_tarjeta_quiza"):reciboEtiqueta(s,e);',"reciboEtiqueta(s,e);"],
];
for(const [nombre,file,de,a] of MUTANTES){
  assert.equal(source("src/modules/"+file).split(de).length,2,"mutante sin ancla: "+nombre);
  assert.ok(suite(cargar((f,s)=>f===file?s.replace(de,()=>a):s)).length>0,"mutante vivo: "+nombre);
}
/* SIN TARJETA DE CRÉDITO, NI UN CÉNTIMO DISTINTO (29/12/2026). Las cifras de abajo salen de ejecutar estas mismas carteras
   inventadas con el código de la 4.26.400, la última sin esta regla: Gastos, Categorías, saldos por banco y patrimonio. Llevan
   trampas a propósito: textos que hablan de tarjetas sin ser el pago, por el importe exacto de las compras de antes.
   Si un cambio querido mueve una de estas cifras, se vuelve a medir; si no era querido, es el fallo. */
const APP=source("src/modules/11-app-main.js"), TOTALES=APP.slice(APP.indexOf("const totals=useMemo(()=>{")+26,APP.indexOf("\n  },[state.accounts,state.expenses,"));
const conTotales=cambiar=>cargar((f,s)=>{ const x=cambiar?cambiar(f,s):s; return f==="08-motor-bank.js"?x+"\nfunction totalesDeApp(state){"+TOTALES+"\n}\n":x; });
const TR=(id,date,amount,texto,extra)=>fila(id,date,amount,texto,"uid-tr-sintetica",Object.assign({ent:"trade_republic"},extra||{}));
const DOS={accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:3000,role:"ambos"},{id:"tr",ent:"trade_republic",name:"Diario",value:900,role:"diario",spendFrom:true}],settings:{expenseBanks:["sabadell","trade_republic"]}};
const SIN_TARJETA={
  "débito y una devolución":[[NOMINA].concat(compras(CC),compra("dv","2026-12-10",-15.25,CC))],
  "textos que hablan de tarjetas":[[NOMINA].concat(compras(CC),fila("x1","2026-12-05",230,"PAGO CON TARJETA TIENDA",CC),fila("x2","2026-12-06",230,"CARGO TARJETA COMISION DE EMISION Y RENOVACION",CC),
    fila("x3","2026-12-07",180.5,"LIQUIDACION PERIODICA PRESTAMO",CC),fila("x4","2026-12-08",230,"LIQUIDACION CUENTA 123",CC),fila("x5","2026-12-09",-180.5,"ABONO SINTETICO",CC))],
  "lo escrito a mano":[[NOMINA].concat(compras(CC),{id:"m1",ent:"sabadell",date:"2026-12-05T12:00:00.000Z",amount:230,merchant:LIQ,category:"otros",source:"manual"},fila("m2","2026-12-06",230,"ADEUDO SINTETICO",CC,{note:"pago tarjeta",noteEdited:true}))],
  "dos bancos y un traspaso propio":[[NOMINA].concat(compras(CC),TR("r1","2026-12-04",33.33,"CAFE SINTETICO"),fila("s1","2026-12-09",200,"TRANSFERENCIA A CUENTA PROPIA",CC,{category:"traspaso"}),TR("s2","2026-12-09",-200,"TRANSFERENCIA RECIBIDA",{category:"traspaso"})),DOS],
  "recibo, cuota, meta e inversión":[[NOMINA].concat(compras(CC),fila("rc","2026-12-02",55.4,"LUZ SINTETICA",CC,{reciboId:"rl",category:"recibos"}),fila("cu","2026-12-03",120,"PRESTAMO SINTETICO",CC,{debtId:"d1",category:"deudas"}),
    fila("me","2026-12-04",75,"AHORRO SINTETICO",CC,{goalId:"g1"}),fila("iv","2026-12-05",50,"FONDO SINTETICO",CC,{category:"inversion"})),
    {fixed:[{id:"rl",name:"Luz",amount:55.4,freq:"mes",day:2,account:"sabadell",category:"recibos"}],debts:[{id:"d1",name:"Coche",value:2400,monthly:120,day:3,account:"sabadell"}],goals:[{id:"g1",name:"Viaje",target:600,saved:75}],
      investments:[{id:"i1",name:"Fondo",value:1250.5,cost:1000,ent:"myinvestor"}],assets:[{id:"a1",name:"Coche",value:4000}]}],
  "banco que no es del día a día, repetido y cajero":[[NOMINA].concat(compras(CC),TR("r1","2026-12-04",61.2,"COMPRA TARJ. 0000 SUPER"),TR("r2","2026-12-11",61.2,"COMPRA TARJ. 0000 SUPER",{possibleDup:"r1"}),TR("r3","2026-12-12",60,"RETIRADA CAJERO")),
    {accounts:DOS.accounts,settings:{expenseBanks:["trade_republic"]}}]
};
// → "gastado, ha entrado, margen | cada categoría | cada banco | líquido, patrimonio", al céntimo.
function fotoSinTarjeta(c,[filas,cambios],ciclo){
  const s=estado(filas,cambios); s.settings.budgetCycle=ciclo;
  const g=ciclo?c.monthBudgetStats(s):c.monthBudgetStats(s,AHORA), x=c.totalesDeApp(s), n=v=>+(+v).toFixed(2);
  const pares=o=>Object.keys(o).sort().map(k=>k+" "+n(o[k])).join(", ");
  return [[g.gastado,g.otrosIngresos,g.against].map(n).join(", "),pares(Object.fromEntries(c.categorySpentByMonth(s).map(r=>[r.id,r.spent]))),pares(x.bankBal),[x.liquid,x.netWorth].map(n).join(", ")].join(" | ");
}
const DE_LA_400={
  "débito y una devolución":["24.75, 0, 40 | otros 40 | sabadell 2975.25 | 2975.25, 2975.25",
    "24.75, 0, 24.75 | otros 40 | sabadell 2975.25 | 2975.25, 2975.25"],
  "textos que hablan de tarjetas":["910.5, 180.5, 910.5 | otros 910.5 | sabadell 2270 | 2270, 2270",
    "910.5, 180.5, 730 | otros 910.5 | sabadell 2270 | 2270, 2270"],
  "lo escrito a mano":["500, 0, 500 | otros 500 | sabadell 2500 | 2500, 2500",
    "500, 0, 500 | otros 500 | sabadell 2500 | 2500, 2500"],
  "dos bancos y un traspaso propio":["73.33, 0, 73.33 | otros 73.33 | sabadell 2760, trade_republic 1066.67 | 3826.67, 3826.67",
    "73.33, 0, 73.33 | otros 73.33 | sabadell 2760, trade_republic 1066.67 | 3826.67, 3826.67"],
  "recibo, cuota, meta e inversión":["40, 0, 40 | otros 40 | sabadell 2539.6 | 2539.6, 5390.1",
    "40, 0, 40 | otros 40 | sabadell 2539.6 | 2539.6, 5390.1"],
  "banco que no es del día a día, repetido y cajero":["161.2, 0, 161.2 | otros 161.2 | sabadell 2960, trade_republic 778.8 | 3738.8, 3738.8",
    "161.2, 0, 161.2 | otros 161.2 | sabadell 2960, trade_republic 778.8 | 3738.8, 3738.8"]
};
const distintasDeLa400=c=>Object.keys(SIN_TARJETA).flatMap(k=>[false,true].filter((ciclo,i)=>fotoSinTarjeta(c,SIN_TARJETA[k],ciclo)!==DE_LA_400[k][i]).map(ciclo=>k+(ciclo?" (Mi ciclo)":" (mes)")+": "+fotoSinTarjeta(c,SIN_TARJETA[k],ciclo)));
assert.deepEqual(distintasDeLa400(conTotales()),[],"sin tarjeta de crédito, todo como en la 4.26.400");
const ROTOS=[
  ["una comisión de la tarjeta pasa por su pago",M,"&&!PAGO_TARJETA_NO_RE.test(n); }\n","; }\n"],
  ["vale lo que escribe la persona",M,"!esFilaDeBanco(x)||x.possibleDup||",'x.possibleDup||'],
  ["todo cargo que cuadra es el pago",M,"function esTextoPagoTarjeta(n){ return !!n&&PAGO_TARJETA_RE.test(n)","function esTextoPagoTarjeta(n){ return !!n"],
  ["Gastos deja fuera lo que no es de la tarjeta",I,' && pagoDeTarjeta(e, s)!=="seguro";',' && pagoDeTarjeta(e, s)==="duda";'],
  ["el saldo deja de restar las compras",I,"function expenseCountsCash(e, s){\n","function expenseCountsCash(e, s){\n  if(!pagoDeTarjeta(e, s)) return false;\n"],
];
for(const [nombre,file,de,a] of ROTOS){
  assert.equal(source("src/modules/"+file).split(de).length,2,"mutante sin ancla: "+nombre);
  assert.ok(distintasDeLa400(conTotales((f,s)=>f===file?s.replace(de,()=>a):s)).length>0,"mutante vivo sin tarjeta: "+nombre);
}
console.log("pago-tarjeta OK ("+(MUTANTES.length+ROTOS.length)+" mutantes cazados)");
