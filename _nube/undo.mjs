// Deshacer una importacion que solo creo recibos: node undo.mjs ARBOL
import fs from "node:fs"; import path from "node:path"; import { version } from "./comun18.mjs";
const R = process.argv[2], lee = fs.readFileSync; fs.readFileSync = (p, ...a) => String(p).replaceAll("\\", "/").endsWith("public/import-banco.js") ? lee(path.join(R, "src/lazy/import-banco.js"), ...a) : lee(p, ...a);
const { c } = await version(R); let mal = 0; const ve = (q, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) mal++; console.log(ok ? "bien" : "MAL ", q, JSON.stringify(a)); };
const st = { accounts: [{ id: "a", ent: "sabadell", value: 500, role: "fijos" }], settings: {}, debts: [], investments: [], fixed: [{ id: "previo", name: "Previo", amount: 9, account: "sabadell", freq: "mes" }, { id: "luz", name: "Luz", amount: 12, account: "sabadell", freq: "mes", day: 12 }],
  expenses: [{ id: "c1", date: new Date().toISOString(), amount: 12, merchant: "Luz", source: "ob", ent: "sabadell", reciboId: "luz" }], lastHistImport: { batchId: "h", localIds: [], cloudIds: [], fixedIds: ["luz"] } };
ve("se ofrece deshacer", c.histCanUndo(st), true); const r = c.histUndoBatch(st, st.lastHistImport), n = r.nextState;
ve("queda el de antes", n.fixed.map(f => f.id), ["previo"]); ve("consta el borrado", !!(n.reciboBorrado || {}).luz, true); ve("el cargo pierde la marca y sube", [(n.expenses[0] || {}).reciboId || null, (r.subir || []).map(e => e.id)], [null, ["c1"]]);
ve("dos veces no hace nada", c.histUndoBatch(n, st.lastHistImport).nextState.fixed.length, 1); const pinta = x => c.saldoCuentaMostrada(x.accounts[0], c.insumosSaldoGasto(x)); ve("lo que se ve de la cuenta no se mueve", pinta(n), pinta(st)); console.log("MAL", mal); process.exit(mal ? 1 : 0);
