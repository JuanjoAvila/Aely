// Fecha E importe corregidos de una vez en un móvil: ¿el otro se queda con la fecha vieja? (sin categorías de por medio)
import {arbol,movil,nubeDe,tx} from "./lib.mjs"; const c=await arbol(process.argv[2]);
const nu=nubeDe(),A=movil(c,nu),B=movil(c,nu); A.sinc();B.sinc();A.banco([tx("t1","2026-12-20",31,"Podologo Ruiz")]);for(let i=0;i<2;i++){A.sinc();B.sinc();}
B.edita("Podologo Ruiz",{date:"2026-12-18T12:00:00.000Z"});B.edita("Podologo Ruiz",{amount:8.25});for(let i=0;i<4;i++){B.sinc();A.sinc();}
console.log(process.argv[2].slice(-14),"A",A.ve()[0],"| B",B.ve()[0]);
