import assert from "node:assert/strict";
import fs from "node:fs";
import { requestBodyPrelude, datosPrelude } from "./helpers/request-body.mjs";
import { transformSync } from "esbuild";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

// Se ejecuta el handler real con banco y BD simulados: un saldo correcto no demuestra
// que la primera página de movimientos esté lista (contrato Enable Banking, 15/9/2026).
const root = new URL("../", import.meta.url);
const read = p => fs.readFileSync(new URL(p, root), "utf8");
const shared = transformSync(read("supabase/functions/_shared/enablebanking.ts"), {loader:"ts",format:"esm"}).code;
const E = await import("data:text/javascript;base64," + Buffer.from(shared).toString("base64"));
const demand = transformSync(read("supabase/functions/bank-sync/demand-window.ts"), {loader:"ts"}).code.replace(/^export /gm, "");
const rate = transformSync(read("supabase/functions/_shared/ratelimit.ts"), {loader:"ts"}).code.replace(/^export /gm, "");
const src = requestBodyPrelude + datosPrelude + rate + "\n" + demand + "\n" + transformSync(read("supabase/functions/bank-sync/index.ts").replace(/^import .*?;\r?\n/gm,""), {loader:"ts"}).code;
const movement = (id="tx-1") => ({entry_reference:id, booking_date:"2026-09-15", transaction_amount:{amount:"12.50"},credit_debit_indicator:"DBIT",creditor:{name:"Comercio sintético"}});
const link = (name="CaixaBank", status="active") => ({id:name,aspsp_name:name,status,accounts:[{uid:name+"-cuenta"}]});

async function sync(links, reply, body={}, clock=null) {
  const calls=[], writes=[], events=[], budgets=[];
  let handler;
  const api=async (jwt,p) => {
    calls.push(p);
    // GET /sessions/{id}: lo que `reply.session` diga del estado de la sesión (o su fallo).
    if(p.startsWith("/sessions/")) return reply.session(p);
    if(p.endsWith("/balances")){
      const balanceError=typeof reply.balanceError==="function"?reply.balanceError(p):reply.balanceError;
      if(balanceError) throw new Error(balanceError);
      return {balances:[{balance_type:"ITAV",balance_amount:{amount:"100",currency:"EUR"}}]};
    }
    return reply(new URL(p,"https://bank.invalid"));
  };
  const db={auth:{getUser:async()=>({data:{user:{id:"synthetic"}}})},rpc:async()=>({data:true,error:null}),from:()=>({
    select:()=>({eq:()=>({in:async()=>({data:links.map(l=>Object.assign({},l))})})}),
    update:x=>{
      const filters=[];
      const q={eq:(col,v)=>{filters.push(l=>l[col]===v);return q;},
        is:(col,v)=>{filters.push(l=>(l[col]==null?null:l[col])===v);return q;},
        select:()=>q,
        lt:(col,v)=>{filters.push(l=>l[col]!=null&&Date.parse(l[col])<Date.parse(v));return q;},
        then:(ok,ko)=>{const matches=links.filter(l=>filters.every(f=>f(l)));if(matches.length){writes.push(x);matches.forEach(l=>Object.assign(l,x));}return Promise.resolve({data:matches.map(l=>({id:l.id}))}).then(ok,ko);}};
      return q;
    },insert:async x=>{events.push(x);return {};}
  })};
  const names=["Deno","createClient","ebApi","ebConfig","jsonResp","makeJWT","mapTransaction","withCors","fetchBankTransactions","Date","ebFailure","ebSessionVerdict","decryptSessionId"];
  new Function(...names,src)(
    {serve:f=>{handler=f;},env:{get:()=>"synthetic"}},()=>db,api,()=>({}),
    (x,status=200)=>new Response(JSON.stringify(x),{status}),async()=>"jwt",E.mapTransaction,f=>f,
    (jwt,uid,from,apiFn,timeout,preferLongest,maxPages,dateTo)=>{
      budgets.push({uid,timeout});
      return E.fetchBankTransactions(jwt,uid,from,apiFn,timeout,preferLongest,maxPages,dateTo);
    },clock||Date,E.ebFailure,E.ebSessionVerdict,async x=>x?String(x).replace(/^enc:/,""):x
  );
  const res=await handler(new Request("https://app.invalid",{method:"POST",body:JSON.stringify(body)}));
  assert.equal(res.status,200);
  return {data:await res.json(),calls,writes,events,budgets};
}
let failures=0;
async function t(name,fn){try{await fn();console.log("  ✓ "+name);}catch(e){failures++;console.error("  ✗ "+name+": "+e.message);}}

