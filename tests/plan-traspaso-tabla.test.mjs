// LA TABLA CERRADA DE LOS TRASPASOS EN EL PLAN (23/12/2026): 37 casos por mes y ciclo, «split» y «net» (148 filas), más cuatro (38-41) que se añadieron el mismo día.
// El Plan solo quita de «Entran» una llegada con PRUEBA de que es tuya (`traspasoSeguro`, 08). Con duda, cada
// pantalla dice lo mismo que la publicada, y eso se comprueba contra ella: el motor publicado es este mismo sin la
// línea del Plan, así que «peor que la publicada» no es una opinión. Nombres e importes inventados.
import assert from "node:assert/strict";
import {cargarMotor,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const LINEA="const propio=traspasoPropioDerivado(e,state,true);";
const publicada=cargarMotor(t=>{ assert.equal(t.split(LINEA).length,2,"la línea del Plan sigue ahí"); return t.replace(LINEA,"const propio=false;"); });
const TITULAR="Nadia Prueba Ejemplo";
const fila=(id,ent,f,amount,merchant,category,extra)=>Object.assign({id,ent,date:f+"T12:00:00Z",amount,merchant,obName:merchant,category,source:"ob",status:"BOOK"},extra||{});
const FIJAS=[fila("np","caixabank","2026-10-12",-1800,"NOMINA ACME SL","ingreso"),fila("n","caixabank","2026-11-12",-1800,"NOMINA ACME SL","ingreso"),fila("g","trade_republic","2026-11-19",100,"Super Ejemplo","super")];
const sale=(n,x)=>fila("s","caixabank","2026-11-18",150,n==null?"TRANSFERENCIA A "+TITULAR:n,"traspaso",x);
const entra=(n,x)=>fila("e","trade_republic","2026-11-18",-150,n||"Movimiento","ingreso",x);
const estado=(filas,ciclo,modo,perfil)=>JSON.parse(JSON.stringify({budget:900,
  settings:{expenseBanks:["caixabank","trade_republic"],gTotalMode:modo||"split",budgetCycle:!!ciclo,profile:perfil===false?{}:{fullName:perfil||TITULAR}},
  accounts:[{id:"cx",ent:"caixabank",role:"ambos",spendFrom:true,value:1000},{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:1000}],
  expenses:FIJAS.concat(filas),fixed:[{id:"r",name:"Fibra",amount:40,day:25,freq:"mes",account:"caixabank"}],debts:[],oneoffs:[],flows:[],deleted:[],investments:[],assets:[],aportaciones:[],reservaLog:[],goals:[]}));

const MARTA="TRANSFERENCIA A MARTA VIDAL", TR="TRANSFERENCIA A TRADE REPUBLIC", PAGO="Pago a Marta Vidal", CON_INICIAL="Nadia M Prueba Ejemplo";
// [nº, caso, filas, publicada «Entran», debe «Entran», Gastos (igual en las dos), perfil]. Libre = Entran − 140 salvo la 10.
const TABLA=[
  [1,"sin traspaso",[],1800,1800,1800],
  [2,"sale al titular, entra «Movimiento»",[sale(),entra()],1950,1800,1800],
  [3,"solo la llegada anónima",[entra()],1950,1950,1950],
  [4,"solo la salida",[sale()],1800,1800,1800],
  [5,"sale 31/10, entra 2/11",[sale(null,{date:"2026-10-31T12:00:00Z"}),entra(null,{date:"2026-11-02T12:00:00Z"})],{mes:1950,ciclo:1800},1800,1800],
  [6,"sale 11/11, entra 13/11",[sale(null,{date:"2026-11-11T12:00:00Z"}),entra(null,{date:"2026-11-13T12:00:00Z"})],1950,1800,1800],
  [7,"la llegada es otra nómina",[sale(),entra("NOMINA SEGUNDA EMPRESA")],1950,1950,1950],
  [8,"la llegada es un Bizum",[sale(),entra("Bizum",{category:"bizum"})],1950,1950,1950],
  [9,"la llegada es de la pareja",[sale(),entra("Aportacion pareja",{category:"hogar_aporte"})],1950,1950,1800],
  [10,"la llegada es una devolución",[sale(),entra("Devolución pedido")],1850,1850,1950],
  [11,"la llegada es de un tercero",[sale(),entra("Transferencia de Marta Vidal")],1950,1950,1950],
  [12,"él ya confirmó el ingreso",[sale(),entra(null,{catAckAt:1})],1950,1950,1950],
  [13,"la misma entrada que la 2",[sale(),entra()],1950,1800,1800],
  [14,"sale a un tercero, nombre y concepto",[sale(MARTA,{concept:PAGO}),entra()],1950,1950,1800],
  [15,"300 y la llegada es nómina",[sale(null,{amount:300}),entra("NOMINA SEGUNDA EMPRESA",{amount:-300})],2100,2100,2100],
  [16,"una salida y dos llegadas",[sale(),entra(),entra(null,{id:"e2"})],2100,2100,2100],
  [17,"banco y referencia",[sale(TR+" REF 148927"),entra()],1950,1800,1800],
  [18,"banco y razón social, sin perfil",[sale(TR+" BANK GMBH SUCURSAL ESPANA"),entra()],1950,1800,1800,false],
  [19,"banco, tercero en el concepto",[sale(TR,{concept:PAGO}),entra()],1950,1950,1800],
  [20,"banco, tercero en el concepto, sin perfil",[sale(TR,{concept:PAGO}),entra()],1950,1950,1800,false],
  [21,"banco, tercero en la nota",[sale(TR,{note:PAGO+" · SEPA"}),entra()],1950,1950,1800],
  [22,"banco, renombrado a un tercero",[sale(MARTA,{obName:TR}),entra()],1950,1950,1800],
  [23,"el nombre del banco lleva a un tercero",[sale(TR,{obName:TR+" MARTA VIDAL"}),entra()],1950,1950,1800],
  [24,"banco y titular",[sale(TR+" "+TITULAR),entra()],1950,1800,1800],
  [25,"sale a un tercero",[sale(MARTA),entra()],1950,1950,1800],
  [26,"llega de un tercero",[sale(),entra("TRANSFERENCIA DE MARTA VIDAL")],1950,1950,1950],
  [27,"sin beneficiario, tercero en el concepto",[sale("TRANSFERENCIA",{concept:PAGO}),entra()],1950,1950,1800],
  [28,"tercero en el concepto de la llegada",[sale(),entra(null,{concept:"Pago de Marta Vidal"})],1950,1950,1950],
  [29,"sin beneficiario, tercero en la nota",[sale("TRANSFERENCIA",{note:PAGO+" · SEPA"}),entra()],1950,1950,1800],
  [30,"sale a un tercero, sin perfil",[sale(MARTA),entra()],1950,1950,1800,false],
  [31,"tercero en el concepto, sin perfil",[sale("TRANSFERENCIA",{concept:PAGO}),entra()],1950,1950,1800,false],
  [32,"llega de un tercero, sin perfil",[sale(),entra("TRANSFERENCIA DE MARTA VIDAL")],1950,1950,1950,false],
  [33,"banco a secas",[sale(TR),entra()],1950,1800,1800],
  [34,"banco y tercero",[sale(TR+" MARTA VIDAL"),entra()],1950,1950,1800],
  [35,"titular con concepto libre",[sale(null,{concept:"Vacaciones"}),entra()],1950,1800,1800],
  [36,"anónimo del todo, sin perfil",[sale("TRANSFERENCIA"),entra()],1950,1800,1800,false],
  [37,"pareja buena, luego «no es un traspaso»",[sale(),entra()],1950,1800,1800],
  // Añadidas el 23/12/2026: salían peor que la publicada. Una inicial de más o de menos puede ser un familiar.
  [38,"sale a tu nombre con una inicial de más",[sale("TRANSFERENCIA A "+CON_INICIAL),entra()],1950,1950,1800],
  [39,"llega de tu nombre con una inicial de más",[sale("TRANSFERENCIA"),entra("TRANSFERENCIA DE "+CON_INICIAL)],1950,1950,1800],
  [40,"tu nombre lleva inicial y el de la salida no",[sale(),entra()],1950,1950,1800,CON_INICIAL],
  [41,"el título es el concepto copiado, con «transferencia a»",[sale(null,{concept:"TRANSFERENCIA A "+TITULAR}),entra()],1950,1950,1800],
];
const VETO=[2,17,18,20,30,31,34,36,37,38,39,40,41];
// Todo lo que enseñan Gastos e Inicio, para comparar entero y no solo la cifra de ingresos.
const pantallas=(c,s)=>JSON.stringify([c.monthBudgetStats(s,AHORA,null,s.settings.gTotalMode,c.budgetPeriodOf(s,AHORA)),c.dashboardBudgetStats(s)]);
const plan=(c,s)=>{ const p=c.planReparto(s,{}); return [p.entra/100,p.libre/100,p.gastado/100]; };

function suite(c){
  const fallos=[]; let filas=0;
  const caso=(n,fn)=>{ try{ fn(); }catch(e){ fallos.push(n+": "+e.message.split("\n").slice(0,6).join(" ")); } };
  for(const [n,k,movs,pub,debe,gastos,perfil] of TABLA) for(const ciclo of [false,true]) for(const modo of ["split","net"]){
    filas++;
    caso("fila "+n+" "+k+(ciclo?", ciclo ":", mes ")+modo,()=>{
      const s=estado(movs,ciclo,modo,perfil), antes=typeof pub==="object"?pub[ciclo?"ciclo":"mes"]:pub, gasto=n===10?0:100;
      const libre=x=>n===10?1810:x-140;
      assert.deepEqual(plan(publicada,s),[antes,libre(antes),gasto],"Plan publicado");
      assert.deepEqual(plan(c,s),[debe,libre(debe),gasto],"Plan");
      assert.equal(c.monthBudgetStats(s,AHORA,null,modo,c.budgetPeriodOf(s,AHORA)).income,gastos,"ingresos de Gastos");
      assert.equal(pantallas(c,s),pantallas(publicada,s),"Gastos e Inicio, como la publicada");
      if(VETO.indexOf(n)<0) return;
      const v=JSON.parse(JSON.stringify(Object.assign({},s,c.traspasoPropioNoPon(s,s.expenses.find(x=>x.id==="e"),AHORA))));
      assert.deepEqual(plan(c,v),[1950,1810,100],"tras «no es un traspaso»");
      assert.equal(c.monthBudgetStats(v,AHORA,null,modo,c.budgetPeriodOf(v,AHORA)).income,1950,"Gastos tras el veto");
      assert.equal(c.traspasosPropiosDe(v).size,0,"sin pareja tras el veto");
    });
  }
  assert.equal(filas,164);

  /* Fuera de la tabla: ni un texto que no sea de la lista cerrada quita el ingreso, esté en la casilla que esté. */
  const ajenos=["Marta Vidal",PAGO,"Pago","Luis Prueba Ejemplo","Nadia Prueba","Revolut","N26","CaixaBank","Alquiler","Issued credit transfer","Trade Republic Marta Vidal","M Vidal 123"];
  const igual=(n,movs,perfil)=>caso(n,()=>{ const s=estado(movs,false,"net",perfil);
    assert.deepEqual(plan(c,s),plan(publicada,s),"el Plan, como la publicada"); assert.equal(pantallas(c,s),pantallas(publicada,s)); });
  for(const perfil of [TITULAR,false]) for(const x of ajenos){
    for(const b of ["TRANSFERENCIA",TR,"Movimiento"]){
      igual("concepto «"+x+"» con "+b,[sale(b,{concept:x}),entra()],perfil);
      igual("nota «"+x+"» con "+b,[sale(b,{note:x+" · Transferencia emitida"}),entra()],perfil);
      igual("operación «"+x+"» con "+b,[sale(b,{note:"Transferencia · "+x}),entra()],perfil);
      igual("renombrada «"+x+"» con "+b,[sale(x,{obName:b}),entra()],perfil);
      igual("concepto «"+x+"» en la llegada con "+b,[sale(b),entra(null,{concept:x})],perfil);
    }
    igual("sale a «"+x+"»",[sale("TRANSFERENCIA A "+x),entra()],perfil);
    igual("sale a «"+x+"» y llega a tu nombre",[sale("TRANSFERENCIA A "+x),entra(TITULAR)],perfil);
    igual("el tercero en la salida anónima y tu nombre en la llegada, «"+x+"»",[sale("TRANSFERENCIA",{concept:x}),entra(TITULAR)],perfil);
  }
  igual("N26 detrás de tu banco es otro banco, no una referencia",[sale(TR+" N26"),entra()]);
  igual("N26 en la salida sin nombre",[sale("TRANSFERENCIA N26"),entra(TITULAR)]);
  igual("razón social sin el banco",[sale("TRANSFERENCIA A BANK GMBH"),entra()]);
  igual("a un número de cuenta, sin más",[sale("TRANSFERENCIA A ES12 0000 1111"),entra()]);
  igual("tu nombre como ordenante",[sale("TRANSFERENCIA DE "+TITULAR),entra()]);
  igual("renombrada a tu nombre, pero el banco dijo un tercero",[sale(MARTA,{obName:"TRANSFERENCIA A "+TITULAR}),entra()]);
  igual("tu nombre es solo el concepto de la salida",[sale(TITULAR,{concept:TITULAR}),entra()]);
  igual("tu nombre es solo el concepto de la llegada",[sale("TRANSFERENCIA"),entra(TITULAR,{concept:TITULAR})]);
  igual("el banco es solo el concepto de la salida",[sale("Trade Republic",{concept:"Trade Republic"}),entra()]);
  igual("un apellido repetido no tapa a un tercero",[sale(TR+" Luis Garcia Marta"),entra()],"Luis Garcia Garcia");
  igual("un nombre de una palabra no acredita",[sale("TRANSFERENCIA A NADIA"),entra()],"Nadia");
  igual("un nombre de una palabra detrás del banco tampoco",[sale(TR+" NADIA"),entra()],"Nadia");

  // La inicial, en cada casilla que se compara con tu nombre; y el título copiado, en cada pata y con y sin prefijo.
  igual("sale a tu nombre, llega de otro con inicial",[sale(),entra("TRANSFERENCIA DE "+CON_INICIAL)]);
  igual("inicial en el concepto de la llegada",[sale(),entra(null,{concept:CON_INICIAL})]);
  igual("inicial en el concepto de la salida a tu banco",[sale(TR,{concept:CON_INICIAL}),entra()]);
  igual("banco y tu nombre con inicial",[sale(TR+" "+CON_INICIAL),entra()]);
  igual("inicial al final",[sale("TRANSFERENCIA A "+TITULAR+" M."),entra()]);
  igual("un «de» de más",[sale("TRANSFERENCIA A Nadia de Prueba Ejemplo"),entra()]);
  igual("otra inicial",[sale("TRANSFERENCIA A Nadia L Prueba Ejemplo"),entra()],CON_INICIAL);
  igual("renombrada a tu nombre con inicial",[sale(CON_INICIAL,{obName:"TRANSFERENCIA A "+TITULAR}),entra()]);
  igual("renombrada a algo neutro, y el banco dijo tu nombre con inicial",[sale("TRANSFERENCIA",{obName:"TRANSFERENCIA A "+CON_INICIAL}),entra()]);
  igual("título copiado sin prefijo en la llegada",[sale("TRANSFERENCIA"),entra("TRANSFERENCIA DE "+TITULAR,{concept:TITULAR})]);
  igual("título copiado en la nota",[sale(null,{note:"TRANSFERENCIA A "+TITULAR+" · SEPA"}),entra()]);
  igual("título copiado sin el prefijo",[sale(null,{concept:TITULAR}),entra()]);
  igual("título copiado, el banco",[sale(TR,{concept:TR}),entra()]);
  igual("título copiado en la llegada",[sale("TRANSFERENCIA"),entra("TRANSFERENCIA DE "+TITULAR,{concept:"TRANSFERENCIA DE "+TITULAR})]);

  const propio=(n,movs,perfil)=>caso(n,()=>{ const s=estado(movs,false,"net",perfil);
    assert.deepEqual(plan(c,s),[1800,1660,100],"traspaso acreditado"); assert.equal(pantallas(c,s),pantallas(publicada,s)); });
  propio("tu nombre en la llegada y salida sin nombre",[sale("TRANSFERENCIA"),entra(TITULAR)]);
  propio("«Transferencia de» tu nombre en la llegada",[sale("PAGO TRANSFERENCIAS"),entra("TRANSFERENCIA DE "+TITULAR)]);
  propio("tu nombre en la llegada y salida con referencia",[sale("TRANSFERENCIA REF 148927"),entra(TITULAR)]);
  propio("«SEPA» y la referencia, sueltos en la nota",[sale(TR,{note:"SEPA · REF 148927"}),entra()]);
  propio("en «Otros», a tu banco",[sale("Traspaso a Trade Republic",{category:"otros"}),entra()]);
  propio("tu banco con S.A.U.",[sale("TRANSFERENCIA A TRADE REPUBLIC BANK S.A.U."),entra()]);
  propio("tu banco como acreedor, sin «transferencia a»",[sale("Trade Republic"),entra()]);
  propio("tu nombre con la nota que manda el banco",[sale(null,{note:"Vacaciones · Transferencia SEPA emitida"}),entra()]);
  propio("la llegada se llama «Ingreso»",[sale(),entra("Ingreso")]);
  propio("la misma inicial en los dos sitios",[sale("TRANSFERENCIA A Nadia M. Prueba Ejemplo REF 123"),entra()],CON_INICIAL);
  propio("la misma inicial, apellidos delante",[sale("TRANSFERENCIA A PRUEBA EJEMPLO NADIA M"),entra()],CON_INICIAL);
  propio("la misma inicial en la llegada",[sale("TRANSFERENCIA"),entra("TRANSFERENCIA DE "+CON_INICIAL)],CON_INICIAL);
  propio("título copiado, pero la llegada te nombra",[sale(null,{concept:"TRANSFERENCIA A "+TITULAR}),entra(TITULAR)]);
  propio("un apellido repetido",[sale(TR+" Luis Garcia Garcia"),entra()],"Luis Garcia Garcia");
  return fallos;
}

const fallos=suite(cargarMotor());
assert.deepEqual(fallos,[],fallos.length+" fallos:\n"+fallos.slice(0,20).join("\n"));

// Cada condición de la regla la vigila alguna fila: si se cae, esto se pone rojo.
const M8="08-motor-bank.js", MUTANTES=[
  ["17-plan-reparto.js",LINEA,"const propio=traspasoPropioDerivado(e,state);"],
  ["17-plan-reparto.js",LINEA,"const propio=false;"],
  [M8,"(mio?[sale[0]]:sale).every(limpio)&&","(mio||sale.every(limpio))&&"],
  [M8,"(mio?[sale[0]]:sale).every(limpio)&&","sale.every(limpio)&&"],
  [M8,"(mio?[sale[0]]:sale).every(limpio)&&",""],
  [M8,"entra.every(x=>x===\"ingreso\"||limpio(x))&&(mio","(mio"],
  [M8,"entra.every(x=>x===\"ingreso\"||limpio(x))&&(mio","entra.every(x=>x===\"ingreso\"||limpio(x))&&(false"],
  [M8,"entra.every(x=>x===\"ingreso\"||limpio(x))&&(mio","entra.every(limpio)&&(mio"],
  [M8,"titular.indexOf(\" \")>0&&palabras(sin(n))===palabras(recNorm(s.settings.profile.fullName))","traspasoDelTitular(titular,n)"],
  [M8,"titular.indexOf(\" \")>0&&palabras(","titular&&palabras("],
  [M8,"n.split(\" \").sort().join(\" \")","n"],
  [M8,"&&tuyo(benef)&&dado(sale,benef);","&&dado(sale,benef);"],
  [M8,"&&tuyo(benef)&&dado(sale,benef);","&&tuyo(benef);"],
  [M8,"(tuyo(n)||[n","(traspasoDelTitular(titular,n)||[n"],
  [M8,"const sin=n=>n.replace(TRASPASO_A_RE,\"\")","const sin=n=>n"],
  [M8,".replace(TRASPASO_DE_RE,\"\").replace(TRASPASO_COLA_RE,\"\");",".replace(TRASPASO_COLA_RE,\"\");"],
  [M8,"x.concept].concat(String(x.note||\"\").split(\" · \"))","x.concept]"],
  [M8,"x.concept].concat(String(x.note||\"\").split(\" · \"))","x.concept,String(x.note||\"\").split(\" · \")[0]]"],
  [M8,"||alBanco(benef)&&dado(sale,benef)","||alBanco(benef)"],
  [M8,"tuyo(n)&&dado(entra,n)","tuyo(n)"],
  [M8,"n===\"movimiento\"||n.indexOf(\"n26\")<0&&","n===\"movimiento\"||"],
  [M8,"[n,\"transf \"+n].some(","[n].some("],
  [M8,"n===\"ingreso\"||n===\"movimiento\"||traspasoTextoNeutro(\"\",n)));","true));"],
  [M8,"(?:bank|banco|","(?:banco|"],
];
let vivos=0;
for(const [modulo,de,a] of MUTANTES){
  const m=t=>{ t=t.replaceAll("\r\n","\n"); assert.equal(t.split(de).length,2,"mutante: no encuentro «"+de+"»"); return t.replace(de,()=>a); };
  m.modulo=modulo;
  if(!suite(cargarMotor(m)).length){ vivos++; console.error("VIVO:",de,"→",a); }
}
assert.equal(vivos,0,vivos+" mutantes vivos");
console.log("plan-traspaso-tabla: 164/164 filas y "+MUTANTES.length+" mutantes cazados");
