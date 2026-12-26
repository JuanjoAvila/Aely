import fs from "node:fs"; import {pathToFileURL} from "node:url";
const HOY="2026-12-26";
export async function cargar(R){
  const {loadPureLogic}=await import(pathToFileURL(R+"scripts/load-pure-logic.mjs"));
  const src=f=>fs.readFileSync(R+f,"utf8").replaceAll("\r\n","\n"), order=JSON.parse(src("src/build-order.json"));
  const c=loadPureLogic(src("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>src("src/modules/"+f)).join("\n")));
  const reloj={ms:Date.parse(HOY+"T10:00:00Z")};
  c.Date=class extends Date{constructor(...a){super(...(a.length?a:[reloj.ms]));}static now(){return reloj.ms;}};
  // El traductor del servidor de ESTA versión: del extracto del banco (PSD2) a lo que recibe la app.
  let ts=src("supabase/functions/_shared/enablebanking.ts"); ts=ts.slice(ts.indexOf("export function mapTransaction("));
  ts=ts.slice(0,ts.indexOf("\n}\n")+3).replace("export ","").replace(/: any\b|: string\[\]|: string\b|: number\b|: boolean\b/g,"");
  const mapTransaction=new Function(ts+";return mapTransaction;")();
  return {c,reloj,mapTransaction,R};
}
export function sincroniza(V,prev,links){
  const c=V.c, now=new c.Date(), y=now.getFullYear(), m=now.getMonth()+1, d=now.getDate(), at=c.Date.now();
  const txs=c.flattenBankTx(links,prev.bankTx,prev);
  let inv=prev; const add=c.importObExpenses(prev,txs,links);
  if(add) c.cuotasDeDeudaPorMarcar(Object.assign({},inv,{expenses:add.concat(inv.expenses||[])})).forEach(a=>{ if(add.indexOf(a.e)<0) return; a.e.category="deudas"; a.e.debtId=a.debtId; });
  const vin=c.gemelosDeImportacion(add,inv.expenses); if(vin.length){ const g=c.pushGemelos(inv.gemelos,vin); if(g!==inv.gemelos) inv=Object.assign({},inv,{gemelos:g}); }
  const ob=c.obDupesTrasImportar(Object.assign({},inv,{expenses:add?add.concat(inv.expenses||[]):inv.expenses}),add);
  const paired=c.reconcileGemelosAutomaticos(ob.state,inv); inv=paired;
  const notas=c.tagObAccountsFromBankTx(c.enrichNotesFromBankTx(paired.expenses,txs),txs);
  const conTx=Object.assign({},notas!==inv.expenses?Object.assign({},inv,{expenses:notas}):inv,{bankTx:txs});
  const pr=c.reconcileFixedPaymentProofs(conTx,y,m,d), mar=c.marcarCargosEnlazados(pr,y,m,d), anc=c.reconcileEarlyIncomeAnchors(mar.state,y,m,d);
  const r=c.applyBankBalances(anc,links);
  let s=Object.assign({},r.state,{lastBankSync:at,hasBankLink:true,bankTx:txs});
  const cu=c.marcarCuotasDeDeuda(s); if(cu) s=cu.state;             // el efecto que corre después (11:2381)
  return c.marcarCargosEnlazados(s,y,m,d).state;                    // y el de los recibos (11:2397)
}
