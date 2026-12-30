import assert from "node:assert/strict";
import fs from "node:fs";
import {loadPureLogicFromFile} from "../scripts/load-pure-logic.mjs";

/* PREGUNTAR EL CONCEPTO DE UN BIZUM ENVIADO (encargo 24/12/2026). Datos inventados. */
const c=loadPureLogicFromFile();
let total=0, fallos=0;
function test(name,fn){ total++; try{ fn(); console.log("✓ "+name); }catch(e){ fallos++; console.log("✗ "+name+"\n  "+String(e&&e.message||e).split("\n")[0]); } }
const HOY="2026-12-24";
const d=(x)=>new Date(x+"T12:00:00").toISOString();
const biz=(id,extra)=>Object.assign({id, date:d("2026-12-23"), amount:20, merchant:"Bizum a Marta", obName:"Bizum a Marta", category:"otros", source:"ob", ent:"trade_republic"}, extra||{});
const st=(expenses,extra)=>Object.assign({expenses, reciboNo:[], reciboNoAt:{}}, extra||{});
const same=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b));
const ids=(s)=>c.bizumConceptoPendientes(s,HOY).map(e=>e.id);
const fila=(s,id)=>s.expenses.find(e=>e.id===id);
const DIA_MS=864e5;
const unionBc=(a,b,ahora)=>Object.assign({}, a, {bizumConcepto:c.bizumConceptoUnion(a.bizumConcepto, b.bizumConcepto, ahora)});

test("al cambiar de pestaña, buscar preguntas pendientes no calcula la identidad de todo el histórico", ()=>{
  // La consulta de la hoja cerrada se repite en cada render. Un gasto manual se
  // puede descartar por su origen, sin construir su identidad ni leer el importe.
  let lecturas=0;
  const manuales=Array.from({length:1200},(_,i)=>({
    id:"m"+i, source:"manual", date:d("2026-12-23"),
    get amount(){ lecturas++; return 1; }
  }));
  same(ids(st([...manuales,biz("unico")])), ["unico"]);
  assert.equal(lecturas,0);
});

test("pregunta por un Bizum enviado reciente sin concepto", ()=>{
  same(ids(st([biz("a")])), ["a"]);
  same(ids(st([biz("b",{merchant:"BIZUM ENVIADO", obName:"BIZUM ENVIADO", note:"Movimiento"})])), ["b"]);
  same(ids(st([biz("g",{merchant:"Movimiento", obName:"Movimiento", note:"Bizum enviado · Transferencia inmediata"})])), ["g"]);
});

test("no pregunta si hay concepto útil, si es recibido, si es a mano o si es antiguo", ()=>{
  same(ids(st([biz("c",{note:"cena del sábado"})])), []);
  same(ids(st([biz("m",{noteEdited:true})])), [], "escrito (o borrado) a mano");
  same(ids(st([biz("r",{amount:-20, merchant:"Bizum de Marta", obName:"Bizum de Marta"})])), [], "recibido");
  same(ids(st([biz("h",{source:"manual", ent:undefined})])), [], "apuntado a mano");
  same(ids(st([biz("v",{date:d("2026-11-20")})])), [], "histórico");
  same(ids(st([biz("t",{merchant:"Mercadona", obName:"Mercadona"})])), [], "no es Bizum");
  same(ids(st([biz("p",{possibleDup:true})])), []);
});

test("nombre en el título no es concepto: «Bizum a Marta» sin nota se pregunta", ()=>{
  assert.equal(c.bizumConceptoUtil(biz("a")), false);
  assert.equal(c.bizumConceptoUtil(biz("a",{note:"Bizum a Marta"})), false, "nota que repite el título");
  assert.equal(c.bizumConceptoUtil(biz("a",{note:"regalo Marta"})), true);
});

test("contestar guarda el concepto como a mano y no vuelve a preguntar", ()=>{
  const s=st([biz("a")]);
  const out=c.bizumConceptoGuardar(s,[{e:fila(s,"a"), texto:"  regalo de cumple  "}], 1000);
  assert.equal(fila(out,"a").note, "regalo de cumple");
  assert.equal(fila(out,"a").noteEdited, true);
  same(ids(out), []);
  assert.ok(out.bizumConcepto&&out.bizumConcepto["#a"]>=1000); assert.equal(out.reciboNo.length, 0);
});

