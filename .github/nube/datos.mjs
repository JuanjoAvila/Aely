// 2 · DATOS: lo guardado con la publicada se abre con la nueva sin leer el banco, y las dos versiones leen por turnos. Ni vaivenes ni decisiones perdidas.
import { copia, movil, movilNuevo, nubeDe, Z, U } from "./arnes.mjs"; import { foto, tres } from "./foto.mjs";
import { cartera, rec, banco, mano, extracto, lee, frio, D, HOY, YM, RY, RM } from "./carteras.mjs";
export const TR={ent:"trade_republic",obAcc:"T1"};
const mov=(id,imp,cat,mas)=>banco(id,D(26),imp,"Movimiento",cat,Object.assign({},TR,mas));
/* Cada historia: con qué cartera empieza, qué decide él, qué corrige después el banco, y qué tiene que seguir siendo verdad. */
export function historias(){
  const L=[], h=(que,dato,o)=>L.push(Object.assign({que,dato,completa:true},o));
  const div=[mov("entra",-0.47,"ingreso"),mov("sale",0.47,"otros")], cta=(id,a)=>m=>{ m.nube.filas=m.nube.filas.map(f=>f.id===U(id)?Object.assign({},f,{obAcc:a}):f); };
  for(const [t,pasos] of [["sin más",[]],["y el banco corrige la cuenta de la salida",[cta("sale","T2")]],["y el banco cambia la cuenta de la salida y vuelve a la de antes",[cta("sale","T2"),cta("sale","T1")]],["y el banco corrige la cuenta de la entrada",[cta("entra","T2")]],["y el banco corrige la cuenta de las dos",[m=>{ cta("entra","T2")(m); cta("sale","T2")(m); }]],["y el banco corrige dos veces la cuenta de la salida",[cta("sale","T2"),cta("sale","T3")]]])
    h("un dividendo que confirmó","entran y salen 0,47 € «Movimiento», él dice que es un dividendo "+t,{filas:div,decide:m=>m.haz.div("entra"),pasos,sigue:t==="sin más"?s=>({"dividendo":["entra","sale"].map(i=>(s.expenses.find(e=>e.id===U(i))||{}).category).join("+")}):null});
  h("un dividendo que negó","entran y salen 0,47 € «Movimiento», él dice que sí y luego que no",{filas:div,decide:m=>{ m.haz.div("entra"); m.sinc(); m.haz.no("entra"); },sigue:s=>({"no es dividendo":["entra","sale"].map(i=>(s.expenses.find(e=>e.id===U(i))||{}).category).join("+")})});
  const tienda=banco("t1",D(26),20,"Tienda Ejemplo","otros"), fila=(s,id)=>s.expenses.filter(e=>e.id===U(id)), unicas=l=>[...new Set(l)].sort().join("+"); // una fila repetida que desaparece no es una decisión perdida
  h("una categoría puesta a mano","compra de 20 € «Tienda Ejemplo», él la pasa a Ocio",{filas:[tienda],decide:m=>m.haz.cat("t1","ocio"),sigue:s=>({"categoría de t1":unicas(fila(s,"t1").map(e=>e.category))})});
  h("una categoría puesta a mano","compra de 20 € que él pasa a Ocio y el banco corrige la cuenta",{filas:[tienda],decide:m=>m.haz.cat("t1","ocio"),pasos:[cta("t1","ES7")],sigue:s=>({"categoría de t1":unicas(fila(s,"t1").map(e=>e.category))})});
  h("un gasto borrado","compra de 20 € «Tienda Ejemplo», él la borra",{filas:[tienda],decide:m=>m.haz.borra("t1"),sigue:s=>({"t1 borrado":fila(s,"t1").length?"ha vuelto":"sigue borrado"})});
  h("un gasto borrado","dos compras iguales de 20 € el mismo día, él borra una",{filas:[tienda,Object.assign({},tienda,{id:"t2",extId:"ref-t2"})],decide:m=>m.haz.borra("t1"),sigue:s=>({"quedan":fila(s,"t1").length+"+"+fila(s,"t2").length})});
  h("la fecha cambiada a mano","gasto a mano de 20 € que pasa del 26 al 20",{filas:[mano("m1",D(26),20,"Cena Ejemplo","ocio")],decide:m=>m.haz.fecha("m1",D(20)),sigue:s=>({"fecha de m1":unicas(fila(s,"m1").map(e=>String(e.date).slice(0,10)))})});
  const luz=[rec("Luz","luz")], cl=banco("c1",D(26),50,"Compañía Ejemplo","otros");
  const pag=id=>(s,v)=>({"recibo pagado":foto(v,s,HOY).pagados[id]});
  h("un cargo enlazado a su recibo","recibo Luz 50 €, él enlaza el cargo «Compañía Ejemplo» 50 €",{recibos:luz,filas:[cl],decide:m=>m.haz.enlaza("c1","r-Luz"),sigue:(s,v)=>Object.assign({"enlace de c1":unicas(fila(s,"c1").map(e=>e.reciboId||"ninguno"))},pag("r-Luz")(s,v))});
  h("«no es este recibo»","recibo Luz 50 €, cargo «Luz» 50 € que él suelta",{recibos:luz,filas:[banco("c1",D(26),50,"Luz","luz")],decide:m=>{ m.haz.enlaza("c1","r-Luz"); m.sinc(); m.haz.suelta("c1"); },sigue:(s,v)=>Object.assign({"enlace de c1":unicas(fila(s,"c1").map(e=>e.reciboId||"ninguno"))},pag("r-Luz")(s,v))});
  h("un recibo marcado pagado a mano","recibo Luz 50 € marcado pagado el día 26",{recibos:luz,filas:[],decide:m=>{ if(m.v.c.fixedMarcarAMano) m.state=m.v.c.fixedMarcarAMano(m.state,"r-Luz",RY,RM,26); else m.state=Object.assign({},m.state,{fixed:m.state.fixed.map(f=>Object.assign({},f,{paidYm:YM,paidDay:26}))}); m.state=Object.assign({},m.state,{_savedAt:m.v.c.__ahora}); m.sube(); },sigue:pag("r-Luz")});
  const par=(acc)=>[mano("a",D(28),50,"Luz","luz"),banco("b",D(26),50,"Empresa Ejemplo SA","otros",{obAcc:acc,possibleDup:true,possibleDupOf:"a"})];
  for(const si of [true,false]) h(si?"«es el mismo»":"«son distintos»","recibo Luz 50 € cobrado; gasto a mano «Luz» 50 € y él dice que el cargo "+(si?"es el mismo":"es otro"),{recibos:luz,filas:par("ES1"),prep:(v,s)=>lee(v,s,[extracto("ref-b",D(26),50,"Empresa Ejemplo SA")]),decide:m=>m.haz.mismo("b",si),verdad:si?{gastado:71.9}:null,sigue:(s,v)=>({"a y b":["a","b"].map(i=>fila(s,i).length?(foto(v,s,HOY).filas[i].cuenta?"cuenta":"aparte"):"no está").join("+")})});
  h("el banco corrige una cuenta","compra de 20 € «Tienda Ejemplo» que pasa de la cuenta ES1 a la ES7",{filas:[tienda],pasos:[cta("t1","ES7")],verdad:{gastado:91.9},debe:{"copias de t1":1},sigue:s=>({"copias de t1":fila(s,"t1").length})});
  h("el banco corrige una cuenta","dos bancos con el mismo id de movimiento (Sabadell 20 € Ropa, BBVA 20 € Ocio); el banco corrige la cuenta del de Sabadell",{filas:[banco("x1",D(26),20,"Tienda Uno","ropa"),Object.assign(banco("x1",D(26),20,"Tienda Dos","ocio",{ent:"bbva",obAcc:"B1"}),{extId:"ref-x1"})],pasos:[m=>{ m.nube.filas=m.nube.filas.map(f=>f.id===U("x1")&&f.ent==="sabadell"?Object.assign({},f,{obAcc:"ES7"}):f); }],debe:{"copias de x1":2},sigue:s=>({"filas":unicas(fila(s,"x1").map(e=>e.ent+":"+e.merchant+":"+e.category)),"copias de x1":fila(s,"x1").length})});
  return L;
}
const firma=nube=>JSON.stringify(nube.filas.map(f=>[f.id,f.obAcc,f.category,f.reciboId||"",!!f.possibleDup]).sort());
/* A decide con su versión y C abre desde cero con la suya; después leen por turnos ocho veces. */
export function turnos(vA,vC,h,mismo){
  const a={t:HOY-36e5}, s0=h.prep?h.prep(vA,cartera(vA,h)):cartera(vA,h); let nube=nubeDe(vA,s0), A=movil(vA,Object.assign(copia(s0),{_savedAt:1}),nube,a);
  A.sinc(); if(h.decide) h.decide(A); A.sinc(); A.sinc(); for(const p of h.pasos||[]){ p(A); A.sinc(); A.sinc(); }
  const cambia=[], guardado=copia(A.state); let C=mismo?movil(vC,copia(A.state),nube,a):movilNuevo(vC,nube,a), antes=firma(nube), fa=null, fc=null; const cifras=[];
  for(let i=0;i<8;i++){ let n=0; for(const m of [C,A]){ if(mismo&&i+(m===C?0:1)>0) m.state=copia((m===C?A:C).state); m.sinc(); const f=firma(nube); if(f!==antes) n++; antes=f; }
    const x=JSON.stringify(foto(vA,A.state,HOY)), y=JSON.stringify(foto(vC,C.state,HOY)); if(fa&&(x!==fa||y!==fc)) n++; fa=x; fc=y; cambia.push(n); }
  const F=foto(vC,C.state,HOY); return {vaiven:cambia.slice(-3).some(Boolean),cambia,A,C,guardado,F,sigue:h.sigue?{A:h.sigue(A.state,vA),C:h.sigue(C.state,vC)}:null};
}
export function datos(M,base,nueva){
  for(const h of historias()){ if(!M.toca(h.que,h.dato)) continue;
    let K; try{ K={d:turnos(base,base,h),m:turnos(base,base,h,true)}; }catch(e){ M.falla("datos",h.que+": la publicada no puede ("+e.message+")"); continue; }
    // 1. Abrir lo guardado con la publicada, sin leer nada: en el mismo móvil y en otro que solo tiene la nube.
    for(const fr of [0,1]) M.caso({fam:"datos",que:h.que+": al abrir con la nueva",dato:h.dato+(fr?"; en otro móvil":""),tam:fr,verdad:h.verdad||(a=>({gastado:a.gastado,libre:a.libre,recibos:a.recibos,patrimonio:a.patrimonio,pagados:a.pagados,...(h.pasos&&h.pasos.length?{}:{cuenta:Object.fromEntries(Object.entries(a.filas).map(([k,x])=>[k,x.cuenta]))})})),haz:()=>fr?frio(base,K.d.guardado):copia(K.d.guardado)});
    // 2. Por turnos: publicada y nueva, nueva y publicada, y nueva con nueva; en dos móviles y en el mismo al actualizar.
    for(const [n,x,y,mismo] of [["un móvil con la publicada y otro con la nueva",base,nueva],["un móvil con la nueva y otro con la publicada",nueva,base],["dos móviles con la nueva",nueva,nueva],["el mismo móvil, leyendo por turnos con las dos versiones",base,nueva,true]]){
      const k=mismo?K.m:K.d, caso={fam:"datos",suelto:1,dato:h.dato+"; "+n+", 8 lecturas",tam:mismo?1:x===base?0:2}; let r;
      try{ r=turnos(x,y,h,mismo); }catch(e){ M.apunta(Object.assign(caso,{que:h.que+": se rompe"}),{peor:[{que:"se rompe",a:"funciona",b:e.message.slice(0,80),v:""}],mejor:[],otras:[]},tres(k.F),"error"); continue; }
      const peor=[],mejor=[];
      if(r.vaiven!==k.vaiven) (r.vaiven?peor:mejor).push({que:"vaivén",a:k.vaiven?"no paran":"quietos",b:(r.vaiven?"no paran":"quietos")+" (cambios por ronda "+r.cambia.join(",")+")",v:"quietos"});
      if(h.sigue) for(const q of ["A","C"]) for(const [d,v] of Object.entries(k.sigue[q])){ const w=r.sigue[q][d], bueno=h.debe&&d in h.debe?h.debe[d]:h.sigue(k.guardado,base)[d]; if(w!==v&&(v===bueno||w===bueno)) (v===bueno?peor:mejor).push({que:d,a:v,b:w,v:bueno}); }
      M.apunta(Object.assign(caso,{que:h.que+(peor[0]&&peor[0].que==="vaivén"?": las dos versiones se pelean":": decisión perdida")}),{peor,mejor,otras:[]},tres(k.F),tres(r.F));
    }
  }
  viejas(M,base,nueva);
}
/* 3. Pruebas de pago de meses atrás, guardadas por la publicada cuando el extracto aún estaba. Hoy el extracto ya no está: tienen que seguir valiendo. */
function viejas(M,base,nueva){
  for(const dia of [5,15,28,30,31]) for(const cobro of [2,5,15,28]) for(const como of ["extracto","fila","ambos"]) for(const slim of [0,1]){
    if(Math.min(Math.abs(cobro-dia),30-Math.abs(cobro-dia))>5) continue;
    M.caso({fam:"datos",que:"recibos ya pagados de meses atrás",dato:`recibo Gimnasio 50 € día ${dia}; el banco lo cobró el día ${cobro} de los cuatro últimos meses (${como}); guardado con la publicada${slim?" y bajado de la nube":""}, se abre el día 10`,tam:(slim?1:0)+(como==="extracto"?0:1),t:Z(D(cobro<=10?10:28,cobro<=10?1:0)+"T11:00:00Z"),
      verdad:a=>({npagados:{"r-Gimnasio":(a.pagados["r-Gimnasio"]||"").split(" ").filter(Boolean).length},gastado:a.gastado,libre:a.libre}),haz:()=>{ const v=base, k0=cobro<=10?1:0; let s=cartera(v,{recibos:[rec("Gimnasio","deporte",{day:dia})]});
        for(let i=3;i>=0;i--){ const k=k0-i, f=D(cobro,k), [y,m]=f.split("-").map(Number); v.c.__ahora=Z(D(Math.min(28,cobro+1),k)+"T11:00:00Z"); if(como!=="extracto") s=Object.assign({},s,{expenses:s.expenses.concat([banco("g"+i+"x",f,50,"Gimnasio","deporte")])}); if(como!=="fila") s=lee(v,s,[extracto("ref-g"+i+"x",f,50,"Gimnasio")],y,m,Math.min(28,cobro+1)); else s=v.c.reconcileFixedPaymentProofs(s,y,m,Math.min(28,cobro+1)); if(slim) s=frio(v,s); }
        return Object.assign({},s,{bankTx:[]}); }});
  }
}
