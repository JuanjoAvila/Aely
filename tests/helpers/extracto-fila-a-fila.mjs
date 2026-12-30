/* DEL EXTRACTO A LOS SITIOS, FILA A FILA (26/12/2026). Mete un extracto inventado por la cadena real de una sincronización y dice en qué
   sitio cae cada fila: gasto, ingreso, devolución, nómina, traspaso, recibo, repetida o «no cuenta». La verdad (`debe`) sale solo de lo
   que ES cada movimiento; de la app no usa ninguna función. `banco-a-cifras.mjs` compara cifras: dos fallos que se compensan le cuadran. */
import fs from "node:fs";
import {LIMITE} from "./extracto-casos.mjs";

const dos=x=>+Number(x).toFixed(2), DIA=864e5;
const dias=(f,n)=>new Date(Date.parse(f+"T12:00:00Z")+n*DIA).toISOString().slice(0,10);

/* `raiz` (URL de carpeta) deja pasar la misma prueba por otra versión de la app: así se comprueba que se pone roja con el fallo dentro. */
export async function cargar(raiz){
  const lee=f=>fs.readFileSync(new URL(f,raiz),"utf8").replaceAll("\r\n","\n");
  const {loadPureLogic}=await import(new URL("scripts/load-pure-logic.mjs",raiz));
  const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
  const reloj={ms:0};
  c.Date=class extends Date{constructor(...a){super(...(a.length?a:[reloj.ms]));}static now(){return reloj.ms;}};
  // El traductor del servidor: de lo que manda el banco a lo que recibe la app. Se le quitan los tipos a mano para no tirar de esbuild.
  const ts=lee("supabase/functions/_shared/enablebanking.ts"), i=ts.indexOf("export function mapTransaction(");
  const mapTransaction=new Function(ts.slice(i,ts.indexOf("\n}\n",i)+3).replace("export ","").replace(/: any\b|: string\[\]|: string\b|: number\b|: boolean\b/g,"")+";return mapTransaction;")();
  return {c,reloj,mapTransaction,lee};
}

/* ---------- lo que manda el banco ---------- */
const crudo=(x,ct)=>({entry_reference:x.sinId?undefined:x.id,booking_date:x.fecha,status:x.estado,credit_debit_indicator:x.eur<0?"CRDT":"DBIT",
  transaction_amount:{amount:Math.abs(x.eur).toFixed(2),currency:ct.divisa||"EUR"},remittance_information:[x.remit],[x.eur<0?"debtor":"creditor"]:x.contra?{name:x.contra}:undefined});