test("«no» o cerrar: no se vuelve a preguntar, y el movimiento no cambia", ()=>{
  const s=st([biz("a"), biz("b",{amount:12})]);
  const antes=JSON.stringify(s.expenses);
  const out=c.bizumConceptoCerrar(s, c.bizumConceptoPendientes(s,HOY), 1000);
  assert.equal(JSON.stringify(out.expenses), antes);
  same(ids(out), []);
  // Resincronizar: el banco vuelve a traer la misma fila sin concepto.
  const resync=Object.assign({},out,{expenses:c.enrichNotesFromBankTx(out.expenses,[{id:"x", date:"2026-12-23", amount:20, merchant:"Bizum a Marta", note:""}])});
  same(ids(resync), []);
});

test("varios a la vez: todos pendientes para UNA hoja; guardar unos y dejar otros en blanco", ()=>{
  const s=st([biz("a"), biz("b",{amount:12, merchant:"Bizum a Leo", obName:"Bizum a Leo"}), biz("c",{amount:7, note:"entradas"})]);
  const p=c.bizumConceptoPendientes(s,HOY);
  same(p.map(e=>e.id).sort(), ["a","b"]);
  let out=c.bizumConceptoGuardar(s,[{e:fila(s,"a"), texto:"cena"}], 1000);
  out=c.bizumConceptoCerrar(out,[fila(s,"b")], 1000);
  assert.equal(fila(out,"a").note, "cena");
  assert.equal(fila(out,"b").note, undefined);
  same(ids(out), []);
});

test("un concepto escrito a mano no se pisa nunca: ni al contestar, ni al resincronizar, ni desde otro móvil", ()=>{
  const s=st([biz("a",{note:"lo mío", noteEdited:true, noteEditAt:500})]);
  const out=c.bizumConceptoGuardar(s,[{e:fila(s,"a"), texto:"otra cosa"}], 1000);
  assert.equal(fila(out,"a").note, "lo mío");
  const bank=c.enrichNotesFromBankTx(out.expenses,[{id:"x", date:"2026-12-23", amount:20, merchant:"Bizum a Marta", note:"Bizum enviado"}]);
  assert.equal(bank[0].note, "lo mío");
  // Otro móvil con la nota del banco (sin editar): gana la escrita a mano.
  const otro=[biz("a",{note:"Bizum enviado"})];
  const m=c.mergeExpensesFromCloud(out.expenses, otro).list;
  assert.equal(m.find(e=>e.id==="a").note, "lo mío");
  assert.equal(m.find(e=>e.id==="a").noteEdited, true);
});

test("otro móvil: el descarte y la respuesta viajan en bizumConcepto y se unen por hora", ()=>{
  const local=st([biz("a")]);
  const otroMovil=c.bizumConceptoCerrar(st([biz("a")]), [biz("a")], 2000);
  const fusion=unionBc(local, otroMovil, 2000);
  same(ids(fusion), [], "descartado en el otro móvil");
  // Otro id local sin extId: i|ident ya no vale entre móviles, así que se vuelve a preguntar.
  const otroId=st([biz("zzz")]);
  same(ids(unionBc(otroId, otroMovil, 2000)), ["zzz"]);
  // Con la referencia del banco, el mismo apunte con otro id sí queda cerrado.
  const otroRef=c.bizumConceptoCerrar(st([biz("a",{extId:"tx-1"})]), [biz("a",{extId:"tx-1"})], 2000);
  same(ids(unionBc(st([biz("zzz",{extId:"tx-1"})]), otroRef, 2000)), []);
  // La respuesta (concepto escrito) llega por la fila de la nube con nota_edit.
  const respondido=c.bizumConceptoGuardar(st([biz("a")]), [{e:biz("a"), texto:"cena"}], 3000);
  const aqui=c.mergeExpensesFromCloud([biz("a")], respondido.expenses).list;
  assert.equal(aqui.find(e=>e.id==="a").note, "cena");
  same(ids(unionBc(st(aqui), respondido, 3000)), []);
});

