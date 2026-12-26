// LA DEVOLUCIÓN DE UN CARGO QUE NO CUENTA TAMPOCO CUENTA (fallo real del 26/12/2026, Mi ciclo).
// El banco de los recibos cobró una comisión y la devolvió el mismo día. El cargo no sale del banco del
// día a día, así que no contaba; su devolución sí, porque en el ciclo resta cualquier entrada de cualquier
// banco. El día decía «+52,00 €» con un gasto de 8 y «Te quedan» enseñaba un dinero que no había.
// Nombres, importes e identificadores inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json"));
const AHORA=Date.parse("2026-12-26T10:00:00Z");
const c=loadPureLogic(source("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>source("src/modules/"+f)).join("\n")));
c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };

const fila=(id,ent,date,amount,merchant,category,extra)=>Object.assign({id,ent,date,amount,merchant,obName:merchant,category,source:"ob:"+ent+"#acc"+ent,status:"BOOK"},extra||{});
const NOM=fila("nom","bancof","2026-11-30T11:00:00.000Z",-3000,"NOMINA EMPRESA EJEMPLO SL","ingreso");
const CENA=fila("cena","bancod","2026-12-24T13:00:00.000Z",8,"Cena Ejemplo","restaurante");
const COBRO=fila("com","bancof","2026-12-24T11:00:00.000Z",45,"Intereses Y/o Comisiones Cuenta","comisiones");
const VUELTA=fila("bon","bancof","2026-12-24T11:00:00.000Z",-45,"Bonific. Comision Mant. Cuenta","ingreso");
const estado=(expenses,ciclo)=>JSON.parse(JSON.stringify({
  accounts:[{id:"f",ent:"bancof",role:"fijos",value:5000},{id:"d",ent:"bancod",role:"diario",spendFrom:true,value:900}],
  fixed:[],debts:[],oneoffs:[],expenses,bankTx:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],budget:500,flows:[],
  settings:{budgetCycle:ciclo!==false,expenseBanks:["bancod"],gTotalMode:"net",lang:"es"}
}));
// La misma pregunta a todos los que enseñan la cifra: el día y la cabecera de Gastos, el margen y lo que viaja al widget.
function mira(expenses,ciclo){
  const s=estado(expenses,ciclo), p=c.budgetPeriodOf(s), m=c.dashboardBudgetStats(s), neto=c.monthBudgetStats(s);
  const cifra=c.gastosCifraDias(s,s.expenses,p,p.startMs,p.todayEndMs,false), dia=c.gastosDiaDe(cifra,20261224,"2026-12");
  assert.equal(+(cifra.tot.sp-cifra.tot.inc).toFixed(2),+(neto.spent-neto.income).toFixed(2),"los días suman lo que dice la cabecera");
  assert.equal(m.remaining,neto.remaining,"Inicio y Gastos dan el mismo margen");
  return {dia:dia?c.gastosDiaValor(dia,"net"):0, quedan:m.remaining, entra:neto.income,
    fuera:c.widgetPeriodOf(neto,"","x").traspasos||[], otros:s.expenses.filter(e=>c.esOtroIngresoDeGastos(e,s,[],p.cycle&&p.cycle.inc,p.cycle)).map(e=>e.id)};
}
let n=0;
const caso=(nombre,f)=>{ f(); n++; console.log("  ok "+nombre); };

