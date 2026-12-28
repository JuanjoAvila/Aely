import assert from "node:assert/strict";
import fs from "node:fs";
import {transformSync} from "esbuild";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");

/* CON INTERÉS, CADA CUOTA BAJA SOLO SU CAPITAL (pieza 308, 26/12/2026). A una hipoteca con el interés puesto
   se le restaba la cuota entera cada mes: la app enseñaba menos deuda y más patrimonio del real, y el error
   crecía. El cuadro de referencia se calcula aquí con la fórmula cerrada, no con el código de la app.
   Préstamo e importes inventados; reloj fijo el 15/11/2026. */
const AHORA=Date.parse("2026-11-15T11:00:00Z"),NOV=2026*12+10,HOY="2026-11-15";
const carga=(ahora=AHORA)=>{ const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));
  c.Date=class extends Date{constructor(...a){super(...(a.length?a:[ahora]));}static now(){return ahora;}};return c; };
const c=carga();
const plain=x=>JSON.parse(JSON.stringify(x)), cts=x=>Math.round(x*100);
const Q=500, B0=90000;
const prestamo=x=>({id:"p",name:"Préstamo inventado",value:B0,original:100000,monthly:Q,day:1,asOf:NOV-6,apr:3,account:"sabadell",...x});
// Saldo tras n cuotas según el sistema francés: B·(1+r)^n − q·((1+r)^n − 1)/r.
const frances=(b,q,tin,n)=>{ const r=tin/1200,k=(1+r)**n; return Math.max(0,b*k-q*(k-1)/r); };
// Cuotas que faltan: n = −ln(1 − B·r/q)/ln(1+r), la última parcial también cuenta.
const cuotas=(b,q,tin)=>Math.ceil(-Math.log(1-b*tin/1200/q)/Math.log(1+tin/1200)-1e-9);
const edita=(d,x,m=c)=>{ const r=m.debtEditResult(d,{...plain(m.debtEditDraft(d)),...x}); assert.equal(r.error,undefined,"edición aceptada"); return r.item; };
let total=0,fallos=0;
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n")[0]); } }

