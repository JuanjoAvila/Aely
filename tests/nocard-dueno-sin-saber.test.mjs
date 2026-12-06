import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { test } from "node:test";
import { environment, section, owner, uuid } from "./helpers/fin19-r4-fixture.mjs";

/* El interruptor «no es tarjeta» se perdía si se tocaba mientras no se sabía de quién son los
   datos (p2d punto 7, 04/12/2026): el envoltorio de CLOUD_WRITES devuelve null sin escribir, la
   llamada era «dispara y olvida» y la primera bajada, con la fila de la nube aún en no_card=false,
   lo revertía en silencio. Lo mismo pasaba sin red. Ahora la decisión queda pendiente en el
   gasto (la bajada no la pisa), se reintenta y solo se suelta con el acuse real. */
const html=fs.readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const callback=section(html,"  const setCardFlag=function(ex,noCard){","  // Cambia el BANCO");
function setup(){
  const env=environment(html,[{id:uuid(1),user_id:owner,fecha:"2026-10-19T10:00:00.001Z",importe:12.5,
    comercio:"Bizum sintético",cat:"otros",no_card:false,source:"ob:sabadell#refsynthetic#accsynthetic#n2"}]);
  const real=env.cloud.setExpenseNoCard;env.calls=[];env.ownerKnown=false;
  // Igual que el envoltorio de CLOUD_WRITES con el dueño sin saber: null y nada escrito.
  env.cloud.setExpenseNoCard=async function(e,v){env.calls.push(v);return env.ownerKnown?real.call(env.cloud,e,v):null;};
  env.timeouts=[];
  const make=vm.runInContext("(function(api){const set=api.set,cloud=Object.assign({},api.cloud,{enabled:()=>true}),setTimeout=function(fn,ms){api.timeouts.push({fn,ms});};"+callback+"return setCardFlag;})",env.c);
  env.flag=make(env);
  env.runTimers=async()=>{const ts=env.timeouts.splice(0);for(const t of ts)t.fn();for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};
  return env;
}
const row=env=>env.stateRef.current.expenses[0];
const tick=async()=>{for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};

for(const persist of [false,true])test("no es tarjeta con el dueño sin saber: la bajada no lo revierte y llega a la nube"+(persist?" (tras reinicio)":""),async()=>{
  const env=setup();
  env.flag(row(env),true);await tick();
  assert.equal(env.calls.length,1);assert.equal(env.remote[0].no_card,false,"sin dueño no se escribe nada");
  if(persist)env.persist();
  await env.pull();
  assert.equal(row(env).noCard,true,"la bajada con la fila vieja no pisa la decisión");
  env.ownerKnown=true;await env.runTimers();
  assert.equal(env.remote[0].no_card,true,"el reintento la sube al saberse el dueño");
  await env.pull();
  assert.equal(row(env).noCard,true);
  assert.equal(row(env).expenseEditPending,undefined,"con el acuse ya no queda pendiente");
});

test("quitar «no es tarjeta» también sobrevive a la bajada y al reinicio",async()=>{
  const env=setup();env.remote[0].no_card=true;env.stateRef.current.expenses[0]=Object.assign({},row(env),{noCard:true});
  env.flag(row(env),false);await tick();env.persist();
  await env.pull();
  assert.equal(!!row(env).noCard,false,"la fila vieja (no_card=true) no lo vuelve a poner");
  env.ownerKnown=true;await env.runTimers();
  assert.equal(env.remote[0].no_card,false);
  await env.pull();
  assert.equal(!!row(env).noCard,false);assert.equal(row(env).expenseEditPending,undefined);
});

test("con red y dueño sabido no queda nada pendiente ni hay reintentos",async()=>{
  const env=setup();env.ownerKnown=true;
  env.flag(row(env),true);await tick();
  assert.equal(env.remote[0].no_card,true);assert.equal(row(env).expenseEditPending,undefined);
  assert.equal(env.timeouts.length,0);
});
