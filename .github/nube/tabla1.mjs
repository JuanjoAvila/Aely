import {arbol,mide,pares,pide,cats} from "./lib2.mjs"; import {CASOS} from "./casos1.mjs"; import fs from "node:fs";
const PUB=process.env.PUB1, v=await arbol(PUB), nuevo=process.argv[2]?await arbol(process.argv[2]):null;
const f=a=>a.map((x,i)=>i<3?x.toFixed(2).replace(".",","):String(+x.toFixed(6)).replace(".",",")), l=m=>[m.g,m.i,m.n,m.p]; let mal=0,peor=0; const filas=[];
for(const [n,que,hace,debe,fn] of CASOS){
  const mv=fn(v,v), b=l(mide(v,mv.state)); let r=null, m=null; if(nuevo){ m=fn(nuevo,v); r=l(mide(nuevo,m.state)); }
  const dif=(a,b)=>a.map((x,i)=>+Math.abs(x-b[i]).toFixed(6)), ok=r&&dif(r,debe).every(x=>x<1e-6); if(r&&!ok) mal++; if(r&&dif(r,debe).some((x,i)=>x>dif(b,debe)[i]+1e-6)) peor++;
  filas.push([n,que,...f(debe),f(b).join(" / "),hace]);
  console.log(n,r===null?"":ok?"OK":"MAL","debe",debe.join("/"),"pub",b.join("/"),r?"nuevo "+r.join("/")+" "+cats(m.state)+" pares "+JSON.stringify(pares(nuevo,m.state))+" pide "+pide(nuevo,m.state):"");
}
if(process.argv[3]) fs.writeFileSync(process.argv[3],`# Tabla cerrada: dividendo reinvertido de Trade Republic (23/12/2026)

Datos inventados. Base sin las filas dudosas: gasto 15,10, ingreso 1.500,00, neto 1.484,90, 10 participaciones.
Publicada = 4.26.320 (cd70f032d), medida con sus funciones reales: \`node tabla.mjs <arbol nuevo>\` en \`i83-dividendo-tabla\`.
Regla: ningún ingreso ni gasto real desaparece solo; con duda cuentan los dos. No hay ninguna prueba positiva propia del evento (el servidor descarta el aviso «dividendo» y las transferencias de TR no avisan), así que la app nunca lo aparta sola: pregunta.

| N.º | Caso | Gastos | Ingresos | Neto | Partic. | Publicada (gasto / ingreso / neto / partic.) | Qué hace la app nueva |
|---|---|---|---|---|---|---|---|
${filas.map(f=>"| "+f.join(" | ")+" |").join("\n")}

Lo que NO se arregla, y hay que saberlo:
- Caso 6: un dividendo de verdad sin contestar enseña su importe en Ingresos y en Gastos. La publicada solo lo enseñaba en Ingresos. El neto nuevo es el correcto; el de la publicada, no.
- El caso 30 y el cashback anónimo que sale de 2 a 10 días después de entrar siguen igual que en la publicada (la salida pasa sola a Inversión). No es de esta tanda.
- Antes de diciembre de 2026 no se pregunta nada.
`); fs.writeFileSync("filas.json",JSON.stringify(filas)); console.log("casos",CASOS.length,"mal",mal,"peores que la publicada",peor); process.exit(mal||peor?1:0);
