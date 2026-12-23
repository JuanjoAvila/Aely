// misma tabla con el código de la 331 y con el nuevo
process.env.TZ="Europe/Madrid"; import fs from "node:fs"; import {pathToFileURL} from "node:url";
const {loadPureLogic}=await import(pathToFileURL(process.argv[3]+"/scripts/load-pure-logic.mjs")); const T=Date.parse("2026-11-28T11:00:00Z");
const carga=R=>{const lee=f=>fs.readFileSync(R+f,"utf8").replace(/\r\n/g,"\n");const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));c.Date=class extends Date{constructor(...a){super(...(a.length?a:[T]));}static now(){return T;}};return c;};
const V=carga(process.argv[2]+"/"),N=carga(process.argv[3]+"/");
const rec=(name,category,mas)=>Object.assign({id:"r-"+name,name,amount:50,day:26,freq:"mes",account:"sabadell"},category?{category}:{},mas);
const run=(c,fixed,x0,otras=[],guardada)=>{const x=Object.assign({id:"a",date:"2026-11-26T10:00:00.000Z",amount:50,ent:"sabadell",source:"manual"},x0);const v=JSON.parse(JSON.stringify(c.buildEmpty()));
 const s=Object.assign(v,{onboarded:true,budget:1200,settings:Object.assign({},v.settings,{expenseBanks:["sabadell","bbva"],budgetCycle:true}),accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true},{id:"bv",ent:"bbva",name:"Otra",value:100}],fixed:JSON.parse(JSON.stringify(fixed)),expenses:[{id:"n1",date:"2026-11-24T10:00:00.000Z",amount:-1500,merchant:"Nómina Empresa SL",category:"ingreso",ent:"sabadell",source:"ob",extId:"n1"},{id:"g1",date:"2026-11-25T10:00:00.000Z",amount:60,merchant:"Super Ejemplo",category:"super",ent:"sabadell",source:"ob",extId:"g1"},...otras]});
 x.category=x.tocada||guardada||(c.categoriaApuntar?c.categoriaApuntar(s,{concepto:x.merchant,importe:x.amount,banco:x.ent,fecha:x.date}).cat:c.sugerenciaApuntar({concepto:x.merchant}).kwCat)||"super";delete x.tocada;s.expenses=s.expenses.concat([x]);const P=c.planReparto(s,{});return [x.category,P.rec/100,P.gastado/100,P.libre/100];};
const A=rec("Luz","luz",{id:"r1"}),B=rec("Luz","hogar",{id:"r2",amount:80}),bk={id:"b",date:"2026-11-26T09:00:00.000Z",amount:50,merchant:"LUZ",category:"luz",ent:"sabadell",source:"ob",extId:"b"};
const F=[]; const f=(t,...a)=>F.push([t,...a]);
for(const [n,k] of [["Luz","luz"],["Gas","gas"],["IBI","tasas"],["Internet","telefonia"],["Internet fibra","telefonia"],["Comunidad","vivienda"],["Gimnasio","deporte"],["Agua","agua"],["Guardería","hijos"],["Limpieza","hogar"]]) f(`${n}, recibo con categoría (${k})`,[rec(n,k)],{merchant:n});
for(const n of ["Luz","Gas","IBI","Internet","Comunidad","Gimnasio","Agua","Guardería","Cuota AMPA","Donación","Pensión","Psicóloga","Limpieza","Alquiler","Netflix"]) f(`${n}, recibo sin categoría`,[rec(n)],{merchant:n});
f("Luz, tocada igual (luz)",[A],{merchant:"Luz",tocada:"luz"});f("Luz, tocada Ocio",[A],{merchant:"Luz",tocada:"ocio"});f("Comunidad, tocada Ocio",[rec("Comunidad","vivienda")],{merchant:"Comunidad",tocada:"ocio"});f("Comunidad, tocada Súper a propósito",[rec("Comunidad","vivienda")],{merchant:"Comunidad",tocada:"super"});
f("Pensión sin categoría, tocada Ocio",[rec("Pensión")],{merchant:"Pensión",tocada:"ocio"});
f("Luz de 55, recibo de 50",[A],{merchant:"Luz",amount:55});f("Guardería de 12, sin categoría",[rec("Guardería")],{merchant:"Guardería",amount:12});f("Pensión de 12, sin categoría",[rec("Pensión")],{merchant:"Pensión",amount:12});
f("Dos «Luz» (50 y 80), se apunta 50",[A,B],{merchant:"Luz"});f("Dos «Luz» (50 y 80), se apunta 80",[A,B],{merchant:"Luz",amount:80});f("Dos «Luz» (50 y 80), se apunta 20",[A,B],{merchant:"Luz",amount:20});f("Dos «Luz» iguales de 50, misma categoría",[A,{...A,id:"r2"}],{merchant:"Luz"});
f("Otro banco, recibo con categoría",[rec("Comunidad","vivienda")],{merchant:"Comunidad",ent:"bbva"});f("Otro banco, recibo sin categoría",[rec("Pensión")],{merchant:"Pensión",ent:"bbva"});
f("Otra palabra: «Luz del coche»",[A],{merchant:"Luz del coche"});f("«Recibo luz noviembre»",[A],{merchant:"Recibo luz noviembre"});
f("El banco ya trajo «LUZ» de 50 y además se apunta",[A],{merchant:"Luz"},[bk]);f("Apuntado dos veces a mano",[A],{merchant:"Luz"},[{...bk,id:"m",source:"manual",extId:undefined}]);
f("Guardado antes con Súper: Comunidad",[rec("Comunidad","vivienda")],{merchant:"Comunidad"},[],"super");f("Guardado antes con Súper: Luz",[A],{merchant:"Luz"},[],"super");f("Guardado antes ya con luz: Luz",[A],{merchant:"Luz"},[],"luz");
f("Editado después: Súper renombrado a «Comunidad»",[rec("Comunidad","vivienda")],{merchant:"Comunidad"},[],"super");f("Editado después: importe a 51",[rec("Comunidad","vivienda")],{merchant:"Comunidad",amount:51},[],"vivienda");
f("Sin nada escrito, 50 en Súper",[A],{merchant:"Súper"});f("Compra normal «Mercadona»",[A],{merchant:"Mercadona"});
let peor=0; console.log("| Caso | Hoja 331 → nueva | Recibos | Gastos 331 → nueva | Te sobran 331 → nueva |\n|---|---|---|---|---|");
for(const [t,...a] of F){const v=run(V,...a),n=run(N,...a);if(n[2]>v[2])peor++;console.log(`| ${t} | ${v[0]} → ${n[0]} | ${v[1]===n[1]?n[1]:v[1]+" → "+n[1]} | ${v[2]} → ${n[2]} | ${v[3]} → ${n[3]} |`);}
console.log("peores:",peor,"de",F.length);
console.log("Móvil con la 331 leyendo lo que guarda la hoja nueva, distintos:",F.filter(([t,...a])=>{const n=run(N,...a),v=run(V,a[0],{...a[1],tocada:undefined},a[2],n[0]);return v[2]!==n[2];}).map(f=>f[0]).join("; "));
