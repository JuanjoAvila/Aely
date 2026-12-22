import { B,R,json,eur } from "./lib.mjs";
const Ls=[B(),R()], tag=L=>L.rev==="RAMA"?"RAMA":"BASE";
const fila=(id,date,amount,merchant,category,mas)=>({id,uuid:id,date:date+"T07:00:00.000Z",amount,merchant,category,ent:"caixabank",source:"ob",extId:"x"+id,...mas});
const ciclo=(L,mas,filas)=>{ const v=json(L.c.buildEmpty()), hasta=L.c.Date.now();
  return Object.assign(v,{onboarded:true,budget:900,settings:{...v.settings,expenseBanks:["caixabank"],budgetCycle:true},accounts:[{id:"a1",ent:"caixabank",name:"D",role:"ambos",spendFrom:true,value:4000}]},json(mas),{expenses:filas.filter(f=>Date.parse(f.date)<=hasta)}); };
const rep=(L,s)=>{ const P=L.c.planReparto(s,{}); return {entra:P.entra/100,rec:P.rec/100,deu:P.deu/100,gast:P.gastado/100,libre:P.libre/100,falta:P.falta/100,res:P.reservaDeudas/100,nRec:P.nRec,nDeu:P.nDeu,suma:(P.trozos.reduce((a,x)=>a+x.c,0))/100}; };
const nom=(id,d)=>fila(id,d,-1830,"Nómina Beta SL","ingreso");
const PISO={id:"p",name:"Piso Norte",amount:612.4,day:1,freq:"mes",account:"caixabank",category:"vivienda"}, GYM={id:"g",name:"Gimnasio Sur",amount:39.9,day:29,freq:"mes",account:"caixabank",category:"ocio"};
const MOTO={id:"m",name:"Moto Credito",value:700,monthly:77.77,months:9,day:30,asOf:2026*12+7,account:"caixabank"};
console.log("--- H3 (nomina 28/07, 28/08 y la de 28/09 retrasada; piso dia 1, gym 29, moto 30)");
const h3=(L,iso,{nomina,cargos=true,otra=false,enl=true}={})=>{ L.pon(iso); const f=[nom("n0","2026-08-28")];
  if(cargos) f.push(fila("p1","2026-09-01",612.4,"PISO NORTE","vivienda"),fila("p2","2026-10-01",612.4,"PISO NORTE","vivienda"),fila("p3","2026-11-02",612.4,"PISO NORTE","vivienda"),
    fila("g1","2026-08-29",39.9,"GIMNASIO SUR","ocio"),fila("g2","2026-09-29",39.9,"GIMNASIO SUR","ocio"),
    fila("m1","2026-08-30",77.77,"MOTO CREDITO","deudas",enl?{debtId:"m"}:{}),fila("m2","2026-09-30",77.77,"MOTO CREDITO","deudas",enl?{debtId:"m"}:{}));
  if(nomina) f.push(nom("n1",nomina)); if(otra) f.push(fila("o","2026-09-29",45,"Ferreteria","hogar"));
  return rep(L,ciclo(L,{fixed:[PISO,GYM],debts:[MOTO]},f)); };
for(const [t,iso,o] of [["en fecha 20/9","2026-09-20T10:00:00Z",{}],["dia esperado 28/9","2026-09-28T10:00:00Z",{}],["2/10 retraso","2026-10-02T10:00:00Z",{otra:true}],["2/10 sin cargos banco","2026-10-02T10:00:00Z",{cargos:false}],["2/10 cuota sin enlazar","2026-10-02T10:00:00Z",{enl:false}],["llega 3/10, miro 4/10","2026-10-04T10:00:00Z",{nomina:"2026-10-03"}],["3/11 tercer mes","2026-11-03T10:00:00Z",{}]])
  for(const L of Ls) console.log(t.padEnd(24),tag(L),JSON.stringify(h3(L,iso,o)));
