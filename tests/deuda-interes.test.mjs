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
test("con plazo y un interés que no cuadra con la cuota, la lineal de siempre",()=>assert.equal(c.debtBalance(prestamo({value:12000,months:24,monthly:500,day:20,asOf:NOV-6})),9000));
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
  const u={debtId:"p",bankId:"b1",antes:d,despues:pasa.upd,conf:null},marca="deudaPagoOk|b1";
  { const st=x=>({debts:[x],reciboNo:[marca],reciboNoAt:{[marca]:AHORA},expenses:[]});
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
  /* CON PLAZO E INTERÉS (26/12/2026): la lineal (lo prestado entre los meses) iba por delante del banco casi todo el
     préstamo. El banco, en céntimos: interés del mes redondeado y la última cuota paga lo que quede menos el pago final. */
  const banco=(v,q,tin,n,globo=0)=>{ let b=cts(v);const s=[b],m=cts(q);let ultima=0;
    for(let k=1;k<=n;k++){ const it=Math.round(b*tin/1200);if(k===n){ ultima=b+it-cts(globo);b=0; }else b+=it-m;s.push(b); }return {s,ultima}; };
  const cuota=(v,tin,n,globo=0)=>{ const r=tin/1200,z=(1+r)**-n;return Math.round((v-globo*z)*r/(1-z)*100)/100; };
  // k cuotas ya pagadas: el día 1 ya ha pasado y la de noviembre cuenta. Como la guarda el alta, con `amort` lineal.
  const plazo=(v,tin,n,k,globo=0,x={})=>prestamo({value:v,original:v,monthly:cuota(v,tin,n,globo),apr:tin,months:n,amort:+((v-globo)/n).toFixed(2),asOf:NOV-k+1,restarPres:true,...(globo?{balloon:globo}:{}),...x});
  const enMes=(f,d,t)=>cts(f(d,Math.floor(t/12),t%12+1));
  const reserva=d=>mod.reservadoDeudas({debts:[d],fixed:[]},mod.inicioDeMesMs(AHORA),AHORA);
  test("con plazo e interés, el banco de principio a fin: 400 préstamos, con y sin pago final",()=>{
    let z=777;const azar=()=>{z=(z*1103515245+12345)%2147483648;return z/2147483648;};
    for(let i=0;i<400;i++){
      const v=Math.round(2000+azar()*150000),n=6+Math.floor(azar()*295),tin=Math.round((0.5+azar()*9.5)*100)/100,globo=i%3===0?Math.round(v*0.3):0;
      const b=banco(v,cuota(v,tin,n,globo),tin,n,globo),r=tin/1200,tope=k=>1+0.5*((1+r)**k-1)/r;
      for(const k of new Set([1,n>>2,n>>1,n-1,n])){ const d=plazo(v,tin,n,k,globo),que=JSON.stringify([v,tin,n,k,globo]),s=cts(c.debtBalance(d));
        assert.ok(Math.abs(s-b.s[k])<=tope(k),"saldo "+que+": "+s+" frente a "+b.s[k]);
        assert.equal(cts(c.netWorthDebtPolicy({debts:[d]},HOY,undefined).at(HOY)),s,"gráfica "+que);
        if(k>3){ const m=NOV-3,dia=Math.floor(m/12)+"-"+String(m%12+1).padStart(2,"0")+"-20",g=cts(c.netWorthDebtPolicy({debts:[d]},HOY,undefined).at(dia));
          assert.ok(Math.abs(g-b.s[k-3])<=tope(k),"gráfica de hace tres meses "+que+": "+g+" frente a "+b.s[k-3]); }
        assert.equal(c.debtLeftInfo(d).n,n-k,"cuotas "+que);assert.equal(c.debtActive(d),k<n,"viva "+que);
        const fin=d.asOf+n-1;if(k<n) assert.equal(c.debtUltimoMes(d),fin,"fin "+que);
        assert.ok(Math.abs(enMes(c.debtCuotaIn,d,fin)-b.ultima)<=tope(n),"última "+que);
        assert.equal(enMes(c.debtCuotaIn,d,fin-1),cts(d.monthly));assert.equal(enMes(c.debtBalloonIn,d,fin),cts(globo)); }
      // El servidor aparta la última, no la de siempre: vence el 20 y hoy es 15.
      const u=plazo(v,tin,n,n,globo,{day:20});assert.equal(cts(reserva(u)),cts(c.debtCuotaIn(u,2026,11)),"servidor");
      assert.equal(reserva({...u,day:1}),c.debtActive({...u,day:1})?u.monthly:0);
    }
  });
  /* LA ÚLTIMA CUOTA SE LLEVA EL RESTO DEL REDONDEO: ni se borra ni abre un mes más. Los tres primeros son de la revisión
     externa del 26/12/2026: plazos largos en que el resto pasa de media cuota y un margen a ojo se comía la última. */
  test("el resto del redondeo se paga en la última cuota, nunca se borra",()=>{
    for(const [v,tin,n,q] of [[2769,8.38,348,21.23],[2198,6.82,336,14.67],[1239,9.41,396,10.17]]) for(const k of [1,n>>1,n-1]){
      const d=plazo(v,tin,n,k,0,{monthly:q}),b=banco(v,q,tin,n),que=[v,k].join("/"),tope=1+0.5*((1+tin/1200)**n-1)/(tin/1200);
      assert.equal(c.debtLeftInfo(d).n,n-k,que);assert.ok(c.debtBalance(d)>0,que);
      const u=enMes(c.debtCuotaIn,d,d.asOf+n-1);assert.ok(u>0&&Math.abs(u-b.ultima)<=tope,que+": "+u+" frente a "+b.ultima);
      // Lo que se cobra de aquí al final, traído a hoy, es lo que se debe.
      const r=tin/1200,m=n-k,hoy=d.monthly*(1-(1+r)**-(m-1))/r+u/100*(1+r)**-m;assert.ok(Math.abs(hoy-c.debtBalance(d))<0.02,que);
    }
    // Sin constar que `value` es lo que se pidió, la lineal que ya se veía.
    const d=plazo(3000,3,300,40); for(const original of [119999,null,undefined]) assert.equal(cts(c.debtBalance({...d,original})),cts(3000-40*d.amort));
  });
  // Con plazo, lo mismo: como las guardaba la 4.26.343 al liquidar, amortizar del todo o archivar.
  const cerradasPlazo=()=>{ const d=plazo(15000,7,60,31),am=d.amort,C={settledAt:CERRADA};
    return [["amortizada del todo",{...d,...C,value:+(am*31).toFixed(2),months:31}],["liquidada antes de tiempo",{...d,...C,value:0}],
      ["acabada y archivada",{...plazo(15000,7,60,60),...C,archivedAt:CERRADA}],["con pago final",{...plazo(18000,6,48,48,5000),...C}],
      ["amortizada el primer mes",{...plazo(15000,7,60,1),...C,value:250,months:1}]]; };
  test("una deuda con plazo e interés ya cerrada no revive, ni en la app ni en el servidor",()=>{
    for(const [nombre,d] of cerradasPlazo()){
      assert.equal(c.debtPlazo(d),null,nombre);assert.equal(c.debtBalance(d),0,nombre);assert.equal(c.debtActive(d),false,nombre);
      assert.equal(c.netWorthDebtPolicy({debts:[d]},HOY,undefined).at(HOY),0,nombre);assert.equal(reserva({...d,asOf:d.asOf-6}),0,nombre);
    }
    // Cerrada aquí del todo, también en la versión anterior (lineal) queda a 0; reabrirla debe lo escrito.
    const d=plazo(15000,7,60,20),n=c.deudaAmortizada(d,c.debtBalance(d),c.debtBalance(d));
    assert.equal(c.debtBalance(n),0);assert.ok(n.value-n.amort*20<0.01);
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
  /* DOS MÓVILES, UNO SIN ACTUALIZAR. Cada fila es lo que la 4.26.365 de verdad guarda al editar una deuda contestada en
     esta versión, [cambio, campos que escribe, lo que ella enseña] (sacado de su código, reloj 15/11/2026). Al actualizarse,
     los dos móviles dicen lo mismo: lo que se veía aquí si solo tocó el nombre, y si no lo que enseñaba el otro.
     LÍMITE CONOCIDO: así se pierde el saldo escrito aquí si después el otro toca la deuda (orden 364). */
  test("lo que guarda un móvil sin actualizar, al actualizarlo: los dos iguales y nunca una tercera cifra",()=>{
    const filas=[
    ["con plazo, saldo escrito en la nueva",{"id":"p","name":"Inventado","value":13628.3587,"original":15000,"monthly":297.02,"apr":7,"months":54,"amort":252.38,"day":5,"asOf":24291,"account":"sabadell","restarPres":true,"cuadro":"1362836|29702|7|54|0|5","settledAt":null,"archivedAt":null},[["tipo",{"apr":5},5552.2],["cuota",{"value":13628.36,"monthly":317.02},5552.2],["día 1",{"value":13628.36,"day":1},5552.2],["día 9",{"value":13628.36,"day":9},5552.2],["día 15",{"value":13628.36,"day":15},5552.2],["día 16",{"value":13375.98,"months":53,"day":16},5552.2],["día 28",{"value":13375.98,"months":53,"day":28},5552.2],["saldo",{"value":13076.16,"months":52},5000],["nombre",{"name":"Otro"},5552.2]],["solo el día 9",{"day":9},5552.2],["solo el día 16",{"day":16},5804.58],["solo el día 28",{"day":28},5804.58]],
    ["con plazo, amortizada en la nueva",{"id":"p","name":"Inventado","value":14169.829,"original":15000,"monthly":297.02,"apr":7,"months":57,"amort":248.59,"day":5,"asOf":24291,"account":"sabadell","restarPres":true,"cuadro":"1416983|29702|7|57|0|5"},[["tipo",{"apr":5},6214.95],["cuota",{"value":14169.83,"monthly":317.02,"settledAt":null,"archivedAt":null},6214.95],["día 1",{"value":14169.83,"months":58,"day":1,"settledAt":null,"archivedAt":null},6214.95],["día 9",{"value":14169.83,"months":58,"day":9,"settledAt":null,"archivedAt":null},6214.95],["día 15",{"value":14169.83,"months":58,"day":15,"settledAt":null,"archivedAt":null},6214.95],["día 16",{"value":13921.24,"day":16,"settledAt":null,"archivedAt":null},6214.95],["día 28",{"value":13921.24,"day":28,"settledAt":null,"archivedAt":null},6214.95],["saldo",{"value":12954.88,"months":53,"settledAt":null,"archivedAt":null},5000],["nombre",{"name":"Otro"},6214.95]],["solo el día 9",{"day":9},6214.95],["solo el día 16",{"day":16},6463.54],["solo el día 28",{"day":28},6463.54]]];
    for(const [nombre,d,cambios] of filas){
      const mia=cts(c.debtBalance(d)); assert.ok(c.debtPlazo(d),nombre+": con su cuadro");
      for(const [que,campos,vieja] of cambios){
        const y={...d,...campos},junto=[c.mergePlanThreeWay([d],[d],[y],"debts",[]),c.mergePlanThreeWay([d],[y],[d],"debts",[])];
        for(const j of junto) assert.equal(j.conflicts.length,0,nombre+", "+que);
        const [a,b]=junto.map(j=>cts(c.debtBalance(j.rows[0]))),donde=nombre+", "+que+": "+a/100;
        assert.equal(a,b,donde); assert.equal(a,que==="nombre"?mia:cts(vieja),donde);
      }
    }
  });
  test("quitar el tipo y ponerlo después da lo mismo se haya cambiado el día o no",()=>{
    const luego=carga(Date.parse("2027-06-20T11:00:00Z")),d={...plazo(15000,7,60,0),day:28};
    for(const tin of ["7","6.99","6"]){
      const [a,b]=[edita(d,{day:"20"}),{...d,day:20}].map(x=>edita(edita(x,{apr:"0"}),{apr:tin},luego));
      assert.equal(cts(luego.debtBalance(a)),cts(luego.debtBalance(b)),tin); if(tin!=="6") assert.ok(cts(luego.debtBalance(a))>cts(luego.debtBalance(edita(d,{apr:"0"}))),"cuenta intereses");
    }
  });
  test("con solo el día cambiado aquí, lo que toque después la versión anterior también manda",()=>{
    // El origen sigue siendo lo que se pidió: sin mirar antes la marca, salía el cuadro con una cuota de más o de menos.
    const x=edita(plazo(5200,4.56,144,16),{day:"9"}); assert.equal(cts(x.value),cts(x.original)); assert.ok(c.debtPlazo(x),"con su cuadro");
    for(const cambio of [{day:22},{apr:3.19},{monthly:50}]){
      const y={...x,...cambio}; assert.equal(cts(c.debtBalance(y)),cts(y.value-y.amort*c.debtPaidCount(y)),JSON.stringify(cambio));
      assert.equal(cts(reserva({...y,day:20})),cts(c.debtCuotaIn({...y,day:20},2026,11)),"el servidor lee la misma marca");
    }
  });
  test("si la versión anterior cambia tipo, cuota, plazo o pago final de una deuda con cuadro, se ve lo que ella enseña",()=>{
    const lineal=d=>Math.max(0,cts(d.value-d.amort*c.debtPaidCount(d)));
    let a=99;const azar=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
    let n=0;for(let i=0;i<600;i++){
      const v=Math.round(5000+azar()*150000),m=12+Math.floor(azar()*200),tin=Math.round((2+azar()*7)*100)/100,k=2+Math.floor(azar()*(m-6)),d=plazo(v,tin,m,k),s=c.debtBalance(d);
      const x=i%2?c.deudaAmortizada(d,s,Math.round(s*azar()*0.5)+1):edita(d,{balance:String(Math.round(s*0.9))});if(!c.debtPlazo(x)||c.debtLeft(x)<3) continue;n++;
      assert.equal(cts(reserva({...x,day:20})),cts(c.debtCuotaIn({...x,day:20},2026,11)),"el servidor lee la misma marca");
      for(const cambio of [{apr:tin+1.5},{apr:Math.max(0.1,tin-1.5)},{apr:tin+0.01},{monthly:x.monthly+0.01},{months:x.months+1},{balloon:0.5}]){
        const y={...x,...cambio},j=c.mergePlanThreeWay([x],[{...x,name:"Otro"}],[y],"debts",[]);
        assert.equal(c.debtPlazo(y),null,JSON.stringify([v,m,tin,k,cambio]));assert.equal(cts(c.debtBalance(y)),lineal(y));
        assert.equal(j.conflicts.length,0);assert.equal(cts(c.debtBalance(j.rows[0])),lineal(y));
      }
      for(const cambio of [{name:"Otro"},{note:"x"},{apr:String(tin).replace(".",",")}]) assert.equal(cts(c.debtBalance({...x,...cambio})),cts(c.debtBalance(x)),"lo que no es del cuadro no lo cambia");
    }
    assert.ok(n>400,"casos "+n);
  });
  test("un saldo escrito o amortizado con la versión anterior no se mueve solo al actualizar",()=>{
    // Aquella guardaba value = saldo + bajada × pagadas: con saldos redondos parecía un préstamo recién pedido.
    for(const [v,tin,n,k,s] of [[24000,5,96,13,20000],[12000,3,48,13,8500],[150000,3,300,26,130000]]){
      const d=plazo(v,tin,n,k),am=d.amort,x={...d,value:+(s+am*k).toFixed(2),months:k+Math.ceil(cts(s)/cts(am))};
      assert.equal(cts(c.debtBalance(x)),cts(s),"escrito "+s); assert.equal(cts(c.netWorthDebtPolicy({debts:[x]},HOY,undefined).at(HOY)),cts(s));
      const viejo={...d,value:+(v-500).toFixed(2),months:k+Math.ceil(cts(v-am*k-500)/cts(am))}; assert.equal(cts(c.debtBalance(viejo)),cts(v-am*k-500),"amortizado");
      // Escrito aquí, sí sigue el cuadro; y si luego lo toca la anterior, vuelve a lo que ella enseña.
      const aqui=edita(d,{balance:String(s-1000)}); assert.equal(cts(c.debtBalance(aqui)),cts(s-1000)); assert.ok(c.debtPlazo(aqui),"cuadro desde el saldo escrito");
      const otra={...aqui,value:+(s-2000+aqui.amort*k).toFixed(2)}; assert.equal(cts(c.debtBalance(otra)),cts(s-2000));
    }
  });
  test("cuota redondeada arriba, abajo o cerca, y cierres anticipados: no se borra nada que el banco cobre",()=>{
    let z=4242;const azar=()=>{z=(z*1103515245+12345)%2147483648;return z/2147483648;};
    for(let i=0;i<600;i++){
      const v=Math.round(1000+azar()*150000),n=12+Math.floor(azar()*468),tin=Math.round((0.5+azar()*9.5)*100)/100,r=tin/1200;
      const q=[Math.ceil,Math.floor,Math.round][i%3](v*r/(1-(1+r)**-n)*100)/100,k=1+Math.floor(azar()*(n-1)),d=plazo(v,tin,n,k,0,{monthly:q}),que=JSON.stringify([v,tin,n,q,k]);
      // Una cuota pequeña redondeada arriba puede acabar antes: entonces los datos no cuadran y sigue la lineal.
      if(!c.debtPlazo(d)){ assert.equal(i%3===1,false,que);assert.ok(frances(v,q,tin,n-1)<=0.006,que);assert.equal(cts(c.debtBalance(d)),Math.max(0,cts(v-d.amort*k)),que);continue; }
      const s=c.debtBalance(d);assert.equal(cts(s),cts(frances(v,q,tin,k)),que);assert.equal(c.debtLeftInfo(d).n,n-k,que);
      const dia=edita(d,{day:"9"});assert.equal(cts(c.debtBalance(dia)),cts(s),"día "+que);assert.equal(c.debtLeftInfo(dia).n,n-k,"el día no cambia las cuotas "+que);
      const a=+(s*azar()*0.9).toFixed(2);if(!(a>0.01)||!(s-a>1)) continue;
      const m=c.deudaAmortizada(d,s,a),queda=c.debtLeftInfo(m).n;assert.equal(cts(c.debtBalance(m)),cts(s-a),"amortiza "+que);
      assert.equal(c.amortRecorte(d,a).leftNew,queda,"asesor "+que);
      // El banco sigue con la misma cuota: antes de la última de aquí aún debe, y esa última lo cubre todo.
      const resto=frances(cts(s-a)/100,q,tin,queda-1);assert.ok(resto>0,"se acaba después que el banco "+que);
      assert.ok(Math.abs(enMes(c.debtCuotaIn,m,m.asOf+m.months-1)-cts(resto*(1+r)))<=2,"última "+que);
    }
  });
  test("a mitad de un préstamo la lineal se comía cientos de euros",()=>{
    const d=plazo(15000,7,60,31);
    assert.equal(cts(c.debtBalance(d)),cts(frances(15000,d.monthly,7,31)));
    assert.ok(c.debtBalance(d)-(15000-31*250)>650);
  });
  test("con plazo al 0 % o sin interés, todo igual",()=>{
    for(const apr of [0,null,""]){ const d=prestamo({value:1000,original:1000,monthly:142.86,months:7,amort:142.86,apr,asOf:NOV-2});
      assert.equal(cts(c.debtBalance(d)),57142);assert.equal(c.debtLeftInfo(d).n,4);assert.equal(enMes(c.debtCuotaIn,d,NOV+4),14284); }
  });
  test("la bajada que escribió la persona manda, y lo que no cuadra se queda como estaba",()=>{
    const propia=prestamo({value:12000,original:12000,monthly:197,amort:250,months:48,apr:3,asOf:NOV-9});
    assert.equal(c.debtBalance(propia),9500);assert.equal(enMes(c.debtCuotaIn,propia,NOV+38),19700);
    const d=plazo(15000,7,60,31);
    for(const x of [{monthly:200},{monthly:400},{apr:900},{months:80,amort:187.5}]) assert.equal(cts(c.debtBalance({...d,...x})),cts(15000-31*(x.amort||250)),JSON.stringify(x));
  });
  test("amortizar con plazo e interés: baja lo justo y el plazo sale del cuadro",()=>{
    const dic=carga(Date.parse("2026-12-15T11:00:00Z"));
    for(const globo of [0,5000]){ const d=plazo(18000,6,48,8,globo),s=c.debtBalance(d),n=c.deudaAmortizada(d,s,2000);
      assert.equal(cts(c.debtBalance(n)),cts(s-2000));assert.equal(n.asOf,d.asOf,"el ancla no se mueve");assert.ok(n.months<48);
      assert.ok(Math.abs(cts(dic.debtBalance(n))-cts(frances(s-2000,d.monthly,6,1)))<=1);
      const u=enMes(c.debtCuotaIn,n,n.asOf+n.months-1);assert.ok(u>0&&u<=cts(d.monthly)+1,"última "+u);
      assert.equal(c.amortRecorte(d,2000).leftNew,c.debtLeftInfo(n).n,"lo que promete el asesor es lo que queda");
      const todo=c.deudaAmortizada(d,s,s);assert.equal(c.debtBalance(todo),0);assert.ok(todo.settledAt); }
    // Por debajo del pago final ya no hay cuotas que contar, pero lo que se debe se sigue debiendo.
    const g=plazo(18000,6,48,40,5000),sg=c.debtBalance(g),m=c.deudaAmortizada(g,sg,+(sg-3000).toFixed(2));assert.equal(cts(c.debtBalance(m)),300000);assert.equal(c.debtLeftInfo(m).n,1);
  });
  test("editar día, cuota, tipo o saldo de un plazo con interés no mueve lo que se debe",()=>{
    const d=plazo(15000,7,60,20),s=cts(c.debtBalance(d));
    assert.equal(edita(d,{}),d);assert.equal(edita(d,{name:"Otro"}).value,d.value);
    for(const x of [{day:"9"},{day:"28"},{apr:"6,5"},{apr:""},{apr:"0"}]) assert.equal(cts(c.debtBalance(edita(d,x))),s,JSON.stringify(x));
    const mano=edita(d,{balance:"9000"});assert.equal(cts(c.debtBalance(mano)),900000);assert.ok(c.debtPlazo(mano));
    // Cambiar la cuota pide un plazo que la acompañe; el margen que se propone tiene que valer.
    const r=c.debtEditResult(d,{...plain(c.debtEditDraft(d)),monthly:"350"});assert.equal(r.error,"db_err_term_quota");
    for(const q of [r.range.min,r.range.max]) assert.equal(cts(c.debtBalance(edita(d,{monthly:String(q)}))),s);
    const lento=edita(d,{monthly:String(cuota(s/100,7,60)),months:"80"});assert.equal(cts(c.debtBalance(lento)),s);assert.equal(c.debtLeftInfo(lento).n,60);
    let st={debts:[d]};c.patchDebtFields(f=>{st=f(st);},"p",{monthly:350});
    assert.equal(cts(c.debtBalance(st.debts[0])),s);assert.equal(c.debtLeftInfo(st.debts[0]).n,cuotas(s/100,350,7));
  });
  test("poner el interés después a un plazo que cuadra desde el principio enseña lo que dice el banco",()=>{
    const d=plazo(15000,7,60,20,0,{apr:null}),n=edita(d,{apr:"7"});
    assert.equal(c.debtBalance(d),10000);assert.equal(cts(c.debtBalance(n)),cts(frances(15000,d.monthly,7,20)));assert.equal(c.debtLeftInfo(n).n,40);
    // Con un tipo que no es el de esa cuota, nada se mueve.
    assert.equal(c.debtBalance(edita(d,{apr:"3"})),10000);
  });
  test("plazo con interés entre dos móviles: se junta sin choque y lo que toque la versión anterior se ve como en ella",()=>{
    const d=plazo(15000,7,60,20),yo=c.deudaAmortizada(d,c.debtBalance(d),1000);
    for(const [l,r] of [[[yo],[{...d,name:"Otro"}]],[[{...d,name:"Otro"}],[yo]]]){ const m=c.mergePlanThreeWay([d],l,r,"debts",[]);
      assert.equal(m.conflicts.length,0);assert.equal(cts(c.debtBalance(m.rows[0])),cts(c.debtBalance(yo)));assert.equal(m.rows[0].name,"Otro"); }
    // Aquella amortiza 500 quitándolos del origen: aquí se ve lo mismo que en ella.
    const viejo={...d,value:14500,months:58},m=c.mergePlanThreeWay([d],[d],[viejo],"debts",[]);
    assert.equal(m.conflicts.length,0);assert.equal(c.debtBalance(m.rows[0]),14500-20*250);
    // Y al revés: aquella lee `value`, `amort` y `months`, así que lo que guarda esta tiene que valerle en lineal.
    assert.equal(cts(yo.amort),cts(yo.value/yo.months));
  });
  test("deshacer un pago con plazo e interés devuelve saldo y plazo",()=>{
    for(const globo of [0,5000]) for(const paga of [1000,"todo"]){
      const d=plazo(18000,6,48,8,globo),s=c.debtBalance(d),pasa=c.deudaPagoPasa(d,paga==="todo"?+s.toFixed(2):paga),marca="deudaPagoOk|b1";
      const u={debtId:"p",bankId:"b1",antes:d,despues:pasa.upd,conf:null},st=x=>({debts:[x],reciboNo:[marca],reciboNoAt:{[marca]:AHORA},expenses:[]});
      if(!globo||paga!=="todo"){ const v=c.deudaDevuelve(pasa.upd,cts(pasa.amt));assert.ok(Math.abs(cts(c.debtBalance(v))-cts(s))<=1);assert.equal(c.debtLeftInfo(v).n,40); }
      assert.deepEqual(plain(c.deudaDeshacerPago(st(pasa.upd),u).debts[0]),plain(d));
      const x=c.deudaDeshacerPago(st({...pasa.upd,name:"Otro"}),u).debts[0];
      assert.ok(Math.abs(cts(c.debtBalance(x))-cts(s))<=1,[globo,paga,c.debtBalance(x),s].join());assert.equal(c.debtLeftInfo(x).n,40);assert.ok(!x.settledAt);
    }
  });
}
test("los textos piden el tipo nominal, no la TAE",()=>{
  assert.match(js,/da_rate:"Interés anual \(TIN %\)"/);assert.match(js,/da_rate:"Interès anual \(TIN %\)"/);
  assert.ok(!/da_rate:"[^"]*(TAE|APR)/.test(js));assert.ok(!/db_extend_unknown:"[^"]*(TAE|APR)/.test(js));
});
console.log("deuda-interes: "+total+" bien, "+fallos+" mal");
if(fallos) process.exit(1);