await t("sync diario continúa tras primera página vacía y entrega el gasto",async()=>{
  const r=await sync([link()],u=>u.searchParams.has("continuation_key")?{transactions:[movement()]}:{transactions:[],continuation_key:"next +/="});
  assert.equal(r.data.links[0].accounts[0].transactions.length,1);
  assert.equal(new URL(r.calls.find(p=>p.includes("/transactions?")),"https://bank.invalid").searchParams.has("strategy"),false,"el sync reciente no pide el tramo histórico más largo");
  assert.equal(new URL(r.calls.at(-1),"https://bank.invalid").searchParams.get("continuation_key"),"next +/=");
});
await t("histórico recupera un periodo no disponible con strategy longest",async()=>{
  const r=await sync([link("Banco de Sabadell")],u=>{
    if(u.searchParams.get("strategy")!=="longest") throw new Error("EB 422 WRONG_TRANSACTIONS_PERIOD");
    return {transactions:[movement()]};
  },{dateFrom:"2026-06-15"});
  assert.equal(r.data.links[0].accounts[0].transactions.length,1);
  assert.equal(new URL(r.calls[0],"https://bank.invalid").searchParams.get("strategy"),"longest","Caixa no siempre devuelve WRONG_PERIOD: la primera llamada ya debe pedir el tramo largo");
  assert.equal(r.writes.length,0,"el histórico es solo lectura");
});
await t("un fallo posterior conserva las páginas ya leídas y avisa de parcial",async()=>{
  const r=await sync([link()],u=>{
    if(u.searchParams.has("continuation_key")) throw new Error("EB 503: privado");
    return {transactions:[movement()],continuation_key:"next"};
  },{dateFrom:"2026-06-15"});
  const a=r.data.links[0].accounts[0];
  assert.equal(a.transactions.length,1);assert.equal(a.truncated,true);
  assert.equal(JSON.stringify(r.data).includes("privado"),false);
});
await t("un cursor que se repite se corta y se declara incompleto",async()=>{
  const r=await sync([link()],()=>({transactions:[movement()],continuation_key:"loop"}),{dateFrom:"2026-06-15"});
  assert.ok(r.calls.length<=2);assert.equal(r.data.links[0].accounts[0].truncated,true);
});
await t("el histórico incluye bancos pendientes y caducados sin consultar al banco",async()=>{
  const r=await sync([link("CaixaBank","pending"),link("Sabadell","expired")],()=>{throw Error("no debe llamar");},{dateFrom:"2026-06-15"});
  assert.equal(r.data.links.length,2);assert.equal(r.data.links[0].pending,true);assert.equal(r.calls.length,0);assert.equal(r.writes.length,0);
});
await t("el fallo de CaixaBank no oculta los movimientos de Sabadell",async()=>{
  const r=await sync([link(),link("Sabadell")],u=>{
    if(u.pathname.includes("CaixaBank")) throw new Error("EB 503: privado");
    return {transactions:[movement()]};
  },{dateFrom:"2026-06-15"});
  assert.equal(r.data.links[0].accounts[0].ok,false);
  assert.equal(r.data.links[1].accounts[0].transactions.length,1);
  const errors=r.events.filter(e=>e.kind==="error");
  assert.equal(errors.length,1,"el fallo queda diagnosticado sin cambiar datos bancarios");
  assert.equal(JSON.parse(errors[0].detail).code,"eb_503");
  assert.equal(r.data.links[0].accounts[0].error,"eb_503","el cliente recibe solo la clase segura del fallo");
  assert.equal(JSON.stringify(r.events).includes("privado"),false,"el mensaje crudo del proveedor no sale a app_events");
  assert.equal(JSON.stringify(r.data).includes("privado"),false,"el mensaje crudo tampoco sale hacia el móvil");
});
await t("límite de tiempo cancela la petición y conserva la primera página",async()=>{
  let calls=0;
  const r=await E.fetchBankTransactions("jwt","test","2026-06-15",async(jwt,p,init)=>{
    if(!calls++) return {transactions:[movement()],continuation_key:"slow"};
    return new Promise((resolve,reject)=>init.signal.addEventListener("abort",()=>reject(new Error("abort")),{once:true}));
  },10);
  assert.equal(r.transactions.length,1);assert.equal(r.truncated,true);assert.equal(r.transactionError,"timeout");
});
await t("paginación mantiene parámetros y se detiene sin cursor",async()=>{
  const urls=[];
  const r=await E.fetchBankTransactions("jwt","test","2026-06-15",async(jwt,p)=>{
    urls.push(new URL(p,"https://bank.invalid"));
    return urls.length===1?{transactions:[movement("one")],continuation_key:"two"}:{transactions:[movement("two")]};
  },15000,true);
  assert.equal(r.transactions.length,2);assert.equal(r.truncated,false);
  assert.ok(urls.every(u=>u.searchParams.get("date_from")==="2026-06-15"));
  assert.ok(urls.every(u=>u.searchParams.get("strategy")==="longest"));
});
await t("una respuesta inválida nunca se acepta como extracto vacío",async()=>{
  await assert.rejects(()=>E.fetchBankTransactions("jwt","test",null,async()=>({})),/transactions_invalid/);
});
await t("el sync diario conserva el deadline global",async()=>{
  let now=Date.now();
  class FakeDate extends Date { static now(){return now;} }
  const r=await sync(Array.from({length:6},(_,i)=>link("Banco "+i)),()=>{
    now+=15000;
    return {transactions:[movement()]};
  },{},FakeDate);
  assert.equal(r.calls.filter(p=>p.includes("/transactions?")).length,4);
  assert.equal(r.data.links[5].accounts[0].transactionError,"timeout");
});
await t("el histórico consulta bancos en serie y un 429 no cancela el siguiente",async()=>{
  const order=[];
  const r=await sync([link("Banco de Sabadell"),link("CaixaBank")],u=>{
    order.push(u.pathname);
    if(u.pathname.includes("Banco%20de%20Sabadell")) throw new Error("EB 429: rate limit");
    return {transactions:[movement("caixa-ok")]};
  },{dateFrom:"2026-06-15"});
  assert.equal(r.data.links[0].accounts[0].ok,false);
  assert.equal(r.data.links[1].accounts[0].transactions.length,1,"Caixa recibe su turno después del fallo de Sabadell");
  assert.ok(order[0].includes("Banco%20de%20Sabadell"));
  assert.ok(order[1].includes("CaixaBank"));
  assert.equal(r.events.filter(e=>e.kind==="error").length,1);
  assert.equal(r.events.filter(e=>e.kind==="performance").length,2);
});
await t("cada banco histórico viaja en su propia petición: un Sabadell lento no deja a Caixa sin reloj",async()=>{
  const c=loadPureLogicFromFile();
  const calls=[]; let inFlight=0,maxInFlight=0;
  const r=await c.histReadBanksSerial(async(dateFrom,aspsps)=>{
    inFlight++; maxInFlight=Math.max(maxInFlight,inFlight);
    calls.push(aspsps.slice());
    assert.equal(aspsps.length,1,"nunca comparte los 60 s de Edge con otro banco");
    if(aspsps[0]==="Banco de Sabadell") await new Promise(resolve=>setTimeout(resolve,5));
    const out={ok:true,dateFrom,links:[{aspsp:aspsps[0],ok:true,accounts:[{ok:true,count:1,transactions:[movement(aspsps[0])]}]}]};
    inFlight--; return out;
  },"2026-06-15",["Banco de Sabadell","Banco de Sabadell","CaixaBank"]);
  assert.equal(JSON.stringify(calls),JSON.stringify([["Banco de Sabadell"],["CaixaBank"]]));
  assert.equal(maxInFlight,1,"la cura no puede reintroducir dos sesiones PSD2 simultáneas");
  assert.equal(r.links[1].accounts[0].transactions[0].entry_reference,"CaixaBank");
});
await t("un cero completo deja diagnóstico seguro y distinto de una lectura parcial",async()=>{
  const r=await sync([link("CaixaBank")],()=>({transactions:[]}),{dateFrom:"2026-06-15",aspsps:["CaixaBank"]});
  const ev=r.events.find(e=>e.kind==="performance");
  const d=JSON.parse(ev.detail);
  assert.equal(d.status,"empty"); assert.equal(d.count,0); assert.equal(d.partial,false);
  assert.equal(JSON.stringify(ev).includes("cuenta"),false,"no registra uid ni payload bancario");
});
await t("el filtro del cliente consulta solo los bancos elegidos",async()=>{
  const r=await sync([link("Banco de Sabadell"),link("CaixaBank"),link("Revolut")],()=>({transactions:[movement()]}),
    {dateFrom:"2026-06-15",aspsps:["CaixaBank"]});
  assert.equal(r.data.links.length,1);
  assert.equal(r.data.links[0].aspsp,"CaixaBank");
  assert.ok(r.calls.every(p=>p.includes("CaixaBank")));
});
// Los mensajes de fallo llevan la forma exacta que construye `ebApi`: «EB <http> <código>».
const falla=(msg,session)=>{const reply=()=>({transactions:[]});reply.balanceError=msg;reply.session=session||(()=>{throw new Error("no debe consultar la sesión");});return reply;};
const conSesion=(name="Revolut")=>Object.assign(link(name),{session_id:"enc:sid-1"});
const errores=r=>r.events.filter(e=>e.kind==="error");
const consultas=r=>r.calls.filter(p=>p.startsWith("/sessions/"));
await t("solo un código de sesión terminada caduca el enlace; 403/404/429 lo conservan",async()=>{
  for(const status of [403,404,429,503]){
    const r=await sync([conSesion("CaixaBank")],falla(`EB ${status}: unauthorized temporal`));
    assert.equal(r.data.links[0].expired,false,"EB "+status+" no debe pedir OAuth");
    assert.equal(r.writes.at(-1).status,"active","EB "+status+" conserva el enlace");
    assert.equal(errores(r).length,0,"EB "+status+" no es un 401: no se apunta como fallo de autorización");
  }
  // Decide el código, no el HTTP (lo pide su FAQ) ni las mayúsculas.
  for(const msg of ["EB 401 EXPIRED_SESSION","EB 401 CLOSED_SESSION","EB 401 REVOKED_SESSION","EB 403 EXPIRED_SESSION","EB 422 REVOKED_SESSION","EB 401 expired_session"]){
    const r=await sync([conSesion("CaixaBank")],falla(msg));
    assert.equal(r.data.links[0].expired,true,msg+" pide autorizar otra vez");
    assert.equal(r.writes.at(-1).status,"expired");
    assert.equal(errores(r).length,0,"una caducidad real no es un error técnico");
  }
});
await t("un 401 sin código de cierre pregunta por la sesión: si vive, el banco no caduca y queda apuntado",async()=>{
  // Queja del 12/10: reautorizar el banco casi a diario. Enable Banking responde 401 también
  // a fallos de la aplicación, y cualquier 401 marcaba el enlace caducado hasta nuevo OAuth.
  for(const [msg,code] of [["EB 401 AUTHORIZATION_NOT_PROVIDED","AUTHORIZATION_NOT_PROVIDED"],["EB 401 UNAUTHORIZED_ACCESS","UNAUTHORIZED_ACCESS"],["EB 401",""],["EB 401: unauthorized",""],["EB 401 JUAN_PEREZ_GARCIA","OTRO"]]){
    const dos=conSesion(); dos.accounts=[{uid:"a"},{uid:"b"}];
    const r=await sync([dos],falla(msg,()=>({status:"AUTHORIZED"})));
    assert.equal(r.data.links[0].ok,false,msg+" sigue siendo un fallo de lectura");
    assert.equal(r.data.links[0].expired,false,msg+" no debe pedir OAuth");
    assert.equal(r.writes.at(-1).status,"active",msg+" conserva el enlace");
    assert.deepEqual(consultas(r),["/sessions/sid-1"],"una consulta por enlace, no por cuenta, con el id descifrado");
    assert.equal(errores(r).length,1,msg+" deja un rastro, uno por enlace");
    assert.equal(errores(r)[0].message,"OB sync (Revolut): 401 sin cierre de sesión");
    assert.deepEqual(JSON.parse(errores(r)[0].detail),{code:"eb_401",error:code,session:"AUTHORIZED"});
  }
});
await t("un 401 sin código de cierre con la sesión terminada sí caduca el banco",async()=>{
  // Revisión del 13/10: sin esto el banco se quedaba «activo» para siempre y sin reconectar.
  const sesiones=["EXPIRED","CLOSED","REVOKED","INVALID","CANCELLED","PENDING_AUTHORIZATION","RETURNED_FROM_BANK","expired"].map(status=>()=>({status}))
    .concat(["EB 404 SESSION_DOES_NOT_EXIST","EB 401 EXPIRED_SESSION","EB 401 CLOSED_SESSION"].map(msg=>()=>{throw new Error(msg);}));
  for(const session of sesiones) for(const msg of ["EB 401 SESSION_DOES_NOT_EXIST","EB 401 WRONG_SESSION_STATUS","EB 401 ASPSP_PSU_ACTION_REQUIRED","EB 401"]){
    const r=await sync([conSesion()],falla(msg,session));
    assert.equal(r.data.links[0].expired,true,msg+" con sesión terminada pide autorizar otra vez");
    assert.equal(r.writes.at(-1).status,"expired");
    assert.equal(consultas(r).length,1);
    assert.equal(errores(r).length,0,"una caducidad real no es un error técnico");
  }
});
await t("si la consulta de la sesión no responde claro, no se caduca y queda apuntado por qué",async()=>{
  const casos=[[()=>{throw new Error("EB 503");},"EB_503"],[()=>{throw new Error("EB 401 UNAUTHORIZED_ACCESS");},"EB_401"],[()=>{throw new TypeError("sin red");},"SIN_RESPUESTA"],
    [()=>({}),"SIN_ESTADO"],[()=>({status:"ES9121000418450200051332"}),"OTRO"]];
  for(const [session,state] of casos){
    const r=await sync([conSesion()],falla("EB 401 UNAUTHORIZED_ACCESS",session));
    assert.equal(r.data.links[0].expired,false,state+" no es una respuesta: no se caduca");
    assert.equal(r.writes.at(-1).status,"active");
    assert.deepEqual(JSON.parse(errores(r)[0].detail),{code:"eb_401",error:"UNAUTHORIZED_ACCESS",session:state});
  }
  // Enlace antiguo sin id de sesión guardado: no hay a quién preguntar.
  const r=await sync([link("Revolut")],falla("EB 401"));
  assert.equal(r.data.links[0].expired,false);
  assert.equal(consultas(r).length,0);
  assert.deepEqual(JSON.parse(errores(r)[0].detail),{code:"eb_401",error:"",session:"SIN_ID"});
});
await t("con otra cuenta del banco leída la sesión vive: no se consulta y el 401 queda apuntado",async()=>{
  const dos=conSesion("CaixaBank"); dos.accounts=[{uid:"a"},{uid:"b"}];
  const reply=falla(p=>p.includes("/a/")?"EB 401 UNAUTHORIZED_ACCESS":"");
  const r=await sync([dos],reply);
  // Cliente antiguo: retener el banco completo si falta un saldo; la sesión sigue viva.
  assert.equal(r.data.links[0].ok,false);
  assert.equal(r.data.links[0].accounts[1].balanceOk,true);
  assert.equal(r.data.links[0].expired,false);
  assert.equal(consultas(r).length,0);
  assert.deepEqual(JSON.parse(errores(r)[0].detail),{code:"eb_401",error:"UNAUTHORIZED_ACCESS",session:"NO_CONSULTADA"});
});
await t("una Caixa con dos cuentas no recibe siete segundos por cuenta",async()=>{
  let now=Date.now(), first=true;
  class FakeDate extends Date { static now(){return now;} }
  const caixa=link("CaixaBank");
  caixa.accounts=[{uid:"caixa-corriente"},{uid:"caixa-ahorro"}];
  const r=await sync([caixa],()=>{
    if(first){ first=false; now+=20000; }
    return {transactions:[movement()]};
  },{dateFrom:"2026-06-15"},FakeDate);
  assert.equal(r.budgets.length,2);
  assert.ok(r.budgets[0].timeout>=27000,"la primera cuenta comparte 55 s, no los antiguos 15 s");
  assert.ok(r.budgets[1].timeout>=34000,"la segunda conserva el margen que no gastó la primera");
  assert.equal(r.data.links[0].accounts.every(a=>a.ok),true);
});
await t("la ventana diaria del servidor cubre som del cliente, también al cambiar de mes",async()=>{
  for(const instant of ["2026-08-31T22:30:00Z","2026-09-01T12:00:00Z","2026-10-31T23:30:00Z"]){
    const ms=Date.parse(instant);
    class FakeDate extends Date { constructor(...args){super(...(args.length?args:[ms]));} static now(){return ms;} }
    const c=loadPureLogicFromFile();c.Date=FakeDate;
    const r=await sync([link()],()=>({transactions:[]}),{},FakeDate);
    const asked=new URL(r.calls.at(-1),"https://bank.invalid").searchParams.get("date_from");
    const state={accounts:[{id:"cx",ent:"caixabank",role:"diario"}],expenses:[],fixed:[],debts:[],oneoffs:[],flows:[],settings:{}};
    // Ejecutar el importador evita copiar su constante: si amplía la ventana y el servidor
    // se queda atrás, un movimiento aceptado por el cliente quedaría fuera de la consulta.
    for(let days=0;days<50;days++){
      const day=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid"}).format(ms-days*86400000);
      const accepted=c.importObExpenses(state,[{ent:"caixabank",id:"test",date:day,amount:12,merchant:"Compra sintética"}]);
      if(accepted&&accepted.length) assert.ok(asked<=day,asked+" no cubre el gasto aceptado "+day);
    }
  }
});
await t("tope de filas y de páginas siempre declara parcial",async()=>{
  const large=await E.fetchBankTransactions("jwt","test",null,async()=>({transactions:Array.from({length:2001},(_,i)=>movement(String(i)))}));
  assert.equal(large.transactions.length,2000);assert.equal(large.truncated,true);
  let n=0;
  const empty=await E.fetchBankTransactions("jwt","test",null,async()=>({transactions:[],continuation_key:String(++n)}));
  assert.equal(n,12);assert.equal(empty.truncated,true);
});
function txUrl(calls){
  return calls.filter(p=>p.includes("/transactions?")).map(p=>new URL(p,"https://bank.invalid"));
}
function demandEvent(events){
  return events.filter(e=>e.kind==="performance" && String(e.message||"").startsWith("OB sync"));
}
await t("sin recoverGaps la petición sigue siendo el margen y un hueco no adelanta last_sync",async()=>{
  const ms=Date.parse("2026-10-10T12:00:00Z");
  class FakeDate extends Date { constructor(...args){super(...(args.length?args:[ms]));} static now(){return ms;} }
  const caixa=link(); caixa.last_sync="2026-07-01T09:00:00Z";
  const r=await sync([caixa],()=>({transactions:[movement()]}),{},FakeDate);
  const asked=txUrl(r.calls)[0].searchParams.get("date_from");
  assert.equal(asked,"2026-09-23");
  assert.equal(r.data.history,undefined);
  // El suelo va 3 días por debajo de lo pedido: el banco puede filtrar por fecha valor (N5).
  assert.equal(r.data.links[0].syncFrom,"2026-09-20");
  assert.equal(r.data.links[0].gapBeyondCap,false);
  assert.equal(r.writes[0].last_sync,undefined,"un cliente viejo no puede quemar el hueco");
  assert.equal(r.writes[0].status,"active");
});
await t("recoverGaps lee primero la ventana y después el tramo por días cerrados, y solo al acabarlo sella last_sync",async()=>{
  const ms=Date.parse("2026-10-10T12:00:00Z");
  class FakeDate extends Date { constructor(...args){super(...(args.length?args:[ms]));} static now(){return ms;} }
  const caixa=link(); caixa.last_sync="2026-08-15T21:00:00.000Z";
  let n=0;
  const r=await sync([caixa],()=>({transactions:[movement("m"+(++n))]}),{recoverGaps:true},FakeDate);
  assert.equal(r.data.history,undefined,"recoverGaps no es el histórico");
  const asked=txUrl(r.calls).map(u=>[u.searchParams.get("date_from"),u.searchParams.get("date_to")]);
  assert.deepEqual(asked,[["2026-09-23",null],["2026-08-15","2026-08-15"],["2026-08-12","2026-08-14"],
    ["2026-08-16","2026-08-17"],["2026-08-18","2026-08-21"],["2026-08-22","2026-08-29"],["2026-08-30","2026-09-14"],["2026-09-15","2026-09-22"]]);
  assert.equal(r.data.links[0].syncFrom,"2026-08-09","3 días por debajo del primer día pedido");
  assert.equal(r.data.links[0].gapBeyondCap,false);
  assert.equal(r.data.links[0].gapPending,false);
  assert.equal(r.writes[0].last_sync,undefined,"la lectura de siempre no sella con tramo pendiente");
  assert.equal(r.writes.at(-1).last_sync,new Date(ms).toISOString());
  const ev=demandEvent(r.events)[0];
  const d=JSON.parse(ev.detail);
  assert.equal(d.dateFrom,"2026-08-12");
  assert.equal(d.pages,8);
  assert.equal(d.count,8);
  assert.equal(d.accounts,1);
  assert.equal(d.truncated,false);
  assert.equal(d.status,"ok");
  assert.equal(d.capped,false);
  assert.equal(d.pending,false);
  assert.equal(JSON.stringify(ev).includes("CaixaBank-cuenta"),false);
  assert.equal(JSON.stringify(ev).includes("Comercio"),false);
  assert.equal(JSON.stringify(ev).includes("12.50"),false);
});
await t("un hueco mayor de 90 días se corta, se traza y se avisa",async()=>{
  const ms=Date.parse("2026-10-10T12:00:00Z");
  class FakeDate extends Date { constructor(...args){super(...(args.length?args:[ms]));} static now(){return ms;} }
  const caixa=link(); caixa.last_sync="2026-05-01T00:00:00Z";
  let n=0;
  const r=await sync([caixa],()=>({transactions:[movement("m"+(++n))]}),{recoverGaps:true},FakeDate);
  const asked=txUrl(r.calls).map(u=>[u.searchParams.get("date_from"),u.searchParams.get("date_to")]);
  assert.deepEqual(asked[0],["2026-09-23",null]);
  assert.deepEqual(asked[1],["2026-07-12","2026-07-12"]);
  assert.equal(asked.every(a=>a[0]>="2026-07-12"),true,"nada por debajo de lo que entrega el banco");
  assert.equal(r.data.links[0].gapBeyondCap,true);
  assert.equal(JSON.parse(demandEvent(r.events)[0].detail).capped,true);
  assert.equal(r.writes.at(-1).last_sync,new Date(ms).toISOString());
});
await t("sin último éxito recoverGaps se queda en el margen de siempre",async()=>{
  const ms=Date.parse("2026-10-10T12:00:00Z");
  class FakeDate extends Date { constructor(...args){super(...(args.length?args:[ms]));} static now(){return ms;} }
  const r=await sync([link()],()=>({transactions:[]}),{recoverGaps:true},FakeDate);
  assert.equal(txUrl(r.calls)[0].searchParams.get("date_from"),"2026-09-23");
  assert.equal(r.data.links[0].gapBeyondCap,false);
  assert.equal(JSON.parse(demandEvent(r.events)[0].detail).status,"empty");
  assert.equal(typeof r.writes[0].last_sync,"string");
});
await t("una página cortada o un 429 no adelantan last_sync",async()=>{
  const ms=Date.parse("2026-10-10T12:00:00Z");
  class FakeDate extends Date { constructor(...args){super(...(args.length?args:[ms]));} static now(){return ms;} }
  const caixa=link(); caixa.last_sync="2026-08-01T00:00:00Z";
  const cut=await sync([caixa],()=>({transactions:[movement()],continuation_key:"next"}),{recoverGaps:true},FakeDate);
  assert.equal(cut.data.links[0].accounts[0].truncated,true);
  assert.equal(cut.writes[0].last_sync,undefined);
  assert.equal(JSON.parse(demandEvent(cut.events)[0].detail).truncated,true);
  const rate=await sync([caixa],()=>{throw new Error("EB 429");},{recoverGaps:true},FakeDate);
  assert.equal(rate.writes.at(-1).last_sync,undefined);
  // Proyección legacy: saldo válido aunque el extracto falle; el cursor sigue quieto.
  assert.equal(rate.data.links[0].accounts[0].ok,true);
  assert.equal(rate.data.links[0].accounts[0].transactionError,"eb_429");
});
await t("la ventana paginada y el tramo comparten el contador de llamadas",async()=>{
  const ms=Date.parse("2026-10-10T12:00:00Z");
  class FakeDate extends Date { constructor(...args){super(...(args.length?args:[ms]));} static now(){return ms;} }
  const caixa=link(); caixa.last_sync="2026-08-01T00:00:00Z";
  let n=0;
  const r=await sync([caixa],()=>{
    n++;
    return n===1?{transactions:[movement("a")],continuation_key:"p2"}:{transactions:[movement("m"+n)]};
  },{recoverGaps:true},FakeDate);
  const asked=txUrl(r.calls).map(u=>[u.searchParams.get("date_from"),u.searchParams.get("date_to")]);
  assert.deepEqual(asked.slice(0,3),[["2026-09-23",null],["2026-09-23",null],["2026-08-01","2026-08-01"]]);
  assert.equal(asked.length<=12,true);
  assert.equal(JSON.parse(demandEvent(r.events)[0].detail).pages,asked.length);
  assert.equal(r.data.links[0].accounts[0].transactions.length,asked.length);
});
if(failures) process.exitCode=1;
