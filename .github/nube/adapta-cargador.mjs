/* Solo en la copia de pruebas: el cargador de las unitarias busca dos anclas que el minificador se lleva (la cabecera
   en comentario y el salto de línea antes de ErrorBoundary) y `=true`, que sale `=!0`. No toca la app ni lo que se afirma. */
import fs from "node:fs";
const F="scripts/load-pure-logic.mjs";let s=fs.readFileSync(F,"utf8");
const cambia=(a,b)=>{if(s.split(a).length!==2)throw Error("ancla distinta: "+a);s=s.replace(a,()=>b);};
cambia(String.raw`html.match(/<script>\s*\/\* =+\s*\n\s*AELY v3[\s\S]*?<\/script>/i)`,String.raw`(html.match(/<script>\s*\/\* =+\s*\n\s*AELY v3[\s\S]*?<\/script>/i)||html.match(/<script>function _(?:RcE|R)\b[\s\S]*?<\/script>/))`);
cambia(String.raw`src.search(/\nclass ErrorBoundary\b/)`,String.raw`src.search(/(?<=[\n;}])class ErrorBoundary\b/)`);
cambia(`src.includes("var LANG_ES_PARCIAL=true;")`,String.raw`/\bLANG_ES_PARCIAL=(?:true|!0)[,;]/.test(src)`);
fs.writeFileSync(F,s);
