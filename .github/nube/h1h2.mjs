import { B,R,json,eur } from "./lib.mjs";
const Ls=[B(),R()];
const row=(t,f)=>{ for(const L of Ls){ let o; try{o=f(L);}catch(e){o="ERR "+e.message;} console.log(t.padEnd(8),L.rev==="RAMA"?"RAMA":"BASE",JSON.stringify(o)); } };
const GASTO=(id,date,amount,ent)=>({id,uuid:id,merchant:"Compra X",category:"otros",amount,date,source:"ob",extId:"e"+id,ent});
const flows=[{id:"f1",kind:"income",name:"Ingreso Alfa",amount:910.40,day:2,freq:"mes",to:"sabadell"}];
const fixed=[{id:"r1",name:"Luz Z",amount:83.15,day:12,freq:"mes",account:"sabadell",category:"vivienda"}];
// manual: diaria bbva + recibos sabadell
function manual(L,extra={}){ L.pon("2026-10-20T10:00:00Z");
  let s=L.estado({fixed,flows,accounts:[{id:"d",ent:"bbva",name:"D",role:"diario",spendFrom:true,value:0},{id:"r",ent:"sabadell",name:"R",role:"fijos",value:0}],...extra});
  s.settings.expenseBanks=["bbva"]; s=L.teclea(s,"d",2222.22); s=L.teclea(s,"r",7777.70);
  s.expenses=[GASTO("g","2026-10-25T10:00:00.000Z",311.11,"bbva")]; L.pon("2026-10-31T11:00:00Z"); return L.frio(s); }
const par=(L,s)=>[L.saldo(s,"d"),L.saldo(s,"r"),L.liq(s),s.trAnchor];
row("S1 hot",L=>{ const s=manual(L); const a=L.set(s); const o=[par(L,s)]; L.pon("2026-11-01T09:00:00Z"); a.set(x=>x,false); o.push(par(L,a.s)); o.push(par(L,L.frio(a.s))); return o; });
row("S1 teclea",L=>{ const a=L.set(manual(L)); L.pon("2026-11-03T09:00:00Z"); a.set(s=>L.teclea(s,"r",7000)); a.set(s=>L.teclea(s,"d",1500)); const o=[par(L,a.s)]; const f=L.frio(a.s); o.push(par(L,f)); L.pon("2026-12-01T09:00:00Z"); o.push(par(L,L.frio(f))); return o; });
// OB dos cuentas, cambio de año, otras cifras
function ob(L,at){ L.pon("2026-12-02T11:00:00Z"); let s=L.c.applyBankBalances(L.estado({}),L.banco([3456.78,912.34],at&&"2026-12-02T10:00:00Z")).state;
  s=L.c.promoteObAccount(s,L.totals(s),s.obAccounts[0].key,"diario"); s.settings.expenseBanks=["sabadell"];
  s.expenses=[GASTO("g","2026-12-15T10:00:00.000Z",444.44,"sabadell")]; L.pon("2026-12-30T11:00:00Z");
  return L.frio(L.c.applyBankBalances(s,L.banco([3012.34,912.34],at&&"2026-12-30T10:00:00Z")).state); }
for(const at of [true,false]) row("S2 at="+(+at),L=>{ const a=L.set(ob(L,at)); const o=[L.liq(a.s)]; L.pon("2027-01-01T00:30:00+01:00"); a.set(s=>L.c.applyBankBalances(s,L.banco([3012.34,912.34],at&&"2027-01-01T00:10:00+01:00")).state); o.push(L.liq(a.s)); const f=L.frio(a.s); o.push(L.liq(f),f.trAnchor); return o; });
// Actualizar sin leer el banco: estado guardado por BASE, abierto por cada version
const BASE=Ls[0];
const guardados={manual:json(manual(BASE)),obAt:json(ob(BASE,true)),obNo:json(ob(BASE,false))};
for(const [k,s0] of Object.entries(guardados)) row("S3 "+k,L=>{ const s=json(s0); L.pon(k==="manual"?"2026-10-31T12:00:00Z":"2026-12-30T12:00:00Z"); const a=L.liq(L.frio(s)); L.pon(k==="manual"?"2026-11-05T12:00:00Z":"2027-01-05T12:00:00Z"); const b=L.liq(L.frio(s)); return [a,b]; });
// Dos versiones: la nueva cierra, la vieja carga y viceversa
{ const [bb,rr]=Ls; const a=rr.set(manual(rr)); rr.pon("2026-11-02T09:00:00Z"); a.set(x=>x,false); bb.pon("2026-11-02T10:00:00Z"); const v=bb.frio(json(a.s)); console.log("S4 nueva cierra -> vieja carga",bb.liq(v),"nueva",rr.liq(a.s),"-> nueva otra vez",rr.liq(rr.frio(json(v)))); }
// vieja teclea en mes nuevo con app abierta (trAnchor viejo), nueva carga
{ const [bb,rr]=Ls; const s0=manual(bb); bb.pon("2026-11-03T09:00:00Z"); const t=bb.teclea(json(s0),"r",7000); rr.pon("2026-11-03T10:00:00Z"); bb.pon("2026-11-03T10:00:00Z");
  console.log("S5 vieja teclea 7000 sin cerrar: trAnchor",t.trAnchor,"| nueva carga R=",rr.saldo(rr.frio(json(t)),"r"),"| vieja reinicia R=",bb.saldo(bb.frio(json(t)),"r")); }