caso("comisión cobrada y devuelta en el banco de los recibos: el día es la cena y nada más",()=>{
  const r=mira([NOM,CENA,COBRO,VUELTA]);
  assert.equal(r.dia,8); assert.equal(r.quedan,492); assert.equal(r.entra,0); assert.deepEqual([...r.otros],[]);
  // El servidor no ve el cargo: se le dice qué fila no cuenta, por la lista que ya entiende.
  assert.deepEqual([...r.fuera],[c.keyOfExpense(VUELTA)]);
});
caso("el orden de las filas no cambia nada y la devolución puede llegar días después",()=>{
  assert.equal(mira([VUELTA,COBRO,CENA,NOM]).quedan,492);
  assert.equal(mira([NOM,CENA,Object.assign({},COBRO,{date:"2026-12-10T11:00:00.000Z"}),VUELTA]).quedan,492);
  // Cobrada en el ciclo anterior y devuelta en este: tampoco contó.
  assert.equal(mira([NOM,CENA,Object.assign({},COBRO,{date:"2026-11-20T11:00:00.000Z"}),VUELTA]).quedan,492);
});
caso("solo comisiones: un recibo devuelto se queda como estaba",()=>{
  const g=fila("g","bancod","2026-12-22T13:00:00.000Z",100,"Tienda Ejemplo","compras"), rec=fila("r","bancof","2026-12-20T11:00:00.000Z",45,"Recibo Luz Ejemplo","recibos"), dev=fila("rd","bancof","2026-12-24T11:00:00.000Z",-45,"Devolucion recibo Luz Ejemplo","ingreso");
  const r=mira([NOM,g,CENA,rec,dev]); assert.equal(r.quedan,437); assert.deepEqual([...r.fuera],[]);
});
caso("dos comisiones y una devuelta: no cuenta ninguna de las tres",()=>{
  const r=mira([NOM,CENA,COBRO,Object.assign({},COBRO,{id:"com2",date:"2026-12-20T11:00:00.000Z"}),VUELTA]);
  assert.equal(r.quedan,492); assert.equal(r.entra,0);
});
caso("la comisión del banco del día a día sí contó: su devolución sigue restando",()=>{
  const k={ent:"bancod",source:"ob:bancod#accd"}, g=fila("g","bancod","2026-12-22T13:00:00.000Z",100,"Tienda Ejemplo","compras");
  const con=x=>mira([NOM,g,CENA,Object.assign({},COBRO,k,x),Object.assign({},VUELTA,k)]);
  const r=con({}); assert.equal(r.entra,45); assert.equal(r.quedan,392); assert.deepEqual([...r.fuera],[]);
});
caso("un ingreso de verdad en otro banco sigue dando margen (decisión del dueño)",()=>{
  const con=(m,cat)=>mira([NOM,fila("g","bancod","2026-12-22T13:00:00.000Z",100,"Tienda Ejemplo","compras"),CENA,COBRO,fila("x","bancof","2026-12-24T18:00:00.000Z",-45,m,cat)]);
  // Mismo importe y mismo día que la comisión, pero no dice que devuelva nada.
  for(const [m,cat] of [["Bizum de Ana","bizum"],["Ana Ejemplo","ingreso"],["Bizum de Ana comision piso","bizum"]]){
    const r=con(m,cat); assert.equal(r.quedan,437,m); assert.equal(r.entra,45,m); assert.deepEqual([...r.fuera],[],m);
  }
});
caso("sin su cargo, o con otro importe u otro banco, se queda como estaba",()=>{
  const gasto=fila("g","bancod","2026-12-22T13:00:00.000Z",100,"Tienda Ejemplo","compras");
  assert.equal(mira([NOM,gasto,CENA,VUELTA]).quedan,437);
  assert.equal(mira([NOM,gasto,CENA,Object.assign({},COBRO,{amount:44.99}),VUELTA]).quedan,437);
  assert.equal(mira([NOM,gasto,CENA,Object.assign({},COBRO,{ent:"bancox",source:"ob:bancox#accx"}),VUELTA]).quedan,437);
  // El cargo llega DESPUÉS: no es lo que deshace.
  assert.equal(mira([NOM,gasto,CENA,Object.assign({},COBRO,{date:"2026-12-25T11:00:00.000Z"}),VUELTA]).quedan,437);
});
caso("la devolución de algo que SÍ contó sigue restando",()=>{
  const compra=fila("g","bancod","2026-12-22T13:00:00.000Z",45,"Tienda Ejemplo","compras"), dev=fila("gd","bancod","2026-12-24T11:00:00.000Z",-45,"Devolucion Tienda Ejemplo","ingreso");
  const r=mira([NOM,CENA,compra,dev]); assert.equal(r.quedan,492); assert.equal(r.entra,45); assert.deepEqual([...r.fuera],[]);
});
caso("un cargo solo tapa una devolución: la segunda sigue contando",()=>{
  const gasto=fila("g","bancod","2026-12-22T13:00:00.000Z",100,"Tienda Ejemplo","compras");
  const r=mira([NOM,gasto,CENA,COBRO,VUELTA,Object.assign({},VUELTA,{id:"bon2",date:"2026-12-25T11:00:00.000Z"})]);
  assert.equal(r.quedan,437); assert.equal(r.entra,45);
});
caso("la devolución de una tienda no se queda con un traspaso o una comisión del mismo importe",()=>{
  // Grok, 26/12/2026: con el cargo más reciente a secas, la devolución dejaba de restar y el margen bajaba 45.
  const compra=fila("g","bancod","2026-12-10T13:00:00.000Z",45,"Tienda Ejemplo","compras"), dev=fila("gd","bancod","2026-12-20T11:00:00.000Z",-45,"Devolucion Tienda Ejemplo","ingreso");
  for(const x of [fila("t","bancod","2026-12-15T11:00:00.000Z",45,"Traspaso a ahorro","traspaso"),fila("t","bancod","2026-12-15T11:00:00.000Z",45,"Comision tarjeta","comisiones")]){
    const con=mira([NOM,CENA,compra,x,dev]), sin=mira([NOM,CENA,compra,dev]);
    assert.equal(con.entra,45,x.merchant); assert.deepEqual([...con.fuera],[],x.merchant); assert.equal(sin.entra,45);
  }
  // Un traspaso devuelto no es un cargo del banco: se queda como estaba.
  const tras=fila("t","bancod","2026-12-05T11:00:00.000Z",45,"Traspaso a ahorro","traspaso"), devT=fila("td","bancod","2026-12-12T11:00:00.000Z",-45,"Devolucion traspaso","ingreso");
  const r=mira([NOM,CENA,tras,compra,devT,dev]); assert.equal(r.entra,90); assert.deepEqual([...r.fuera],[]);
});
caso("un ingreso de verdad que dice «devolución» o «bonificación» y no es de ese cargo sigue dando margen",()=>{
  const g=fila("g","bancod","2026-12-22T13:00:00.000Z",100,"Tienda Grande","compras");
  for(const [cargo,entra] of [["Intereses Y/o Comisiones Cuenta","Bonificacion amigo plan"],["Recibo Agua Ejemplo","Devolucion Agencia Tributaria"],["Traspaso a ahorro","Reembolso fianza piso"],["Compra fondo indexado","Bonificacion cashback"],["Intereses Y/o Comisiones Cuenta","Liquidacion comisiones ventas"],
    // El segundo no del verificador: una palabra suelta en común (nombre, ciudad, mes, referencia) no los une.
    ["Transferencia a Ana Ejemplo Prueba","Devolucion AEAT Prueba Ejemplo Ana"],["Recibo Seguro Ejemplo Madrid","Devolucion Tasa Madrid"],["Recibo Gimnasio diciembre","Devolucion diciembre"],
    ["Recibo Salud Ejemplo Seguros","Reembolso Salud Ejemplo consulta medica"],["Recibo N2026 servicios online","Devolucion N2026 servicios online"],["Comision mantenimiento","Abono comisiones ventas empresa"],
    // El tercero: el reembolso del seguro médico no es su recibo devuelto, ni toda comisión es la del banco.
    ["Recibo Salud Ejemplo Seguros","Reembolso Salud Ejemplo"],["Recibo Salud Ejemplo Seguros","Devolucion Salud Ejemplo"],["Comision mantenimiento","Devolucion comision inmobiliaria Ejemplo"],["Comision mantenimiento","Bonificacion comisiones referidos"],["Recibo gimnasio Valencia","Reembolso Valencia"]]){
    const r=mira([NOM,g,CENA,fila("k","bancof","2026-12-20T11:00:00.000Z",45,cargo,"recibos"),fila("x","bancof","2026-12-24T11:00:00.000Z",-45,entra,"ingreso")]);
    assert.equal(r.entra,45,entra); assert.equal(r.quedan,437,entra); assert.deepEqual([...r.fuera],[],entra);
  }
});
caso("con una compra igual que sí contó, la devolución sigue restando aunque comparta palabra con otro cargo",()=>{
  for(const [compra,otro,dev] of [["Amazon","Recarga Amazon","Devolucion compra Amazon"],["Tienda online Ejemplo","Traspaso online","Anulacion compra online"],["Tienda Ejemplo","Comision Ejemplo","Devolucion comision Ejemplo"]]){
    const r=mira([NOM,CENA,fila("g","bancod","2026-12-10T13:00:00.000Z",45,compra,"compras"),fila("t","bancod","2026-12-15T11:00:00.000Z",45,otro,"traspaso"),fila("d","bancod","2026-12-20T11:00:00.000Z",-45,dev,"ingreso")]);
    assert.equal(r.entra,45,dev); assert.deepEqual([...r.fuera],[],dev);
  }
});
caso("en el mes natural nada cambia: el otro banco ya no contaba",()=>{
  const r=mira([NOM,CENA,COBRO,VUELTA],false); assert.equal(r.quedan,492); assert.deepEqual([...r.fuera],[]);
});
/* TODAS LAS PANTALLAS A LA VEZ (auditor, 26/12/2026): Inicio y Gastos quitaban la devolución y el Plan la seguía sumando en
   «Entran»; con el límite agotado, la despensa ofrecía usar ese dinero. Con el par o sin él tiene que salir todo igual. */
