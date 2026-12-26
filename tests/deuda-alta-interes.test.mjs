import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {codeMask} from "../scripts/beta-source-code.mjs";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");

/* EL ALTA DE UNA DEUDA PIDE EL INTERÉS (26/12/2026). Sin él, toda deuda sin plazo nacía bajando la cuota entera.
   Caso inventado: 120.000 al 3 % en 300 cuotas de 569,05; tras 6 pagadas el cuadro del banco dice 118.375,58. */
const carga=iso=>{ const ms=Date.parse(iso),c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));
  c.Date=class extends Date{constructor(...a){super(...(a.length?a:[ms]));}static now(){return ms;}};return c; };
const c=carga("2026-12-26T11:00:00Z"),ene=carga("2027-01-10T11:00:00Z"),DIC=2026*12+11;
const cuerpo=(()=>{ const m=codeMask(js),i=m.indexOf("const addDebt=()=>{"); assert.ok(i>=0); const a=m.indexOf("{",i); let f=a+1,n=1;
  while(n&&f<m.length){ if(m[f]==="{")n++; if(m[f]==="}")n--; f++; } return js.slice(a+1,f-1); })();
const alta=vm.runInContext("(function(form,set,showToast,setForm,setAdding,addedRef,addCloser){"+cuerpo+"})",c);
function crea(x){ let s={debts:[]}; const avisos=[];
  alta({name:"Hipoteca inventada",value:"120000",monthly:"569,05",months:"",day:"1",account:"sabadell",down:"",balloon:"",paid:"",...x},u=>{ s=u(s); },m=>avisos.push(m),()=>{},()=>{},{current:false},{current:null});
  return {d:s.debts[0],avisos}; }
const plain=x=>JSON.parse(JSON.stringify(x)),cts=x=>Math.round(x*100),sinId=d=>{ const r=plain(d); delete r.id; return r; };
let total=0,fallos=0;
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n")[0]); } }

test("con «Ya pagadas» el pendiente cuadra con el cuadro del banco",()=>{
  // El cuadro por la fórmula cerrada, sin pasar por la app.
  const r=0.03/12,p=Math.pow(1+r,6); assert.equal(cts(120000*p-569.05*(p-1)/r),11837558);
  const {d}=crea({apr:"3",paid:"6"});
  assert.equal(d.apr,3); assert.equal(d.asOf,DIC-6); assert.equal(d.value,120000); assert.equal(cts(c.debtBalance(d)),11837558);
  assert.equal(c.debtPideSaldo(d),false,"recién escrita no se le pregunta");
});
test("sin cuotas pagadas nace debiendo lo escrito y el mes que viene baja solo el capital",()=>{
  const {d}=crea({apr:"3"}); assert.equal(c.debtBalance(d),120000); assert.equal(cts(ene.debtBalance(d)),11973095);
});
test("vacía es como hoy: sin campo y bajando la cuota entera",()=>{
  for(const apr of [undefined,"","  "]){ const {d}=crea({apr,paid:"6"}); assert.ok(!("apr" in d)); assert.equal(cts(c.debtBalance(d)),11658570); }
});
test("coma o punto; 0 es sin intereses; lo que no es un número avisa y no guarda",()=>{
  for(const s of ["3,25","3.25"," 3,25 "]) assert.equal(crea({apr:s}).d.apr,3.25,s);
  assert.equal(crea({apr:"0"}).d.apr,0); assert.equal(ene.debtBalance(crea({apr:"0"}).d),ene.debtBalance(crea({}).d));
  for(const s of [",","-3","3%","abc","1e2"]){ const r=crea({apr:s}); assert.equal(r.d,undefined,s); assert.deepEqual(r.avisos,[vm.runInContext("t(\"plan_edit_invalid\")",c)]); }
});
test("con plazo, el tipo que cuadra con la cuota lleva el cuadro del banco; el que no, nada cambia",()=>{
  const seis=crea({months:"300",apr:"3",paid:"6"}).d; assert.equal(seis.monthly,569.05); assert.equal(c.debtLeft(seis),294-(c.debtPaidCount(seis)-6));
  const r=0.0025,k=c.debtPaidCount(seis),p=Math.pow(1+r,k); assert.equal(cts(c.debtBalance(seis)),cts(120000*p-569.05*(p-1)/r));
  // Esta cuota con pago final no es la de un 3 %: se guarda el tipo y sigue la lineal.
  const x={months:"300",balloon:"20000",down:"5000"},a=crea(x).d,b=crea({...x,apr:"3"}).d;
  assert.deepEqual(sinId(b),{...sinId(a),apr:3}); assert.equal(c.debtBalance(b),c.debtBalance(a)); assert.equal(ene.debtBalance(b),ene.debtBalance(a));
  for(const d of [seis,b]) assert.equal(c.debtPideSaldo(d),false,"recién dada de alta no se le pregunta");
});
test("con plazo e interés y sin escribir la cuota, sale la del banco y no la de un 0 %",()=>{
  assert.equal(crea({months:"300",monthly:""}).d.monthly,400); assert.equal(crea({months:"300",monthly:"",apr:"0"}).d.monthly,400);
  const d=crea({months:"300",monthly:"",apr:"3"}).d; assert.equal(d.monthly,569.05); assert.ok(c.debtPlazo(d));
  // Con pago final: lo que se paga, traído a hoy, es lo prestado.
  const g=crea({months:"48",monthly:"",value:"18000",balloon:"5000",apr:"6"}).d,r=0.005,z=Math.pow(1+r,-48);
  assert.ok(Math.abs(g.monthly*(1-z)/r+5000*z-18000)<0.3); assert.ok(c.debtPlazo(g));
  // Un mes, y uno de cada plazo y tipo: la cuota calculada siempre cuadra.
  for(const n of [1,2,12,60,360,480]) for(const apr of ["0,01","3","9,5","24"]){ const e=crea({months:String(n),monthly:"",apr}).d; assert.ok(c.debtPlazo(e),n+" "+apr); assert.equal(c.debtLeftInfo(e).tot,n); }
});
test("pago final mayor que la deuda o un tipo casi cero: nunca cuota negativa ni infinita",()=>{
  for(const [value,balloon,apr] of [["1000","2000","3"],["1000","1000,01","15"],["1000","0","0,0000000000000001"],["1000","1000","0,000001"]]){
    const a=crea({value,months:"12",monthly:"",balloon}).d,b=crea({value,months:"12",monthly:"",balloon,apr}).d; assert.equal(b.monthly,a.monthly,value+"/"+balloon+"/"+apr);
  }
  assert.equal(crea({value:"1000",months:"12",monthly:"",balloon:"1000",apr:"12"}).d.monthly,10,"solo intereses");
});
console.log("deuda-alta-interes: "+total+" bien, "+fallos+" mal");
if(fallos) process.exit(1);