test("saldo de 0 a 400 cuotas igual que el cuadro francés",()=>{
  for(const [b,q,tin] of [[B0,Q,3],[B0,Q,0.5],[12000,260,7],[3000,134.97,12],[150000,700,1.35]]) for(const n of [0,1,2,12,60,239,400])
    assert.equal(cts(c.debtBalance(prestamo({value:b,monthly:q,apr:tin,asOf:NOV-n}))),cts(frances(b,q,tin,n)),[b,q,tin,n].join("/"));
});
test("el interés con coma vale igual que con punto",()=>{
  assert.equal(c.debtBalance(prestamo({apr:"3,25"})),c.debtBalance(prestamo({apr:3.25})));
  assert.equal(cts(c.debtBalance(prestamo({apr:"3,25"}))),cts(frances(B0,Q,3.25,6)));
});
test("sin interés, a 0 %, con capital propio o con un tipo que no cuadra: la cuota entera, como siempre",()=>{
  for(const x of [{apr:null},{apr:0},{apr:""},{apr:105},{apr:"30,00"}]) assert.equal(c.debtBalance(prestamo(x)),B0-6*Q,JSON.stringify(x));
  assert.equal(c.debtBalance(prestamo({amort:320})),B0-6*320);
  assert.equal(c.debtBalance(prestamo({apr:Q*1200/B0})),B0-6*Q,"intereses iguales a la cuota: no se amortizaría nunca");
});
test("con plazo sigue el cuadro de siempre",()=>assert.equal(c.debtBalance(prestamo({value:12000,months:24,monthly:500,day:20,asOf:NOV-6})),9000));
test("cuotas que quedan y su total, con el tipo",()=>{
  const d=prestamo(),li=c.debtLeftInfo(d);
  assert.equal(li.n,cuotas(frances(B0,Q,3,6),Q,3));assert.equal(li.tot,cuotas(100000,Q,3));
  const n=li.n;
  assert.ok(c.debtBalance({...d,asOf:NOV-6-n+1})>0.005,"una antes aún se debe");
  assert.equal(cts(c.debtBalance({...d,asOf:NOV-6-n})),0,"y con la última, nada");
  assert.equal(c.debtLeftInfo(prestamo({apr:105})),null,"con un tipo que no cuadra no se inventa un final");
});
test("los doce meses de Recibos cuentan las cuotas que de verdad quedan",()=>{
  // 5.300 al 12 % con cuota de 500: 11 cuotas serían 5.500; con los intereses hacen falta 12.
  assert.equal(c.billsCuotasEnAno(prestamo({value:5300,apr:0,asOf:NOV}),11,2026),11);
  assert.equal(c.billsCuotasEnAno(prestamo({value:5300,apr:12,asOf:NOV}),11,2026),12);
});
test("poner, cambiar o quitar el interés no mueve el saldo que se ve",()=>{
  for(const [de,a] of [[null,"3"],[3,"1,5"],[3,"0"],[3,""],["3,25","2"],[105,"1,5"],[3,"105"]]){
    const d=prestamo({apr:de}),n=edita(d,{apr:a});
    assert.equal(cts(c.debtBalance(n)),cts(c.debtBalance(d)),de+"→"+a);
    assert.equal(n.asOf,NOV,de+"→"+a+": contado desde hoy");
  }
});
test("nombre o nota no tocan nada, tampoco con el interés guardado con coma",()=>{
  for(const apr of [3,"3,25"]){ const d=prestamo({apr}),n=edita(d,{name:"Otro nombre",note:"nota"});
    for(const k of ["value","asOf","apr","monthly","day"]) assert.deepEqual(n[k],d[k],k);
    assert.equal(edita(d,{}),d,"guardar lo mismo devuelve la misma"); }
});
test("editar cuota, día o saldo parte del saldo que se veía",()=>{
  const d=prestamo(),s=cts(c.debtBalance(d));
  for(const x of [{monthly:"450"},{day:"9"},{monthly:"600",apr:"2"}]){ const n=edita(d,x); assert.equal(cts(c.debtBalance(n)),s,JSON.stringify(x)); assert.equal(n.asOf,NOV); assert.equal(cts(n.value),s); }
  const n=edita(d,{balance:"80000,5"}); assert.equal(c.debtBalance(n),80000.5);
  const l=prestamo({apr:0}),nl=edita(l,{monthly:"450"}); assert.equal(nl.asOf,l.asOf,"sin interés el ancla sigue quieta"); assert.equal(c.debtBalance(nl),B0-6*Q);
});
test("la hoja enseña el pendiente con dos decimales",()=>{
  assert.equal(c.debtEditDraft(prestamo({value:1300.5,asOf:NOV})).balance,"1300,50");
  assert.equal(c.debtEditDraft(prestamo({value:1300,asOf:NOV})).balance,"1300");
});
test("amortizar baja justo lo amortizado y el mes siguiente sigue el cuadro",()=>{
  const d=prestamo(),s=c.debtBalance(d),n=c.deudaAmortizada(d,s,1000);
  assert.equal(cts(c.debtBalance(n)),cts(s-1000));assert.equal(n.asOf,NOV);
  const dic=carga(Date.parse("2026-12-15T11:00:00Z"));
  assert.equal(cts(dic.debtBalance(n)),cts(frances(cts(s-1000)/100,Q,3,1)));
  const todo=c.deudaAmortizada(d,s,s);assert.equal(c.debtBalance(todo),0);assert.ok(todo.settledAt);
  // Con un tipo que no cuadraba y que al bajar el saldo sí cuadra, tampoco salta.
  const malo=prestamo({value:60000,apr:10.5}),sm=c.debtBalance(malo);assert.equal(sm,57000);
  assert.equal(cts(c.debtBalance(c.deudaAmortizada(malo,sm,5000))),5200000);
});
test("editar la cuota desde Fijos tampoco mueve el saldo",()=>{
  let s={debts:[prestamo()]};const set=f=>{s=f(s);},antes=c.debtBalance(s.debts[0]);
  c.patchDebtFields(set,"p",{monthly:450});assert.equal(cts(c.debtBalance(s.debts[0])),cts(antes));assert.equal(s.debts[0].asOf,NOV);
  s={debts:[prestamo()]};c.patchDebtFields(set,"p",{account:"caixa"});assert.equal(s.debts[0].asOf,NOV-6,"cambiar la cuenta no toca el ancla");
});
test("deshacer un pago devuelve lo pagado, también si la deuda cambió después",()=>{
  const d=prestamo(),s=c.debtBalance(d),pasa=c.deudaPagoPasa(d,1000);
  assert.equal(cts(pasa.a),cts(s-1000));
  assert.equal(cts(c.debtBalance(c.deudaDevuelve(pasa.upd,100000))),cts(s));
  const u={debtId:"p",bankId:"b1",antes:d,despues:pasa.upd,conf:null},marca=c.DEUDA_PAGO_OK+"|b1";
  if(c.DEUDA_PAGO_OK){ const st=x=>({debts:[x],reciboNo:[marca],reciboNoAt:{[marca]:AHORA},expenses:[]});
    assert.deepEqual(plain(c.deudaDeshacerPago(st(pasa.upd),u).debts[0]),plain(d));
    assert.equal(cts(c.debtBalance(c.deudaDeshacerPago(st({...pasa.upd,name:"Otro"}),u).debts[0])),cts(s)); }
});
// EL GASTO MEDIO NO SE MUEVE AL TOCAR LA DEUDA (26/12/2026): contarla desde hoy borraba su cuota de los meses cerrados y
// amortizar bajaba la meta del colchón. Día a día inventado: 300 al mes de mayo a octubre.
const conGastos=d=>({debts:[d],fixed:[],goals:[],accounts:[],investments:[],assets:[],deleted:[],settings:{},
  expenses:[5,6,7,8,9,10].map(m=>({id:"g"+m,merchant:"Compra",amount:300,category:"super",source:"manual",date:"2026-"+String(m).padStart(2,"0")+"-05T10:00:00.000Z"}))});