vm.runInContext(source("src/lazy/despensa-oferta.js")+";this.despensaGuardado=despensaGuardado;this.despensaOferta=despensaOferta;",c);
const todo=(expenses,ciclo)=>{
  const s=estado(expenses,ciclo), r=c.planReparto(s,{nowMs:AHORA}), m=c.dashboardBudgetStats(s), n=c.monthBudgetStats(s), o=c.despensaOferta(s,AHORA);
  assert.equal(r.contra,Math.round(m.against*100),"el Plan y el límite de Inicio miran lo mismo");
  return JSON.stringify({entra:r.entra,gastado:r.gastado,contra:r.contra,libre:r.libre,previsto:r.previsto,quedan:m.remaining,neto:n.spent-n.income,widget:n.against,despensa:o&&o.c,trozos:r.trozos});
};
caso("con el par o sin él, Inicio, Gastos, Plan, despensa y widget dan lo mismo",()=>{
  const resto=(x)=>x?[fila("resto","bancod","2026-12-25T13:00:00.000Z",x,"Tienda Grande","compras")]:[];
  let ofertas=0;
  // Hoy, gastado justo lo que queda, y 20 más.
  for(const x of [0,492,512]) for(const ciclo of [true,false]) for(const dice of ["Bonific. Comision Mant. Cuenta","Extorno comision","Devolucion comisiones","Retrocesion comision cuenta","Anulacion comision"]){
    const sin=todo([NOM,CENA,...resto(x)],ciclo), con=todo([NOM,CENA,...resto(x),COBRO,Object.assign({},VUELTA,{merchant:dice,obName:dice})],ciclo);
    assert.equal(con,sin,dice+", gastando "+x+(ciclo?", en el ciclo":", en el mes"));
    if(JSON.parse(sin).despensa>0) ofertas++;
  }
  assert.ok(ofertas>0,"la despensa llegó a ofrecer algo: si no, no se estaba mirando");
});
console.log("devolucion-de-cargo-que-no-cuenta: "+n+" casos OK");
