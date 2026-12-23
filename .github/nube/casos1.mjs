// Los casos de la tabla. `debe` = [gasto, ingreso, neto, participaciones] escrito a mano; base sin las filas dudosas: 15,10 / 1500 / 1484,90 / 10.
import {E,S,NOM,CAFE,AVISO,estado,movil,nubeDe,copia,fila,uuid} from "./lib2.mjs";
const base=[NOM,CAFE,AVISO], V="2026-12-21";
const d=(g,i,p=10)=>[+(15.1+g).toFixed(2),+(1500+i).toFixed(2),+(1484.9+i-g).toFixed(2),p];
const uno=(filas,fn,cambios)=>c=>{ const m=movil(c,estado([...base,...filas],cambios)); m.sinc(); fn&&fn(m); m.sinc(); m.sinc(); return m; };
const x=0.47, par=[E(1,x),S(2,x)], dos=[E(1,x),S(2,x),E(7,x,undefined,2),S(8,x,undefined,2)];
// Dos móviles: A estrena versión (`c`) y B es siempre la publicada (`v`).
const mixto=(filas,fn,cambios)=>(c,v)=>{ const s=estado([...base,...filas],cambios), n=nubeDe(s), a=movil(c,copia(s),n), b=movil(v,copia(s),n); fn(a,b); for(let i=0;i<3;i++){ b.sinc(); a.sinc(); } return a; };
const enMarzo=(c,fn)=>{ const t=c.__ahora; c.__ahora=Date.parse("2027-03-10T12:00:00Z"); try{ fn(); }finally{ c.__ahora=t; } };
const marzo=filas=>c=>{ const m=movil(c,estado([...base,...filas])); enMarzo(c,()=>{ m.sinc(); m.sinc(); }); return m; };
export const CASOS=[
 ["1","Cobro y pago de verdad de 0,47 el mismo día, sin contestar (grave 1)","se pregunta",d(x,x),uno(par)],
 ["2","Lo mismo con 0,01","se pregunta",d(0.01,0.01),uno([E(1,0.01),S(2,0.01)])],
 ["3","Lo mismo con 1,00","se pregunta",d(1,1),uno([E(1,1),S(2,1)])],
 ["4","Lo mismo con 25,00","se pregunta",d(25,25),uno([E(1,25),S(2,25)])],
 ["5","Entra el 21 y sale el 22 (0,47)","se pregunta",d(x,x),uno([E(1,x,V),S(2,x)])],
 ["6","Dividendo de verdad de 0,47 sin contestar: la app no puede saberlo","se pregunta",d(x,x),uno(par)],
 ["7","Dice que SÍ desde la entrada","apartadas por la persona",d(0,0),uno(par,m=>m.div(1))],
 ["8","Dice que SÍ desde la salida","apartadas por la persona",d(0,0),uno(par,m=>m.div(2))],
 ["9","SÍ y luego NO desde la entrada","ya contestó",d(x,x),uno(par,m=>{ m.div(1); m.sinc(); m.no(1); })],
 ["10","SÍ y luego NO desde la salida","ya contestó",d(x,x),uno(par,m=>{ m.div(1); m.sinc(); m.no(2); })],
 ["11","Dos parejas iguales el mismo día, sin contestar","se preguntan las cuatro",d(2*x,2*x),uno(dos)],
 ["12","Dos parejas: SÍ solo a una","una apartada, la otra se pregunta",d(x,x),uno(dos,m=>m.div(1))],
 ["13","Dos parejas: SÍ a las dos y NO en la segunda (grave 2)","solo vuelve la suya",d(x,x),uno(dos,m=>{ m.div(1); m.div(8); m.sinc(); m.no(8); })],
 ["14","Dos parejas: SÍ a las dos y NO en la primera","solo vuelve la suya",d(x,x),uno(dos,m=>{ m.div(1); m.div(8); m.sinc(); m.no(1); })],
 ["15","La segunda pareja llega con la primera ya apartada (grave 2)","la nueva se pregunta",d(x,x),uno(par,m=>{ m.div(1); m.state.expenses.push(...copia(dos.slice(2))); m.sinc(); })],
 ["16","Dos cobros y un pago iguales","cuentan todos, no se pregunta",d(x,2*x),uno([E(1,x),S(2,x),E(7,x,undefined,2)])],
 ["17","Un cobro y dos pagos iguales","cuentan todos, no se pregunta",d(2*x,x),uno([E(1,x),S(2,x),S(8,x,undefined,2)])],
 ["18","SÍ y después borra la entrada (medio)","la salida vuelve a contar",d(x,0),uno(par,m=>{ m.div(1); m.sinc(); m.borra(1); })],
 ["19","SÍ y después borra la salida (medio)","la entrada vuelve a contar",d(0,x),uno(par,m=>{ m.div(1); m.sinc(); m.borra(2); })],
 ["20","SÍ, borra la salida y Deshacer","vuelve a estar apartada",d(0,0),uno(par,m=>{ m.div(1); m.sinc(); m.borra(2); m.deshaz(); })],
 ["21","SÍ y luego él pasa la salida a Súper","la entrada vuelve a contar",d(x,x),uno(par,m=>{ m.div(1); m.sinc(); m.cat(2,"super"); })],
 ["22","Compra de 0,47 con aviso y su devolución","cuentan todos, no se pregunta",d(2*x,x),uno([...par,fila(9,"2026-12-22",x,"Tienda Ejemplo","ropa",{source:"macrodroid"})])],
 ["23","Plan espera un recibo de ese importe","cuentan, no se pregunta",d(25,25),uno([E(1,25),S(2,25)],null,{fixed:[{id:"r",name:"Musica",amount:25}]})],
 ["24","Media pareja que dejó un móvil viejo en diciembre, vista en marzo (mes cerrado)","no se mueve",d(0,x),marzo([E(1,x),Object.assign(S(2,x),{category:"inversion"})])],
 ["24b","SÍ en diciembre; en marzo cambia Plan y llega otra fila igual","no se mueve",d(0,0),c=>{ const m=movil(c,estado([...base,...par])); m.div(1); m.sinc(); enMarzo(c,()=>{ m.state.fixed=[{id:"r",name:"Musica",amount:x}]; m.state.expenses.push(E(7,x,"2027-01-02")); m.sinc(); m.sinc(); }); return m; }],
 ["25","Otro móvil sin actualizar, sin contestar","se pregunta",d(x,x),mixto(par,(a,b)=>{ b.sinc(); a.sinc(); })],
 ["26","SÍ en el nuevo y el viejo sincroniza","siguen apartadas",d(0,0),mixto(par,(a,b)=>{ a.sinc(); a.div(1); b.sinc(); })],
 ["27","SÍ y NO en el nuevo; el viejo sincroniza y vuelve a mover la salida","vuelven a contar",d(x,x),mixto(par,(a,b)=>{ a.sinc(); a.div(1); b.sinc(); a.sinc(); a.no(1); b.sinc(); })],
 ["28","SÍ en el nuevo y el viejo borra la salida","la entrada vuelve a contar",d(0,x),mixto(par,(a,b)=>{ a.sinc(); a.div(1); a.sinc(); b.sinc(); b.borra(2); })],
 ["29","SÍ en el nuevo y el viejo borra la entrada","la salida vuelve a contar",d(x,0),mixto(par,(a,b)=>{ a.sinc(); a.div(1); a.sinc(); b.sinc(); b.borra(1); })],
 ["30","Saveback de 0,47 con su aviso (ya funcionaba)","van solas por su aviso",d(0,0),uno([fila(6,"2026-12-22",x,"Saveback","inversion",{source:"macrodroid"}),...par])],
];