test("no toca importe, categoría ni fecha", ()=>{
  const s=st([biz("a"), biz("b",{amount:12, category:"ocio", date:d("2026-12-22")})]);
  const campos=(x)=>JSON.stringify(x.expenses.map(e=>[e.id,e.amount,e.category,e.date]));
  const antes=campos(s);
  assert.equal(campos(c.bizumConceptoGuardar(s,[{e:fila(s,"a"), texto:"cena"}],1000)), antes);
  assert.equal(campos(c.bizumConceptoCerrar(s,s.expenses,1000)), antes);
});

test("espacio aparte bizumConcepto viaja en slimForCloud y se excluye de ESTADO3_FUERA en versión nueva", ()=>{
  const s=c.bizumConceptoCerrar(st([biz("a")]), [biz("a")], 1_766_590_000_000);
  const slim=c.slimForCloud(s);
  assert.ok(slim.bizumConcepto&&slim.bizumConcepto["#a"], "viaja en slimForCloud");
  assert.equal(c.estadoSyncBase(s).bizumConcepto, undefined, "en versión nueva tiene unión propia");
});

test("textos cortos en es, en y ca", ()=>{
  ["bz_c_title","bz_c_title_n","bz_c_sub","bz_c_ph","bz_c_save","bz_c_no","bz_c_chg","bz_c_use","bz_c_ok"].forEach(k=>{
    ["es","en","ca"].forEach(l=>{ const L=JSON.parse(fs.readFileSync(new URL("../public/i18n/"+l+".json",import.meta.url),"utf8")); assert.ok(L[k], l+" "+k); assert.ok(L[k].length<=60, l+" "+k+" largo"); });
  });
});

/* Gemelos: dos Bizum enviados idénticos el mismo día SIN ordinal comparten reciboNoIdentidad. */
const I_GEM='i|["trade_republic","2026-12-23",20,"Bizum a Marta"]';

test("gemelos sin ordinal: descartar uno deja el otro pendiente", ()=>{
  const s=st([biz("a"), biz("b")]);
  assert.equal(c.reciboNoIdentidad(fila(s,"a")), c.reciboNoIdentidad(fila(s,"b")), "misma identidad");
  same(ids(s).sort(), ["a","b"]);
  same(ids(c.bizumConceptoCerrar(s,[fila(s,"a")],1000)), ["b"]);
  same(ids(c.bizumConceptoCerrar(s,[fila(s,"b")],1000)), ["a"]);
  same(ids(c.bizumConceptoCerrar(s,s.expenses,1000)), [], "descartar los dos cierra los dos");
});

test("gemelos sin ordinal: contestar uno no marca el otro", ()=>{
  const s=st([biz("a"), biz("b")]);
  const out=c.bizumConceptoGuardar(s,[{e:fila(s,"a"), texto:"cena"}], 1000);
  assert.equal(fila(out,"a").note, "cena");
  assert.equal(fila(out,"b").note, undefined);
  same(ids(out), ["b"]);
});

test("gemelos sin ordinal: tres iguales, descartar uno deja los otros dos", ()=>{
  const s=st([biz("a"), biz("b"), biz("c")]);
  same(ids(c.bizumConceptoCerrar(s,[fila(s,"a")],1000)).sort(), ["b","c"]);
});

test("con ordinal sigue bien: descartar o contestar uno no toca al otro, y otro móvil lo encuentra", ()=>{
  const s=st([biz("a",{obOrd:1}), biz("b",{obOrd:2})]);
  same(ids(c.bizumConceptoCerrar(s,[fila(s,"a")],1000)), ["b"]);
  same(ids(c.bizumConceptoGuardar(s,[{e:fila(s,"b"), texto:"cena"}],1000)), ["a"]);
  // Otro móvil, otros ids, con ordinal y sin extId: el ordinal no basta para cerrar otro id.
  const otro=c.bizumConceptoCerrar(st([biz("a",{obOrd:1}), biz("b",{obOrd:2})]), [biz("a",{obOrd:1})], 2000);
  const aqui=st([biz("x",{obOrd:1}), biz("y",{obOrd:2})]);
  same(ids(unionBc(aqui, otro, 2000)).sort(), ["x","y"]);
  // Con extId distinto por apunte, el otro móvil reconoce solo el descartado aunque cambie el id.
  const otroE=c.bizumConceptoCerrar(st([biz("a",{obOrd:1, extId:"tx-1"}), biz("b",{obOrd:2, extId:"tx-2"})]), [biz("a",{obOrd:1, extId:"tx-1"})], 2000);
  const aquiE=st([biz("x",{obOrd:1, extId:"tx-1"}), biz("y",{obOrd:2, extId:"tx-2"})]);
  same(ids(unionBc(aquiE, otroE, 2000)), ["y"]);
});

