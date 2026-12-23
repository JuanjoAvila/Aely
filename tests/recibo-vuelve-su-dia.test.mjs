// RECIBO MOVIDO «SOLO DICIEMBRE» QUE VUELVE A SU DÍA (beta 4.26.337, 23/12/2026): al tocar otra vez su día de siempre la hoja
// no veía nada que guardar y el recibo seguía movido. Aquí corren las líneas REALES de la hoja (`ReciboPasos`, 14) con el motor
// real y el reloj clavado; que la hoja las use al tocarla lo mira e2e/recibo-vuelve-su-dia.spec.mjs. Cifras inventadas: repo público.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {test} from "node:test";
import {cargarMotor,base,mov,dia} from "./helpers/plan-reparto-fixture.mjs";

const lee=f=>fs.readFileSync(new URL("../src/modules/"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const copia=x=>JSON.parse(JSON.stringify(x));
const corta=(t,a,b)=>{ const i=t.indexOf(a),j=i<0?-1:t.indexOf(b,i); assert.ok(j>0,"sin ancla: "+a); return t.slice(i,j); };
const H=lee("14-v4-screens.js"), HOJA=H.slice(H.indexOf("function ReciboPasos("));
const CUERPO=corta(HOJA,"  const borrador=function(){\n","  const guardar=function(){\n");
const GUARDA=corta(HOJA,'      const sc=conScope?scope:"desde";\n',"      if(Object.keys(cambios).length){\n");
// Lo que apunta el botón del día, sacado de su propio onClick.
const TOCA=JSON.parse("["+/"data-rp4-dia":d,onClick:function\(\)\{ pick\(d\); toca\(([^)]*)\)/.exec(HOJA)[1]+"]");
const CENT=/(?:const rp4Cent=|function rp4Cent\()[^\n]*/.exec(H)[0];
const TOTALES=corta(lee("11-app-main.js"),"const totals=useMemo(()=>{","\n\n  const budgetMonth=");

function motor(Y,M,D){
  const c=cargarMotor(null,Date.UTC(Y,M-1,D,11)), ym=Y*12+M;
  const hoja=vm.runInNewContext("(function(state,vivo,it,f,tocado,scope,y,m,today,abierta){var edit=true,kind='fixed',row={id:it.id},amt=f.amount,rr=null,viejo=false,pr=null;\n"+CENT+"\n"
    +CUERPO+GUARDA+"\nreturn {cambios:cambios,pregunta:conScope,sc:sc,cambio:cambio,state:Object.keys(cambios).length?cambio(state):state};})",c);
  const totales=vm.runInNewContext("(function(state,calendarDay){"+TOTALES+";return totals;})",c);
  /* Una visita a la hoja: `o.dia` toca ese día, `o.importe` teclea otro, `o.frecuencia` toca solo la frecuencia. */
  // `o.abierta`: el mes en que se abrió la hoja, si se guarda ya en otro.
  const edita=(s,o,scope="mes",id="r1")=>{
    const it=s.fixed.find(e=>e.id===id), tocado={};
    const f={name:it.name,amount:o.importe||it.bankAmount||it.amount,mode:"rec",freq:it.freq,months:it.months||[],day:o.dia||it.day,account:it.account,reparto:[],category:it.category||""};
    if(o.dia) TOCA.forEach(k=>{ tocado[k]=true; });
    if(o.importe) tocado.amount=true;
    if(o.frecuencia) tocado.when=true;
    return hoja(s,it,it,f,tocado,scope,Y,M,D,o.abierta||{y:Y,m:M});
  };
  const cifras=s=>copia({plan:c.planReparto(s),cargos:c.planChargesMonth(s,M,Y,D),siguiente:c.planChargesMonth(s,M===12?1:M+1,M===12?Y+1:Y,null),limite:c.limiteSugerido(s),totales:totales(s,D)});
  return {c,ym,edita,cifras};
}
const nominas=(Y,M)=>[3,2,1].map(k=>{ const n=Y*12+M-1-k; return mov("n"+k,1,-2100,{date:dia(28,n%12+1,Math.floor(n/12)),category:"ingreso",merchant:"Nómina Empresa SL",source:"ob:sabadell"}); });
const estado=(Y,M,day,extra)=>base({budget:0,investments:[],assets:[],bankTx:[],obAccounts:[],expenses:[mov("vieja",1,20,{date:dia(1,M>5?M-5:M+7,M>5?Y:Y-1),category:"super",source:"ob:sabadell"})].concat(nominas(Y,M)),
  fixed:[Object.assign({id:"r1",name:"Gimnasio sintético",amount:120,day,freq:"mes",account:"sabadell"},extra||{}),{id:"r2",name:"Alquiler sintético",amount:640,day:10,freq:"mes",account:"sabadell"}]});
const recibo=s=>copia(s.fixed.find(e=>e.id==="r1"));

test("elegir otra vez su día con «Solo diciembre» quita lo de este mes, y con «Desde ahora» también",()=>{
  const {edita,cifras,ym}=motor(2026,12,5), s=estado(2026,12,29), movido=edita(s,{dia:17}).state;
  assert.deepEqual(recibo(movido).soloMes,{[ym]:{day:17}});
  assert.notDeepEqual(cifras(movido).cargos,cifras(s).cargos,"moverlo se nota: si no, lo de abajo no probaría nada");
  for(const scope of ["mes","desde"]){
    const r=edita(movido,{dia:29},scope);
    assert.equal(r.pregunta,true,"la hoja pregunta igual que al moverlo");
    assert.deepEqual(copia(r.state),copia(s),scope+": el estado entero, como si nunca se hubiera movido");
    assert.deepEqual(cifras(r.state),cifras(s),scope+": Plan, Libre y límite");
  }
});

test("mover dos veces y volver; y tocar el día en que ya está no lo cambia",()=>{
  const {edita,ym}=motor(2026,12,5), s=estado(2026,12,29);
  const dos=edita(edita(s,{dia:17}).state,{dia:20}).state;
  assert.deepEqual(recibo(dos).soloMes,{[ym]:{day:20}});
  assert.deepEqual(recibo(edita(dos,{dia:20}).state).soloMes,{[ym]:{day:20}});
  assert.deepEqual(copia(edita(dos,{dia:29}).state),copia(s));
});

test("meses de 28, 29, 30 y 31 días: vuelve también el recibo del 29, 30 o 31, sin dejar nada apuntado",()=>{
  for(const [Y,M] of [[2027,2],[2028,2],[2026,11],[2026,12]]) for(const day of [1,28,29,30,31]) for(const scope of ["mes","desde"]){
    const {edita,cifras}=motor(Y,M,5), s=estado(Y,M,day), otro=day===17?18:17, r=edita(edita(s,{dia:otro}).state,{dia:day},scope), que=[Y,M,day,scope].join(" ");
    assert.equal(recibo(r.state).soloMes,undefined,que);
    assert.equal(recibo(r.state).day,day,que+": el día de siempre no se recorta");
    if(day>5) assert.deepEqual(copia(r.state),copia(s),que);
    assert.deepEqual(cifras(r.state).plan,cifras(s).plan,que+": Plan y Libre");
    assert.deepEqual(cifras(r.state).limite,cifras(s).limite,que+": límite");
  }
});

test("ya cobrado este mes: no se reescribe",()=>{
  const {edita,ym}=motor(2026,12,20), s=estado(2026,12,29,{soloMes:{[ym]:{day:17}},paidYm:ym,paidDay:17});
  const r=edita(s,{dia:29});
  assert.equal(r.pregunta,false); assert.equal(r.state,s,"ni un campo");
  // Y con el cargo en el extracto, sin marca todavía.
  const b=estado(2026,12,29,{soloMes:{[ym]:{day:17}}}); b.bankTx=[{id:"tx1",ent:"sabadell",date:"2026-12-17",amount:120,merchant:"GIMNASIO SINTETICO",status:"BOOK"}];
  b.accounts=[{id:"c1",ent:"sabadell",role:"fijos",value:2380}];
  const q=edita(b,{dia:29}); assert.equal(q.pregunta,false); assert.equal(q.state,b);
});

test("lo demás no se toca: otro mes, el importe de este mes, otro recibo y una visita sin tocar el día",()=>{
  const {edita,ym}=motor(2026,12,5), enero={[ym+1]:{day:12,amt:90}};
  const s=estado(2026,12,29,{soloMes:Object.assign({[ym]:{day:17,amt:130}},enero)}); s.fixed[1].soloMes={[ym]:{day:15}};
  const r=edita(s,{dia:29}).state;
  assert.deepEqual(recibo(r).soloMes,Object.assign({[ym]:{amt:130}},enero));
  assert.equal(r.fixed[1],s.fixed[1]);
  assert.equal(edita(s,{frecuencia:true}).state,s,"tocar la frecuencia que ya tiene no lo devuelve");
  const imp=recibo(edita(s,{importe:140}).state);
  assert.deepEqual(imp.soloMes,Object.assign({[ym]:{day:17,amt:140}},enero),"cambiar solo el importe no lo devuelve");
  assert.deepEqual(recibo(edita(s,{dia:29,importe:140}).state).soloMes,Object.assign({[ym]:{amt:140}},enero),"las dos cosas a la vez");
  // Sin nada movido este mes, tocar su día de siempre sigue sin guardar nada.
  const limpio=estado(2026,12,29,{soloMes:enero}), q=edita(limpio,{dia:29});
  assert.equal(q.pregunta,false); assert.equal(q.state,limpio);
});

test("su día ya había pasado: vuelve y las cifras son las de no haberlo movido",()=>{
  const {c,edita,cifras}=motor(2026,12,18), s=estado(2026,12,10), r=edita(edita(s,{dia:28}).state,{dia:10}).state;
  assert.equal(recibo(r).soloMes,undefined); assert.equal(c.dayIn(r.fixed[0],12,2026),10);
  assert.deepEqual(cifras(r),cifras(s));
  assert.equal(cifras(s).limite.c,134000,"el límite se propone de verdad: 2.100 − 760");
  // Movido al 17, llega el 20 sin cargo del banco: no está cobrado y también vuelve.
  const antes=estado(2026,12,29), otro=motor(2026,12,20), b=otro.edita(motor(2026,12,5).edita(antes,{dia:17}).state,{dia:29});
  assert.equal(b.pregunta,true); assert.deepEqual(copia(b.state),copia(antes)); assert.deepEqual(otro.cifras(b.state),otro.cifras(antes));
});

test("algo cambia con la hoja abierta: doble toque, otro móvil, un cobro que entra; y uno pendiente no es un cobro",()=>{
  const {c,ym,edita,cifras}=motor(2026,12,20), s=estado(2026,12,29), en=(day,x)=>estado(2026,12,day,Object.assign({soloMes:{[ym]:{day:17}}},x));
  for(const scope of ["mes","desde"]){
    const guarda=edita(en(29),{dia:29},scope).cambio;
    for(const x of [en(29),guarda(en(29)),s,en(29,{soloMes:{[ym]:{day:20}}})]) assert.deepEqual(copia(guarda(x)),copia(s),scope);
    const pagado=en(29,{paidYm:ym,paidDay:17}), r=guarda(pagado);
    assert.deepEqual(recibo(r),recibo(pagado),scope+": pagado mientras tanto, se queda como se pagó"); assert.deepEqual(cifras(r),cifras(pagado));
    const borrado=copia(s); borrado.fixed.shift(); assert.deepEqual(guarda(borrado),borrado,scope+": borrado en el otro móvil, no resucita");
  }
  for(const tx of [{status:"PDNG",amount:120,merchant:"GIMNASIO SINTETICO"},{status:"BOOK",amount:119,merchant:"OTRA COSA"}]){
    const b=en(29); b.accounts=[{id:"c1",ent:"sabadell",role:"fijos",value:2380}]; b.bankTx=[Object.assign({id:"t",ent:"sabadell",date:"2026-12-17"},tx)];
    assert.equal(c.fixedPaymentState(b,b.fixed[0],2026,12,20).paid,false); assert.equal(recibo(edita(b,{dia:29}).state).soloMes,undefined);
  }
});

test("dos móviles, uno en la 338: la vuelta llega al otro y una edición suya de otra cosa no la deshace",()=>{
  // La 338 no cambia ni el motor ni la mezcla: solo la hoja. Su móvil es esta misma mezcla con lo que ella ya tenía guardado.
  const {c,edita}=motor(2026,12,5), s=estado(2026,12,29), movido=edita(s,{dia:17}).state, vuelto=edita(movido,{dia:29}).state;
  const mezcla=(b,l,r)=>copia(c.mergePlanThreeWay(copia(b.fixed),copia(l.fixed),copia(r.fixed),"fixed",[]));
  assert.deepEqual(mezcla(movido,movido,vuelto).rows,copia(s.fixed),"la 338 baja la vuelta");
  assert.deepEqual(mezcla(movido,vuelto,movido).rows,copia(s.fixed),"y la 338 sin tocar nada no la pisa");
  const renombra=copia(movido); renombra.fixed[0].name="Piscina sintética";
  for(const [l,r] of [[vuelto,renombra],[renombra,vuelto]]){
    const x=mezcla(movido,l,r); assert.deepEqual(x.conflicts,[]);
    assert.equal(x.rows[0].name,"Piscina sintética"); assert.equal(x.rows[0].soloMes,undefined); assert.equal(x.rows[0].day,29);
  }
});

test("marcado pagado a mano: ni se pregunta ni se toca, y al desmarcarlo sigue con su importe y su día",()=>{
  // El caso del repaso: 120 € el 29, diciembre movido al 17 y a 130 €, marcado pagado a mano el 17.
  const {c,ym,edita,cifras}=motor(2026,12,23), s=estado(2026,12,29,{soloMes:{[ym]:{day:17,amt:130}}}), m=c.fixedMarcarAMano(s,"r1",2026,12,17);
  const pendiente=x=>copia(c.planChargesMonth(x,12,2026,23).pendingBills).filter(r=>r.day===17&&r.amount===130).length;
  assert.equal(c.fixedEstadoMes(m,m.fixed[0],2026,12,23).paid,true); assert.equal(c.fixedPaymentState(m,m.fixed[0],2026,12,23).paid,false,"no es un cobro del banco");
  assert.equal(pendiente(s),1);
  // Un cargo de 60 € de los 130 no lo paga: sigue mandando la marca.
  const medias=copia(m); medias.accounts=[{id:"c1",ent:"sabadell",role:"fijos",value:2380}]; medias.bankTx=[{id:"p",ent:"sabadell",date:"2026-12-17",amount:60,merchant:"GIMNASIO SINTETICO",status:"BOOK"}];
  assert.equal(c.fixedPaymentState(medias,medias.fixed[0],2026,12,23).paid,false);
  for(const scope of ["mes","desde"]){
    for(const x of [m,medias]){ const r=edita(x,{dia:29},scope); assert.equal(r.pregunta,false,scope); assert.equal(r.state,x,scope+": ni un campo"); }
    const des=c.fixedMarcarAMano(edita(m,{dia:29},scope).state,"r1",2026,12,null);
    assert.deepEqual(recibo(des),recibo(s)); assert.equal(pendiente(des),1); assert.deepEqual(cifras(des),cifras(s),scope+": desmarcado, como antes de marcarlo");
    // Desmarcado sí vuelve; y solo diciembre: una marca de noviembre no lo impide.
    assert.deepEqual(recibo(edita(des,{dia:29},scope).state).soloMes,{[ym]:{amt:130}});
    assert.equal(recibo(edita(c.fixedMarcarAMano(s,"r1",2026,11,29),{dia:29},scope).state).soloMes[ym].day,undefined);
  }
});

test("otro móvil lo marca pagado a mano con la hoja abierta: se guarda lo demás y el día se queda",()=>{
  const {c,ym,edita,cifras}=motor(2026,12,23), s=estado(2026,12,29,{soloMes:{[ym]:{day:17,amt:130}}}), m=copia(c.fixedMarcarAMano(s,"r1",2026,12,17));
  m.fixed[0].name="Piscina sintética";
  for(const scope of ["mes","desde"]){
    const r=edita(s,{dia:29},scope); assert.equal(r.pregunta,true);
    assert.equal(r.cambio(m),m,scope+": ni un campo, y el nombre nuevo del otro móvil sigue"); assert.deepEqual(cifras(r.cambio(m)),cifras(m));
    assert.deepEqual(recibo(c.fixedMarcarAMano(r.cambio(m),"r1",2026,12,null)).soloMes,{[ym]:{day:17,amt:130}});
  }
  // Un 31 en febrero, cobrado mientras: el día de siempre no se queda en 28.
  const f=motor(2027,2,20), a=estado(2027,2,31,{soloMes:{[f.ym]:{day:17}}}), pagado=estado(2027,2,31,{soloMes:{[f.ym]:{day:17}},paidYm:f.ym,paidDay:17});
  assert.equal(f.edita(a,{dia:31}).cambio(pagado),pagado);
});

test("hoja abierta en diciembre y guardada en enero: «Solo diciembre» es diciembre, y enero no se toca",()=>{
  const dic=2026*12+12, abierta={y:2026,m:12}, x=motor(2027,1,1), s=estado(2026,12,29,{soloMes:{[dic]:{day:17},[dic+1]:{day:20}}});
  for(const scope of ["mes","desde"]){
    const r=x.edita(s,{dia:29,abierta},scope);
    assert.deepEqual(recibo(r.state),Object.assign(recibo(s),{soloMes:{[dic+1]:{day:20}}}),scope); assert.deepEqual(x.cifras(r.state).cargos,x.cifras(s).cargos,scope+": enero igual");
    // Pagado diciembre, a mano o por el banco, no se toca nada.
    const mano=x.c.fixedMarcarAMano(s,"r1",2026,12,17), q=x.edita(mano,{dia:29,abierta},scope); assert.equal(q.state,mano); assert.equal(r.cambio(mano),mano);
    const banco=estado(2026,12,29,{soloMes:{[dic]:{day:17}},paidYm:dic,paidDay:17}); assert.equal(r.cambio(banco),banco);
  }
  // Mover y cambiar importe «Solo diciembre» también es diciembre; «Desde ahora» sigue siendo desde hoy.
  assert.deepEqual(recibo(x.edita(s,{dia:22,importe:140,abierta}).state),Object.assign(recibo(s),{soloMes:{[dic]:{day:22,amt:140},[dic+1]:{day:20}}}));
  assert.deepEqual(copia(x.edita(s,{importe:140,abierta},"desde").state),copia(x.edita(s,{importe:140},"desde").state));
  // Abierta y guardada en enero, enero es el que vuelve.
  assert.deepEqual(recibo(x.edita(s,{dia:29}).state).soloMes,{[dic]:{day:17}});
});
