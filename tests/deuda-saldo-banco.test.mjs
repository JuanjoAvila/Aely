import assert from "node:assert/strict";
import fs from "node:fs";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");

/* «¿CUÁNTO TE FALTA SEGÚN TU BANCO?» (26/12/2026). Una deuda con interés editada con la versión que restaba la cuota
   entera lleva el error dentro de `value`. No se recalcula: se pregunta una vez y solo cambia lo que se escribe.
   Caso inventado: 90.000 en junio, 500 al mes, 3 %. En octubre se guardaron 88.000 cuando el banco decía 88.895,87. */
const carga=iso=>{ const ms=Date.parse(iso),c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));
  c.Date=class extends Date{constructor(...a){super(...(a.length?a:[ms]));}static now(){return ms;}};return c; };
const c=carga("2026-12-26T11:00:00Z"),ene=carga("2026-12-31T23:30:00Z"),feb=carga("2027-02-01T11:00:00Z"); // 23:30Z ya es 1 de enero en Madrid.
const OCT=2026*12+9,DIC=OCT+2;
const plain=x=>JSON.parse(JSON.stringify(x)),cts=x=>Math.round(x*100);
const vieja=x=>({id:"h",name:"Hipoteca inventada",value:88000,original:100000,monthly:500,day:1,asOf:OCT,apr:3,account:"sabadell",...x});
const edita=(d,x,m=c)=>{ const r=m.debtEditResult(d,{...plain(m.debtEditDraft(d)),...x}); assert.equal(r.error,undefined); return r.item; };
let total=0,fallos=0;
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n")[0]); } }