const iban=(k,ct)=>"ES00"+({bbva:"0182",santander:"0049",caixabank:"2100"}[ct.ent]||"0000")+"000000000000"+k.charCodeAt(0);
const seVe=(x,hoy)=>(x.visto||x.fecha)<=hoy&&!(x.hasta&&hoy>x.hasta);
// `syncFrom` (el día más antiguo que trae la respuesta) y `balanceAt` los manda siempre el servidor (bank-sync). Sin el primero la app no
// da nada por soltado. Con `saldoHasta`, pasado ese día el banco da los movimientos y no el saldo.
function enlaces(V,caso,hoy,desde){
  const porBanco={};
  Object.keys(caso.cuentas).forEach(k=>{ const b=caso.cuentas[k].banco; (porBanco[b]=porBanco[b]||[]).push(k); });
  return Object.keys(porBanco).map(b=>{
    const accounts=porBanco[b].map(k=>{
      const ct=caso.cuentas[k], ve=caso.movs.filter(x=>x.cta===k&&seVe(x,hoy)), saldo=ct.inicial-ve.filter(x=>x.estado==="BOOK").reduce((t,x)=>t+x.eur,0), moneda=ct.divisa||"EUR";
      const transactions=ve.filter(x=>x.fecha>=desde).sort((p,q)=>p.fecha<q.fecha?1:-1).map(x=>V.mapTransaction(crudo(x,ct)));
      const da=!(caso.saldoHasta&&hoy>caso.saldoHasta);
      return Object.assign({uid:"uid-"+k,iban:iban(k,ct),name:ct.nombre||"CUENTA CORRIENTE",currency:moneda,ok:true,balanceOk:da,balances:da?[{type:"CLBD",amount:dos(saldo),currency:moneda}]:[],transactions,count:transactions.length},
        da?{balanceAt:new Date(V.reloj.ms).toISOString()}:{});
    });
    const {iban:ib,balances,transactions,count}=accounts[0];
    return {aspsp:b,iban:ib,ok:true,accountPhases:1,balances,transactions,count,accounts,syncFrom:desde};
  });
}
function estadoInicial(caso,nombre){
  const rol={diario:"diario",recibos:"fijos",ambos:"ambos"}, k=Object.keys(caso.cuentas).filter(x=>rol[caso.cuentas[x].uso]);   // ahorro y tarjeta llegan solas del banco
  const accounts=k.map(x=>{ const ct=caso.cuentas[x]; return Object.assign({id:"a"+x,ent:ct.ent,name:ct.banco,role:rol[ct.uso],value:ct.inicial,bankIban:iban(x,ct)},ct.uso==="recibos"?{}:{spendFrom:true}); });
  const s={accounts,fixed:(caso.plan||[]).map((p,i)=>({id:"f"+i,name:p.nombre,amount:p.importe,day:p.dia,freq:"mensual",account:caso.cuentas[p.cta].ent,cat:"suministros"})),debts:caso.deudas||[],
    budget:LIMITE,settings:Object.assign({budgetCycle:true,expenseBanks:accounts.filter(a=>a.spendFrom).map(a=>a.ent),gTotalMode:"net",lang:"es"},nombre?{profile:{fullName:caso.titular}}:{})};
  ["oneoffs","expenses","bankTx","deleted","gemelos","investments","assets","aportaciones","obAccounts","flows"].forEach(x=>{ s[x]=[]; });
  return JSON.parse(JSON.stringify(s));
}

/* ---------- la cadena de `runBankSync` (11-app-main.js), con sus funciones y en su orden ---------- */
export function sincroniza(V,prev,links){
  const c=V.c, now=new c.Date(), y=now.getFullYear(), m=now.getMonth()+1, d=now.getDate(), at=c.Date.now();
  const txs=c.flattenBankTx(links,prev.bankTx,prev);
  // Antes de importar, la app separa lo que el banco demuestra que eran dos compras. Las versiones viejas no tienen el paso.
  if(c.separaConElBanco) prev=c.separaConElBanco(prev,txs,links);
  const add=c.trMonthlyImportPlan(prev,c.importObExpenses(prev,txs,links),txs,at).rows;
  let s=prev;
  if(add) c.cuotasDeDeudaPorMarcar({...s,expenses:add.concat(s.expenses)}).forEach(a=>{ if(add.includes(a.e)){ a.e.category="deudas"; a.e.debtId=a.debtId; } });
  const vin=c.gemelosDeImportacion(add,s.expenses);
  if(vin.length) s={...s,gemelos:c.pushGemelos(s.gemelos,vin)};
  s=c.reconcileGemelosAutomaticos(c.obDupesTrasImportar({...s,expenses:add?add.concat(s.expenses):s.expenses},add).state,s);
  // Las retenciones que el banco suelta: hasta la 4.26.373 la app no las retiraba y no tiene esa función.
  const ret=c.obAplicaRetiradas?{del:c.expenseDeletedSet(s),fuera:new Map(),vuelve:new Map(),fin:new Map()}:undefined;
  s={...s,expenses:c.tagObAccountsFromBankTx(c.enrichNotesFromBankTx(s.expenses,txs,ret),txs)};
  if(ret) s=c.obAplicaRetiradas(s,ret,at);
  s=c.reconcileFixedPaymentProofs({...s,bankTx:txs},y,m,d);
  s=c.reconcileEarlyIncomeAnchors(c.marcarCargosEnlazados(s,y,m,d).state,y,m,d);
  s={...c.applyBankBalances(s,links).state,lastBankSync:at,hasBankLink:true,bankTx:txs};
  // Los dos efectos que corren después de guardar.
  const cuotas=c.marcarCuotasDeDeuda(s);
  return c.marcarCargosEnlazados(cuotas?cuotas.state:s,y,m,d).state;
}
const enHora=(V,f,h)=>{ V.reloj.ms=Date.parse(f+"T"+h+":00Z"); };
/* `como`: "dia", una sincronización cada día que se mueve algo; "una", una sola hoy con el tramo recuperado; "nombre", como "dia" y con el
   nombre completo en Perfil. Cada fallo del 26/12 salía en unas y no en otras. */
