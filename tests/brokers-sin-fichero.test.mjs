// BRÓKERS SIN FICHERO (01/12/2026): «todo como TR y MyInvestor logueando, sin csv ni excels».
// Cada bróker que la app conoce entra con su cuenta; el único que sigue por fichero es Revolut, y
// es a la fuerza: su parte de inversión no tiene conexión posible (ni Open Banking ni API).
// Aquí se vigila que no vuelva una tarjeta de fichero para otro bróker y que ningún texto mande a
// alguien a subir el CSV de un bróker que se conecta con login.
import assert from "node:assert/strict";
import fs from "node:fs";

const core=fs.readFileSync("src/modules/00-core.js","utf8");
const i18n=fs.readFileSync("src/modules/01-i18n.js","utf8");
const v05=fs.readFileSync("src/modules/05-dialogs-inv.js","utf8");
const hojas=fs.readFileSync("src/lazy/importar-broker.js","utf8");   // las dos pantallas van aparte del index (28/12/2026)
const v06=fs.readFileSync("src/modules/06-sync-brokers.js","utf8");
const v10=fs.readFileSync("src/modules/10-app-components.js","utf8");
const cut=(s,a,b)=>{ const i=s.indexOf(a), j=s.indexOf(b,i); assert.ok(i>=0&&j>i,"no encuentro "+a); return s.slice(i,j); };

// 1) Fichero solo para Revolut.
const cards=Function(cut(v05,"var BROKER_FILE_CARDS=","/* Importar el fichero de Revolut")+"return BROKER_FILE_CARDS;")();
assert.deepEqual(Object.keys(cards),["revolut"],"solo Revolut entra por fichero");
const usos=[...v10.matchAll(/createElement\(BrokerImport,\{([^}]*)\}/g)].map(m=>m[1]);
assert.ok(usos.length>=1,"la ficha de Revolut sigue montando su importador");
for(const u of usos) assert.equal(/\bent:/.test(u),false,"BrokerImport solo se monta para Revolut: "+u);
const firma=hojas.match(/function BrokerImportHoja\(\{([^}]*)\}/);
assert.ok(firma,"el importador de Revolut está en su trozo");
assert.equal(/\bent\b/.test(firma[1]),false,"BrokerImport ya no acepta otro bróker");

// 2) Todo bróker de bolsa tiene una vía con su cuenta: TR y MyInvestor por sus hojas, el resto por BRK_API_UI.
const brokers=Function(cut(core,"const BOLSA_BROKERS=","function bolsaEnBroker(")+"return BOLSA_BROKERS;")();
const ui=Function(cut(v06,"var BRK_API_UI=","function BrokerApiSheet(")+"return BRK_API_UI;")();
const hojaPropia={trade_republic:"TRSync",myinvestor:"MyInvestorSync"};
for(const b of brokers){
  if(hojaPropia[b]){ assert.ok(v10.includes('fbk==="'+b+'" && React.createElement('+hojaPropia[b]),b+": su ficha monta el login"); continue; }
  assert.ok(ui[b] && ui[b].a,b+": tiene alta por conexión (BRK_API_UI)");
}
assert.equal(brokers.indexOf("binance"),-1,"Binance descartado (02/12)");

// 3) Ningún texto manda a exportar/subir el fichero de un bróker con login.
for(const k of ["bf_degiro_steps","bf_ibkr_steps","bf_hint","bf_paste_ph","bf_err_aux","bf_file","bf_steps_btn"])
  assert.equal(new RegExp("(?<![A-Za-z0-9_])"+k+":").test(i18n),false,k+": texto de fichero de un bróker con login");
const otro=[...i18n.matchAll(/(?<![A-Za-z0-9_])bf_err_other:"([^"]*)"/g)].map(m=>m[1]);
assert.equal(otro.length,3,"bf_err_other en los tres idiomas");
for(const s of otro){
  assert.ok(s.includes("{x}"),"bf_err_other nombra el bróker: "+s);
  assert.equal(/súbelo|upload it|puja'l|tarjeta|card|targeta/i.test(s),false,"bf_err_other no manda a subirlo a una tarjeta que no existe: "+s);
}
console.log("brokers-sin-fichero: OK");
