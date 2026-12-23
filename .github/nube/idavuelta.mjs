// node idavuelta.mjs <nueva> <vieja...> : un móvil sin actualizar baja lo dicho, lo usa, veta otras cosas y vuelve a subir. Ejecuta el código de cada versión.
import assert from "node:assert/strict"; import {motor,estado,fila,TITULAR} from "./motor.mjs";
const N=await motor(process.argv[2]), clon=x=>JSON.parse(JSON.stringify(x)), T=Date.parse("2026-11-21T10:00:00Z");
const F=[fila("np","caixabank","2026-10-12",-2100,"NOMINA ACME SL","ingreso"),fila("n","caixabank","2026-11-12",-2100,"NOMINA ACME SL","ingreso"),fila("g","trade_republic","2026-11-19",100,"Super Ejemplo","super"),
  fila("e","trade_republic","2026-11-13",-1500,TITULAR,"ingreso",{concept:"NOMINA"}),fila("s","caixabank","2026-11-13",1500,"TRANSFERENCIA A TRADE REPUBLIC","otros")];
const de=(s,i)=>s.expenses.find(x=>x.id===i), cif=o=>[o.entra,o.gasIng,o.gastado,o.inicio,o.widget].join("/");
for(const raiz of process.argv.slice(3)){ const V=await motor(raiz), ver=/VERSION\s*=\s*"([^"]+)"/.exec(V.c.VERSION?`VERSION="${V.c.VERSION}"`:"")?.[1]||raiz.slice(-3);
  for(const viejos of [0,399,700]) for(const r of ["si","no"]){
    // La nube: el móvil nuevo ha contestado, con la lista de vetos ya casi llena.
    let nuevo=clon(estado(F,false,"split")); nuevo.reciboNo=[]; nuevo.reciboNoAt={};
    for(let i=0;i<viejos;i++){ nuevo.reciboNo.push("r"+i+"|viejo"); nuevo.reciboNoAt["r"+i+"|viejo"]=T-1e6+i; }
    nuevo=Object.assign({},nuevo,N.c.nominaDice(nuevo,de(nuevo,"e"),r==="si"?{r,n:de(nuevo,"n"),s:de(nuevo,"s")}:{r},T));
    const claves=nuevo.reciboNo.filter(k=>k.startsWith("traspasoNo|")), quiere=cif(N.mide(nuevo));
    // El viejo tenía lo suyo sin subir, baja la nube, calcula, veta diez cosas y levanta una.
    let viejo=clon(estado(F,false,"split")); Object.assign(viejo,V.c.reciboNoPon(viejo,["local|1"],true,T+5));
    Object.assign(viejo,V.c.reciboNoUnion(viejo,clon(nuevo)));
    const enViejo=cif(V.mide(viejo)), pub=cif(V.mide(clon(estado(F,false,"split"))));
    assert.equal(enViejo,pub,"el móvil viejo sigue como la publicada");
    for(let i=0;i<10;i++) Object.assign(viejo,V.c.reciboNoPon(viejo,["mas|"+i],true,T+100+i));
    Object.assign(viejo,V.c.reciboNoPon(viejo,["local|1"],false,T+200));
    Object.assign(viejo,V.c.traspasoPropioNoPon(viejo,de(viejo,"g"),T+300));
    // Vuelve a subir y a bajar por JSON, y el nuevo lo junta con lo suyo; y un móvil nuevo de cero que solo tiene lo del viejo.
    const nube=clon(viejo); for(const k of claves) assert.ok(nube.reciboNo.includes(k),`se pierde ${k}`);
    for(const base of [nuevo,Object.assign(clon(estado(F,false,"split")),{reciboNo:[],reciboNoAt:{}})]){ const f=Object.assign({},base,N.c.reciboNoUnion(base,nube)); assert.equal(cif(N.mide(f)),quiere); }
    console.log(ver,"vetos",viejos,r,"viejo",enViejo,"nuevo",quiere,"OK");
  } }
