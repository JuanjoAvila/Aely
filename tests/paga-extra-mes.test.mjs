// LA PAGA EXTRA Y LOS ATRASOS DE CONVENIO NO DEVUELVEN MARGEN (cuadre contra el banco, 26/12/2026). El banco no siempre escribe
// «nómina», y en el mes natural 980 € de paga extra dejaban «te quedan» como el día 1. Tampoco abren otro ciclo ni son la nómina que
// espera el Plan. Los controles protegen lo contrario: una venta, un Bizum o una persona cualquiera cuentan como antes. Todo inventado.
import assert from "node:assert/strict";
import { EMPRESA, cifra, corre, dos, mov, noviembre } from "./helpers/banco-a-cifras.mjs";

const TALLER="TALLERES LAGO SL", IRENE="IRENE MAR SOL", FLUJO={flows:[{id:"f1",kind:"income",name:"HILATURAS DEL SUR",amount:1730.55,day:26,to:"unicaja"}]};
const llega=(eur,remit,contra,extra,otros)=>noviembre("U",[mov("U","2026-11-12",-eur,remit,contra)].concat(otros||[]),extra);
// 155 € de compras y 1.730,55 € de nómina. En la duda, en el mes vuelve a quedar el límite entero; en Mi ciclo no.
const SUELDO=eur=>cifra(155,dos(1730.55+eur)), DUDA=eur=>{ const c=SUELDO(eur); c.mes.quedan=1000; return c; };
// Si él le cambia la categoría, manda él: vuelve a quedar el límite entero también en Mi ciclo.
const RESTA=eur=>{ const c=DUDA(eur); c.ciclo.quedan=1000; return c; };
const dice=cat=>(A,s)=>Object.assign({},s,{expenses:s.expenses.map(e=>e.amount===-350?Object.assign({},e,{category:cat}):e)});
const casos={
  "R10a":[llega(980,"PAGA EXTRAORDINARIA "+EMPRESA,EMPRESA),SUELDO(980)],
  "R10b":[llega(412.3,"ATRASOS CONVENIO 2026",EMPRESA),SUELDO(412.3)],
  "el banco no dice quién la paga":[llega(1500,"PAGA EXTRA NAVIDAD EMPRESA ABETO SL"),SUELDO(1500)],
  "la paga una empresa que no había pagado nunca":[llega(980,"PAGA EXTRA",TALLER),SUELDO(980)],
  "una sociedad escrita con puntos":[llega(980,"PAGA EXTRA","TALLERES LAGO S.L."),SUELDO(980)],
  "sin SA, pero es quien paga la nómina":[llega(980,"PAGA EXTRA JULIO","HILATURAS DEL SUR"),SUELDO(980)],
  "200 € justos":[llega(200,"PAGA EXTRA",EMPRESA),SUELDO(200)],
  // Con la empresa apuntada en el Plan, Mi ciclo la tomaba por un ingreso de cada mes y también devolvía margen.
  "la empresa está en el Plan":[llega(980,"PAGA EXTRAORDINARIA "+EMPRESA,EMPRESA,FLUJO),SUELDO(980)],
  "la empresa está en el Plan, atrasos":[llega(412.3,"ATRASOS CONVENIO 2026",EMPRESA,FLUJO),SUELDO(412.3)],
  "la nómina ya ha llegado este mes":[llega(980,"PAGA EXTRA",EMPRESA,{},[mov("U","2026-11-20",-1730.55,"NOMINA "+EMPRESA,EMPRESA),mov("U","2026-11-21",20,"COMPRA TARJ. 5402XXXXXXXX7788 MERCADO SAUCE","MERCADO SAUCE")]),
    {mes:{gastado:175,quedan:825,entra:2710.55,libre:2535.55},ciclo:{gastado:20,quedan:980,entra:1730.55,libre:1710.55}}],
  // La racha compara cada mes cerrado con su límite: la misma cuenta que se vio con el mes abierto.
  "la racha del mes ya cerrado":[llega(980,"PAGA EXTRA",EMPRESA),SUELDO(980),(A,s)=>{
    const racha=n=>A.c.underBudgetStreak(Object.assign({},s,{budgetByMonth:{"2026-11":n}}),Date.parse("2026-12-02T10:00:00Z")).best;
    assert.equal(racha(155)+","+racha(154.99),"1,0","la racha"); return s; }],
  // Lo que no es sueldo, o no se sabe.
  "R10k1 una venta entre particulares":[llega(90,"TRANSFERENCIA DE "+IRENE+" EXTRA WALLAPOP",IRENE),cifra(155,1820.55,90)],
  "una venta grande":[llega(350,"TRANSFERENCIA DE "+IRENE+" EXTRA WALLAPOP",IRENE),DUDA(350)],
  "una venta a una empresa":[llega(350,"VENTA BICI PAGA EXTRA POR EL CASCO",TALLER),DUDA(350)],
  "la factura de un extra":[llega(350,"FACTURA 14 HORAS EXTRA",TALLER),DUDA(350)],
  "atrasos del alquiler":[llega(350,"ATRASOS ALQUILER",TALLER),DUDA(350)],
  "un Bizum":[llega(350,"BIZUM DE "+IRENE+" PAGA EXTRA",IRENE),DUDA(350)],
  "un Bizum sin nombre":[llega(350,"BIZUM PAGA EXTRA"),DUDA(350)],
  "una persona":[llega(350,"PAGA EXTRA",IRENE),DUDA(350)],
  "una persona, solo en el concepto":[llega(350,"TRANSFERENCIA DE "+IRENE+" PAGA EXTRA"),DUDA(350)],
  "menos de 200 €":[llega(150,"PAGA EXTRA",EMPRESA),cifra(155,1880.55,150)],
  "él dice que es un Bizum":[llega(350,"PAGA EXTRA",EMPRESA),RESTA(350),dice("bizum")],
  "él dice que es otra cosa":[llega(350,"PAGA EXTRA",EMPRESA),RESTA(350),dice("otros")],
  // Se mira sin el widget, que no resta de lo gastado ninguna devolución que entre como «ingreso», y luego se sigue sin ella.
  "algo devuelto":[llega(250,"DEVOLUCION PAGA EXTRA "+EMPRESA,EMPRESA,{},[mov("U","2026-11-05",300,"COMPRA TARJ. 5402XXXXXXXX7788 MUEBLES PINAR","MUEBLES PINAR")]),cifra(455,1730.55),(A,s)=>{
    const b=A.c.dashboardBudgetStats(s);
    assert.equal(b.gastado+","+b.remaining,"205,795","algo devuelto baja lo gastado"); return Object.assign({},s,{expenses:s.expenses.filter(e=>e.amount!==-250)}); }],
};
// Como lo escriben las empresas, sin decir quiénes son.
["PAGA EXTRA NAVIDAD","PAGA EXTRAORDINARIA DE VERANO","PAGAS EXTRAS 2026","PAGO PAGA EXTRA DICIEMBRE","PAGA EXTRA BENEFICIOS","TRANSFERENCIA INMEDIATA PAGA EXTRA","ATRASOS DE CONVENIO",
  "ATRASOS DEL CONVENIO COLECTIVO 2025-2026"].forEach(x=>{ casos[x]=[llega(640,x),SUELDO(640)]; });