const medio=(d,m=c)=>{ const r=m.gastoRealMedio(conGastos(d),m.Date.now()); return {mes:r.mes,cuotas:plain(r.meses.map(x=>x.cuotas/100))}; };
test("amortizar o cambiar día, interés y saldo dejan el gasto medio como estaba",()=>{
  const d=prestamo(),antes=medio(d); assert.deepEqual(antes,{mes:800,cuotas:[500,500,500,500,500,500]});
  const s=c.debtBalance(d);
  for(const [n,que] of [[c.deudaAmortizada(d,s,1000),"amortizar"],[edita(d,{day:"9"}),"día"],[edita(d,{apr:"2"}),"interés"],
    [edita(d,{apr:""}),"quitar el interés"],[edita(d,{balance:"80000"}),"saldo"],[edita(d,{day:"9",apr:"2",balance:"80000"}),"todo a la vez"]]){
    assert.equal(n.asOf,NOV,que); assert.equal(n.cuotaDesde,NOV-6,que); assert.deepEqual(medio(n),antes,que);
  }
  // Empezada en agosto: los meses de antes siguen sin cuota, también después.
  const a=prestamo({asOf:NOV-3}),ma=medio(a); assert.deepEqual(ma.cuotas,[500,500,500,0,0,0]);
  assert.deepEqual(medio(c.deudaAmortizada(a,c.debtBalance(a),1000)),ma);
});
test("cambiar la cuota cuenta los mismos meses con la cuota nueva, como siempre",()=>{
  const d=prestamo(),n=edita(d,{monthly:"450"});
  assert.deepEqual(medio(n),medio({...d,monthly:450})); assert.deepEqual(medio(n).cuotas,[450,450,450,450,450,450]);
  let s={debts:[d]}; c.patchDebtFields(f=>{s=f(s);},"p",{monthly:450}); assert.deepEqual(medio(s.debts[0]),medio(n));
});
test("se queda el mes más antiguo, y sin ancla anterior a hoy no se guarda nada",()=>{
  const d=c.deudaAmortizada(prestamo(),c.debtBalance(prestamo()),1000),dic=carga(Date.parse("2026-12-15T11:00:00Z"));
  const n=dic.deudaAmortizada(d,dic.debtBalance(d),1000); assert.equal(n.asOf,NOV+1); assert.equal(n.cuotaDesde,NOV-6);
  for(const asOf of [NOV,NOV+1]) assert.ok(!("cuotaDesde" in c.debtReancla(prestamo({asOf}),B0)));
  assert.equal(c.debtReancla(prestamo({asOf:NOV-9,cuotaDesde:NOV-6}),B0).cuotaDesde,NOV-9);
});
test("reabrir una deuda a cero no la da por pagada en los meses cerrados",()=>{
  const d=prestamo({value:0,settledAt:"2026-06-01T10:00:00.000Z"});
  for(const x of [{balance:"5000"},{balance:"5000",apr:"2"}]) assert.deepEqual(medio(edita(d,x)).cuotas,medio(d).cuotas);
});
test("sin el campo o con plazo, el gasto medio de siempre",()=>{
  assert.deepEqual(medio(prestamo({asOf:NOV})).cuotas,[0,0,0,0,0,0]);
  const p={value:12000,months:24,asOf:NOV-2,day:20};
  assert.deepEqual(medio(prestamo({...p,cuotaDesde:NOV-9})),medio(prestamo(p)));
});
test("un móvil sin actualizar conserva el mes al editar y al sincronizar, sin aviso de choque",()=>{
  const base=[prestamo()],yo=[c.deudaAmortizada(base[0],c.debtBalance(base[0]),1000)];
  // El otro solo cambia el nombre: se juntan las dos cosas.
  const otro=[{...base[0],name:"Otro nombre"}];
  for(const [l,r] of [[yo,otro],[otro,yo]]){ const m=c.mergePlanThreeWay(base,l,r,"debts",[]);
    assert.equal(m.conflicts.length,0); assert.deepEqual(plain(m.rows),[{...plain(yo[0]),name:"Otro nombre"}]); }
  // Amortizar en la versión anterior baja `value` con Object.assign: el campo, que no conoce, sigue ahí.
  const viejo=[{...yo[0],value:+(yo[0].value-500).toFixed(2)}],m=c.mergePlanThreeWay(yo,yo,viejo,"debts",[]);
  assert.equal(m.conflicts.length,0); assert.deepEqual(plain(m.rows),plain(viejo)); assert.deepEqual(medio(m.rows[0]),medio(base[0]));
});
test("la gráfica acaba en el saldo de hoy y hacia atrás sigue el mismo cuadro",()=>{
  const d=prestamo(),p=c.netWorthDebtPolicy({debts:[d]},HOY,undefined);
  assert.equal(cts(p.at(HOY)),cts(c.debtBalance(d)));
  for(const [dia,n] of [["2026-11-14",6],["2026-10-20",5],["2026-08-15",3],["2026-05-15",0]]) assert.equal(cts(p.at(dia)),cts(frances(B0,Q,3,n)),dia);
  // Antes del ancla se deshace: una cuota antes del ancla, (B + q)/(1 + r).
  assert.equal(cts(p.at("2026-04-15")),cts((B0+Q)/1.0025));
  assert.equal(c.netWorthDebtPolicy({debts:[prestamo({apr:105})]},HOY,undefined).notes[0].badRate,true);
});
test("el neto resta la deuda del cuadro",()=>{
  const st={debts:[prestamo()],accounts:[{id:"a",ent:"sabadell",value:1000,role:"fijos"}],investments:[],assets:[],expenses:[]};
  const p=c.netWorthDebtPolicy(st,HOY,st.debts.reduce((a,d)=>a+c.debtBalance(d),0));
  assert.equal(cts(1000-p.current),cts(1000-frances(B0,Q,3,6)));
});
// Verificador, 26/12/2026: con el ancla vieja, la que la versión anterior dio por acabada volvía a deberse y a cobrar.
const CERRADA="2026-11-01T10:00:00.000Z";
const cerradas=[["liquidada",{value:6000,apr:3,asOf:NOV-12,settledAt:CERRADA}],["archivada",{value:30000,apr:6,asOf:NOV-60,settledAt:CERRADA,archivedAt:CERRADA}],
  ["solo archivada",{value:30000,apr:6,asOf:NOV-60,archivedAt:CERRADA}],...[6,30,60].map(k=>["amortizada del todo, "+k+" meses",{value:k*Q,apr:3,asOf:NOV-k,settledAt:CERRADA}])];
