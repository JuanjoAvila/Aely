export const M=[
[
"control",
"src/modules/00-core.js",
"",
""
],
[
"sin vista",
"src/modules/00-core.js",
"if(i&&!hecha&&fila&&!(vista",
"if(false&&!(vista"
],
[
"sin solo tras el primero",
"src/modules/00-core.js",
"if(i&&!hecha&&fila&&!(vista",
"if(!hecha&&fila&&!(vista"
],
[
"sin mirar el dia",
"src/modules/00-core.js",
"&&Date.parse(fila.fecha)===Date.parse(vista.fecha))) return null",
"))return null"
],
[
"mano mezclada",
"src/modules/00-core.js",
"if(mano!==isManualExpenseSource(vieja.source)) return;",
""
],
[
"sin fuente distinta",
"src/modules/00-core.js",
"!delBanco&&e.source!==vieja.source||",
""
],
[
"sin referencia",
"src/modules/00-core.js",
"e.extId&&vieja.extId||otroCargo(vieja,e)",
"otroCargo(vieja,e)"
],
[
"sin aviso fundido",
"src/modules/00-core.js",
"if(!mano&&otra(vieja,delBanco)) return;",
""
],
[
"banco mira todas",
"src/modules/00-core.js",
"otra(vieja,delBanco)",
"otra(vieja)"
],
[
"otra solo nube",
"src/modules/00-core.js",
"rows.map(expenseFromRow).concat(s.expenses||[]).some(",
"rows.map(expenseFromRow).some("
],
[
"otra solo aqui",
"src/modules/00-core.js",
"rows.map(expenseFromRow).concat(s.expenses||[]).some(",
"(s.expenses||[]).some("
],
[
"sin cifraEditAt no adopta",
"src/modules/00-core.js",
"if(otra(e)) out.hueco.push({mia:e,buena:vieja,cifra:true}); return; }",
"return; }"
],
[
"adopta siempre",
"src/modules/00-core.js",
"if(otra(e)) out.hueco",
"out.hueco"
],
[
"pierde banco quita",
"src/modules/00-core.js",
"else if(mano) out.pierde.push(e); else out.hueco.push({mia:e,buena:vieja,cifra:true});",
"else out.pierde.push(e);"
],
[
"sin margen",
"src/modules/00-core.js",
"nacio+VERSION_MARGEN_MS) out.gana",
"nacio) out.gana"
],
[
"adopta sin importe",
"src/modules/00-core.js",
"cifra?{amount:a.amount}:null",
"null"
],
[
"adopta pisa",
"src/modules/00-core.js",
"if(!x||!cifra&&keyOfExpenseLegacy",
"if(!x||keyOfExpenseLegacy"
],
[
"levanta con cifra",
"src/modules/00-core.js",
"return !cifra&&expenseDeletionKey(a)!==dejada",
"return expenseDeletionKey(a)!==dejada"
],
[
"fuera por clave",
"src/modules/00-core.js",
"return f.id===e.id&&keyOfExpense(f)===keyOfExpense(e);",
"return keyOfExpense(f)===keyOfExpense(e);"
],
[
"lapida siempre",
"src/modules/00-core.js",
"&&(isManualExpenseSource(p.vieja.source)||expenseKnownIdentity(p.vieja))",
""
],
[
"borrado sin fuente",
"src/modules/00-core.js",
",source:e.source,ent:e.ent,obAcc:e.obAcc,obOrd:e.obOrd};",
"};"
],
[
"borrado sin ordinal",
"src/modules/00-core.js",
"obAcc:e.obAcc,obOrd:e.obOrd};",
"obAcc:e.obAcc};"
],
[
"editar sin borrados",
"src/modules/04-tab-gastos.js",
".concat(esFilaDeBanco(orig)?borradosPorSubir(state).filter(esFilaDeBanco):[])",
""
],
[
"editar con todos",
"src/modules/04-tab-gastos.js",
"esFilaDeBanco(orig)?borradosPorSubir(state).filter(esFilaDeBanco):[]",
"borradosPorSubir(state)"
],
[
"sin destapados",
"src/modules/01-i18n.js",
"borradosDestapados(migra",
"(migra"
],
[
"destapa sin titular",
"src/modules/00-core.js",
"if(!b||(b.owner||null)!==(s._historyOwner||null)||(s.deleted",
"if(!b||(s.deleted"
],
[
"destapa con lapida",
"src/modules/00-core.js",
"||(s.deleted||[]).indexOf(b.lapida)>=0||",
"||"
],
[
"destapa vivo",
"src/modules/00-core.js",
"||(s.expenses||[]).some(function(e){ return e.id===b.id; })) return s;",
") return s;"
],
[
"destapa a mano",
"src/modules/00-core.js",
"return esFilaDeBanco(e)&&expenseDeletionKey(e)===b.lapida",
"return expenseDeletionKey(e)===b.lapida"
],
[
"destapa con ref",
"src/modules/00-core.js",
"{id:b.id,date:b.date,extId:null}",
"{id:b.id,date:b.date}"
],
[
"destapa sin fecha",
"src/modules/00-core.js",
"{id:b.id,date:b.date,extId:null}",
"{id:b.id,extId:null}"
],
[
"destapa sin adoptar",
"src/modules/00-core.js",
"expenseDeletionKey(y)===b.lapida?s:adoptaHueco(s,x,y)",
"adoptaHueco(s,x,y)"
],
[
"destapa aunque no cambie",
"src/modules/00-core.js",
"return next===s?s:Object.assign({},next,lapidaPon(next,b.lapida));",
"return Object.assign({},next,lapidaPon(next,b.lapida));"
],
[
"destapa sin lapida",
"src/modules/00-core.js",
"return next===s?s:Object.assign({},next,lapidaPon(next,b.lapida));",
"return next;"
],
[
"sin cifraEditAt",
"src/modules/04-tab-gastos.js",
",{cifraEditAt:Date.now()}",
",{}"
]
];
