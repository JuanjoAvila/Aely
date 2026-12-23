diff --git a/src/modules/08-motor-bank.js b/src/modules/08-motor-bank.js
index f9dc5342c..6ffcb926e 100644
--- a/src/modules/08-motor-bank.js
+++ b/src/modules/08-motor-bank.js
@@ -4942,7 +4942,7 @@ function reciboCobro(s, f, y, m, st){
 }
 // ¿El banco ya había cobrado este recibo antes de esa fecha? El adelantado se cobró el mes anterior.
 function reciboCobradoAntes(st, fecha){ return st.paid && (st.adelantado || recDay(fecha)>st.day); }
-/* LO APUNTADO DESPUÉS DE QUE EL BANCO COBRE EL RECIBO ES OTRA COMPRA SI HAY UNA PISTA (23/12/2026, revisión). Con el cobro del 26 en el extracto,
+/* LO APUNTADO DESPUÉS DE QUE EL BANCO COBRE EL RECIBO ES OTRA COMPRA SI EL NOMBRE ES CORTO O HAY UNA PISTA (23/12/2026, revisión). Con el cobro del 26 en el extracto,
    en su prueba guardada o en la marca del mes, un apunte del 28 con el mismo nombre desaparecía de Gastos. Es la copia de ese
    cobro solo si lo dice un vínculo de `gemelos`, que viaja a la nube: la app unió ese cargo con ESTE apunte, él dijo «es el
    mismo» o borró la fila del banco (vínculo sin aviso). El de otro apunte no vale.
@@ -4966,12 +4966,11 @@ function reciboEsEseCobro(g, cobro){
 /* 1: es la copia de ese cobro. -1: él o la app lo unieron a otro cargo del banco, así que es otra compra. 0: no se sabe.
    SI FALTA UN DATO, COMO SIEMPRE (23/12/2026, revisión): él decía «es el mismo» y, como la prueba de antes no lleva la cuenta,
    su «Comunidad» pasaba a contar dos veces. Con cuatro letras o más es ese recibo, salvo que sea de otro
-   apunte; con un nombre corto (Luz, Gas, IBI) lo de siempre era contarlo, y con la duda sigue contando.
+   apunte; con un nombre corto (Luz, IBI), que antes nunca se juntaba, cuenta.
    SI SE CONTRADICEN, LO MISMO: dos móviles contestaron de cargos distintos y ninguno manda, así que los dos ven esa misma cifra.
    Y que el extracto enseñe dos cargos iguales no la cambia: el extracto no viaja y el otro móvil daría otra.
    SIN NINGUNA PISTA DE QUE SEA OTRA COMPRA, 2 (23/12/2026): apuntaba el 28 el «Agua» que el banco cobró el 26, o que él marcó
-   pagado, y contaba dos veces. Es ese pago, se llame «Agua» o «Luz»: las cuatro letras son por los textos del banco, y aquí ya se compara
-   la palabra entera (`reciboDichoAMano`), que «Gas» no es «Gasolina». */
+   pagado, y contaba dos veces. Con cuatro letras o más es ese pago, como siempre. */
 function reciboEsLaCopia(s, f, x, st){
   const id=reciboPagadoCon(st), q=id ? JSON.parse(id) : null, p=st.proof, clave=!st.bankTx && p && p.key || "";
   const tx=st.bankTx || (!p && st.expense ? {id:st.expense.extId,acc:st.expense.obAcc} : {});
@@ -4979,7 +4978,7 @@ function reciboEsLaCopia(s, f, x, st){
   const ref=clave && clave.indexOf(p.bank+"|"+p.date+"|")!==0 ? clave.slice(clave.indexOf("|")+1) : "";
   const cobro={ banco:q ? q[0] : expenseBankOf(x), cuenta:tx.acc || clave && fixedPaymentCuenta(s,p), ref:tx.id || ref, importe:q ? q[2] : x.amount,
     dia:q ? q[1] : String(x.date).slice(0,8)+String(st.day).padStart(2,"0"), clave:q ? keyOfExpenseLegacy({date:q[1],amount:q[2],merchant:q[3]}) : "" };
-  let copia=false, otra=false, ajeno=false, borrado=false, otroBorrado=false, suya=false, quiza=false, duda=false, dudaAjena=false, pista=false, contra=false;
+  let copia=false, otra=false, ajeno=false, borrado=false, otroBorrado=false, suya=false, quiza=false, duda=false, dudaAjena=false, pista=false;
   // Lleno, contando el sitio que reservan los cargos (`gemelosSinCargo`): el detalle de dos borrados puede haberse soltado.
   const corto=recNorm(f.name).length<4, lleno=(s.gemelos||[]).reduce(function(n,g){ return n+(g && g.at<0 ? 2 : 1); },0)>=GEMELOS_MAX-1;
   // De qué apunte es una fila marcada lo dice solo el vínculo de la importación. `possibleDupOf` no viaja, y con el registro lleno el vínculo se cae:
@@ -5018,29 +5017,23 @@ function reciboEsLaCopia(s, f, x, st){
     // Cada móvil borró uno, o con el registro lleno no se puede saber: su referencia no decide, que en el otro móvil puede ser la contraria.
     const sinRef=g.otraRef || lleno && !suyo && !deOtro, es=reciboEsEseCobro(sinRef ? Object.assign({},g,{bankRef:""}) : g, cobro);
     if(sinRef && es>0){ borrado=otroBorrado=true; return; }
-    if(suyo){ if(es===1) copia=true; else if(es<0) otra=true; else{ suya=true; if(!es || id) contra=true; if(es===2 && gemeloCargoDe(g).length>2) quiza=true; } }
+    if(suyo){ if(es===1) copia=true; else if(es<0) otra=true; else{ suya=true; if(es===2 && gemeloCargoDe(g).length>2) quiza=true; } }
     else if(es===1){ if(deOtro) ajeno=true; else borrado=true; }
     else if(es<0 && !deOtro && bankDeletionLegacyKey(g)===cobro.clave) otroBorrado=true;
     // Borró uno igual que no es ese. Con solo la marca del mes no hay cargo con que compararlo.
     if(es<0 && !deOtro && id && bankDeletionLegacyKey(g).indexOf(cobro.clave)===0) pista=true;
-    // Uno de otro banco o cuenta, del mismo día e importe: con un nombre corto basta para dudar, aunque el texto sea otro.
-    if(es<0 && !deOtro && bankDeletionLegacyKey(g).indexOf(cobro.dia+"|"+cobro.importe+"|")===0) contra=true;
     if(es===2){ if(deOtro) dudaAjena=true; else duda=true; }
     // El mismo cobro con su referencia, unido a otro apunte: solo falta la cuenta.
     if(es===2 && deOtro && cobro.ref && gemeloCargoDe(g)[2]===cobro.ref && bankDeletionLegacyKey(g)===cobro.clave) pista=true;
   });
   if(copia && !(otra && corto)) return 1;
-  if(corto ? otra || suya && contra : otra && !quiza) return -1;
+  if(corto ? otra || suya : otra && !quiza) return -1;
   // Un apunte que ya lleva la referencia de otro cargo no es el que él borró.
   if(ajeno || !suya && x.extId && cobro.ref && String(x.extId)!==String(cobro.ref)) return 0;
-  if(borrado && !(otroBorrado && corto)) return 1;
-  // Un nombre corto, con cualquier duda sobre qué cargo es, cuenta como siempre. Con solo la marca del mes no hay cargo con que comparar:
-  // que el día y el importe casen no es una duda.
-  if(corto && (contra || pista || borrado || dudaAjena || duda && id)) return 0;
-  if(duda && (suya || !dudaAjena)) return 1;
+  if(borrado && !(otroBorrado && corto) || duda && (suya || !dudaAjena) && !corto) return 1;
   // Que el cargo pueda ser de otro apunte no es una pista: los vínculos de antes no dicen el banco ni la referencia, y una cena de
   // 50 € unida a su cargo hacía contar dos veces el «Agua» de 50 € de esa semana.
-  return pista || suya ? 0 : 2;
+  return corto || pista || suya ? 0 : 2;
 }
 function reciboApuntadoAMano(s, f, y, m, today, st, filas){
   const p=st.proof, id=reciboPagadoCon(st);
