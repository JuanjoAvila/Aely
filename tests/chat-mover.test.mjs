// Chat de la ardilla: lo que se ahorra, a una meta o a la despensa (24/12/2026). Aquí, lo que toca dinero: que la meta sea la misma que
// crea Plan y exacta al céntimo, que la despensa no dé de más, y que deshacer deje lo de antes sin llevarse lo que cambió entre medias.
// Datos inventados. `node tests/chat-mover.test.mjs --mutante=<n>` rompe una regla a propósito: tiene que ponerse rojo.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";
import { base, mov, AHORA } from "./helpers/plan-reparto-fixture.mjs";

const MUT=[
  ["target:v*m/100","target:Math.round(v*m/100)"],
  ["if((s.goals||[]).some(function(x){ return x.id===g.id; })) return s;",""],
  ["||metaTieneAportes(s,g.id)||metaTieneRegla(s,g.id)",""],
  ['["name","emoji","target","saved","deadline","monthly","done"].some(','[].some('],
  ["{goals:s.goals.filter(function(o){ return o.id!==g.id; })}","{goals:[]}"],
  ["===v) return {o:o};",">0) return {o:o};"],
];
const nMut=(process.argv.find(a=>a.startsWith("--mutante="))||"").slice(10);
let mutado=nMut==="";
const read=f=>{
  let s=fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
  if(nMut!==""&&/chat-mover|09-tab/.test(f)&&s.includes(MUT[+nMut][0])){ mutado=true; s=s.split(MUT[+nMut][0]).join(MUT[+nMut][1]); }
  return s;
};
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n")));
// De chat-mover.js, las cuentas; lo que pinta va detrás, en su función, y lo mira el e2e.
vm.runInContext(read("src/lazy/despensa-oferta.js"),c); vm.runInContext(read("src/lazy/chat-mover.js").split("\n(function(){")[0],c);
assert.ok(mutado,"el mutante no encuentra su línea");
const T=new Date(AHORA).getTime();
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[T])); } static now(){ return T; } };
const copia=x=>JSON.parse(JSON.stringify(x)), ct=x=>Math.round(x*100);
const OTRA={id:"viaje",name:"Viaje",emoji:"✈️",target:900,saved:120,monthly:50,deadline:null,done:false};
// Entran 930 € con 900 € de límite: hay 30 € en la despensa.
const st=(gastado,p)=>base(Object.assign({goals:[OTRA],expenses:[mov("n1",3,-930,{merchant:"Nómina Empresa SL"}),mov("g1",5,gastado,{category:"super"})]},p));

