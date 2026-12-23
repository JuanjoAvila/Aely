// C8: las preguntas de antes-de-chatin/LEEME.md que tocan a las cuentas del calendario, con las acciones reales y contra la 337. Datos inventados.
import { arbol,pon,modelo,novel,acciones,cifras,estado,serie,fila,copia,ym,r2,CAND,PUB } from "./lib.mjs";
const V=await arbol(CAND), P=await arbol(PUB), J=JSON.stringify, h=ym(2026,12), D="2026-12-23T12:00:00Z"; let mal=0; const cu={};
const ok=(q,b,x)=>{ cu[q]=(cu[q]||0)+1; if(!b){ mal++; console.log("ROJO",q,J(x)); } }, los=iso=>[V,P].forEach(c=>pon(c,iso)), viva=s=>modelo(V,s).items.filter(i=>i.viva), N=(d,a,b,i,o)=>serie("NETFLIX.COM",d,i,a,b,Object.assign({obAcc:"a1",category:"suscripciones"},o));
const con=(f,p)=>{ const s=estado(f,Object.assign({accounts:[{id:"a1",ent:"revolut",role:"fijos",value:900},{id:"a2",ent:"revolut",role:"diario",value:300}]},p)); s.expenses.forEach((e,i)=>e.extId="R"+i); return s; };
const plan=(c,s,m,y,d)=>r2(c.planChargesMonth(s,m,y,d).pendingBillsTotal), falta=(s,k)=>r2(modelo(V,s).mes(k).cobros.filter(q=>!q.pag).reduce((t,q)=>t+q.imp,0));
const pasa=(s,it)=>{ const bv={s:copia(s)}, bp={s:copia(s)}; acciones(V,bv).recibo(it||viva(s)[0],"sub"); const x=novel(P,s)[0]; acciones(P,bp).recibos(x,String(x.amount)); return [bv,bp]; };
// 1. Ficha abierta y, antes de tocar, entra un cobro parecido o uno pendiente, o cambia el día, el mes o el año: el recibo sale con lo que se veía y Deshacer lo quita.
for(const [q,mas,hoy] of [["parecido",[fila("NETFLIX.COM","2026-12-20",13.49,{obAcc:"a1"})],D],["pendiente",[fila("NETFLIX.COM","2026-12-20",13.49,{obAcc:"a1",status:"PDNG"})],D],["cambia el año",[],"2027-01-01T00:30:00Z"],["cambia el día",[],"2026-12-24T00:10:00Z"]]){
  los(D); const s=con(N(20,h-6,h-1,12.99)), it=viva(s)[0]; los(hoy); const s2=copia(s); s2.expenses.push(...copia(mas)); const b={s:copia(s2)}; acciones(V,b).recibo(it,"sub");
  ok("1 ficha abierta",b.s.fixed.length===1&&b.s.fixed[0].amount===12.99&&J(b.s.expenses)===J(s2.expenses),[q,b.s.fixed]); b.snack.d(); ok("1 ficha abierta",J(cifras(V,b.s))===J(cifras(V,s2)),[q,"deshacer"]);
}
// 2. Con una operación en curso en un gasto o en su cuenta, mirar y decidir no tocan ningún gasto ni ninguna cuenta.
los(D); for(const w of [{sourceActionBusy:true},{withdrawalPending:true},{withdrawalPending:{id:"w1",amount:5}}]) for(const f of [[...N(20,h-6,h-1,12.99),fila("NETFLIX.COM","2026-12-20",13.49,{obAcc:"a1"})]]){
  const s=con(f); Object.assign(s.expenses.at(-1),w); s.accounts=s.accounts.map(a=>Object.assign({},a,w)); const e0=J([s.expenses,s.accounts,s.bankTx]), it=viva(s)[0];
  for(const a of ["recibo","baja","suelto"]){ const b={s:copia(s)}; acciones(V,b)[a](it,"sub"); ok("2 en curso",J([b.s.expenses,b.s.accounts,b.s.bankTx])===e0,[w,a]); b.snack.d(); ok("2 en curso",J([b.s.expenses,b.s.accounts,b.s.bankTx])===e0,[w,a,"deshacer"]); }
}
// 4. Mes natural y ciclo de nómina: se guarda en diciembre y el cobro de enero llega después; al volver a abrir, calendario, Plan y Gastos dicen lo mismo que la 337.
for(const ciclo of [false,true]) for(const nom of [24,28]) for(const dia of [2,20,27]) for(const nuevo of [12.99,13.49,15.99]) for(const est of ["BOOK","PDNG"]){
  const p={settings:{expenseBanks:["revolut","sabadell"],budgetCycle:ciclo}}, fin=dia<23?h:h-1; los(D);
  const s=con(N(dia,h-6,fin,12.99).concat([9,10,11].map(m=>fila("NOMINA EMPRESA",`2026-${String(m).padStart(2,"0")}-${nom}`,-1500,{category:"ingreso",obAcc:"a1"}))),p), [bv,bp]=pasa(s), g=(c,b)=>r2(c.monthBudgetStats(b.s,null,null,"split").spent);
  const igual=(q,k,m,y,d)=>{ ok("4 mes y ciclo",falta(bv.s,k)===plan(V,bv.s,m,y,d)&&plan(V,bv.s,m,y,d)===plan(P,bp.s,m,y,d)&&g(V,bv)===g(P,bp),[q,ciclo,nom,dia,nuevo,est,falta(bv.s,k),plan(V,bv.s,m,y,d),plan(P,bp.s,m,y,d),g(V,bv),g(P,bp)]); };
  igual("al guardar",h,12,2026,23); los("2027-01-29T12:00:00Z");
  igual("enero, sin el cobro",h+1,1,2027,29); const e=fila("NETFLIX.COM",`2027-01-${String(dia).padStart(2,"0")}`,nuevo,{obAcc:"a1",status:est,extId:"E1",category:"suscripciones"});
  [bv,bp].forEach(b=>{ b.s.expenses=b.s.expenses.concat([copia(e)]); if(est==="PDNG") b.s.bankTx=[{id:"E1",ent:"revolut",date:e.date.slice(0,10),amount:nuevo,merchant:e.merchant,status:"PDNG",acc:"a1"}]; }); igual("enero, con el cobro",h+1,1,2027,29);
}
// 5. Compras iguales, un borrado que llega tarde y un móvil sin actualizar.
los(D); { const s=con(N(20,h-6,h,12.99).concat(N(20,h,h,12.99))), M=modelo(V,s); ok("5 iguales y borrado",viva(s).length===1&&viva(s)[0].serie.ultimo===12.99&&falta(s,h)===0&&falta(s,h+1)===12.99,[M.mes(h).cobros.length,falta(s,h+1)]); }
for(const x of [13.49,15.99,19.99]){ const s=con(N(20,h-6,h-2,12.99).concat(N(20,h-1,h,x))); ok("5 iguales y borrado",viva(s)[0].serie.ultimo===x,[x,"dos"]);
  const q=copia(s); q.expenses.pop(); ok("5 iguales y borrado",viva(q)[0].serie.ultimo===12.99&&falta(q,h)===12.99,[x,"borrado el segundo",viva(q)[0].serie.ultimo,falta(q,h)]); }
for(const x of [13.49,15.99]){ const s=con(N(20,h-6,h-1,12.99).concat(N(20,h,h,x))), [bv,bp]=pasa(s), vuelta=copia(P.slimForCloud(bv.s)); vuelta.expenses=copia(bv.s.expenses);
  ok("5 móvil sin actualizar",J(cifras(P,vuelta))===J(cifras(V,bv.s))&&bv.s.fixed[0].amount===bp.s.fixed[0].amount&&!novel(P,vuelta).length,[x]); }
console.log(J(cu),"rojos",mal); process.exitCode=mal?1:0;
