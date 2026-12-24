// DATOS PERSONALES (orden 170, 23/12): lo que se añade al repo PÚBLICO no puede juntar a Juanjo o su familia con una compañía, un banco o un importe.
// Uso: git diff -U0 <beta> <sha> -- . ':!public' | node privado.mjs      Sale 0 limpio, 1 si hay algo, 2 si no ha mirado.
// La lista vive fuera del repo (en la nube no está, y allí no se mira). Dice fichero, línea y tipo, NUNCA el dato: los registros de la nube son públicos.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const LISTA=process.env.PRIVADO_LISTA||path.join(os.homedir(),".claude","handoffs","aely","privado","palabras.json"), CERCA=120;
const W="[\\p{L}\\p{N}_]", uno=l=>`(?<!${W})(?:${l.join("|")})(?!${W})`;
export function lista(){ try{ return JSON.parse(fs.readFileSync(LISTA,"utf8")); }catch(e){ return null; } }
export function mira(diff,L){
  const P=new RegExp(uno(L.personas),"giu"), S=new RegExp(uno(L.sitios),"giu"), E=/\d[\d.,]*\s?(?:€|eur(?:os)?(?!\p{L}))/giu, OK=(L.permitido||[]).map(x=>new RegExp(x,"g"));
  // Cada pareja se guarda con su texto, para no avisar de lo que ya estaba en una línea larga que solo se ha tocado.
  const saca=t=>{ OK.forEach(r=>{ t=t.replace(r,""); }); const r=[]; for(const p of t.matchAll(P)){ const z=t.slice(Math.max(0,p.index-CERCA),p.index+p[0].length+CERCA);
    for(const [tipo,re] of [["compañía o banco",S],["importe",E]]) for(const m of z.matchAll(re)) r.push({tipo,k:p[0].toLowerCase()+"|"+m[0].toLowerCase()}); } return r; };
  const fich=new Map(); let f=null,n=0,cab=false;
  for(const l of diff.split(/\r?\n/)){
    if(l.startsWith("diff --git ")){ cab=true; f=null; continue; }
    if(cab&&l.startsWith("+++ ")){ const x=l.slice(4).replace(/^"|"$/g,"").replace(/^b\//,""); f=x==="/dev/null"?null:x; if(f&&!fich.has(f)) fich.set(f,{mas:[],menos:[]}); continue; }
    const h=l.match(/^@@ -\S+ \+(\d+)/); if(h){ cab=false; n=+h[1]; continue; }
    if(cab||!f) continue;
    if(l[0]==="+"){ fich.get(f).mas.push([n++,l.slice(1)]); } else if(l[0]==="-") fich.get(f).menos.push(l.slice(1)); else if(l[0]===" ") n++;
  }
  const out=[]; for(const [nom,x] of fich){ const quedan=new Map(); x.menos.forEach(t=>saca(t).forEach(o=>quedan.set(o.k,(quedan.get(o.k)||0)+1)));
    for(const [num,t] of x.mas){ const tipos=new Set(); saca(t).forEach(o=>{ const q=quedan.get(o.k)||0; q?quedan.set(o.k,q-1):tipos.add(o.tipo); }); if(tipos.size) out.push({fichero:nom,linea:num,tipo:"persona junto a "+[...tipos].join(" e ")}); } }
  return out;
}
export function informe(diff){ const L=lista(); if(!L) return {sale:2,texto:"DATOS PERSONALES: NO MIRADO (la lista solo está en el PC)"}; const m=mira(diff,L);
  return m.length?{sale:1,texto:`DATOS PERSONALES: ${m.length} en lo añadido. El repo es PÚBLICO: quítalo antes de subir\n`+m.slice(0,20).map(x=>`  ${x.fichero}:${x.linea} · ${x.tipo}`).join("\n")}:{sale:0,texto:"DATOS PERSONALES: 0 en lo añadido"}; }
if(import.meta.url===pathToFileURL(process.argv[1]||"").href){ const r=informe(fs.readFileSync(0,"utf8")); console.log(r.texto); process.exitCode=r.sale; }
