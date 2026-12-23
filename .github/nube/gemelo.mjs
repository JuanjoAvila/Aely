// 1 · GEMELO: lo que la nueva une o esconde se clona cambiando un dato; el clon es otro movimiento real y tiene que contar.
import { copia, movil, U, N } from "./arnes.mjs"; import { foto } from "./foto.mjs";
import { cartera, rec, banco, mano, pon, extracto, lee, frio, sincroniza, clona, DATOS, YM, HOY, D } from "./carteras.mjs";
const UNA={recibos:50,gastado:60,libre:1390}, DOS={recibos:50,gastado:110,libre:1340};
export function gemelo(M,base,nueva){
  /* A. Un gasto apuntado a mano igual que un recibo. Con el recibo ya cobrado, solo es el mismo pago si lo dice un vínculo de ESE cargo. */
  const cargo=banco("paid-1",D(26),50,"Empresa Ejemplo SA","otros",{extId:"paid-1"});
  const VINC={ "sin vínculo":null, "borrado ESE cargo":{exacto:1}, "«es el mismo» con ESE cargo":{exacto:1,mismo:1}, "borrado un cargo de otro banco":{ent:"bbva",obAcc:"ES2",extId:"otra-ref"}, "borrado un cargo de otro banco con la misma referencia":{ent:"bbva",obAcc:"ES2"},
    "borrado un cargo de otra cuenta con la misma referencia":{obAcc:"ES2"}, "borrado otro cargo (otra referencia)":{extId:"otra-ref"}, "«es el mismo» con un cargo de otra cuenta":{mismo:1,obAcc:"ES2"} };
  for(const [n,k] of [["Luz","luz"],["Comunidad","vivienda"],["IBI","tasas"]]) for(const pago of ["sin cobrar","extracto","extracto sin cuenta","marca a mano"]) for(const [vn,vi] of Object.entries(VINC)) for(const fr of [0,1,2]){
    const sc=pago==="extracto sin cuenta", ex=!vi||vi.exacto;
    let verdad=pago==="sin cobrar"?(ex?UNA:{}):pago==="marca a mano"?{}:!vi?(n==="Comunidad"?DOS:UNA):vi.exacto?UNA:(sc&&vi.obAcc==="ES2"&&!vi.ent&&!vi.extId)?{}:DOS;
    if(pago==="sin cobrar"&&vi&&fr) continue;
    M.caso({fam:"gemelo",que:"gasto a mano igual que un recibo",dato:`recibo ${n} 50 € (día 26), ${pago}; «${n}» 50 € a mano el día 28; ${vn}${fr?fr===1?"; en otro móvil":"; tras sincronizar":""}`,tam:(vi?2:0)+(fr?1:0)+(sc?1:0),verdad,haz:v=>{
      let s=cartera(v,{recibos:[rec(n,k,pago==="marca a mano"?{paidYm:YM,paidDay:26}:null)]}); if(pago.startsWith("extracto")) s=lee(v,s,[extracto("paid-1",D(26),50,cargo.merchant,sc?{acc:undefined}:null)]);
      s=pon(s,mano("a",D(28),50,n,k));
      if(vi){ const x=Object.assign({},cargo,vi); ["exacto","mismo"].forEach(q=>delete x[q]);
        if(vi.mismo){ s=pon(s,Object.assign(x,{id:U("b"),possibleDup:true,possibleDupOf:U("a")})); s=v.c.resolvePossibleDup(s,U("b"),true); } else s=Object.assign({},s,{gemelos:[v.c.bankDeletionLink(x)]}); }
      return fr===1?frio(v,s):fr===2?sincroniza(v,s):s; }});
  }
  /* A1b. Orden 130 (23/12): él apunta después el MISMO pago que el banco ya cobró o que él marcó. La publicada lo cuenta una vez y la rama del recibo a mano lo contaba dos.
     Con extracto y sin vínculo es el mismo dato que la «Comunidad» de arriba, que pide DOS: ahí la publicada da 60 y quedarse igual no es peor. Luz, Gas e IBI, una vez, como Agua y Alquiler, aquí y en la A (orden 127.4, decidido el 23/12 a las 18:27): la 337 da 110 y está mal. */
  const AJENO={ "sin vínculo":null, "borrado un cargo de otro banco":{ent:"bbva",obAcc:"ES2",extId:"otra-ref"}, "borrado un cargo de otro banco con la misma referencia":{ent:"bbva",obAcc:"ES2"} };
  const MISMO=Object.entries(AJENO).map(([vn,vi])=>["Comunidad","vivienda","marca a mano",28,vn,vi]);
  for(const [n,k] of [["Agua","agua"],["Alquiler","vivienda"],["Luz","luz"],["Gas","gas"],["IBI","tasas"]]) for(const pago of ["extracto","marca a mano"]) for(const d of [27,28]) MISMO.push([n,k,pago,d,"sin vínculo",null]);
  for(const [n,k,pago,d,vn,vi] of MISMO) for(const fr of [0,1,2])
    M.caso({fam:"gemelo",que:"el mismo pago de un recibo, apuntado a mano después",dato:`recibo ${n} 50 € pagado el día 26 (${pago}); «${n}» 50 € a mano el día ${d}, ese mismo pago; ${vn}${fr?fr===1?"; en otro móvil":"; tras sincronizar":""}`,tam:(vi?2:0)+(fr?1:0),verdad:UNA,haz:v=>{
      let s=cartera(v,{recibos:[rec(n,k,pago==="marca a mano"?{paidYm:YM,paidDay:26}:null)]}); if(pago==="extracto") s=lee(v,s,[extracto("paid-1",D(26),50,cargo.merchant)]);
      s=pon(s,mano("a",D(d),50,n,k)); if(vi) s=Object.assign({},s,{gemelos:[v.c.bankDeletionLink(Object.assign({},cargo,vi))]});
      return fr===1?frio(v,s):fr===2?sincroniza(v,s):s; }});
  /* A2. Lleva el nombre de un recibo, pero algo suyo dice que es otra compra: con la duda, sigue contando. */
  const PISTAS=n=>({ "categoría «ocio» elegida a mano y nota «Compra de entradas, no recibo»":{category:"ocio",catAckAt:HOY,note:"Compra de entradas, no recibo"}, "categoría «ocio» elegida a mano":{category:"ocio",catAckAt:HOY},
    "nombre más largo, categoría «hogar» y nota «Compra de muebles»":{merchant:n+" compra mobiliario",category:"hogar",note:"Compra de muebles"}, "pagado desde otro banco":{ent:"bbva"}, "pagado en efectivo":{ent:"efectivo"} });
  for(const [n,k] of [["Luz","luz"],["Comunidad","vivienda"],["IBI","tasas"]]) for(const pago of ["sin cobrar","extracto"]) for(const [pn,p] of Object.entries(PISTAS(n))) for(const fr of [0,1,2])
    M.caso({fam:"gemelo",que:"compra con el nombre de un recibo, pero que es otra cosa",dato:`recibo ${n} 50 € (día 26), ${pago}; «${p.merchant||n}» 50 € a mano el mismo día; ${pn}${fr?fr===1?"; en otro móvil":"; tras sincronizar":""}`,tam:fr?1:0,verdad:DOS,haz:v=>{
      let s=cartera(v,{recibos:[rec(n,k)],ajustes:{expenseBanks:["sabadell","bbva","trade_republic","efectivo"]}}); if(pago==="extracto") s=lee(v,s,[extracto("paid-1",D(26),50,cargo.merchant)]);
      s=pon(s,mano("a",D(26),50,n,k,p)); return fr===1?frio(v,s):fr===2?sincroniza(v,s):s; }});
  /* C. Un traspaso tuyo se reconoce por el titular. En cuanto algo nombra a otra persona, la llegada del otro banco es un cobro de verdad.
     Con un 2, no hay prueba de que la salida vaya a su cuenta: el Plan no puede quitar el ingreso él solo. */
  const TIT="Titular Ejemplo Uno", TIM="Titular M Ejemplo Uno", OTRO="Persona Dos Ajena";
  const SALIDAS=[["a ti",{m:"TRANSFERENCIA A "+TIT},null],["a otra persona",{m:"TRANSFERENCIA A "+OTRO},1],["a otra persona, tras el nombre de un banco",{m:"TRANSFERENCIA A BBVA "+OTRO},1],["sin decir a quién",{m:"TRANSFERENCIA"},0],["a ti con una inicial de más",{m:"TRANSFERENCIA A "+TIM},2],["con el título copiado del concepto",{m:"TRANSFERENCIA A "+TIT,concept:"TRANSFERENCIA A "+TIT},2],
    ["con otra persona en el concepto",{m:"TRANSFERENCIA",concept:"Pago a "+OTRO},1],["con otra persona en la nota",{m:"TRANSFERENCIA",note:"Pago a "+OTRO},1],["que tú renombraste con otra persona",{m:"TRANSFERENCIA A "+OTRO,obName:"TRANSFERENCIA A BBVA"},1],["Bizum a otra persona",{m:"BIZUM A "+OTRO},1]];
  for(const perfil of [TIT,"",TIM]) for(const [sn,sx,aj] of perfil===TIM?SALIDAS.slice(0,1):SALIDAS) for(const ajena of [perfil===TIM?2:aj]) for(const cs of ["traspaso","otros"]) for(const [en,ajenaE] of [["Movimiento",0],["Ingreso",0],["TRANSFERENCIA DE Persona Tres Ajena",1],["TRANSFERENCIA DE "+TIM,2]]) for(const ciclo of [true,false])
    M.caso({fam:"gemelo",que:ajena!==1&&ajenaE!==1&&(ajena===2||ajenaE===2)?"traspaso sin prueba de que sea suyo":"traspaso propio contra pago y cobro de otras personas",dato:`${perfil?"titular «"+perfil+"»":"sin titular"} en el perfil; sale 300 € ${sn} («${sx.m}»${sx.concept?", concepto «"+sx.concept+"»":""}${sx.note?", nota «"+sx.note+"»":""}, categoría ${cs}) y entran 300 € «${en}» en otro banco el mismo día; ${ciclo?"Mi ciclo":"mes natural"}`,tam:(ciclo?0:1)+(perfil?0:1)+(cs==="traspaso"?0:1),
      verdad:ajena===1||ajenaE===1?{entra:1800,cuenta:{entra:true}}:ajena===2||ajenaE===2&&ajena!==null?{entra:1800}:{},haz:v=>cartera(v,{completa:true,ciclo,ajustes:{profile:{fullName:perfil}},filas:[banco("sale",D(26),300,sx.m,cs,{obName:sx.obName||sx.m,...(sx.concept?{concept:sx.concept}:{}),...(sx.note?{note:sx.note}:{})}),banco("entra",D(26),-300,en,"ingreso",{ent:"bbva",obAcc:"ES2"})]})});
  /* B. Parejas y repetidos: cada semilla dice qué pasó de verdad. Después, cada fila que la nueva deja de contar se clona. */
  const S=semillas();
  for(const z of S) for(const paso of ["al abrir","tras sincronizar"]){
    const haz=(v,extra)=>{ let s=cartera(v,Object.assign({completa:true},z)); if(z.prep) s=z.prep(v,s); if(extra) s=pon(s,...extra); if(z.toca) s=z.toca(v,s); return paso==="al abrir"?s:sincroniza(v,s); };
    const r=M.caso({fam:"gemelo",que:z.que,dato:z.dato+(paso==="al abrir"?"":"; tras sincronizar"),tam:paso==="al abrir"?0:1,verdad:z.verdad||{},haz:v=>haz(v)}); if(!r) continue;
    // El clon es una sola pata de más: no tiene pareja. Se prueba siempre, no solo si ya se ve la diferencia: la diferencia puede salir con él.
    for(const f of z.filas.concat(z.clonables||[])) for(const d of DATOS){ const g=clona(f,d); if(!g||z.sinClon&&z.sinClon.includes(d)) continue; const cupo=(z.cupo||{})[N(f.id)]||0;
      M.caso({fam:"gemelo",que:z.que+" + un gemelo real",dato:z.dato+`; y otro igual cambiando ${d}`+(paso==="al abrir"?"":"; tras sincronizar"),tam:paso==="al abrir"?1:2,
        verdad:(a)=>{ // lo que contaría ese clon él solo, sin la pareja delante, según la publicada
          const solo=foto(base,pon(cartera(base,Object.assign({completa:true},z,{filas:[]})),g)).filas[N(g.id)]; const real=!!(solo&&solo.cuenta)||cupo>0; if(z.pareja) return {grupo:{ids:[...z.pareja,N(g.id)],min:z.pareja.length-1+(real?1:0),max:z.pareja.length+1},cat:{[N(g.id)]:g.category}};
          const min=(z.verdadFila&&z.verdadFila[N(f.id)]===false?0:1)+(real?1:0)-cupo; return {grupo:{ids:[N(f.id),N(g.id)],min:Math.max(0,min),max:2},cat:{[N(g.id)]:g.category}}; },haz:v=>haz(v,[g])}); }
  }
}
function semillas(){
  const sal=(id,imp,n,cat,mas)=>banco(id,D(26),imp,n,cat,mas), TR={ent:"trade_republic",obAcc:"TR1"}, BB={ent:"bbva",obAcc:"ES2"};
  const luz=[rec("Luz","luz")], seg=[rec("Seguro Ejemplo","seguros",{amount:120,day:27})], tit={ajustes:{profile:{fullName:"Titular Ejemplo Uno"}}};
  const cat=(id,x)=>(v,s)=>{ const m=movil(v,s,null,{t:HOY}); m.haz.cat(id,x); return m.state; };
  return [
    {que:"pago a una persona y cobro de otra, iguales",dato:"sale 300 € «Bizum a Persona Dos» (Sabadell) y entran 300 € «Transferencia de Persona Tres» (BBVA) el día 26",filas:[sal("sale",300,"Bizum a Persona Dos","otros"),sal("entra",-300,"Transferencia de Persona Tres","ingreso",BB)],verdad:{cuenta:{sale:true,entra:true}}},
    {que:"pago a una persona y cobro de otra, iguales",dato:"titular puesto; sale 300 € «Transferencia a Persona Dos» y entran 300 € «Transferencia de Persona Tres» el día 26",...tit,filas:[sal("sale",300,"Transferencia a Persona Dos","otros"),sal("entra",-300,"Transferencia de Persona Tres","ingreso",BB)],verdad:{cuenta:{sale:true,entra:true}}},
    {que:"pago a una persona y cobro sin nombre, iguales",dato:"sale 300 € «Transferencia a Persona Dos» y entran 300 € «Ingreso» el día 26",...tit,filas:[sal("sale",300,"Transferencia a Persona Dos","otros"),sal("entra",-300,"Ingreso","ingreso",BB)],verdad:{cuenta:{sale:true,entra:true}}},
    {que:"traspaso propio",dato:"titular puesto; sale 300 € «Transferencia a Titular Ejemplo Uno» y entran 300 € «Transferencia de Titular Ejemplo Uno» el día 26",...tit,filas:[sal("sale",300,"Transferencia a Titular Ejemplo Uno","otros"),sal("entra",-300,"Transferencia de Titular Ejemplo Uno","ingreso",BB)],cupo:{},verdadFila:{sale:false,entra:false},verdad:{cuenta:{sale:false,entra:false}}},
    {que:"cobro y pago sin nombre, iguales",dato:"Trade Republic: salen 0,47 € «Movimiento» y entran 0,47 € «Movimiento» el día 26",filas:[sal("sale",0.47,"Movimiento","otros",TR),sal("entra",-0.47,"Movimiento","ingreso",TR)],verdad:{cuenta:{sale:true,entra:true}}},
    {que:"cobro y pago sin nombre, iguales",dato:"Trade Republic: salen 15 € «Movimiento» y entran 15 € «Movimiento» el día 26",filas:[sal("sale",15,"Movimiento","otros",TR),sal("entra",-15,"Movimiento","ingreso",TR)],verdad:{cuenta:{sale:true,entra:true}}},
    {que:"compra y devolución, iguales",dato:"compra 30 € «Tienda Ejemplo» el día 26 y devolución 30 € «Tienda Ejemplo» el mismo día",filas:[sal("compra",30,"Tienda Ejemplo","ropa"),sal("devol",-30,"Tienda Ejemplo","ingreso")],verdad:{}},
    {que:"compra igual que un recibo",dato:"recibo Luz 50 € sin cobrar; compra del banco 50 € «Bazar Ejemplo» el día 26",recibos:luz,filas:[sal("compra",50,"Bazar Ejemplo","otros")],verdad:{cuenta:{compra:true}}},
    {que:"compra igual que un recibo, con categoría a mano",dato:"recibo Seguro Ejemplo 120 €; compra 120 € «Seguro Ejemplo» que él puso en Ocio",recibos:seg,filas:[sal("compra",120,"Seguro Ejemplo","seguros")],cupo:{compra:1},toca:cat("compra","ocio"),verdad:{cat:{compra:"ocio"}}},
    {que:"compra igual que un recibo ya cobrado, con categoría a mano",dato:"recibo Seguro Ejemplo 120 € cobrado el día 27 (extracto); compra 120 € «Seguro Ejemplo» el día 26 que él puso en Ocio",recibos:seg,filas:[sal("compra",120,"Seguro Ejemplo","seguros")],prep:(v,s)=>lee(v,s,[extracto("pag-seg",D(27),120,"Seguro Ejemplo")]),toca:cat("compra","ocio"),cupo:{compra:1},verdad:{cat:{compra:"ocio"}}},
    {que:"dos cargos iguales de un recibo",dato:"recibo Seguro Ejemplo 120 €; dos cargos de 120 € «Seguro Ejemplo» el día 26 y el día 27",recibos:seg,filas:[sal("c1",120,"Seguro Ejemplo","seguros"),banco("c2",D(27),120,"Seguro Ejemplo","seguros")],cupo:{c1:1,c2:1},verdad:{grupo:{ids:["c1","c2"],min:1,max:1}}},
    {que:"cuota de una deuda y compra igual",dato:"préstamo de 200 €/mes; cargo «Préstamo Ejemplo» 200 € y compra «Muebles Ejemplo» 200 € el día 26",mas:{debts:[{id:"d1",name:"Préstamo Ejemplo",kind:"loan",balance:4000,payment:200,day:26,account:"sabadell",freq:"mes"}]},filas:[sal("cuota",200,"Préstamo Ejemplo","otros"),sal("compra",200,"Muebles Ejemplo","hogar")],cupo:{cuota:1},verdad:{cuenta:{compra:true}}},
    {que:"dos cafés iguales",dato:"dos compras de 2 € «Café Ejemplo» el día 26 en la misma cuenta, cada una con su referencia",filas:[sal("cafe1",2,"Café Ejemplo","ocio"),sal("cafe2",2,"Café Ejemplo","ocio")],verdad:{cuenta:{cafe1:true,cafe2:true}}},
    {que:"la misma referencia en dos bancos",dato:"Sabadell 20 € «Tienda Uno» y BBVA 20 € «Tienda Dos» el día 26, las dos con la referencia ref-x",filas:[sal("uno",20,"Tienda Uno","ropa",{extId:"ref-x"}),sal("dos",20,"Tienda Dos","ocio",Object.assign({},BB,{extId:"ref-x"}))],verdad:{cuenta:{uno:true,dos:true},cat:{uno:"ropa",dos:"ocio"}}},
    {que:"aviso del móvil y su cargo",dato:"aviso 12 € «Bar Ejemplo» el día 26 a mano y cargo del banco 12 € «Bar Ejemplo» el mismo día",filas:[mano("aviso",D(26),12,"Bar Ejemplo","ocio",{source:"wallet"}),sal("cargo",12,"Bar Ejemplo","ocio",{possibleDup:true,possibleDupOf:"aviso"})],pareja:["aviso","cargo"],verdad:{}},
    {que:"cobro igual que un gasto apuntado a mano",dato:"apunte a mano 40 € «Cena» el día 26 y cobro de 40 € «Bizum de Persona Dos» el mismo día",filas:[mano("cena",D(26),40,"Cena","ocio"),sal("bizum",-40,"Bizum de Persona Dos","ingreso")],verdad:{cuenta:{cena:true}}},
  ];
}
