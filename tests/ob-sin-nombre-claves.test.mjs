// #342 (01/12/2026): las filas de Trade Republic por Enable Banking salen como «Movimiento».
// Antes de inventar un nombre hay que saber qué campos manda el banco en ESAS filas. El servidor
// registra solo los nombres de los campos (nunca valores) y no toca el comercio: «Movimiento» es la
// identidad de una fila sin ext_id (clave día|importe|comercio, gemelos y traspasos propios).
// Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { transformSync } from "esbuild";

const src=fs.readFileSync(new URL("../supabase/functions/_shared/enablebanking.ts",import.meta.url),"utf8");
const E=await import("data:text/javascript;base64,"+Buffer.from(transformSync(src,{loader:"ts",format:"esm"}).code).toString("base64"));
const sync=fs.readFileSync(new URL("../supabase/functions/bank-sync/index.ts",import.meta.url),"utf8").replaceAll("\r\n","\n");
// Las funciones del log, sacadas del fuente real de bank-sync con el mapTransaction de verdad.
const ini=sync.indexOf("function obLogBank("), fin=sync.indexOf("\nfunction obReadFailureCode(");
const logs=[];
const B=new Function("mapTransaction","console",transformSync(sync.slice(ini,fin),{loader:"ts"}).code+"\nreturn {clavesSinNombre:typeof clavesSinNombre==='function'?clavesSinNombre:null,logFilasSinNombre:typeof logFilasSinNombre==='function'?logFilasSinNombre:null};")
  (E.mapTransaction,{log:x=>logs.push(x)});
let n=0; const test=(t,fn)=>{ fn(); n++; console.log("  ok "+t); };

const SIN_NOMBRE={booking_date:"2026-11-30",transaction_amount:{amount:"2050.00",currency:"EUR"},credit_debit_indicator:"CRDT",
  status:"BOOK",bank_transaction_code:{description:"Transfer",code:""},remittance_information:[],reference_number:"REF-INVENTADA-1",debtor:{name:""}};

test("una fila sin nombre devuelve sus campos con algo dentro, sin valores",()=>{
  assert.equal(typeof B.clavesSinNombre,"function","clavesSinNombre existe en bank-sync");
  const c=B.clavesSinNombre(SIN_NOMBRE);
  assert.deepEqual(c,["bank_transaction_code.description","booking_date","credit_debit_indicator","reference_number","status","transaction_amount.amount","transaction_amount.currency"]);
  const txt=JSON.stringify(c);
  for(const v of ["2050","REF-INVENTADA","Transfer","2026-11-30"]) assert.ok(!txt.includes(v),"no sale el valor "+v);
});
test("un nombre de campo que no es de esquema sale como «otra»",()=>{
  const antes=logs.length; B.logFilasSinNombre("ING",[{...SIN_NOMBRE,"ES00 INVENTADO 12":"x",extra:{"Ana Ejemplo":"x"}}]);
  const l=logs.splice(antes)[0]; assert.ok(!/ES00|INVENTADO|Ana/.test(l),l); assert.ok(JSON.parse(l).claves.includes("otra")&&JSON.parse(l).claves.includes("booking_date"));
});
test("el comercio sigue siendo «Movimiento»: la identidad de la fila no cambia",()=>{
  assert.equal(E.mapTransaction(SIN_NOMBRE).merchant,"Movimiento");
  assert.equal(E.mapTransaction({...SIN_NOMBRE,bank_transaction_code:{description:"Interest"}}).merchant,"Movimiento");
});
test("una fila con nombre no se registra",()=>{
  assert.equal(B.clavesSinNombre({...SIN_NOMBRE,debtor:{name:"Ana Ejemplo"}}),null);
  assert.equal(B.clavesSinNombre({...SIN_NOMBRE,remittance_information:["Intereses noviembre"]}),null);
  assert.equal(B.clavesSinNombre(null),null);
});
test("bank-sync lo registra en la lectura diaria, con banco de lista cerrada y sin valores",()=>{
  assert.ok(!/clavesSinNombre[^\n]*from "/.test(sync),"sin import nuevo: los arneses inyectan una lista cerrada");
  B.logFilasSinNombre("Trade Republic",[SIN_NOMBRE,{...SIN_NOMBRE,debtor:{name:"Ana Ejemplo"}}]);
  B.logFilasSinNombre("Banco Raro SL",[SIN_NOMBRE]);
  B.logFilasSinNombre("Trade Republic",[{...SIN_NOMBRE,debtor:{name:"Ana Ejemplo"}}]);
  assert.equal(logs.length,2,"sin filas anónimas no se escribe nada");
  const l=JSON.parse(logs[0]);
  assert.deepEqual([l.ev,l.bank,l.filas,l.de],["ob_sin_nombre","Trade Republic",1,2]);
  assert.equal(JSON.parse(logs[1]).bank,"banco","un nombre fuera de la lista no sale");
  assert.ok(!logs.join("").includes("REF-INVENTADA")&&!logs.join("").includes("Ana"));
  assert.match(sync,/row\.transactions = \(tx\.transactions \|\| \[\]\)\.map\(mapTransaction\);\n\s*logFilasSinNombre\(link\?\.aspsp_name, tx\.transactions \|\| \[\]\);/);
});
console.log("ob-sin-nombre-claves: "+n+" casos PASS");