test("otro móvil sin extId: con otro id, un descarte no cierra la fila; la nota escrita sí evita preguntar", ()=>{
  const otro=c.bizumConceptoCerrar(st([biz("a")]), [biz("a")], 2000);
  const aqui=st([biz("zzz")]);
  same(ids(unionBc(aqui, otro, 2000)), ["zzz"], "sin extId no se cruza por identidad");
  const resp=c.bizumConceptoGuardar(st([biz("a")]), [{e:biz("a"), texto:"cena"}], 3000);
  const aqui2=st([biz("yyy",{note:"cena", noteEdited:true})]);
  same(ids(unionBc(aqui2, resp, 3000)), [], "la nota escrita a mano no se pregunta");
  // Una marca i|ident antigua, sola, no cierra una fila sin extId.
  const soloMarca=st([biz("q")], {bizumConcepto:{[I_GEM]:1000}});
  same(ids(soloMarca), ["q"]);
});

test("gemelos en otro móvil con otros ids: la identidad compartida no vale y se vuelven a preguntar los dos", ()=>{
  const otro=c.bizumConceptoCerrar(st([biz("a"), biz("b")]), [biz("a")], 2000);
  // Mismos ids que allí: solo el descartado queda cerrado.
  const mismos=st([biz("a"), biz("b")]);
  same(ids(unionBc(mismos, otro, 2000)), ["b"]);
  // Otros ids: no se sabe cuál de los dos era, así que se pregunta por los dos (antes no se preguntaba por ninguno).
  const otros=st([biz("x"), biz("y")]);
  same(ids(unionBc(otros, otro, 2000)).sort(), ["x","y"]);
});


/* === PRUEBAS NUEVAS (encargo 24/12/2026: revalidación, gemelos, espacio aparte y convivencia PR 375) === */

test("fallo 1a: fila a pasa a ser b (misma identidad / pendiente->contabilizada): guarda «cena» en b y no la silencia sin nota", ()=>{
  const a=biz("a",{obPending:true, extId:"pend-1"});
  const b=biz("b",{extId:"book-1", obPendingRef:"pend-1"});
  const sActual=st([b]);
  const out=c.bizumConceptoGuardar(sActual, [{e:a, texto:"cena"}], 1000);
  assert.equal(fila(out,"b").note, "cena");
  assert.equal(fila(out,"b").noteEdited, true);
  same(ids(out), []);
  // También sin extId (misma identidad única, otro id).
  const s2=st([biz("b2")]);
  const out2=c.bizumConceptoGuardar(s2, [{e:biz("a2"), texto:"cena"}], 1000);
  assert.equal(fila(out2,"b2").note, "cena");
  same(ids(out2), []);
});

test("fallo 1b: fila a pasa a ser b cambiando además la fecha (sin enlace): no marca resuelto y conserva borrador", ()=>{
  const a=biz("a",{date:d("2026-12-22")});
  const b=biz("b",{date:d("2026-12-23")});
  const sActual=st([b]);
  assert.equal(typeof c.bizumConceptoGuardarDetalle, "function", "falta bizumConceptoGuardarDetalle");
  const res=c.bizumConceptoGuardarDetalle(sActual, [{e:a, texto:"cena"}], 1000);
  assert.equal(fila(res.state,"b").note, undefined);
  same(ids(res.state), ["b"]);
  assert.equal(res.borradores.length, 1);
  assert.equal(res.borradores[0].texto, "cena");
});

test("fallo 1c: mismo id pero ahora es otro movimiento (39 a Leo): no copia «cena», no marca ni silencia al cerrar", ()=>{
  const aAntes=biz("a");
  const leo=biz("a",{amount:39, merchant:"Bizum a Leo", obName:"Bizum a Leo"});
  const sActual=st([leo]);
  const out=c.bizumConceptoGuardar(sActual, [{e:aAntes, texto:"cena"}], 1000);
  assert.equal(fila(out,"a").note, undefined, "no debe copiar «cena» al movimiento de Leo");
  same(ids(out), ["a"], "Leo sigue pendiente");
  if(typeof c.bizumConceptoGuardarDetalle==="function"){
    const det=c.bizumConceptoGuardarDetalle(sActual, [{e:aAntes, texto:"cena"}], 1000);
    assert.equal(det.borradores.length, 1);
    assert.equal(det.borradores[0].texto, "cena");
  }
  const cerr=c.bizumConceptoCerrar(sActual, [aAntes], 1000);
  same(ids(cerr), ["a"], "cerrar la ficha vieja no debe silenciar al nuevo movimiento");
});

