// PASAR DINERO A LA CUENTA DE LOS DOS NO ES GASTAR (cuadre contra el banco, 26/12/2026). El banco la nombra por sus titulares
// («PEDRO SOTO LUNA Y NURIA CAMPO VEGA»): lo que salía contaba como gasto y lo que llegaba, como ingreso del Plan.
// Lo que protege esta prueba son los controles: con cualquier duda, se queda como estaba. Todo inventado.
import { TITULAR as T, cifra, corre, mov, noviembre } from "./helpers/banco-a-cifras.mjs";

const PEDRO="PEDRO SOTO LUNA", DOS=PEDRO+" Y "+T, EUR=275.5;
const o=(x,k,si)=>x&&k in x?x[k]:si;
const sale=(quien,x)=>mov("D",o(x,"dia","2026-11-04"),o(x,"eur",EUR),o(x,"remit","TRANSFERENCIA A "+quien),quien,o(x,"codigo"));
const llega=(quien,x)=>mov(o(x,"a","J"),o(x,"dia","2026-11-04"),-o(x,"eur",EUR),o(x,"remit","TRANSFERENCIA DE "+quien),quien,o(x,"codigo"));
const tres=(movs,extra)=>noviembre("DFJ",movs,extra), sinConjunta=movs=>noviembre("DF",movs);
// 155 € de compras y 1.730,55 € de nómina. En la duda sale en Gastos y entra en el Plan: lo libre es lo mismo.
const TUYO=cifra(155,1730.55), DUDA=cifra(430.5,2006.05), GASTO=cifra(430.5,1730.55);
const aF={a:"F"}, casos={
  "R9a":[tres([sale(DOS),llega(T)]),TUYO],
  "R9b":[noviembre("UO",[mov("U","2026-11-06",310,"TRANSFERENCIA A FAVOR DE "+T+" / "+PEDRO,T+" / "+PEDRO),mov("O","2026-11-09",-310,"TRANSFERENCIA DE "+T,T)]),TUYO],
  "R9c":[tres([sale(T+" Y OTRO",{dia:"2026-11-10",eur:128}),llega(T,{dia:"2026-11-10",eur:128})]),TUYO],
  // Lo que sale de verdad.
  "R9k1 a su hermano":[sinConjunta([sale("MARCO CAMPO VEGA")]),GASTO],
  "R9k2 a su hermano, y llega lo mismo suyo":[sinConjunta([sale("MARCO CAMPO VEGA"),llega(T,aF)]),DUDA],
  "R9k3 Bizum a una prima":[noviembre("U",[mov("U","2026-11-11",45,"BIZUM A LUCIA CAMPO VEGA CENA","LUCIA CAMPO VEGA")]),cifra(200,1730.55)],
  "R9k4 al casero, con los dos en el concepto":[sinConjunta([sale("INMOBILIARIA FRESNO",{remit:"ALQUILER NOVIEMBRE "+T+" Y "+PEDRO}),llega(T,aF)]),DUDA],
  "R9k5 a su hermano y su cuñada":[sinConjunta([sale("MARCO CAMPO VEGA Y EVA RIO SANZ"),llega(T,aF)]),DUDA],
  // La otra persona también pone dinero: es un ingreso y no hace dudar de lo tuyo.
  "Pedro pone lo mismo":[tres([sale(DOS),llega(T),llega(PEDRO)]),cifra(155,2006.05)],
  "Pedro pone 350":[tres([sale(DOS),llega(T),llega(PEDRO,{eur:350})]),cifra(155,2080.55)],
  "Pedro pone lo mismo dos días después":[tres([sale(DOS),llega(T),llega(PEDRO,{dia:"2026-11-06"})]),cifra(155,2006.05)],
  "la conjunta también es de gasto diario":[(k=>{ k.cuentas.J=Object.assign({},k.cuentas.J,{uso:"ambos"}); return k; })(tres([sale(DOS),llega(T)])),TUYO],
  // Como nombran los bancos la salida y la llegada.
  "sin acreedor, «transferencia a»":[tres([sale(null,{remit:"TRANSFERENCIA A "+DOS,codigo:"TRANSFERENCIA SEPA"}),llega(T)]),TUYO],
  "sin ordenante, «transferencia de»":[tres([sale(DOS),llega(null,{remit:"TRANSFERENCIA DE "+T})]),TUYO],
  "con motivo":[tres([sale(DOS,{remit:"APORTACION NOVIEMBRE"}),llega(T)]),TUYO],
  "a tres días":[tres([sale(DOS),llega(T,{dia:"2026-11-07"})]),TUYO],
  // La duda.
  "el concepto de la salida son los nombres":[tres([sale(DOS,{remit:DOS,codigo:"TRANSFERENCIA SEPA"}),llega(T)]),DUDA],
  "el concepto de la llegada es su nombre":[tres([sale(DOS),llega(T,{remit:T,codigo:"TRANSFERENCIA SEPA"})]),DUDA],
  "los nombres y un motivo, sin acreedor":[tres([sale(null,{remit:DOS+" LUZ NOVIEMBRE"}),llega(T)]),DUDA],
  "llega sin nombre":[tres([sale(DOS),llega(null,{remit:null})]),DUDA],
  "llega con una inicial de más":[tres([sale(DOS),llega("NURIA M CAMPO VEGA")]),DUDA],
  "llega de Pedro":[tres([sale(DOS),llega(PEDRO)]),DUDA],
  "va a los dos con una inicial de más":[tres([sale(PEDRO+" Y NURIA M CAMPO VEGA"),llega(T)]),DUDA],
  "solo el nombre de pila del otro":[tres([sale(T+" Y PEDRO"),llega(T)]),DUDA],
  "a una empresa":[tres([sale(T+" Y PROYECTOS LAGO SL"),llega(T)]),DUDA],
  "a una empresa, con puntos":[tres([sale(T+" Y PROYECTOS LAGO S.L."),llega(T)]),DUDA],
  "a una comunidad de bienes":[tres([sale(T+" Y "+PEDRO+" C.B."),llega(T)]),DUDA],
  "a su nombre solo, y Pedro pone lo mismo":[tres([sale(T),llega(T),llega(PEDRO)]),cifra(430.5,2281.55)],
  "llegan dos, una sin nombre":[tres([sale(DOS),llega(T),llega(null,{remit:null})]),cifra(430.5,2281.55)],
  "llegan dos, una a otro banco":[tres([sale(DOS),llega(T),llega("LAURA NIDO PAZ",aF)]),cifra(430.5,2281.55)],
  "salen dos y llega una":[tres([sale(DOS),sale(DOS,{dia:"2026-11-05"}),llega(T)]),cifra(706,2006.05)],
  "a cuatro días":[tres([sale(DOS),llega(T,{dia:"2026-11-08"})]),DUDA],
  "un céntimo de más":[tres([sale(DOS),llega(T,{eur:275.51})]),cifra(430.5,2006.06)],
  "no llega a ningún banco suyo":[tres([sale(DOS)]),GASTO],
  "sin nombre en Perfil":[tres([sale(DOS),llega(T)],{titular:""}),DUDA],
  "una palabra en Perfil":[tres([sale(PEDRO+" Y NURIA"),llega("NURIA")],{titular:"NURIA"}),DUDA],
  "dijo que no es un traspaso":[tres([sale(DOS),llega(T)]),DUDA,(A,s)=>Object.assign({},s,A.c.traspasoPropioNoPon(s,s.expenses.find(e=>e.amount===EUR),A.ms))],
};
// Los nombres que junta cada banco, a su manera.
[T+" Y/O "+PEDRO,T+" E IRENE MAR SOL","PERE SOLER MAS I "+T,T+" O "+PEDRO,T+"/"+PEDRO,T+" & "+PEDRO,T+"+"+PEDRO,"SOTO LUNA, PEDRO; CAMPO VEGA, NURIA",T+", "+PEDRO,
  T+" Y OTROS","OTRA Y "+T,DOS+" Y EVA RIO SANZ","Pedro Soto Luna y Nuria Campo Vega",DOS+" REF 48213"].forEach(n=>{ casos[n]=[tres([sale(n),llega(T)]),TUYO]; });

