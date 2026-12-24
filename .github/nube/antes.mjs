#!/usr/bin/env node
// ANTES DE CHATIN: compara el cambio con lo publicado y dice en qué sale PEOR. Uso y límites, en LEEME.md.
process.env.TZ="Europe/Madrid";
import os from "node:os"; import path from "node:path"; import { carga } from "./arnes.mjs"; import { mesa } from "./juez.mjs";
try{ os.setPriority(os.constants.priority.PRIORITY_LOW); }catch{}
const ORDEN=["gemelo","datos","moviles","calendario","topes"], arg=k=>{ const i=process.argv.indexOf("--"+k); return i<0?null:process.argv[i+1]; };
const dB=arg("base"), dN=arg("nueva"), solo=arg("solo")?arg("solo").split(",").map(x=>x.trim()):ORDEN, todo=process.argv.includes("--todo"), busca=arg("busca"), malas=solo.filter(x=>!ORDEN.includes(x));
if(!dB||!dN||malas.length){ console.log("Uso: node antes.mjs --base <árbol publicado> --nueva <árbol candidato> [--solo "+ORDEN.join(",")+"] [--todo] [--busca \"texto del caso\"]"+(malas.length?"\nNo conozco: "+malas.join(", "):"")); process.exit(2); }
const t0=Date.now(); let base,nueva; const NO=[];
// Lo primero, los datos personales (orden 170): se mira con git contra la beta, porque los árboles de aquí no traen pruebas ni documentos.
let PRIV={sale:2,texto:"DATOS PERSONALES: NO MIRADO (la carpeta nueva no es de git)"};
try{ const { informe }=await import("./privado.mjs"), { execFileSync }=await import("node:child_process"), G=(...a)=>execFileSync("git",["-C",path.resolve(dN),...a],{encoding:"utf8",maxBuffer:1<<28,stdio:["ignore","pipe","ignore"]});
  PRIV=informe(G("diff","-U0",G("merge-base","HEAD","refs/remotes/origin/beta").trim(),"--",".",":!public",":!www")); }catch(e){}
console.log(PRIV.texto);
try{ base=await carga(path.resolve(dB),"publicada"); nueva=await carga(path.resolve(dN),"nueva"); }catch(e){ console.log("NO EJECUTADO: no se puede cargar un árbol: "+e.message); process.exit(2); }
const M=mesa(base,nueva,busca); if(busca) NO.push(`el resto: solo los casos que dicen «${busca}». No vale como pasada`);
for(const f of solo){ const t=Date.now(); let m; try{ m=await import("./"+f+".mjs"); }catch(e){ NO.push(f+": "+(e.code==="ERR_MODULE_NOT_FOUND"?"aún no existe":e.message)); continue; }
  try{ await m[f](M,base,nueva); }catch(e){ NO.push(f+": se paró: "+e.message+(todo?"\n"+e.stack:"")); }
  const F=M.fam[f]; if(!F||!F.casos) NO.push(f+": 0 casos ejecutados"); if(F) F.ms=Date.now()-t; }
M.fallos.forEach(x=>NO.push(x)); base.avisos.concat(nueva.avisos).forEach(x=>NO.push("no se puede sacar "+x));
const corta=(x,n)=>x.length>n?x.slice(0,n-1)+"…":x; let P=0,I=0,J=0,D=0;
for(const f of solo){ const F=M.fam[f]; if(!F) continue; P+=F.peor.length; I+=F.igual; J+=F.mejor.length; D+=F.sinVerdad.length;
  console.log(`\n${f}: ${F.casos} casos en ${(F.ms/1000).toFixed(1)} s · PEOR ${F.peor.length} · IGUAL ${F.igual} · MEJOR ${F.mejor.length}`);
  const g=new Map(); F.peor.sort((a,b)=>a.tam-b.tam||a.dato.length-b.dato.length).forEach(x=>{ const k=x.que+"|"+x.det[0].que.replace(/ .*/,""); g.has(k)?g.get(k).n++:g.set(k,{x,n:1}); });
  [...g.values()].slice(0,todo?1e9:12).forEach(({x,n})=>{ console.log(`  PEOR ${x.que}${n>1?" (y "+(n-1)+" más)":""}\n     dato: ${corta(x.dato,260)}\n     publicada ${x.a} → nueva ${x.b} (recibos/gastado/libre) · ${x.det.slice(0,3).map(d=>`${d.que}: ${d.a} → ${d.b}${d.v!==""?" (debe ser "+d.v+")":""}`).join(" · ")}`); });
  if(g.size>12&&!todo) console.log(`  … y ${g.size-12} clases más (--todo)`);
  if(todo){ F.mejor.slice(0,20).forEach(x=>console.log(`  MEJOR ${x.que}: ${corta(x.dato,200)} · ${x.det.slice(0,2).map(d=>`${d.que}: ${d.a} → ${d.b}`).join(" · ")}`)); F.sinVerdad.slice(0,20).forEach(x=>console.log(`  DISTINTO ${x.que}: ${corta(x.dato,200)} · ${x.otras.slice(0,3).map(d=>`${d.k}: ${d.a} → ${d.b}`).join(" · ")}`)); }
}
if(D) console.log(`\nDistintos sin saber cuál acierta: ${D} (míralos con --todo; van dentro de IGUAL)`);
if(NO.length) console.log("\nNO EJECUTADO:\n  "+[...new Set(NO)].slice(0,15).join("\n  "));
console.log(`\n${((Date.now()-t0)/1000).toFixed(1)} s, ${Math.round(process.memoryUsage().rss/1e6)} MB\nPEOR ${P} · IGUAL ${I} · MEJOR ${J}${solo.length<ORDEN.length?"   (sin pedir: "+ORDEN.filter(x=>!solo.includes(x)).join(", ")+")":""}`);
if(PRIV.sale===1) console.log("PARA: hay datos personales en lo añadido (arriba, dónde).");
process.exitCode=NO.length||PRIV.sale===1?2:P?1:0;