test("fallo 1d: fila enlazada a un recibo mientras la hoja estaba abierta: no escribe nota y conserva borrador", ()=>{
  const aAntes=biz("a");
  const aRecibo=biz("a",{reciboId:"rec-42"});
  const sActual=st([aRecibo]);
  const out=c.bizumConceptoGuardar(sActual, [{e:aAntes, texto:"cena"}], 1000);
  assert.equal(fila(out,"a").note, undefined, "ya no era candidato");
  if(typeof c.bizumConceptoGuardarDetalle==="function"){
    const det=c.bizumConceptoGuardarDetalle(sActual, [{e:aAntes, texto:"cena"}], 1000);
    assert.equal(det.borradores.length, 1);
    assert.equal(det.borradores[0].texto, "cena");
  }
});

test("fallo 2a: gemelos sin ordinal, se contesta solo a y luego a desaparece: b sigue preguntándose", ()=>{
  const s=st([biz("a"), biz("b")]);
  const trasA=c.bizumConceptoGuardar(s, [{e:fila(s,"a"), texto:"cena"}], 1000);
  // Desaparece a (borrada o sustituida): ahora b es única en expenses.
  const sinA=Object.assign({}, trasA, {expenses:[fila(trasA,"b")]});
  same(ids(sinA), ["b"], "una marca puesta con ambigüedad no puede cerrar al gemelo b");
  // Igual al descartar solo a.
  const descA=c.bizumConceptoCerrar(s, [fila(s,"a")], 1000);
  const sinA2=Object.assign({}, descA, {expenses:[fila(descA,"b")]});
  same(ids(sinA2), ["b"]);
});

test("fallo 2b: dos móviles que ven cada uno un gemelo distinto: contestar uno no silencia al otro", ()=>{
  // Caso 1: móvil 1 veía los dos gemelos y contesta solo a; móvil 2 solo ve b.
  const m1=c.bizumConceptoGuardar(st([biz("a"), biz("b")]), [{e:biz("a"), texto:"cena"}], 2000);
  const m2=st([biz("b")]);
  same(ids(unionBc(m2, m1, 2000)), ["b"]);
  // Caso 2: móvil 1 solo ve a (extId tx-1) y lo contesta; móvil 2 solo ve b (extId tx-2).
  const m1ext=c.bizumConceptoGuardar(st([biz("a",{extId:"tx-1"})]), [{e:biz("a",{extId:"tx-1"}), texto:"cena"}], 2000);
  const m2ext=st([biz("b",{extId:"tx-2"})]);
  same(ids(unionBc(m2ext, m1ext, 2000)), ["b"], "distinto extId es otro gemelo");
  // Mismo extId con otro id local sí se reconoce.
  const m2mismo=st([biz("zzz",{extId:"tx-1"})]);
  same(ids(unionBc(m2mismo, m1ext, 2000)), []);
});

test("fallo 3: espacio aparte de reciboNo — con 400 traspasoNo|, responder no expulsa ninguno (lista ni reloj) y caduca corto", ()=>{
  const reciboNo=[], reciboNoAt={};
  for(let i=0;i<400;i++){ const k="traspasoNo|t"+i; reciboNo.push(k); reciboNoAt[k]=100+i; }
  const s=st([biz("a"), biz("b",{amount:15})], {reciboNo, reciboNoAt});
  const ahora=1_766_590_000_000;
  let out=c.bizumConceptoGuardar(s, [{e:fila(s,"a"), texto:"cena"}], ahora);
  out=c.bizumConceptoCerrar(out, [fila(out,"b")], ahora+10);
  assert.equal(out.reciboNo.length, 400, "reciboNo intacto");
  assert.equal(Object.keys(out.reciboNoAt).length, 400, "reciboNoAt intacto");
  assert.equal(out.reciboNo[0], "traspasoNo|t0", "no se expulsa el primero");
  assert.equal(out.reciboNo[399], "traspasoNo|t399", "no se expulsa el último");
  assert.ok(out.reciboNoAt["traspasoNo|t0"]===100 && out.reciboNoAt["traspasoNo|t1"]===101, "reloj de traspasos intacto");
  assert.ok(out.bizumConcepto && Object.keys(out.bizumConcepto).length>0, "marcas en espacio aparte");
  // Caducidad corta: pasados 22 días las marcas viejas se podan.
  const futuro=ahora+22*DIA_MS;
  const podado=c.bizumConceptoUnion(out.bizumConcepto, {}, futuro);
  assert.equal(Object.keys(podado).length, 0, "marcas viejas caducan");
  // Recientes (<21 días) sobreviven.
  const reciente=c.bizumConceptoUnion(out.bizumConcepto, {}, ahora+10*DIA_MS);
  assert.ok(Object.keys(reciente).length>0, "marcas dentro del plazo siguen vivas");
});

