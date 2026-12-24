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
  assert.ok(out.reciboNo.some(k=>k==="traspasoNo|bizumConcepto|#a"));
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

test("otro móvil: el descarte y la respuesta viajan en reciboNo y se unen por hora", ()=>{
  const local=st([biz("a")]);
  const otroMovil=c.bizumConceptoCerrar(st([biz("a")]), [biz("a")], 2000);
  const u=c.reciboNoUnion(local, otroMovil);
  const fusion=Object.assign({}, local, u);
  same(ids(fusion), [], "descartado en el otro móvil");
  // La misma fila con OTRO id local en este móvil: la encuentra por el apunte del banco.
  const otroId=st([biz("zzz")]);
  same(ids(Object.assign({}, otroId, c.reciboNoUnion(otroId, otroMovil))), []);
  // La respuesta (concepto escrito) llega por la fila de la nube con nota_edit.
  const respondido=c.bizumConceptoGuardar(st([biz("a")]), [{e:biz("a"), texto:"cena"}], 3000);
  const aqui=c.mergeExpensesFromCloud([biz("a")], respondido.expenses).list;
  assert.equal(aqui.find(e=>e.id==="a").note, "cena");
  same(ids(Object.assign({}, st(aqui), c.reciboNoUnion(st(aqui), respondido))), []);
});

test("no toca importe, categoría ni fecha", ()=>{
  const s=st([biz("a"), biz("b",{amount:12, category:"ocio", date:d("2026-12-22")})]);
  const campos=(x)=>JSON.stringify(x.expenses.map(e=>[e.id,e.amount,e.category,e.date]));
  const antes=campos(s);
  assert.equal(campos(c.bizumConceptoGuardar(s,[{e:fila(s,"a"), texto:"cena"}],1000)), antes);
  assert.equal(campos(c.bizumConceptoCerrar(s,s.expenses,1000)), antes);
});

test("las marcas no caducan al pasar del tope de reciboNo", ()=>{
  assert.equal(c.reciboNoEsAlias("traspasoNo|bizumConcepto|#a"), true);
});

test("textos cortos en es, en y ca", ()=>{
  ["bz_c_title","bz_c_title_n","bz_c_sub","bz_c_ph","bz_c_save","bz_c_no"].forEach(k=>{
    ["es","en","ca"].forEach(l=>{ const L=JSON.parse(fs.readFileSync(new URL("../public/i18n/"+l+".json",import.meta.url),"utf8")); assert.ok(L[k], l+" "+k); assert.ok(L[k].length<=60, l+" "+k+" largo"); });
  });
});

console.log(total-fallos+"/"+total+" OK");
process.exit(fallos?1:0);