export function montar(V,caso,como){
  const {hoy,movs}=caso, divisas=caso.cambio||(caso.fx?{USD:caso.fx}:null);
  let s=estadoInicial(caso,como==="nombre"), pasos=[hoy];
  if(como!=="una") pasos=[...new Set(movs.flatMap(x=>[x.visto||x.fecha,x.fecha,x.hasta?dias(x.hasta,1):x.fecha]).concat((caso.aMano||[]).map(x=>x.fecha)).filter(f=>f<hoy))].sort().concat(hoy);
  enHora(V,pasos[0],"09:00");
  if(caso.efectivo) s=V.c.ensureEfectivoAccount(s,caso.efectivo);
  // Con `cambioTarde`, el cambio de moneda no se sabe hasta la última lectura.
  if(divisas&&!caso.cambioTarde) s={...s,fxRates:divisas};
  if(caso.cambioTarde) pasos=pasos.concat(hoy);
  pasos.forEach((f,i)=>{
    enHora(V,f,f===hoy?"10:00":"18:00");
    (caso.aMano||[]).forEach((x,j)=>{ if(x.fecha===f||i===0&&!pasos.includes(x.fecha)) s={...s,expenses:[{id:"mano-"+j,date:f+"T12:30:00",amount:x.eur,merchant:x.tienda,category:"otros",source:"manual",ent:"efectivo"}].concat(s.expenses)}; });
    s=sincroniza(V,s,enlaces(V,caso,f,como==="una"&&i===0?"2026-08-01":dias(f.slice(0,8)+"01",-8)));
    if(caso.cambioTarde&&i===pasos.length-2) s={...s,fxRates:divisas};
  });
  return s;
}

/* ---------- la verdad ---------- */
const GASTO=["compra","comision","bizumEnviado","reciboSuelto","impuesto","otroGasto"], INGRESO=["bizumRecibido","interes","otroIngreso"];
const NOMINA=["nomina","nominaExtra","nominaPareja"], CAMBIA_DE_SITIO=["traspaso","liquidacion","cajero"];
const esDiaria=(caso,x)=>caso.cuentas[x.cta].uso!=="recibos"&&caso.cuentas[x.cta].uso!=="ahorro";
export function abre(caso,vista){
  if(vista==="mes") return caso.hoy.slice(0,8)+"01";
  if(caso.abreCiclo) return caso.abreCiclo;
  // Mi ciclo lo abre la nómina más antigua del último grupo: los sueldos de una casa entran con días de diferencia.
  const cobros=caso.movs.filter(x=>(x.que==="nomina"||x.que==="nominaPareja")&&x.fecha<=caso.hoy).map(x=>x.fecha).sort(), ultimo=cobros[cobros.length-1];
  return cobros.find(f=>f>=dias(ultimo,-10));
}
// Los sitios donde puede caer una fila. «No cuenta» vale para lo que no es ni gasto ni ingreso: lo que importa es que no mueva dinero.
export function debe(caso,vista,x){
  const q=x.que;
  if(GASTO.includes(q)) return esDiaria(caso,x)?["gasto"]:["no cuenta"];
  if(INGRESO.includes(q)) return vista==="ciclo"||esDiaria(caso,x)?["ingreso"]:["no cuenta"];
  if(q==="devuelve"){ const cargo=caso.movs.find(m=>m.id===x.de); return GASTO.includes(cargo.que)&&esDiaria(caso,cargo)?["devolución"]:["no cuenta","traspaso","recibo"]; }
  if(NOMINA.includes(q)) return ["nómina","no cuenta"];
  if(CAMBIA_DE_SITIO.includes(q)) return ["traspaso","no cuenta"];
  if(q==="recibo"||q==="cuota") return ["recibo","no cuenta"];
  throw new Error("movimiento sin verdad: "+q);
}
const euros=x=>x.enEur!=null?x.enEur:x.eur;
const delPeriodo=(caso,vista)=>{ const desde=abre(caso,vista); return caso.movs.filter(x=>x.fecha>=desde&&x.fecha<=caso.hoy); };
// [gastado, te quedan] sumando la verdad fila a fila: tiene que dar la pareja escrita a mano en el caso.
export function sumaDeLaVerdad(caso,vista){
  const t={gasto:0,ingreso:0,"devolución":0}, desde=abre(caso,vista);
  delPeriodo(caso,vista).forEach(x=>{ const s=x.que==="retencion"?"":debe(caso,vista,x)[0]; if(s in t) t[s]+=Math.abs(euros(x)); });
  (caso.aMano||[]).forEach(x=>{ if(x.fecha>=desde) t.gasto+=x.eur; });
  return [dos(Math.max(0,t.gasto-t["devolución"])),dos(Math.min(LIMITE,LIMITE-t.gasto+t["devolución"]+t.ingreso))];
}