test("convivencia PR 375: cargo en deudaPagoOk o en viaje.pagos no se pregunta ni se sobrescribe al guardar", ()=>{
  const a=biz("a"), b=biz("b",{amount:30});
  const sDeuda=st([a], {reciboNo:["deudaPagoOk|a"], reciboNoAt:{"deudaPagoOk|a":1000}});
  same(ids(sDeuda), [], "deudaPagoOk no se pregunta");
  const sViaje=st([b], {shared:[{id:"g1", people:["Yo","Marta"], viaje:{desde:"2026-12-20", hasta:"2026-12-25", pagos:[{id:"p1", bankId:"b", de:"Yo", a:"Marta", amount:30}]}}]});
  same(ids(sViaje), [], "viaje.pagos no se pregunta");
  // Si entra en deudaPagoOk o viaje.pagos con la hoja abierta, al guardar no escribe nota.
  const outD=c.bizumConceptoGuardar(sDeuda, [{e:a, texto:"cena"}], 2000);
  assert.equal(fila(outD,"a").note, undefined);
  const outV=c.bizumConceptoGuardar(sViaje, [{e:b, texto:"cena"}], 2000);
  assert.equal(fila(outV,"b").note, undefined);
});


test("fallo 2c: partición 1+1 sin extId: m1 solo ve a y contesta; m2 solo ve b y, tras unir, b sigue pendiente", ()=>{
  const m1=c.bizumConceptoGuardar(st([biz("a")]), [{e:biz("a"), texto:"cena"}], 2000);
  assert.equal(m1.bizumConcepto[I_GEM], undefined, "no se escribe i|ident sin extId");
  const m2=st([biz("b")]);
  same(ids(unionBc(m2, m1, 2000)), ["b"]);
  const d1=c.bizumConceptoCerrar(st([biz("a")]), [biz("a")], 2100);
  same(ids(unionBc(st([biz("b")]), d1, 2100)), ["b"], "descartar en m1 tampoco cierra b");
  // El mismo móvil que contestó sigue sin repreguntar su propia fila por #id.
  same(ids(m1), []);
});

test("su trozo tarda, falta o es de otra versión: al abrir la app no sale ningún aviso; con él, la hoja", ()=>{
  const cut=(f,a,b)=>{ const s=fs.readFileSync(f,"utf8"), i=s.indexOf(a), j=s.indexOf(b,i); assert.ok(i>=0&&j>i,"no encuentro "+a); return s.slice(i,j); };
  const monta=(e)=>Function("e","const React={createElement:function(c,p){ return typeof c===\"function\"&&c.name.indexOf(\"Puerta\")>=0?c(p):{c:c}; }}, window={BizumConceptoHoja:\"hoja\"};"
    +"function useTrozo(){ return [e,false,function(){}]; } function MediasHoja(){} function AbriendoTrozo(){}"
    +cut("src/modules/15-import-hoja.js","function PuertaTrozo(","function SheetImport(")
    +cut("src/modules/11-app-main.js","function BizumConceptoPuerta(","function App(")+"return BizumConceptoPuerta({});")(e);
  ["","tarda","falta","medias"].forEach(e=>assert.equal(monta(e),null,"estado «"+e+"»"));
  assert.equal(monta("ok").c,"hoja");
});

console.log(total-fallos+"/"+total+" OK");
process.exit(fallos?1:0);
