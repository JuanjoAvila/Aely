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
/* El límite no entra en la clave (23/12/2026): el gasto medio pregunta con el de cada mes cerrado y tiraba la cuenta una
   vez por mes. Vale mientras nada de lo que se pregunta lo lea: aquí leerlo revienta. */
{
  const mes=(k)=>"2026-"+String(k).padStart(2,"0"), fila=(id,k,d,amount,extra)=>Object.assign({id,date:mes(k)+"-"+String(d).padStart(2,"0")+"T10:00:00.000Z",amount,category:"hogar",merchant:"Luz Sintetica SL",ent:"sabadell",source:"ob"},extra);
  const con=Object.assign({},s,{accounts:[{ent:"sabadell",role:"diario",spendFrom:true,value:900}],settings:{expenseBanks:["sabadell"],profile:{}},
    fixed:[{id:"luz",name:"Luz Sintetica SL",amount:50,day:10,freq:"mes",account:"sabadell"},{id:"alq",name:"Alquiler",amount:500,day:2,freq:"mes",account:"sabadell"}],
    expenses:[7,8,9,10,11,12].flatMap(k=>[fila("l"+k,k,10,50),fila("a"+k,k,2,500,{merchant:"Alquiler",source:"manual"}),fila("g"+k,k,12,37.5,{merchant:"Comercio "+k,category:"super",source:"manual"})]).slice(0,-3)});
  const trampa=Object.defineProperty(Object.assign({},con),"budget",{enumerable:false,get(){ throw new Error("lee el límite"); }});
  const ref=[7,8,9,10,11].map(k=>c.recibosSinMarcaDeMes(trampa,mes(k)));
  assert.ok(ref.some(m=>m.size>0),"el caso no tiene ningún recibo que casar: no probaría nada");
  [900,0,null,1200].forEach(budget=>[7,8,9,10,11].forEach((k,i)=>
    assert.equal(c.recibosSinMarcaDeMes(Object.assign({},con,{budget}),mes(k)),ref[i],"otro límite rehace los recibos de "+mes(k))));
}
console.log("recibo-sin-marca-cache OK");
