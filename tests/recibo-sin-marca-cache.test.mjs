// La caché del recibo sin marca tiene que rehacerse cuando cambia cualquier campo que su cálculo lee.
import assert from "node:assert/strict";
import {cargarMotor} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor(null,Date.parse("2026-12-04T11:00:00Z"));
const s={expenses:[],fixed:[],bankTx:[],accounts:[],debts:[],oneoffs:[],flows:[],deleted:[],settings:{expenseBanks:[],profile:{}},reciboNo:{},cuotaAlias:{},catOverrides:{},reciboBorrado:{},_historyOwner:"a",obAbsorbedPending:[],obAbsorbedConfirmed:[]};
const antes=c.recibosSinMarcaDeMes(s,"2026-12");
assert.equal(c.recibosSinMarcaDeMes(Object.assign({},s),"2026-12"),antes,"sin cambios se reutiliza");
let previo=antes;
for(const k of Object.keys(s).filter(k=>k!=="expenses")){
  const v=k==="_historyOwner"?"b":k==="settings"?{expenseBanks:[],profile:s.settings.profile}:Array.isArray(s[k])?[]:{};
  s[k]=v;
  const ahora=c.recibosSinMarcaDeMes(s,"2026-12");
  assert.notEqual(ahora,previo,"cambiar "+k+" no rehace la caché");
  previo=ahora;
}
s.settings={expenseBanks:s.settings.expenseBanks,profile:{}};
const perfil=c.recibosSinMarcaDeMes(s,"2026-12");
assert.notEqual(perfil,previo,"cambiar el nombre del titular no rehace la caché");
s.settings=Object.assign({},s.settings,{lang:"ca"});
assert.equal(c.recibosSinMarcaDeMes(s,"2026-12"),perfil,"un ajuste que no se lee la conserva");
console.log("recibo-sin-marca-cache OK");
