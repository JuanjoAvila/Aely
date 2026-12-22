import fs from "node:fs"; import vm from "node:vm"; import { execFileSync } from "node:child_process";
import { loadPureLogic } from "../../scripts/load-pure-logic.mjs";
process.env.TZ="Europe/Madrid";
const git=(r,f)=>fs.readFileSync((r==="BASE"?process.env.BASE_DIR+"/":"")+f,"utf8").replace(/\r\n/g,"\n");
export const json=x=>JSON.parse(JSON.stringify(x)); export const eur=n=>+Number(n).toFixed(2);
export function load(rev){
  const reloj={t:Date.parse("2026-11-01T10:00:00Z")};
  const c=loadPureLogic(git(rev,"src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(git(rev,"src/build-order.json")).map(f=>git(rev,"src/modules/"+f)).join("\n")));
  c.Date=class extends Date{constructor(...a){super(...(a.length?a:[reloj.t]));} static now(){return reloj.t;}};
  const app=git(rev,"src/modules/11-app-main.js");
  const trozo=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i); if(!(i>0&&j>i)) throw new Error(a); return app.slice(i,j);};
  const totales=vm.runInContext? null:null;
  const tot=vm.runInNewContext("(function(state,calendarDay,useMemo){"+trozo("const totals=useMemo(()=>{","\n\n  const budgetMonth=")+";return totals;})",c);
  const L={rev,c,pon:i=>{reloj.t=Date.parse(i);}};
  L.totals=s=>tot(s,"",f=>f()); L.liq=s=>eur(L.totals(s).liquid);
  L.saldo=(s,id)=>eur(c.saldoCuentaMostrada(s.accounts.find(a=>a.id===id),c.insumosSaldoGasto(s)));
  L.set=s0=>{const k={s:s0}; k.set=vm.runInNewContext("(function(useCallback,setStateRaw){"+trozo("const set=useCallback((updater,edited=true)","\n  // En el propio commit")+";return set;})",c)(f=>f,f=>{k.s=f(k.s);}); return k;};
  L.frio=s=>{const m=new Map(); c.localStorage={getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{m.set(k,String(v));},removeItem:k=>{m.delete(k);}}; c.mcSaveRaw(c.mcStateKey(),json(s)); return c.loadState();};
  L.estado=m=>Object.assign(json(c.buildEmpty()),{onboarded:true,_dynBalAnchored:true},m);
  L.teclea=(s,id,v)=>c.manualBalanceWrite(s,[{id,typed:v,expected:c.manualBalanceTarget(s.accounts.find(a=>a.id===id))}]);
  L.banco=(saldos,at,name="Banco de Sabadell")=>[{aspsp:name,ok:true,accounts:saldos.map((v,i)=>({uid:name+i,iban:"ES99000000000000000000"+name.length+i,name:"Cta "+i,currency:"EUR",balanceAt:at,balances:[{type:"ITAV",amount:String(v),currency:"EUR"}]}))}];
  return L;
}
export const B=()=>load("BASE"), R=()=>load("RAMA");
