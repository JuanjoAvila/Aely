// Mutantes sobre la página compilada de una copia. uso: mutantes.mjs <copia>
import fs from "node:fs"; import {spawnSync} from "node:child_process"; process.chdir(process.argv[2]); const f="public/index.html", o=fs.readFileSync(f,"utf8");
const M=[["sin marcas","const SUB_NUEVAS={tapas:1,podologia:1,parafarmacia:1};","const SUB_NUEVAS={};"],
["sin podologia","podologia:1,parafarmacia:1};","parafarmacia:1};"],["sin parafarmacia","podologia:1,parafarmacia:1};","podologia:1};"],["sin tapas","SUB_NUEVAS={tapas:1,","SUB_NUEVAS={"],
["marca tambien las de siempre","if(SUB_NUEVAS[v]&&(i<todas.length-1||!i))","if(v&&(i<todas.length-1||!i))"],
["apunta tambien por id","if(SUB_NUEVAS[v]&&(i<todas.length-1||!i))","if(SUB_NUEVAS[v])"],["no quita las marcas","out[x]=v; else delete out[x]; });","out[x]=v; });"],
["sin la referencia del pendiente","[e.extId,e.obPendingRef]","[e.extId]"],["sin la referencia","[e.extId,e.obPendingRef]","[e.obPendingRef]"],["sin el id","concat(e.id?[\"#\"+e.id]:[])","concat([])"],
["la referencia sin banco ni signo","\"#\"+obReferenceKey(expenseBankOf(e),r,e.amount)","\"#\"+r"],
["la marca gana a la clave","if(v||!subsOf(e.category)","if(!subsOf(e.category)"],["no lee la marca","return subMarcas(e).map(function(k){ return m[k]; }).find(Boolean);","return v;"],
["al corregir no mira la marca","&&k?subLee(m,old):null","&&k?m[k]:null"],["al corregir deja las de antes","out=subPon(m,old,null);","out=Object.assign({},m);"],
["cambiar la principal no limpia la marca","||s.subcats&&subMarcas(ex).some(function(k){ return s.subcats[k]; })",""]];
let vivos=0; for(const [n,a,b] of M){ if(o.split(a).length!==2){ console.log("ANCLA",n,o.split(a).length-1); vivos++; continue; } fs.writeFileSync(f,o.replace(a,()=>b));
  // setCat se prueba sobre el modulo, no sobre la pagina
  const g="src/modules/04-tab-gastos.js", og=fs.readFileSync(g,"utf8"); if(og.includes(a)) fs.writeFileSync(g,og.replace(a,()=>b));
  const r=spawnSync("node",["tests/categorias-buscar.test.mjs"],{encoding:"utf8"}); fs.writeFileSync(g,og); if(!r.status)vivos++; console.log(r.status?"rojo":"VIVO",n,"|",(r.stdout+r.stderr).split("\n").filter(l=>/✗/.test(l)).map(l=>l.trim().slice(0,70)).join(" / ")); }
fs.writeFileSync(f,o); console.log("vivos",vivos,"de",M.length); process.exit(vivos?1:0);