console.log("--- H4 (cuota mes anterior a la primera)");
const nn=[nom("a","2026-02-25"),nom("b","2026-03-25"),nom("c","2026-04-25")];
const h4=(L,iso,d,extra=[])=>{ L.pon(iso); return ciclo(L,{debts:[d]},nn.concat(extra)); };
const ym=(y,m)=>y*12+m-1;
const casos={"nueva, 1a cuota abril dia 10":{asOf:ym(2026,4),months:4,value:480,monthly:120,day:10},
  "1a cuota abril dia 28":{asOf:ym(2026,4),months:4,value:480,monthly:120,day:28},
  "empezada en enero":{asOf:ym(2026,1),months:12,value:900,monthly:120,day:28},
  "sin asOf":{months:12,value:900,monthly:120,day:28},"sin plazo":{asOf:ym(2026,4),value:900,monthly:120,day:28}};
for(const [n,d] of Object.entries(casos)) for(const L of Ls){ const o=["2026-03-30T10:00:00Z","2026-04-02T10:00:00Z","2026-05-02T10:00:00Z"].map(i=>rep(L,h4(L,i,{id:"d",name:"Tele",account:"caixabank",restarPres:false,...d})).deu); console.log(n.padEnd(30),tag(L),JSON.stringify(o),"(30/3, 2/4, 2/5)"); }
console.log("--- H4 Recibos de un mes pasado, deuda con asOf posterior y cuota YA pagada ese mes");
for(const [n,asOf] of [["asOf=hoy (migrada)",ym(2026,4)],["asOf=marzo",ym(2026,3)]]) for(const L of Ls){ L.pon("2026-04-15T10:00:00Z");
  const s=ciclo(L,{debts:[{id:"d",name:"Coche Viejo",value:900,monthly:120,months:12,day:8,asOf,account:"caixabank"}]},[fila("q","2026-03-08",120,"COCHE VIEJO","deudas",{debtId:"d"})]);
  const p=L.c.planChargesMonth(s,3,2026,31); const l=a=>a.filter(x=>x.kind==="debt").map(x=>[x.name,x.amount]); console.log(n.padEnd(22),tag(L),"marzo pagados",JSON.stringify(l(p.paidBills)),"pend",JSON.stringify(l(p.pendingBills))); }
console.log("--- H1/H2 mezcla de dos moviles (fusionarEstado3)");
for(const L of Ls){ L.pon("2026-10-20T10:00:00Z");
  let s=L.estado({accounts:[{id:"d",ent:"bbva",name:"D",role:"diario",spendFrom:true,value:0},{id:"r",ent:"sabadell",name:"R",role:"fijos",value:0}],fixed:[{id:"r1",name:"Luz",amount:83.15,day:12,freq:"mes",account:"sabadell",category:"vivienda"}]});
  s.settings.expenseBanks=["bbva"]; s=L.teclea(s,"d",2000); s=L.teclea(s,"r",5000); s._savedAt=1; L.pon("2026-10-31T10:00:00Z"); const base=json(L.frio(s));
  L.pon("2026-11-05T10:00:00Z"); const cerrado=json(L.frio(json(base)));
  const editado=json(base); editado.accounts[1].name="Recibos casa"; editado._savedAt=Date.parse("2026-11-04T10:00:00Z");
  const otro=json(cerrado); otro.settings.x=1; otro._savedAt=Date.parse("2026-11-05T09:00:00Z");
  for(const [n,l,c] of [["local cerrado sin editar / nube renombra sin cerrar",cerrado,editado],["local renombra sin cerrar / nube cerrado+editado",editado,otro]]){
    let o; try{ const f=L.c.fusionarEstado3(json(base),json(l),json(c)); const e=f.state||f.estado||f; const x=L.frio(e); o=[L.saldo(x,"r"),x.trAnchor,x.accounts[1].name]; }catch(err){o="ERR "+err.message;}
    console.log(tag(L),n.padEnd(52),"R=",JSON.stringify(o),"(esperado 4916.85)"); } }