for(const day of [1,5,28]) test("lo escrito es el saldo de hoy y después baja solo el capital, con cargo el día "+day,()=>{
  const d=vieja({day}); assert.equal(cts(c.debtBalance(d)),8743930); assert.equal(c.debtPideSaldo(d),true);
  const n=c.debtContestaSaldo(d,c.debtSaldoLeido("88339,65"));
  assert.equal(c.debtBalance(n),88339.65); assert.equal(n.asOf,DIC); assert.equal(n.saldoBanco,true); assert.equal(c.debtPideSaldo(n),false);
  assert.equal(cts(ene.debtBalance(n)),8806050); assert.equal(cts(feb.debtBalance(n)),8778065);
  for(const k of ["name","monthly","day","apr","account","original"]) assert.equal(n[k],d[k],k);
});
test("confirmar el mismo saldo no mueve nada y lo cuenta desde hoy",()=>{
  const d=vieja(),n=c.debtContestaSaldo(d,c.debtSaldoLeido("87439,30"));
  assert.deepEqual(plain(n),{...d,value:87439.3,asOf:DIC,cuotaDesde:d.asOf,saldoBanco:true});
  for(const m of [c,ene,feb]) assert.ok(Math.abs(cts(m.debtBalance(n))-cts(m.debtBalance(d)))<=1);
  // Lo que guarda un móvil sin actualizar al cambiar el tipo o la cuota: solo ese campo.
  for(const campo of [{apr:2.1},{monthly:550}]) assert.equal(cts(c.debtBalance({...n,...campo})),8743930,JSON.stringify(campo));
});
test("«Ahora no» no cambia ninguna cifra ni vuelve a preguntar",()=>{
  const d=vieja(),n=c.debtContestaSaldo(d,null);
  assert.deepEqual(plain(n),{...d,saldoBanco:"no"}); assert.equal(c.debtPideSaldo(n),false); assert.equal(ene.debtBalance(n),ene.debtBalance(d));
  assert.equal(feb.debtPideSaldo(n),false);
});
test("coma, punto y miles; vacío, cero, negativo y texto no",()=>{
  for(const s of ["88339,65","88339.65"," 88339,65 ","88.339,65","88,339.65","88.339,65 €","88 339,65"]) assert.equal(c.debtSaldoLeido(s),88339.65,s);
  // Sin céntimos, el punto o la coma de los miles no es un decimal: se leía 88,34 y con una deuda pequeña se guardaba.
  for(const [s,n] of [["88.339",88339],["88,339",88339],["1.234",1234],["1.234.567",1234567],["1.234.567,8",1234567.8],["88339",88339],["88,3",88.3],["88.34",88.34],["1500,",1500],[",50",0.5]]) assert.equal(c.debtSaldoLeido(s),n,s);
  for(const s of ["","  ","0","0,00","0,001","-5","-88339,65","abc","1e5","88,3391","0,339","8833,965","88.33,65","88.339.65","1.23.456",null,undefined]) assert.equal(c.debtSaldoLeido(s),null,String(s));
});
test("solo se pregunta en una deuda viva, sin plazo y con interés",()=>{
  for(const x of [{apr:null},{apr:0},{apr:""},{months:60},{value:0},{value:900},{settledAt:"2026-11-01"},{archivedAt:"2026-11-01"},{amort:320},{apr:105}])
    assert.equal(c.debtPideSaldo(vieja(x)),false,JSON.stringify(x));
  assert.equal(c.debtPideSaldo(vieja({balloon:5000})),false,"con pago final y sin plazo no se podría guardar");
  assert.equal(c.debtPideSaldo(vieja({apr:"3,25"})),true);
  assert.equal(c.debtPideSaldo(edita(vieja({apr:105}),{apr:"3"})),true,"corregido el tipo, sí");
});
test("editar: el saldo escrito marca; otra cosa, no",()=>{
  assert.equal(edita(vieja(),{balance:"88339,65"}).saldoBanco,true);
  assert.equal(edita(vieja({apr:0}),{balance:"88339,65",apr:"3"}).saldoBanco,true);
  for(const x of [{name:"Otro"},{day:"9"},{monthly:"450"},{apr:"2"}]) assert.equal(c.debtPideSaldo(edita(vieja(),x)),true,JSON.stringify(x));
  assert.equal(c.debtPideSaldo(edita(vieja({apr:0}),{apr:"3"})),true,"solo el tipo en una deuda vieja: se pregunta");
  assert.ok(!("saldoBanco" in edita(vieja({apr:0}),{balance:"80000"})),"sin interés, como siempre");
});
test("deuda nueva: con el tipo puesto enseguida no se pregunta; tras restar cuotas enteras, sí",()=>{
  const nueva=vieja({apr:undefined,asOf:DIC,saldoBanco:true});
  assert.equal(c.debtPideSaldo(edita(nueva,{apr:"3"})),false);
  assert.equal(feb.debtPideSaldo(edita(nueva,{apr:"3"},feb)),true);
  assert.equal(feb.debtPideSaldo(edita(nueva,{apr:"3",balance:"87439,30"},feb)),false);
  // Ya contestada, cambiar de tipo no reabre la pregunta; y «Ahora no» tampoco, ni quitando y poniendo el interés.
  assert.equal(feb.debtPideSaldo(edita(vieja({saldoBanco:true}),{apr:"2"},feb)),false);
  assert.equal(feb.debtPideSaldo(edita(vieja({apr:0,saldoBanco:"no"}),{apr:"3"},feb)),false);
});
test("dos móviles: contesta uno y el otro deja de preguntar; con cifras distintas manda la nube y avisa",()=>{
  const base=[vieja()],a=[c.debtContestaSaldo(base[0],88339.65)],b=[c.debtContestaSaldo(base[0],88000)],no=[c.debtContestaSaldo(base[0],null)];
  const une=(l,r)=>c.mergePlanThreeWay(base,l,r,"debts",[]);
  for(const x of [a,no]) for(const m of [une(x,base),une(base,x),une(x,[{...base[0],name:"Otro"}])]){ assert.equal(m.conflicts.length,0); assert.equal(c.debtPideSaldo(m.rows[0]),false); assert.equal(m.rows[0].value,x[0].value); }
  assert.equal(une(a,plain(a)).conflicts.length,0,"la misma cifra en los dos no choca");
  for(const [l,r] of [[a,b],[b,a],[a,no],[no,a]]){ const m=une(l,r); assert.equal(m.conflicts.length,1); assert.deepEqual(plain(m.rows),plain(r)); }
});
console.log("deuda-saldo-banco: "+total+" bien, "+fallos+" mal");
if(fallos) process.exit(1);