test("una deuda cerrada en la versión anterior sigue cerrada",()=>{
  for(const [nombre,x] of cerradas){
    const d=prestamo(x),st={debts:[d],accounts:[{id:"a",ent:"sabadell",value:1000,role:"fijos"}],investments:[],assets:[],expenses:[],fixed:[],oneoffs:[],settings:{}};
    assert.equal(c.debtBalance(d),0,nombre); assert.equal(c.debtActive(d),false,nombre); assert.equal(c.debtCuentaEnMes(d,2026,11),false,nombre);
    assert.equal(c.netWorthDebtPolicy(st,HOY).current,0,nombre); assert.equal(c.monthNetForAccount(st,"sabadell",2026,11,null),0,nombre);
    assert.notEqual(c.debtBalance({...d,settledAt:null,archivedAt:null}),0,nombre+": sin cerrar sí se debe");
  }
});
test("reabrir una deuda cerrada la deja debiendo lo que se escribe, y tocar solo el nombre o el interés no",()=>{
  for(const [nombre,x] of cerradas){
    const d=prestamo(x),r=edita(d,{balance:"2500"});
    assert.equal(cts(c.debtBalance(r)),250000,nombre); assert.equal(c.debtActive(r),true,nombre); assert.ok(!r.settledAt&&!r.archivedAt,nombre);
    for(const cambio of [{name:"Otro nombre"},{apr:"4"},{apr:"0"}]) assert.equal(c.debtBalance(edita(d,cambio)),0,nombre+JSON.stringify(cambio));
  }
});
test("«¿Cuándo amortizar?»: cuotas e intereses que quita, contra dos cuadros enteros",()=>{
  const d=prestamo(),s=c.debtBalance(d),rc=c.amortRecorte(d,5000);
  const cuadro=b=>{ let i=0,n=0;while(b>0.005){ const it=b*0.0025;i+=it;b=Math.max(0,b+it-Q);n++; }return {i,n}; };
  const a=cuadro(s),z=cuadro(+(s-5000).toFixed(2));
  assert.deepEqual([rc.leftNow,rc.leftNew,rc.cut],[a.n,z.n,a.n-z.n]);
  assert.ok(Math.abs(rc.ahorro-(a.i-z.i))<0.01,rc.ahorro+" frente a "+(a.i-z.i));
  assert.equal(c.amortRecorte(prestamo({apr:0}),5000),null,"sin interés ni plazo, como siempre");
});
{
  // `reservadoDeudas` no da el saldo, pero sí si la deuda sigue viva: en la cuota en que la lineal ya la daba por
  // acabada, la del cuadro aún cobra. Cliente y servidor tienen que cambiar en el mismo mes.
  const mod=await import("data:text/javascript;base64,"+Buffer.from(transformSync(read("supabase/functions/_shared/presupuesto.ts"),{loader:"ts",format:"esm"}).code).toString("base64"));
  test("servidor y cliente dan por acabada la deuda en el mismo mes",()=>{
    let vivas=0,muertas=0;
    for(const apr of [3,"7,5",12,0,null,900]) for(const amort of [undefined,240]) for(let n=0;n<=30;n++){
      const d=prestamo({value:5300,monthly:260,apr,amort,asOf:NOV-n,restarPres:true}); if(amort===undefined) delete d.amort;
      const sv=mod.reservadoDeudas({debts:[d],fixed:[]},mod.inicioDeMesMs(AHORA),AHORA),viva=c.debtActive(d);
      assert.equal(sv,viva?260:0,JSON.stringify([apr,amort,n])); viva?vivas++:muertas++;
    }
    assert.ok(vivas&&muertas);
    for(const [nombre,x] of cerradas) assert.equal(mod.reservadoDeudas({debts:[prestamo({...x,restarPres:true})],fixed:[]},mod.inicioDeMesMs(AHORA),AHORA),0,nombre);
    assert.equal(mod.reservadoDeudas({debts:[prestamo({value:5300,monthly:260,apr:12,asOf:NOV-21,restarPres:true})],fixed:[]},mod.inicioDeMesMs(AHORA),AHORA),260,"la lineal ya la daba por pagada");
  });
  test("editar solo el día, el tipo o la cuota de una cerrada con interés no borra su pasado de la gráfica",()=>{
    const linea=d=>{ const p=c.netWorthDebtPolicy({debts:[d]},HOY,undefined);return ["2025-01-15","2026-01-15","2026-06-15","2026-10-15",HOY].map(x=>cts(p.at(x))).join(); };
    const d=prestamo({value:10000,original:10000,apr:7,monthly:200,asOf:NOV-24,day:1,settledAt:CERRADA,value:4800}),antes=linea(d);
    assert.notEqual(antes.split(",")[0],"0");
    for(const x of [{day:"9"},{apr:"5"},{apr:"0"},{day:"9",apr:"5",name:"Otro"}]){ const e=edita(d,x);assert.equal(e.value,d.value);assert.equal(e.asOf,d.asOf);assert.equal(c.debtBalance(e),0);if(!x.day) assert.equal(linea(e),antes); }
    // La cuota sí contaría hacia atrás y, más baja, la reviviría: en una cerrada no se cambia.
    assert.equal(c.debtEditResult(d,{...plain(c.debtEditDraft(d)),monthly:"100"}).error,"db_finished_edit_hint");
    for(const [patch,mira] of [[{day:9},x=>x.value===d.value&&x.asOf===d.asOf&&x.day===9],[{monthly:100},x=>linea(x)===antes]]){ let st={debts:[d]};c.patchDebtFields(f=>{st=f(st);},"p",patch);assert.ok(mira(st.debts[0]),JSON.stringify(patch));assert.equal(c.debtBalance(st.debts[0]),0); }
    const viva=edita(d,{balance:"2500",monthly:"150"});assert.equal(cts(c.debtBalance(viva)),250000);assert.ok(c.debtTipoMes(viva)>0);
  });
}
test("los textos piden el tipo nominal, no la TAE",()=>{
  assert.match(js,/da_rate:"Interés anual \(TIN %\)"/);assert.match(js,/da_rate:"Interès anual \(TIN %\)"/);
  assert.ok(!/da_rate:"[^"]*(TAE|APR)/.test(js));assert.ok(!/db_extend_unknown:"[^"]*(TAE|APR)/.test(js));
});
console.log("deuda-interes: "+total+" bien, "+fallos+" mal");
if(fallos) process.exit(1);
