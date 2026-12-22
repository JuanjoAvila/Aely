import { B,R,json } from "./lib.mjs";
for(const L of [B(),R()]){ const tag=L.rev==="RAMA"?"RAMA":"BASE";
  const run=(iso,dia,noms)=>{ L.pon(iso); const k=(id,d,a,m,c)=>({id,uuid:id,date:d+"T07:00:00.000Z",amount:a,merchant:m,category:c,ent:"caixabank",source:"ob",extId:"x"+id}); const v=json(L.c.buildEmpty());
    const s=Object.assign(v,{onboarded:true,budget:900,settings:{...v.settings,expenseBanks:["caixabank"],budgetCycle:true},accounts:[{id:"a",ent:"caixabank",name:"D",role:"ambos",spendFrom:true,value:4000}],fixed:[{id:"p",name:"Piso",amount:612.4,day:dia,freq:"mes",account:"caixabank",category:"vivienda"}],expenses:noms.map((d,i)=>k("n"+i,d,-1830,"Nómina Beta SL","ingreso"))});
    const P=L.c.planReparto(s,{}); return [P.entra/100,P.rec/100,P.libre/100]; };
  console.log(tag,"tercer mes (nomina 25/10, hoy 2/12, piso dia 1)",JSON.stringify(run("2026-12-02T10:00:00Z",1,["2026-08-25","2026-09-25","2026-10-25"])));
  console.log(tag,"mismo dia de cobro sin nomina aun (piso dia 28, 28/9)",JSON.stringify(run("2026-09-28T06:00:00Z",28,["2026-07-28","2026-08-28"])));
  // mezcla sin cuenta diaria
  L.pon("2026-10-20T10:00:00Z"); let s=L.estado({accounts:[{id:"r",ent:"sabadell",name:"R",role:"fijos",value:0}],fixed:[{id:"r1",name:"Luz",amount:83.15,day:12,freq:"mes",account:"sabadell",category:"vivienda"}]});
  s=L.teclea(s,"r",5000); s._savedAt=1; L.pon("2026-10-31T10:00:00Z"); const base=json(L.frio(s)); L.pon("2026-11-05T10:00:00Z"); const cerr=json(L.frio(json(base)));
  const ed=json(base); ed.accounts[0].name="Casa"; ed._savedAt=Date.parse("2026-11-04T10:00:00Z");
  for(const [n,l,c] of [["local cerrado/nube renombrada",cerr,ed],["local renombrada/nube cerrado",ed,cerr]]){ const f=L.c.fusionarEstado3(json(base),json(l),json(c)); const e=L.frio(f.state||f.estado||f); console.log(tag,"mezcla sin diaria",n,L.saldo(e,"r"),e.trAnchor); }
}