/* ---------- lo que hace la app ---------- */
/* Los sitios en los que está una fila, preguntando a cada parte de la app por separado. No para en el primero: si dos la reclaman, salen los dos. */
export function sitios(V,s,vista){
  const c=V.c, st={...s,settings:{...s.settings,budgetCycle:vista==="ciclo"}}, b=c.dashboardBudgetStats(st), p=c.budgetPeriodOf(st), del=c.expenseDeletedSet(st);
  const aparte=new Set(b.traspasos.concat(b.grandes||[])), nominas=new Set(b.nominas||[]), sinEnlazar=c.repCuotasSinEnlazar(st);
  const de=e=>{
    const o=[], k=c.keyOfExpense(e), v=aparte.has(k)?0:c.budgetRowSigned(e,st,p,del);
    const nomina=c.esNominaDelCiclo(e,p.cycle)||nominas.has(k);
    if(v>0) o.push("gasto");
    // En el mes la nómina entra en la suma y se aparta después: solo está en un sitio.
    if(v<0&&!nomina) o.push(c.esDevolucionDeCompra(e,st)?"devolución":"ingreso");
    if(nomina) o.push("nómina");
    if(e.category==="deudas"||e.amount>0&&(e.debtId||c.cargoDeRecibo(e,st)||c.reciboSinMarca(e,st)||sinEnlazar.has(e))) o.push("recibo");
    if(["traspaso","inversion","hogar_aporte"].includes(e.category)||c.traspasoPropioDerivado(e,st)) o.push("traspaso");
    // Una repetida se ve y se marca; no suma en ninguna cifra.
    if(e.possibleDup) o.push("repetida");
    return o.length?o:["no cuenta"];
  };
  const filas=s.expenses.filter(e=>!c.expenseIsTombstoned(e,del)&&c.dateMs(e.date)>=p.startMs&&c.dateMs(e.date)<p.todayEndMs).map(e=>({e,en:de(e)}));
  return {b,p,filas};
}
const fila=(que,eur,fecha)=>fecha.slice(8,10)+"/"+fecha.slice(5,7)+" "+que+" "+Math.abs(eur).toFixed(2);
/* Lo que no cuadra, una línea por fila: qué fila es y dónde ha caído. Vacío = cada fila en su sitio y la suma de los sitios es la del extracto. */
export function fallosDe(V,caso,s,vista){
  const {b,p,filas}=sitios(V,s,vista), out=[], banco=delPeriodo(caso,vista), libres=new Set(filas.filter(f=>f.e.source==="ob")), suya=new Map();
  const abierto=new Date(p.startMs+432e5).toISOString().slice(0,10);
  if(abierto!==abre(caso,vista)) return ["el periodo abre el "+abierto+" y debía el "+abre(caso,vista)];
  const signo=(f,x)=>(f.e.amount<0)===(x.eur<0), cobradas=banco.filter(x=>x.que!=="retencion");
  const toma=(x,vale)=>{ if(suya.has(x)) return; const f=[...libres].find(f=>signo(f,x)&&vale(f.e)); if(f){ suya.set(x,f); libres.delete(f); } };
  const parecida=x=>e=>e.ent===caso.cuentas[x.cta].ent&&dos(e.amount)===dos(euros(x))&&Math.abs(Date.parse(e.date)-Date.parse(x.fecha+"T12:00:00Z"))<3*DIA;
  // Primero por la referencia del banco. Sin ella, por banco, importe y día, y antes las que cuentan que las marcadas como repetidas.
  cobradas.forEach(x=>toma(x,e=>!x.sinId&&e.extId===x.id));
  cobradas.forEach(x=>toma(x,e=>!e.possibleDup&&parecida(x)(e)));
  cobradas.forEach(x=>toma(x,parecida(x)));
  cobradas.forEach(x=>{
    const f=suya.get(x), bien=debe(caso,vista,x), quien=fila(x.que,x.eur,x.fecha);
    if(!f) out.push(quien+" → no está");
    else if(f.en.length!==1||!bien.includes(f.en[0])) out.push(quien+" → "+f.en.join(" y ")+", debía "+bien[0]);
    if(f&&dos(f.e.amount)!==dos(euros(x))) out.push(quien+" → con otro importe, "+dos(f.e.amount));
  });
  // Lo que sobra: una segunda copia, o una retención que el banco ya soltó. Marcada como repetida, o sin contar, no mueve dinero.
  libres.forEach(f=>{ if(f.en.length!==1||!["repetida","no cuenta"].includes(f.en[0])) out.push("de más "+fila("",f.e.amount,new Date(V.c.dateMs(f.e.date)+36e5).toISOString()).replace("  "," ")+" → "+f.en.join(" y ")); });
  // Y las filas tienen que sumar lo que pinta Inicio: si no, hay dinero en un sitio que aquí no se mira.
  const suma=q=>filas.reduce((t,f)=>f.en.includes(q)?t+Math.abs(f.e.amount):t,0);
  const g=dos(Math.max(0,suma("gasto")-suma("devolución"))), i=dos(suma("ingreso"));
  if(g!==dos(b.gastado)) out.push("las filas suman "+g+" gastado e Inicio pinta "+dos(b.gastado));
  if(i!==dos(b.otrosIngresos)) out.push("las filas suman "+i+" de ingresos e Inicio pinta "+dos(b.otrosIngresos));
  if(!out.length&&dos(b.remaining)!==caso.e[vista][1]) out.push("quedan "+dos(b.remaining)+" y debían "+caso.e[vista][1]);
  return out;
}
/* Lo que falla en un caso con las tres maneras de sincronizar y en las dos vistas, cada cosa una vez y con dónde pasa delante. Vacío = todo
   en su sitio. Es lo que se apunta de un fallo conocido: si cambia una fila, un sitio o una vista, ya no es el mismo fallo. */
const COMO=["dia","una","nombre"], VISTAS=["mes","ciclo"];
export function firma(V,caso){
  const donde=new Map();
  COMO.forEach(como=>{ const s=montar(V,caso,como); VISTAS.forEach(vista=>fallosDe(V,caso,s,vista).forEach(f=>donde.set(f,(donde.get(f)||[]).concat(como+" "+vista)))); });
  return [...donde].map(([f,d])=>{
    const como=COMO.filter(x=>d.some(y=>y.startsWith(x))), vistas=VISTAS.filter(x=>d.some(y=>y.endsWith(x))), entero=d.length===como.length*vistas.length;
    const corto=[como.length<3?como.join("+"):"",vistas.length<2?vistas[0]:""].filter(Boolean).join(" ")||"siempre";
    return (entero?corto:d.join(", "))+": "+f;
  });
}