const F="08-motor-bank.js";
corre(casos,[
  ["R9a",F,"if(conj||aNombreDelTitular(s,o)) return true;","if(aNombreDelTitular(s,o)) return true;"],
  ["R9a",F,"if(conj||traspasoSeguro(s,o,e,titular))","if(traspasoSeguro(s,o,e,titular))"],
  ["llega con una inicial de más",F,"orden(sin(nombre(e),TRASPASO_DE_RE))!==yo||",""],
  ["el concepto de la salida son los nombres",F,"||!TRASPASO_A_RE.test(n)&&recNorm(o.note).indexOf(n)===0",""],
  ["sin acreedor, «transferencia a»",F,"!TRASPASO_A_RE.test(n)&&",""],
  ["a su nombre solo, y Pedro pone lo mismo",F,"return otros.length>0&&","return "],
  ["R9k5 a su hermano y su cuñada",F,"otros.length<quien.length&&",""],
  ["solo el nombre de pila del otro",F,"/^otr[oa]s?$| /.test(x)&&",""],
  ["a una empresa",F,"&&debenPersonaFisica(x.replace(","&&!!(x.replace("],
  ["a una empresa, con puntos",F,"([sc]) ([albcp])","(c) ([albcp])"],
  ["a una comunidad de bienes",F,"([sc]) ([albcp])","(s) ([albcp])"],
  [T+" Y/O "+PEDRO,F,"\\sy\\/o\\s|",""],
  [T+" E IRENE MAR SOL",F,"\\s[yeio]\\s","\\s[yio]\\s"],
  ["PERE SOLER MAS I "+T,F,"\\s[yeio]\\s","\\s[yeo]\\s"],
  [T+" O "+PEDRO,F,"\\s[yeio]\\s","\\s[yei]\\s"],
  [T+"/"+PEDRO,F,"[\\/;&+]/i","[;&+]/i"],
  [T+" & "+PEDRO,F,"[\\/;&+]/i","[\\/;+]/i"],
  [T+"+"+PEDRO,F,"[\\/;&+]/i","[\\/;&]/i"],
  ["SOTO LUNA, PEDRO; CAMPO VEGA, NURIA",F,"[\\/;&+]/i","[\\/&+]/i"],
  [T+", "+PEDRO,F,"if(quien.length<2) quien=",""],
  ["Pedro pone lo mismo",F,"return !conj||x===e||","return true||"],
  ["llegan dos, una sin nombre",F,"n===\"movimiento\"||n===\"ingreso\"||traspasoTextoNeutro(titular,n);","false;"],
  ["llegan dos, una a otro banco",F,"expenseBankOf(x)!==expenseBankOf(e)||",""],
]);
console.log("✓ La cuenta de los dos: "+Object.keys(casos).length+" casos del extracto a Inicio, Gastos, Plan, widget y otro móvil");
