// CON LA APP EN INGLÉS LAS CIFRAS VAN EN FORMATO INGLÉS (auditoría de Recibos, P2-10).
// Antes salía «1.234,56 €» junto a textos en inglés. Una sola fuente (`NF`/`NF0` en 00-core) decide
// miles y decimales para toda la app; el símbolo se queda detrás en los tres idiomas.
// Y la otra mitad, que es la que no se puede romper: en español y en catalán no cambia ni un
// carácter, y lo que se precarga en un campo o se teclea se sigue leyendo como el mismo número.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8");
const order=JSON.parse(source("src/build-order.json"));
const c=loadPureLogic(source("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>source("src/modules/"+f)).join("\n")));
const en=(lang,expr)=>{ vm.runInContext("CURLANG="+JSON.stringify(lang),c); try{ return vm.runInContext(expr,c); } finally{ vm.runInContext('CURLANG="es"',c); } };
const plano=x=>JSON.parse(JSON.stringify(x));
let n=0;
function caso(nombre,fn){ fn(); n++; console.log("PASS "+nombre); }

// El ayudante va detrás del corte de `loadPureLogic`: se carga aparte, con los formateadores de verdad.
vm.runInContext(source("src/modules/16-help-assistant.js"),c);
caso("«Pregúntame» dice los céntimos como Inicio y solo redondea la previsión de fin de mes",()=>{
  const dice=(lang,intent,snap,bank)=>en(lang,"helpFormatVars(helpAnswerFromSnap("+JSON.stringify(intent)+","+JSON.stringify(snap)+","+JSON.stringify(bank||null)+").vars)");
  for(const [lang,x] of [["es","289,80 €"],["en","289.80 €"],["ca","289,80 €"]]){
    const queda=dice(lang,"budget_left",{budget:600,remaining:289.8});
    assert.equal(queda.x,x,lang); assert.equal(queda.b,"600 €",lang);
    assert.equal(dice(lang,"budget_left",{budget:600,remaining:-289.8}).x,x,lang);
    assert.equal(dice(lang,"next_bills",{pendingCount:2,pendingTotal:289.8}).x,x,lang);
    assert.equal(dice(lang,"account_balance",{balances:{sabadell:289.8},balanceCounts:{sabadell:1}},"sabadell").x,x,lang);
    assert.equal(dice(lang,"end_of_month",{mainProjected:289.8,mainBank:"Sabadell"}).x,"290 €",lang);
  }
});

caso("español y catalán: el formato de siempre, carácter a carácter",()=>{
  for(const lang of ["es","ca"]){
    assert.equal(en(lang,"eur(1234.56)"),"1.234,56 €",lang);
    assert.equal(en(lang,"eur(-1426.2)"),"-1.426,20 €",lang);
    assert.equal(en(lang,"eur(0)"),"0,00 €",lang);
    assert.equal(en(lang,"eur0(193993.44)"),"193.993 €",lang);
    assert.equal(en(lang,"eur0(1912)"),"1.912 €",lang);
    assert.equal(en(lang,"NF.format(4.5)"),"4,50",lang);
    assert.deepEqual(plano(en(lang,"eurParts(-1234.5)")),{sign:"-",ent:"1.234",dec:"50",sep:",",sym:"€"},lang);
    assert.equal(en(lang,"numDecSep()"),",",lang);
    assert.equal(en(lang,"numPadDecSep()"),",",lang);
  }
});
caso("inglés: miles con coma, decimales con punto y el símbolo detrás",()=>{
  assert.equal(en("en","eur(1234.56)"),"1,234.56 €");
  assert.equal(en("en","eur(-1426.2)"),"-1,426.20 €");
  assert.equal(en("en","eur(0)"),"0.00 €");
  assert.equal(en("en","eur0(193993.44)"),"193,993 €");
  assert.equal(en("en","eur0(1912)"),"1,912 €");
  assert.equal(en("en","NF.format(4.5)"),"4.50");
  assert.deepEqual(plano(en("en","eurParts(-1234.5)")),{sign:"-",ent:"1,234",dec:"50",sep:".",sym:"€"});
  assert.equal(en("en","numDecSep()"),".");
  assert.equal(en("en","numPadDecSep()"),".");
});
caso("la cifra partida vuelve a dar la entera en los tres idiomas",()=>{
  for(const lang of ["es","en","ca"]) for(const v of [0,0.05,7,999.99,1000,1234567.8,-42.1]){
    const p=en(lang,"eurParts("+v+")");
    assert.equal(p.sign+p.ent+p.sep+p.dec+" "+p.sym,en(lang,"eur("+v+")"),lang+" "+v);
  }
});
caso("con el ojo puesto no se escapa ninguna cifra, tampoco en inglés",()=>{
  for(const lang of ["es","en"]){
    assert.equal(en(lang,"DISP.oculto=true; try{ eur(1234.56)+'|'+eur0(9)+'|'+eurParts(5).ent; } finally{ DISP.oculto=false; }"),"•••• €|•••• €|••••",lang);
  }
});
caso("lo tecleado se lee igual con punto o con coma, en cualquier idioma",()=>{
  for(const lang of ["es","en","ca"]){
    assert.equal(en(lang,"parseNumPadRaw('12,5')"),12.5,lang);
    assert.equal(en(lang,"parseNumPadRaw('12.5')"),12.5,lang);
    // El teclado escribe el separador del idioma y no deja poner dos.
    const sep=en(lang,"numPadDecSep()");
    assert.equal(en(lang,"applyNumPadKey('12',numPadDecSep(),numPadDecSep())"),"12"+sep,lang);
    assert.equal(en(lang,"applyNumPadKey('12.5',',',numPadDecSep())"),"12.5",lang);
    assert.equal(en(lang,"parseNumPadRaw(applyNumPadKey(applyNumPadKey('12',numPadDecSep(),numPadDecSep()),'5',numPadDecSep()))"),12.5,lang);
    // Un importe precargado en un campo (editar un gasto) vuelve a ser el mismo número.
    assert.equal(en(lang,"parseFloat(String(1234.5).replace('.',numDecSep()).replace(',','.'))"),1234.5,lang);
    assert.equal(en(lang,"parseAccountShare(String(33.5).replace('.',numDecSep()))"),33.5,lang);
  }
});
// 26/12/2026: el tope contaba enteros y decimales juntos y un saldo de seis cifras perdía el último céntimo sin avisar.
caso("el teclado deja escribir los céntimos de un importe grande",()=>{
  for(const lang of ["es","en","ca"]){
    const escribe=(txt,desde="")=>en(lang,"(function(){var r="+JSON.stringify(desde)+",s=numPadDecSep();"+JSON.stringify(txt)+".split('').forEach(function(c){r=applyNumPadKey(r,c===','?s:c,s);});return parseNumPadRaw(r);})()");
    for(const [txt,n] of [["176328,11",176328.11],["100000,55",100000.55],["1234567,89",1234567.89],["99999,99",99999.99],["12,50",12.5],["2,375",2.375],["1,08345",1.08345],
      ["12345678",1234567],["1234567,891",1234567.89],["176328,119",176328.11],["0,05",0.05]]) assert.equal(escribe(txt),n,lang+" "+txt);
    assert.equal(escribe("28,11","-1763"),-176328.11,lang+": el signo no gasta cifra");
  }
});
// Diseño 235 (DIS-10): la ficha Modificar enseñaba «12,5». Se precarga con dos decimales si los
// tiene y sin ellos si es entero; y lo precargado se lee como el mismo número, así que abrir la
// ficha sin tocar nada no cuenta como cambio (el guardado compara números, ver `saveEdit`).
caso("el importe de la ficha Modificar: «12,50», «12» y «0,10», y vuelve a ser el mismo número",()=>{
  for(const lang of ["es","en","ca"]){
    const sep=lang==="en"?".":",";
    for(const [x,txt] of [[12.5,"12"+sep+"50"],[12,"12"],[0.1,"0"+sep+"10"],[-12.5,"12"+sep+"50"],[1234.56,"1234"+sep+"56"],[3.999,"3"+sep+"999"],[12.345,"12"+sep+"345"],[1.005,"1"+sep+"005"],[-7.125,"7"+sep+"125"],[99.999,"99"+sep+"999"]]){
      assert.equal(en(lang,"montoEditable("+x+")"),txt,lang+" "+x);
      // Más de dos decimales (el cambio de una divisa) se precargan TAL CUAL: redondearlos hacía que guardar la ficha
      // sin tocar el importe lo reescribiera y borrara origAmount/origCur (revisión de dinero 235, NO-GO leve).
      const v=Math.abs(x);
      assert.equal(en(lang,"parseNumPadRaw(montoEditable("+x+"))"),v,lang+" "+x+" se relee igual");
      assert.equal(en(lang,"parseFloat(String(montoEditable("+x+")).replace(',','.'))"),v,lang+" "+x+" como lo lee saveEdit");
    }
  }
});
console.log("cifras-por-idioma: "+n+" casos");