console.log("--- H2");
const soloR=(L,mas={})=>{ L.pon("2026-10-20T10:00:00Z"); let s=L.estado({fixed,flows,accounts:[{id:"r",ent:"sabadell",name:"R",role:"fijos",value:0},{id:"e",ent:"efectivo",name:"E",role:"fijos",value:150}],...mas}); s=L.teclea(s,"r",3333.33);
  s.expenses=[{id:"c",uuid:"c",merchant:"Pan",category:"super",amount:12.5,date:"2026-10-25T10:00:00.000Z",ent:"efectivo"}]; return s; };
row("T1",L=>{ let s=L.frio(soloR(L)); const o=[]; for(const d of ["2026-10-31T12:00:00Z","2026-11-20T12:00:00Z","2026-12-20T12:00:00Z","2027-03-20T12:00:00Z"]){L.pon(d); s=L.frio(s); o.push([L.saldo(s,"r"),L.saldo(s,"e")]);} return o; });
row("T2 amb",L=>{ let s=L.frio(soloR(L,{accounts:[{id:"r",ent:"sabadell",name:"R",role:"ambos",value:0}]})); const o=[]; for(const d of ["2026-10-31T12:00:00Z","2026-11-20T12:00:00Z","2026-12-20T12:00:00Z"]){L.pon(d); s=L.frio(s); o.push(L.saldo(s,"r"));} return o; });
{ const [bb,rr]=Ls;
  const g=json((()=>{const s=soloR(bb); bb.pon("2026-10-31T12:00:00Z"); return bb.frio(s);})());
  for(const d of ["2026-10-31T13:00:00Z","2026-12-22T12:00:00Z"]){ bb.pon(d); rr.pon(d); console.log("T3 actualizar",d.slice(0,10),"base",bb.liq(bb.frio(json(g))),"rama",rr.liq(rr.frio(json(g)))); }
  // T4: estado sellado por la nueva; el movil viejo (sin diaria no cierra nunca) teclea el mes siguiente
  const n=json((()=>{const s=soloR(rr); rr.pon("2026-10-31T12:00:00Z"); return rr.frio(s);})());
  bb.pon("2026-11-20T12:00:00Z"); rr.pon("2026-11-20T13:00:00Z"); const v=bb.teclea(bb.frio(json(n)),"r",4000);
  console.log("T4 viejo teclea 4000 (nov): trAnchor",v.trAnchor,"sello",v._mesCerrado,"| viejo ve",bb.saldo(v,"r"),"| nuevo ve",rr.saldo(rr.frio(json(v)),"r"));
  for(const at of ["2026-11-20T11:00:00Z",undefined]){ bb.pon("2026-11-20T12:00:00Z"); rr.pon("2026-11-20T13:00:00Z");
    let s=bb.c.applyBankBalances(bb.frio(json(n)),bb.banco([4000],at)).state; if(!s.accounts.find(a=>a._obKey||a.bankIban)){ s=bb.c.promoteObAccount(s,bb.totals(s),s.obAccounts[0].key,"fijos"); }
    const ob=s.accounts.find(a=>a.bankIban||a._obKey); const real={...json(s),lastBankSync:"2026-11-20T12:00:00.000Z"}; console.log("T5 con lastBankSync, como la app: nuevo ve",rr.saldo(rr.frio(real),ob.id)); console.log("T5 viejo lee banco 4000 at",!!at,"viejo ve",bb.saldo(s,ob.id),"nuevo ve",rr.saldo(rr.frio(json(s)),ob.id)); }
}
