// node correccion.mjs <nueva> <publicada> : C3 y C4 de la corrección. El estado nace en la publicada; tras contestar, el banco corrige y
// se lee 8 veces alternando versiones; y tres móviles (nuevo, sin actualizar y nuevo en frío) se pasan la nube. Tras corregir, todo como la publicada.
import {motor,estado,fila,TITULAR} from "./motor.mjs";
const N=await motor(process.argv[2]), V=await motor(process.argv[3]), cp=x=>JSON.parse(JSON.stringify(x)), T=Date.parse("2026-11-21T10:00:00Z");
const U=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"), O={n:1,np:2,np0:3,e:4,s:5};
const F=(e,s)=>[fila(U(3),"caixabank","2026-09-12",-2100,"NOMINA ACME SL","ingreso",{obAcc:"CX1",extId:"N9"}),fila(U(2),"caixabank","2026-10-12",-2100,"NOMINA ACME SL","ingreso",{obAcc:"CX1",extId:"N0"}),fila(U(1),"caixabank","2026-11-12",-2100,"NOMINA ACME SL","ingreso",{obAcc:"CX1",extId:"N1"}),
  fila("g","trade_republic","2026-11-19",100,"Super Ejemplo","super"),fila(U(4),"trade_republic","2026-11-13",-e,TITULAR,"ingreso",{concept:"NOMINA",obAcc:"TR1",extId:"E1"}),fila(U(5),"caixabank","2026-11-13",s,"TRANSFERENCIA A TRADE REPUBLIC","otros",{obAcc:"CX1",extId:"S1"})];
const cif=o=>[o.entra,o.libre,o.gasIng,o.gastado,o.inicio,o.widget,o.cobro,o.ancla].join("/"), de=(s,k)=>s.expenses.find(x=>x.id===U(O[k]));
const baja=(M,s,filas)=>{ const k=M.c.keepCategoryChoices(s.expenses,cp(filas),T+1000); return cp(Object.assign({},s,{expenses:M.c.mergeExpensesFromCloud(k.prev,k.incoming,T+1000,{}).list})); };
const n={peor:0,igual:0,mejor:0,lecturas:0}, mal=[];
for(const ciclo of [false,true]) for(const modo of ["split","net"]) for(const r of ["si","no"]) for(const [e,s] of [[1500,1800],[1800,1500],[1800,1800]]){
  const k=[ciclo?"ciclo":"mes",modo,r,e+"/"+s].join(" "), claro=cp(Object.assign(estado(F(1500,1500),ciclo,modo),{reciboNo:[],reciboNoAt:{}}));
  let x=baja(V,claro,F(1500,1500)); V.mide(x); const pub0=cif(V.mide(x));
  x=cp(Object.assign({},x,N.c.nominaDice(x,de(x,"e"),r==="si"?{r,n:de(x,"n"),s:de(x,"s")}:{r},T)));
  const dicho=cif(N.mide(x)), claves=x.reciboNo.length;
  const mira=(y,donde,quiere)=>{ n.lecturas++; const a=cif(N.mide(y)); if(a===quiere) n.igual++; else { n.peor++; mal.push(k+" "+donde+": "+quiere+" -> "+a); } };
  for(let i=0;i<8;i++){ x=baja(i%2?N:V,x,F(e,s)); mira(x,"lectura "+i,cif(V.mide(x))); if(x.reciboNo.length!==claves) mal.push(k+" pierde respuestas"); const toca=r==="si"||e!==1500; if(!!N.c.nominaPreguntas(x,T).length!==toca) mal.push(k+(toca?" no":"")+" vuelve a preguntar en "+i); }   // el «no» solo habla de la llegada
  // Tres móviles: el nuevo que contestó, uno sin actualizar sin nada y otro nuevo en frío; todos se pasan la nube por el viejo.
  let viejo=baja(V,claro,F(e,s)), frio=cp(claro); viejo=cp(Object.assign({},viejo,V.c.reciboNoUnion(viejo,x))); frio=baja(N,Object.assign({},frio,N.c.reciboNoUnion(frio,viejo)),F(e,s));
  mira(frio,"tercero en frío",cif(V.mide(viejo))); if(cif(V.mide(x))!==cif(V.mide(viejo))) mal.push(k+" el viejo ve otra cosa");
  // Vuelta a 1.500: las mismas filas que vio.
  for(let i=0;i<4;i++){ x=baja(i%2?V:N,x,F(1500,1500)); mira(x,"vuelta "+i,dicho); if(cif(V.mide(x))!==pub0) mal.push(k+" la publicada no vuelve"); }
  if(r==="si"&&dicho!==pub0) n.mejor++;
}
console.log(JSON.stringify(n)); console.log(mal.slice(0,20).join("\n")||"sin desajustes"); process.exitCode=mal.length?1:0;
