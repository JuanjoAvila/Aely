#!/usr/bin/env node
// «MI CICLO» EL DÍA 45 (PR viejos 212 y 225). La app contaba los 45 días desde la HORA de la nómina
// (las 12:00 que pone el banco) y el widget y el servidor desde las 00:00 de ese día: medio día con el
// ciclo abierto en la app y ya cerrado en el widget. Ahora los tres cuentan días de calendario: el
// día 45 entero sigue en el ciclo y a las 00:00 del 46 se acaba en los tres a la vez.
// Se ejecutan las tres reglas de verdad: la app, `WidgetPeriod.java` y `widgetStart` de ingest.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";
import { root, read, widgetBudget } from "./helpers/ingest-handler-fixture.mjs";

const orden=JSON.parse(read("src/build-order.json"));
let AHORA=0;
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>orden.map(f=>read("src/modules/"+f)).join("\n")));
c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };

let malos=0;
const caso=(nombre,fn)=>{ try{ fn(); console.log("  ✓ "+nombre); }catch(e){ malos++; console.log("  ✗ "+nombre+"\n    "+String(e.message).split("\n").slice(0,12).join("\n    ")); } };

/* [caso, zona del móvil, día de la nómina, su día 45]. El móvil manda como inicio SUS 00:00, que en
   Madrid son la 01:00 si está en Canarias y las 23:00 de la víspera si está en Atenas. */
const CASOS=[
  ["sin cambio de hora","Europe/Madrid","2026-11-02","2026-12-17"],
  ["con el cambio de hora de octubre","Europe/Madrid","2026-10-01","2026-11-15"],
  ["con el cambio de hora de marzo","Europe/Madrid","2027-03-01","2027-04-15"],
  ["cobrando el mismo día del cambio de hora","Europe/Madrid","2026-10-25","2026-12-09"],
  ["cruzando el año","Europe/Madrid","2026-12-01","2027-01-15"],
  ["móvil en Canarias","Atlantic/Canary","2026-10-01","2026-11-15"],
  ["móvil en Atenas","Europe/Athens","2026-10-01","2026-11-15"],
];
// Días después del día 45, hora del móvil y si sigue en «Mi ciclo».
const HORAS=[[-1,[23,59,59],true],[0,[0,0,0],true],[0,[0,30,0],true],[0,[11,59,0],true],[0,[12,1,0],true],[0,[23,59,59],true],[1,[0,0,0],false],[1,[0,30,0],false],[1,[13,0,0],false]];
const zonaDeAntes=process.env.TZ, ymd=s=>s.split("-").map(Number);
const puntos=[];
try{
  for(const [nombre,tz,cobro,d45] of CASOS){
    process.env.TZ=tz;
    const [y,m,d]=ymd(cobro), [y2,m2,d2]=ymd(d45), start=new Date(y,m-1,d).getTime();
    const nomina={id:"n",date:new Date(y,m-1,d,12).toISOString(),amount:-1500,merchant:"NOMINA SINTETICA",category:"ingreso",source:"ob",ent:"bancoa"};
    for(const [mas,h,espera] of HORAS){
      const now=AHORA=new Date(y2,m2-1,d2+mas,...h).getTime();
      const p=c.budgetPaydayOf({expenses:[nomina],flows:[],deleted:[],settings:{budgetCycle:true}},now);
      if(p) assert.equal(p.start.getTime(),start,"el inicio que se manda al widget son las 00:00 del cobro");
      puntos.push({nombre,espera,start,now,hora:"día "+(45+mas)+", "+h.map(x=>String(x).padStart(2,"0")).join(":"),app:!!p,
        servidor:widgetBudget.widgetStart({settings:{budgetCycle:true},widgetPeriod:{v:2,kind:"ciclo",start,anchor:"x"}},now)===start});
    }
  }
}finally{ if(zonaDeAntes===undefined) delete process.env.TZ; else process.env.TZ=zonaDeAntes; }

const dir=fs.mkdtempSync(path.join(os.tmpdir(),"ciclo-45-"));
try{
  const src=path.join(dir,"Ciclo45.java");
  fs.writeFileSync(src,`package com.micartera.app;
public class Ciclo45 { public static void main(String[] a){
  for(int i=0;i<a.length;i+=2) System.out.println(WidgetPeriod.cycleValid(Long.parseLong(a[i]),Long.parseLong(a[i+1])));
} }`);
  const java=(cmd,args)=>{ const r=spawnSync(process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,"bin",cmd):cmd,args,{encoding:"utf8"});
    if(r.status!==0) throw new Error(cmd+": "+(r.error||r.stderr||r.stdout)); return r.stdout; };
  java("javac",["-encoding","UTF-8","-d",dir,fileURLToPath(new URL("android/app/src/main/java/com/micartera/app/WidgetPeriod.java",root)),src]);
  const sale=java("java",["-cp",dir,"com.micartera.app.Ciclo45",...puntos.flatMap(p=>[String(p.start),String(p.now)])]).trim().split(/\r?\n/);
  assert.equal(sale.length,puntos.length);
  puntos.forEach((p,i)=>{ p.widget=sale[i]==="true"; });
}finally{ fs.rmSync(dir,{recursive:true,force:true}); }

console.log("ciclo-dia-45");
for(const p of puntos) caso(p.nombre+" · "+p.hora+": "+(p.espera?"los tres en «Mi ciclo»":"ninguno"),()=>
  assert.deepEqual({app:p.app,widget:p.widget,servidor:p.servidor},{app:p.espera,widget:p.espera,servidor:p.espera}));

if(malos){ console.error("ciclo-dia-45: "+malos+" de "+puntos.length+" mal"); process.exit(1); }
console.log("ciclo-dia-45: "+puntos.length+" bien");
