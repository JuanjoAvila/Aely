// Mutantes sobre la página compilada de una copia. uso: mutantes.mjs <copia>
import fs from "node:fs"; import {spawnSync} from "node:child_process"; process.chdir(process.argv[2]); const f="public/index.html", o=fs.readFileSync(f,"utf8").replaceAll("\r\n","\n");
const M=[["sin parejas",'const SUB_PAREJA={tapas:"cafe",podologia:"medico",parafarmacia:"farmacia"};',"const SUB_PAREJA={};"],
["sin podologia",'podologia:"medico",parafarmacia:"farmacia"};','parafarmacia:"farmacia"};'],["sin parafarmacia",'podologia:"medico",parafarmacia:"farmacia"};','podologia:"medico"};'],["sin tapas",'SUB_PAREJA={tapas:"cafe",','SUB_PAREJA={'],
["la marca vale sin su pareja","return x&&SUB_PAREJA[x]===v; })||v;","return x&&SUB_PAREJA[x]; })||v;"],["no lee por la clave","return v&&[\"#=\"+k].concat(subMarcas(e))","return v&&subMarcas(e)"],["no lee por la fila","return v&&[\"#=\"+k].concat(subMarcas(e))","return v&&[\"#=\"+k]"],
["la nueva va en la clave","out[k]=nueva||v;","out[k]=v;"],["elegir la pareja deja la marca de la clave",'if(nueva) out["#="+k]=v; else delete out["#="+k];','if(nueva) out["#="+k]=v;'],
["no apunta la clave",'if(nueva) out["#="+k]=v; else delete','delete'],["marca tambien las de siempre","if(nueva&&(i<todas.length-1||!i)) out[x]=v;","if(v&&(i<todas.length-1||!i)) out[x]=v;"],
["apunta tambien por id","if(nueva&&(i<todas.length-1||!i))","if(nueva)"],["no quita las marcas","out[x]=v; else delete out[x]; });\n  return subBarre","out[x]=v; });\n  return subBarre"],
["al elegir no barre","  return subBarre(out);\n}","  return out;\n}"],["barre todas","&&SUB_PAREJA[out[x]]!==out[x.slice(2)]",""],
["sin la referencia del pendiente","[e.extId,e.obPendingRef]","[e.extId]"],["sin la referencia","[e.extId,e.obPendingRef]","[e.obPendingRef]"],["sin el id","concat(e.id?[\"#\"+e.id]:[])","concat([])"],
["la referencia sin banco ni signo","\"#\"+obReferenceKey(expenseBankOf(e),r,e.amount)","\"#\"+r"],
["al bajar no sanea","f.estado.subcats=subSanea(f.estado.subcats,prev.expenses);",";"],["al bajar no barre","const out=subBarre(Object.assign({},m)),vivas","const out=Object.assign({},m),vivas"],
["sanea aunque quede una pareja suelta","else if(p&&(v||!sueltas[p])) sobra","else if(p) sobra"],["sanea solo si hay otra puesta","else if(p&&(v||!sueltas[p])) sobra","else if(p&&v) sobra"],["no sanea si hay otra puesta","else if(p&&(v||!sueltas[p])) sobra","else if(p&&!v&&!sueltas[p]) sobra"],
["borra aunque a otra fila le valga","if(!vale[x]) delete out[x];","delete out[x];"],
["al corregir no mira la marca","&&k?subLee(m,old):null","&&k?m[k]:null"],["al corregir deja las de antes","out=subPon(m,old,null);","out=Object.assign({},m);"]];
let vivos=0; for(const [n,a,b] of M){ if(o.split(a).length!==2){ console.log("ANCLA",n,o.split(a).length-1); vivos++; continue; } fs.writeFileSync(f,o.replace(a,()=>b));
  const r=spawnSync("node",["tests/categorias-buscar.test.mjs"],{encoding:"utf8"}); if(!r.status)vivos++; console.log(r.status?"rojo":"VIVO",n,"|",(r.stdout+r.stderr).split("\n").filter(l=>/✗/.test(l)).map(l=>l.trim().slice(0,70)).join(" / ")); }
fs.writeFileSync(f,o); console.log("vivos",vivos,"de",M.length); process.exit(vivos?1:0);