const G="04-tab-gastos.js", M="08-motor-bank.js";
corre(casos,[
  ["R10a",M,"        if(esNomina(e,flows)||esPagaExtra(e,state)){","        if(esNomina(e,flows)){"],
  ["R10a",M,"(esNomina(e,flows)||esPagaExtra(e,state)));","esNomina(e,flows));"],
  ["la empresa está en el Plan",M,"(esPagaExtra(e,state)||!ingresoRecurrenteDeCiclo(e,state,cicloInc))","!ingresoRecurrenteDeCiclo(e,state,cicloInc)"],
  ["la racha del mes ya cerrado","01-i18n.js","(esNomina(e,flows)||esPagaExtra(e,state))","esNomina(e,flows)"],
  ["PAGAS EXTRAS 2026",G,"\\bpagas? extra(","\\bpaga extra("],
  ["PAGAS EXTRAS 2026",G,"extra(s|ordinarias?)?","extra(ordinarias?)?"],
  ["R10a",G,"extra(s|ordinarias?)?","extras?"],
  ["R10b",G,"|\\batrasos (del? )?convenio\\b",""],
  ["atrasos del alquiler",G,"|\\batrasos (del? )?convenio\\b","|\\batrasos\\b"],
  ["la factura de un extra",G,"\\bpagas? extra(","\\bextra("],
  ["ATRASOS DE CONVENIO",G,"(del? )?convenio","(del )?convenio"],
  ["ATRASOS DEL CONVENIO COLECTIVO 2025-2026",G,"(del? )?convenio","(de )?convenio"],
  ["menos de 200 €",M,"if(flows && v<=-200 && ","if(flows && v<0 && "],
  ["200 € justos",M,"if(flows && v<=-200 && ","if(flows && v<-200 && "],
  ["él dice que es otra cosa",G,"if(e.category!==\"ingreso\"||!PAGA","if(!PAGA"],
  ["un Bizum sin nombre",G,"\\b(bizum|ventas?)\\b","\\b(ventas?)\\b"],
  ["una venta a una empresa",G,"\\b(bizum|ventas?)\\b","\\b(bizum)\\b"],
  ["algo devuelto",G,"||esDevolucionDeCompra(e,state)) return false;\n  const quien",") return false;\n  const quien"],
  ["PAGA EXTRA NAVIDAD",G,"return !quien||","return "],
  ["PAGA EXTRA NAVIDAD",G,"(pago|navidad|","(pago|"],
  ["PAGAS EXTRAS 2026",G,"return !quien||","return "],
  ["la paga una empresa que no había pagado nunca",G,"return !quien||!debenPersonaFisica(","return !quien||!(x=>1)("],
  ["una persona",G,"return !quien||!debenPersonaFisica(","return !quien||!(x=>0)("],
  ["una sociedad escrita con puntos",G,".replace(/\\b([sc]) ([albcp])\\b/g,\"$1$2\"))\n    ||(state",")\n    ||(state"],
  ["sin SA, pero es quien paga la nómina",G,"&&sueldoPagador(x)===quien;","&&false;"],
  ["una persona",G,"&&sueldoPagador(x)===quien;",";"],
]);
console.log("✓ La paga extra: "+Object.keys(casos).length+" casos del extracto a Inicio, Gastos, Plan, widget, racha y otro móvil");