test("la meta: cuota por meses exacta al céntimo, y Plan dice esos mismos meses, sea cual sea el importe",()=>{
  for(let v=1;v<=6000;v+=v<300?1:7) for(let m=1;m<=12;m++){
    const g=c.cmMeta(v,m);
    assert.equal(g.target,Number((v*m/100).toFixed(2))); assert.equal(ct(g.target),v*m); assert.equal(ct(g.monthly),v);
    assert.equal(c.cuotasQueQuedan(c.goalRemaining(g),g.monthly),m,v+" x "+m);
    assert.notEqual(c.goalEta(g,0).cls,"warn");
  }
  assert.equal(c.cmMeta(2598,12).target,311.76);
});
test("la meta: la misma que crea Plan, sin tocar nada más; dos veces es una",()=>{
  const s=st(500), antes=copia(s), g=c.cmMeta(2598,12), n=c.metaCrear(s,g);
  assert.deepEqual(Object.keys(g).sort(),["color","createdAt","deadline","done","doneAt","emoji","id","monthly","name","saved","target"]);
  assert.deepEqual(copia(n),{...antes,goals:[...antes.goals,copia(g)]}); assert.deepEqual(copia(s),antes);
  assert.equal(c.metaCrear(n,g).goals.length,2);
  // Con la reserva de Plan, la regla entra a la vez y una sola vez.
  const r=c.metaCrear(c.metaCrear(s,g,"r1"),g,"r1"); assert.deepEqual(Array.from(r.settings.reservaRules,x=>[x.goalId,x.value]),[[g.id,25.98]]);
});
test("deshacer la meta: el estado de antes, igual; y lo que cambió entre medias sigue",()=>{
  const s=st(500), g=c.cmMeta(2598,12), n=c.metaCrear(s,g);
  assert.deepEqual(copia(c.cmQuitaMeta(n,g)),copia(s));
  const m={...n,goals:n.goals.map(x=>x.id==="viaje"?{...x,saved:300}:x).concat([{...OTRA,id:"coche"}]),expenses:n.expenses.concat([mov("g2",6,12,{category:"ocio"})])};
  const q=c.cmQuitaMeta(m,g);
  assert.deepEqual(Array.from(q.goals,x=>[x.id,x.saved]),[["viaje",300],["coche",120]]); assert.equal(q.expenses.length,3);
  assert.equal(c.cmQuitaMeta(q,g),q,"ya quitada, no hace nada");
});
test("deshacer la meta: si ya es suya (aportes, editada, con reserva) no se borra",()=>{
  const g=c.cmMeta(2598,12), n=c.metaCrear(st(500),g), con=p=>({...n,goals:n.goals.map(x=>x.id===g.id?{...x,...p}:x)});
  for(const p of [{saved:10},{name:"Bici"},{target:400},{deadline:"2027-11"},{monthly:30}]) assert.equal(c.cmQuitaMeta(con(p),g),null,JSON.stringify(p));
  assert.equal(c.cmQuitaMeta(c.metaCrear(st(500),g,"r1"),g),null,"con reserva");
  const a={...n,expenses:n.expenses.concat([mov("ap",7,25,{category:"ahorro",goalId:g.id})])};
  assert.ok(c.metaTieneAportes(a,g.id)); assert.equal(c.cmQuitaMeta(a,g),null,"con un gasto marcado como aportación");
});
test("dos móviles: creada y deshecha aquí, se va del otro sin llevarse lo que el otro cambió",()=>{
  const s=st(500), g=c.cmMeta(2598,12), n=c.metaCrear(s,g), une=(b,l,r)=>{ const x=c.mergeGoalsThreeWay(copia(b),copia(l),copia(r)); return Array.from(x.goals||x,o=>[o.id,o.saved]); };
  const otro=n.goals.map(x=>x.id==="viaje"?{...x,saved:300}:x);
  assert.deepEqual(une(s.goals,n.goals,s.goals),[["viaje",120],[g.id,0]]);
  assert.deepEqual(une(n.goals,c.cmQuitaMeta(n,g).goals,otro),[["viaje",300]]);
  assert.deepEqual(une(n.goals,otro,c.cmQuitaMeta(n,g).goals),[["viaje",300]]);
});
test("la despensa: si caben, se suman justo esos céntimos; deshacer lo deja como estaba y respeta lo de entre medias",()=>{
  const s=st(910), d=c.cmDespensa(s,2598,T); assert.ok(d.o);
  const u=c.usarDespensa(s,d.o), quedan=x=>ct(c.dashboardBudgetStats(x).remaining);
  assert.equal(quedan(u)-quedan(s),2598); assert.equal(c.despensaMetido(u,d.o),2598);
  assert.equal(c.usarDespensa(u,d.o),u,"el segundo toque no suma otra vez");
  assert.deepEqual(copia({...u,reservaLog:0}),copia({...s,reservaLog:0}));
  const otro={...u,goals:[]}, q=c.deshacerDespensa(otro,d.o);
  assert.equal(quedan(q),quedan(s)); assert.equal(q.goals.length,0);
});
test("la despensa: si no caben enteros se dice por qué, y nunca se da una parte",()=>{
  assert.deepEqual(copia(c.cmDespensa(st(910),3001,T)),{no:"cm_d_poco",x:30});
  assert.ok(c.cmDespensa(st(910),3000,T).o);
  assert.equal(c.cmDespensa(st(500),1000,T).no,"cm_d_limite");
  assert.equal(c.cmDespensa(st(930,{budget:930}),1000,T).no,"cm_d_nada");
  assert.equal(c.cmDespensa(st(910,{budget:0}),1000,T).no,"cm_d_nada");
});
