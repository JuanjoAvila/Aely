/* CASOS DE «CADA FILA EN UN SOLO SITIO» (26/12/2026). Un banco inventado que sabe qué es cada movimiento. No importa ni copia nada de la app:
   si la verdad saliera de sus funciones, la prueba le daría la razón siempre. Personas, comercios, importes y préstamos son inventados.
   Vienen del cuadre contra el banco del 26/12: las letras y los números de caso son los de aquel informe, para poder volver a él.
   `eur` es lo que SALE de la cuenta (+) o ENTRA (−). `que` dice lo que es de verdad; a la app no le llega nunca.
   Las parejas [gastado, te quedan] están calculadas a mano, en mes natural y en Mi ciclo, con 1.000 € de límite. */
export const LIMITE=1000, HOY="2026-12-26", TITULAR="ALEX PINO ROBLE";
export const CASOS=[];
let n=0;
const m=(cta,fecha,eur,que,remit,contra,x)=>Object.assign({id:"R"+String(100000+(++n)),cta,fecha,eur,que,remit,contra:contra||null,estado:"BOOK"},x||{});
const caso=(id,titulo,cuentas,movs,mes,ciclo,x)=>CASOS.push(Object.assign({id,titulo,cuentas,movs,e:{mes,ciclo:ciclo||mes},hoy:HOY,titular:TITULAR},x||{}));
// DOS: un banco para gastar y otro para nómina y recibos. UNO: un solo banco para todo.
const DOS={ D:{banco:"BBVA",ent:"bbva",uso:"diario",inicial:3000}, F:{banco:"Santander",ent:"santander",uso:"recibos",inicial:6000} };
const UNO={ D:{banco:"BBVA",ent:"bbva",uso:"ambos",inicial:6000} };
const compra=(cta,f,e,tienda,x)=>m(cta,f,e,"compra","COMPRA TARJ. 4940XXXXXXXX0011 "+tienda,tienda,x);
const nomina=(cta,f,e,x)=>m(cta,f,-e,"nomina","NOMINA EMPRESA ABETO SL","EMPRESA ABETO SL",x);
const devuelve=(cta,f,e,deQuien,remit,contra,x)=>m(cta,f,-e,"devuelve",remit,contra,Object.assign({de:deQuien.id||deQuien},x||{}));
// La base de todos los casos: 300 € de compras (120 + 180), para que un tope en 0 no tape un fallo.
const base=()=>[compra("D","2026-12-05",120,"SUPER LA ENCINA"),compra("D","2026-12-12",180,"ZAPATERIA NUBE")];
const cobro=(cta)=>[nomina(cta,"2026-10-28",2000),nomina(cta,"2026-11-27",2000)];
caso("0.1","Base: dos bancos, 300 € de compras",DOS,[...cobro("F"),...base()],[300,700]);
caso("0.2","Base: un solo banco, 300 € de compras",UNO,[...cobro("D"),...base()],[300,700]);

// A. Comisión cobrada y devuelta
const com=(cta,f,e,txt)=>m(cta,f,e,"comision",txt||"COMISION MANTENIMIENTO CUENTA",null);
const A=(id,t,ctas,cta,fc,ec,fd,ed,mes,ciclo,txt,txtC)=>{ const c=com(cta,fc,ec,txtC); caso(id,t,ctas,[...cobro(ctas===UNO?"D":"F"),...base(),c,devuelve(cta,fd,ed,c,txt||"DEVOLUCION COMISION MANTENIMIENTO",null)],mes,ciclo); };
A("A1","Comisión 24 € y devuelta el mismo día, banco diario",DOS,"D","2026-12-10",24,"2026-12-10",24,[300,700]);
A("A2","Comisión 24 € y devuelta el mismo día, banco de recibos",DOS,"F","2026-12-10",24,"2026-12-10",24,[300,700]);
A("A3","Comisión 24 € del ciclo anterior, devuelta en este, banco diario",DOS,"D","2026-11-20",24,"2026-12-15",24,[276,724]);
A("A4","Comisión 24 € del ciclo anterior, devuelta en este, banco de recibos",DOS,"F","2026-11-20",24,"2026-12-15",24,[300,700]);
A("A5","Comisión 24 €, devuelven 12, banco diario",DOS,"D","2026-12-10",24,"2026-12-14",12,[312,688]);
A("A6","Comisión 24 €, devuelven 12, banco de recibos",DOS,"F","2026-12-10",24,"2026-12-14",12,[300,700]);
A("A7","Comisión 24 € devuelta a los 60 días, banco de recibos",DOS,"F","2026-10-15",24,"2026-12-14",24,[300,700]);
A("A8","Comisión 24 € devuelta como «Abono gastos cuenta», banco de recibos",DOS,"F","2026-12-10",24,"2026-12-14",24,[300,700],null,"ABONO GASTOS CUENTA");
{ const a=com("F","2026-12-01",20), b=com("F","2026-12-09",20), c=com("F","2026-12-16",20);
  caso("A9","Tres comisiones de 20 € devueltas juntas (60 €), banco de recibos",DOS,[...cobro("F"),...base(),a,b,c,devuelve("F","2026-12-21",60,a,"DEVOLUCION COMISIONES",null)],[300,700]); }
A("A10","Comisión 24 € y devuelta, un solo banco",UNO,"D","2026-12-10",24,"2026-12-10",24,[300,700]);
A("A11","Comisión 24 €, devuelven 12, un solo banco",UNO,"D","2026-12-10",24,"2026-12-14",12,[312,688]);
A("A12","Descubierto 60 € devuelto como «Retrocesión», banco de recibos",DOS,"F","2026-12-10",60,"2026-12-11",60,[300,700],null,"RETROCESION COMISION DESCUBIERTO","COMISION DESCUBIERTO");

// B. Devolución de una compra
const B=(id,t,ctas,cta,fc,ec,fd,ed,mes,ciclo,remit,contra)=>{ const c=compra(cta,fc,ec,"MODAS TILO"); caso(id,t,ctas,[...cobro(ctas===UNO?"D":"F"),...base(),c,devuelve(cta,fd,ed,c,remit||"DEVOLUCION COMPRA TARJ. 4940XXXXXXXX0011 MODAS TILO",contra===undefined?"MODAS TILO":contra)],mes,ciclo); };
B("B1","Compra 80 € devuelta entera, banco diario",DOS,"D","2026-12-03",80,"2026-12-15",80,[300,700]);
B("B2","Compra 80 €, devuelven 30, banco diario",DOS,"D","2026-12-03",80,"2026-12-15",30,[350,650]);
B("B3","Compra 80 € del ciclo anterior devuelta en este, banco diario",DOS,"D","2026-11-18",80,"2026-12-10",80,[220,780]);
B("B4","Compra 80 € devuelta con otro texto («ABONO TPV 004512»), banco diario",DOS,"D","2026-12-03",80,"2026-12-15",80,[300,700],null,"ABONO TPV 004512",null);
B("B5","Compra 80 € con la tarjeta del banco de recibos, devuelta sin decirlo («MODAS TILO»)",DOS,"F","2026-12-03",80,"2026-12-15",80,[300,700],null,"ABONO MODAS TILO","MODAS TILO");
B("B6","Compra 80 € con la tarjeta del banco de recibos, devuelta entera («DEVOLUCION COMPRA»)",DOS,"F","2026-12-03",80,"2026-12-15",80,[300,700]);
B("B7","Compra 80 € con la tarjeta del banco de recibos, devuelven 30",DOS,"F","2026-12-03",80,"2026-12-15",30,[300,700]);
B("B8","Compra 350 € devuelta entera, banco diario",DOS,"D","2026-12-03",350,"2026-12-15",350,[300,700]);
B("B9","Compra 350 € devuelta con otro texto («ABONO TPV»), banco diario",DOS,"D","2026-12-03",350,"2026-12-15",350,[300,700],null,"ABONO TPV 004512",null);
B("B10","Compra 80 € devuelta entera, un solo banco",UNO,"D","2026-12-03",80,"2026-12-15",80,[300,700]);
B("B11","Compra 350 € devuelta entera, un solo banco",UNO,"D","2026-12-03",350,"2026-12-15",350,[300,700]);

// C. Traspaso entre cuentas propias
const sale=(cta,f,e,remit,contra)=>m(cta,f,e,"traspaso",remit||"TRANSFERENCIA A "+TITULAR,contra===undefined?TITULAR:contra);
const entra=(cta,f,e,remit,contra)=>m(cta,f,-e,"traspaso",remit||"TRANSFERENCIA DE "+TITULAR,contra===undefined?TITULAR:contra);
caso("C1","Traspaso 150 € de recibos a diario, las dos patas, mismo día",DOS,[...cobro("F"),...base(),sale("F","2026-12-10",150),entra("D","2026-12-10",150)],[300,700]);
caso("C2","Traspaso 150 € de diario a recibos, las dos patas, mismo día",DOS,[...cobro("F"),...base(),sale("D","2026-12-10",150),entra("F","2026-12-10",150)],[300,700]);
caso("C3","Traspaso 150 € recibos→diario, solo se ve la llegada",DOS,[...cobro("F"),...base(),entra("D","2026-12-10",150)],[300,700]);
caso("C4","Traspaso 150 € desde el diario a un banco sin conectar, solo la salida",DOS,[...cobro("F"),...base(),sale("D","2026-12-10",150)],[300,700]);
caso("C5","Traspaso 150 € con el puente en medio (viernes 4 → miércoles 9)",DOS,[...cobro("F"),...base(),sale("F","2026-12-04",150),entra("D","2026-12-09",150)],[300,700]);
caso("C6","Traspaso 150 € viernes → lunes",DOS,[...cobro("F"),...base(),sale("F","2026-12-11",150),entra("D","2026-12-14",150)],[300,700]);
const UNOA=Object.assign({A:{banco:"BBVA",ent:"bbva",uso:"ahorro",inicial:1000,nombre:"CUENTA AHORRO"}},UNO);
const DOSA=Object.assign({A:{banco:"BBVA",ent:"bbva",uso:"ahorro",inicial:1000,nombre:"CUENTA AHORRO"}},DOS);
caso("C7","Ahorro 150 € de la corriente a la de ahorro del MISMO banco, un solo banco",UNOA,[...cobro("D"),...base(),sale("D","2026-12-10",150,"TRASPASO A CUENTA AHORRO",null),entra("A","2026-12-10",150,"TRASPASO DESDE CUENTA CORRIENTE",null)],[300,700]);
caso("C8","Ahorro 150 € a la cuenta de ahorro del mismo banco, con banco de recibos aparte",DOSA,[...cobro("F"),...base(),sale("D","2026-12-10",150,"TRASPASO A CUENTA AHORRO",null),entra("A","2026-12-10",150,"TRASPASO DESDE CUENTA CORRIENTE",null)],[300,700]);
caso("C9","Dos traspasos de 100 € recibos→diario la misma semana, las dos patas de cada uno",DOS,[...cobro("F"),...base(),sale("F","2026-12-09",100),entra("D","2026-12-09",100),sale("F","2026-12-11",100),entra("D","2026-12-11",100)],[300,700]);
caso("C10","Traspaso 600 € recibos→diario al cobrar, las dos patas",DOS,[...cobro("F"),...base(),sale("F","2026-12-01",600),entra("D","2026-12-01",600)],[300,700]);
caso("C11","Traspaso 150 € recibos→diario con el texto «TRASPASO», sin nombre, las dos patas",DOS,[...cobro("F"),...base(),sale("F","2026-12-10",150,"TRASPASO",null),entra("D","2026-12-10",150,"TRASPASO",null)],[300,700]);

// E. Tarjeta de crédito
const UNOT=Object.assign({T:{banco:"BBVA",ent:"bbva",uso:"tarjeta",inicial:0,nombre:"TARJETA CREDITO"}},UNO);
const DOST=Object.assign({T:{banco:"BBVA",ent:"bbva",uso:"tarjeta",inicial:0,nombre:"TARJETA CREDITO"}},DOS);
// Comprar con la tarjeta del banco del día a día es gastar en el día a día, aunque se cargue a fin de mes.
const tcompra=(f,e,t)=>m("T",f,e,"compra","COMPRA "+t,t);
const liq=(cta,f,e)=>m(cta,f,e,"liquidacion","LIQUIDACION TARJETA CREDITO 4940XXXXXXXX0022",null);
const pagoT=(f,e)=>m("T",f,-e,"liquidacion","PAGO LIQUIDACION TARJETA",null);
const E=(id,t,ctas,movs,mes,ciclo)=>caso(id,t,ctas,[...cobro(ctas===UNOT?"D":"F"),...base(),...movs],mes,ciclo,{tarjetaDiaria:true});
E("E1","Crédito: compras 60+90 en diciembre y liquidación de 150 el 23, se ven la tarjeta y la cuenta",UNOT,[tcompra("2026-12-04",60,"LIBRERIA OLMO"),tcompra("2026-12-11",90,"FERRETERIA HAYA"),liq("D","2026-12-23",150)],[450,550]);
E("E2","Igual, y la tarjeta enseña además el abono del pago",UNOT,[tcompra("2026-12-04",60,"LIBRERIA OLMO"),tcompra("2026-12-11",90,"FERRETERIA HAYA"),liq("D","2026-12-23",150),pagoT("2026-12-23",150)],[450,550]);
E("E3","Crédito: compras de noviembre (210 €) liquidadas el 1 de diciembre",UNOT,[tcompra("2026-11-06",130,"LIBRERIA OLMO"),tcompra("2026-11-17",80,"FERRETERIA HAYA"),liq("D","2026-12-01",210)],[300,700]);
E("E4","Dos bancos: compras de la tarjeta de crédito del banco diario 60+90 y liquidación en su cuenta",DOST,[tcompra("2026-12-04",60,"LIBRERIA OLMO"),tcompra("2026-12-11",90,"FERRETERIA HAYA"),liq("D","2026-12-23",150)],[450,550]);
E("E5","Crédito del banco diario que se liquida en el banco de recibos",DOST,[tcompra("2026-12-04",60,"LIBRERIA OLMO"),tcompra("2026-12-11",90,"FERRETERIA HAYA"),liq("F","2026-12-23",150)],[450,550]);

// F. Recibo devuelto y vuelto a pasar
const PLAN=[{nombre:"Luz Lumbre",importe:45,dia:5,comercio:"ENERGIA LUMBRE SL"}];
const recibo=(cta,f,e,x)=>m(cta,f,e,"recibo","RECIBO ENERGIA LUMBRE SL REF 001122","ENERGIA LUMBRE SL",x);
const rdev=(cta,f,e,de)=>m(cta,f,-e,"devuelve","DEVOLUCION RECIBO ENERGIA LUMBRE SL",null,{de:de.id});
{ const F=(id,t,ctas,cta,enPlan,movsF,mes,ciclo)=>caso(id,t,ctas,[...cobro(ctas===UNO?"D":"F"),...base(),...movsF],mes,ciclo,enPlan?{plan:PLAN.map(p=>Object.assign({cta},p))}:{});
  let a=recibo("F","2026-12-05",45); F("F1","Recibo de luz 45 € del Plan, devuelto y vuelto a pasar, banco de recibos",DOS,"F",true,[a,rdev("F","2026-12-09",45,a),recibo("F","2026-12-16",45)],[300,700]);
  a=recibo("F","2026-12-05",45); F("F2","Igual, sin darlo de alta en el Plan, banco de recibos",DOS,"F",false,[a,rdev("F","2026-12-09",45,a),recibo("F","2026-12-16",45)],[300,700]);
  a=recibo("D","2026-12-05",45); F("F3","Recibo de luz 45 € del Plan, devuelto y vuelto a pasar, un solo banco",UNO,"D",true,[a,rdev("D","2026-12-09",45,a),recibo("D","2026-12-16",45)],[300,700]);
  a=recibo("D","2026-12-05",45,{que:"reciboSuelto"}); F("F4","Igual, sin darlo de alta en el Plan, un solo banco (es gasto, una vez)",UNO,"D",false,[a,rdev("D","2026-12-09",45,a),recibo("D","2026-12-16",45,{que:"reciboSuelto"})],[345,655]);
  a=recibo("D","2026-12-05",45); F("F5","Recibo de luz 45 € del Plan, devuelto y sin volver a pasar, un solo banco",UNO,"D",true,[a,rdev("D","2026-12-09",45,a)],[300,700]);
  a=recibo("D","2026-12-05",45); F("F6","Recibo del Plan devuelto con comisión de devolución de 6 € (es gasto), un solo banco",UNO,"D",true,[a,rdev("D","2026-12-09",45,a),com("D","2026-12-09",6,"COMISION DEVOLUCION RECIBO"),recibo("D","2026-12-16",45)],[306,694]);
}

// D. La cuota de una hipoteca: es una cuota aunque el banco revise el tipo y cobre otra cifra.
{ const cargo=(f,e,remit)=>m("D",f,e,"cuota",remit||"CARGO CUOTA PRESTAMO 0182 0000 00 0000000000",null);
  const deudas=[{id:"h1",ent:"familia",name:"Hipoteca",value:90000,original:90000,monthly:400.00,asOf:2026*12+9,account:"bbva",day:1,apr:3,note:""}];
  caso("D-R1","Hipoteca: el banco cobra la cuota que dice Deudas (400,00), un solo banco",UNO,[...cobro("D"),cargo("2026-11-02",400.00),cargo("2026-12-01",400.00),...base()],[300,700],[300,700],{deudas});
  caso("D-R2","Hipoteca: revisión del tipo, el banco pasa a cobrar 444,40 y en Deudas sigue 400,00, un solo banco",UNO,[...cobro("D"),cargo("2026-11-02",400.00),cargo("2026-12-01",444.40),...base()],[300,700],[300,700],{deudas});
  caso("D-R3","Hipoteca: revisión pequeña, de 400,00 a 404,70, un solo banco",UNO,[...cobro("D"),cargo("2026-11-02",400.00),cargo("2026-12-01",404.70),...base()],[300,700],[300,700],{deudas});
  caso("D-R4","Igual que D-R2 y el cargo dice «HIPOTECA»",UNO,[...cobro("D"),cargo("2026-11-02",400.00,"RECIBO HIPOTECA 0182 0000 00 0000000000"),cargo("2026-12-01",444.40,"RECIBO HIPOTECA 0182 0000 00 0000000000"),...base()],[300,700],[300,700],{deudas});
}
// El comercio comparte una palabra con el nombre de una deuda: no es su cuota, ni entera ni a trozos.
caso("ROBLE","Dos compras en CAFE ROBLE (10,37 y 40,11) y una deuda que se llama «Prestamo Roble»",UNO,[...cobro("D"),...base(),compra("D","2026-12-09",10.37,"CAFE ROBLE"),compra("D","2026-12-16",40.11,"CAFE ROBLE")],[350.48,649.52],null,
  {titular:"SARA OLMO RIO",deudas:[{id:"d1",ent:"familia",name:"Prestamo Roble",value:6000,original:6300,monthly:210,months:30,day:5,asOf:2026*12+11,account:"bbva"}]});
const bizR=(cta,f,e,quien,txt,x)=>m(cta,f,-e,"bizumRecibido","BIZUM DE "+quien+" "+(txt||"CENA"),quien,x);
const bizE=(cta,f,e,quien,txt,x)=>m(cta,f,e,"bizumEnviado","BIZUM A "+quien+" "+(txt||"REGALO"),quien,x);
// G. Bizum. La cena la paga él entera (120): eso es lo gastado; lo que le devuelven da margen, no baja lo gastado (R2).
const cena=()=>compra("D","2026-12-10",120,"RESTAURANTE MIRTO");
caso("G1","Cena de 120 € pagada por todos y tres Bizum recibidos de 30 €, un solo banco",UNO,[...cobro("D"),...base(),cena(),bizR("D","2026-12-11",30,"LUCIA FRESNO"),bizR("D","2026-12-11",30,"MARIO ALISO"),bizR("D","2026-12-12",30,"NOA CEREZO")],[420,670]);
caso("G2","Bizum enviado de 25 €, un solo banco",UNO,[...cobro("D"),...base(),bizE("D","2026-12-13",25,"PABLO OLMO")],[325,675]);
caso("G3","Cena de 120 € con el banco diario y los tres Bizum llegan al banco de recibos",DOS,[...cobro("F"),...base(),cena(),bizR("F","2026-12-11",30,"LUCIA FRESNO"),bizR("F","2026-12-11",30,"MARIO ALISO"),bizR("F","2026-12-12",30,"NOA CEREZO")],[420,580],[420,670]);
caso("G4","Bizum enviado de 25 € desde el banco de recibos",DOS,[...cobro("F"),...base(),bizE("F","2026-12-13",25,"PABLO OLMO")],[300,700]);
caso("G5","Bizum recibido de 250 € por un regalo, un solo banco",UNO,[...cobro("D"),...base(),bizR("D","2026-12-14",250,"MARTA TEJO","REGALO")],[300,950]);
caso("G6","Cena de 120 € y un Bizum de 30 € con el texto «DEVOLUCION CENA», un solo banco",UNO,[...cobro("D"),...base(),cena(),bizR("D","2026-12-11",30,"LUCIA FRESNO","DEVOLUCION CENA")],[420,610]);
caso("G7","Bizum recibido de 30 € y otro enviado de 30 € el mismo día, un solo banco",UNO,[...cobro("D"),...base(),bizR("D","2026-12-11",30,"LUCIA FRESNO"),bizE("D","2026-12-11",30,"MARIO ALISO")],[330,700]);
caso("G8","Bizum recibido de 30 € en el diario y otro enviado de 30 € desde el de recibos el mismo día, personas distintas",DOS,[...cobro("F"),...base(),bizR("D","2026-12-11",30,"LUCIA FRESNO"),bizE("F","2026-12-11",30,"MARIO ALISO")],[300,730]);

// H. Nóminas. Un 28 y la siguiente un 31 (28/9 y 31/10, sin tocar el fin de año).
const oct=()=>[compra("D","2026-10-05",120,"SUPER LA ENCINA"),compra("D","2026-10-12",180,"ZAPATERIA NUBE")];
const n28=()=>[nomina("D","2026-08-28",2000),nomina("D","2026-09-28",2000)], n31=()=>nomina("D","2026-10-31",2000);
caso("H1","Nóminas el 28/9 y el 31/10; hoy es 30/10, aún no ha llegado la segunda",UNO,[...n28(),...oct()],[300,700],null,{hoy:"2026-10-30"});
caso("H2","Nóminas el 28/9 y el 31/10; hoy es 31/10 y hay una compra de 40 €",UNO,[...n28(),...oct(),n31(),compra("D","2026-10-31",40,"FRUTERIA SAUCE")],[340,660],[40,960],{hoy:"2026-10-31"});
caso("H3","Nóminas el 28/9 y el 31/10; hoy es 2/11, compras de 40 € el 31 y 25 € el 2",UNO,[...n28(),...oct(),n31(),compra("D","2026-10-31",40,"FRUTERIA SAUCE"),compra("D","2026-11-02",25,"PANADERIA TILO")],[25,975],[65,935],{hoy:"2026-11-02"});
// Una paga extra es sueldo: ni abre un ciclo nuevo a mitad ni agranda el límite del mes.
const extra=(remit,x)=>m("D","2026-12-18",-1500,"nominaExtra",remit,"EMPRESA ABETO SL",x);
caso("H4","Paga extra de 1.500 € el 18/12 con el texto «PAGA EXTRA NAVIDAD», un solo banco",UNO,[...cobro("D"),...base(),extra("PAGA EXTRA NAVIDAD EMPRESA ABETO SL")],[300,700]);
caso("H5","Paga extra de 1.500 € el 18/12 con el texto «NOMINA EXTRA DICIEMBRE», un solo banco",UNO,[...cobro("D"),...base(),extra("NOMINA EXTRA DICIEMBRE")],[300,700]);
const nom2=(f)=>m("D",f,-1400,"nominaPareja","NOMINA COLEGIO ACEBO","COLEGIO ACEBO");
caso("H6","Dos nóminas en casa: 27/11 (2.000 €) y 2/12 (1.400 €), un solo banco",UNO,[...cobro("D"),nom2("2026-11-02"),nom2("2026-12-02"),...base()],[300,700]);
caso("H7","Dos nóminas en casa: 27/11 (2.000 €) y 10/12 (1.400 €), un solo banco",UNO,[...cobro("D"),nom2("2026-11-10"),nom2("2026-12-10"),...base()],[300,700],null,{abreCiclo:"2026-11-27"});

// I. Cuenta conjunta. La pareja: SARA LAGO RIO. J = conjunta de la casa en un tercer banco, para recibos.
const CONJ=Object.assign({J:{banco:"CaixaBank",ent:"caixabank",uso:"recibos",inicial:800,nombre:"CUENTA CONJUNTA"}},DOS);
const pone=(f,e,txt)=>m("D",f,e,"traspaso",txt||"TRANSFERENCIA A CUENTA CONJUNTA","ALEX PINO ROBLE Y SARA LAGO RIO"), llega=(f,e)=>m("J",f,-e,"traspaso","TRANSFERENCIA DE "+TITULAR,TITULAR), sara=(f,e)=>m("J",f,-e,"otroIngreso","TRANSFERENCIA DE SARA LAGO RIO","SARA LAGO RIO");
caso("I1","Pone 400 € en la conjunta (tercer banco conectado), solo él",CONJ,[...cobro("F"),...base(),pone("2026-12-03",400),llega("2026-12-03",400)],[300,700]);
caso("I2","Ponen 400 € cada uno en la conjunta el mismo día",CONJ,[...cobro("F"),...base(),pone("2026-12-03",400),llega("2026-12-03",400),sara("2026-12-03",400)],[300,700],[300,1000]);
caso("I3","Ponen 400 € él y 350 € ella en la conjunta el mismo día",CONJ,[...cobro("F"),...base(),pone("2026-12-03",400),llega("2026-12-03",400),sara("2026-12-03",350)],[300,700],[300,1000]);
caso("I4","Ponen 400 € cada uno en la conjunta, ella dos días después",CONJ,[...cobro("F"),...base(),pone("2026-12-03",400),llega("2026-12-03",400),sara("2026-12-05",400)],[300,700],[300,1000]);
caso("I5","La conjunta es la única cuenta y ella ingresa 200 € para la compra",UNO,[...cobro("D"),...base(),m("D","2026-12-03",-200,"otroIngreso","TRANSFERENCIA DE SARA LAGO RIO","SARA LAGO RIO")],[300,900]);

// J. Retenciones. El apunte provisional (PDNG) deja de verse cuando llega el firme.
const ret=(f,e,t,hasta,x)=>compra("D",f,e,t,Object.assign({que:"retencion",estado:"PDNG",hasta},x||{}));
const J=(id,t,movs,mes,x)=>caso(id,t,UNO,[...cobro("D"),...base(),...movs],mes,null,x);
J("J1","Gasolinera: retienen 100 € el 10 y el 11 confirman 43,20 € con otro identificador",[ret("2026-12-10",100,"GASOLINERA ROMERO","2026-12-10"),compra("D","2026-12-11",43.20,"GASOLINERA ROMERO")],[343.20,656.80]);
J("J2","Igual, con el mismo día contable y otro identificador",[ret("2026-12-10",100,"GASOLINERA ROMERO","2026-12-10"),compra("D","2026-12-10",43.20,"GASOLINERA ROMERO",{visto:"2026-12-11"})],[343.20,656.80]);
{ const a=ret("2026-12-10",100,"GASOLINERA ROMERO","2026-12-10"); J("J3","Igual, con el MISMO identificador (100 → 43,20)",[a,compra("D","2026-12-11",43.20,"GASOLINERA ROMERO",{id:a.id})],[343.20,656.80]); }
J("J4","Gasolinera: retienen 1 € y confirman 52,30 € con otro identificador",[ret("2026-12-10",1,"GASOLINERA ROMERO","2026-12-11"),compra("D","2026-12-12",52.30,"GASOLINERA ROMERO")],[352.30,647.70]);
J("J5","Compra de 43,20 € pendiente que se confirma con otro identificador y la misma fecha",[ret("2026-12-10",43.20,"LIBRERIA OLMO","2026-12-10"),compra("D","2026-12-10",43.20,"LIBRERIA OLMO",{visto:"2026-12-11"})],[343.20,656.80]);
J("J6","Compra de 43,20 € pendiente que se confirma con otro identificador y dos días después",[ret("2026-12-10",43.20,"LIBRERIA OLMO","2026-12-11"),compra("D","2026-12-12",43.20,"LIBRERIA OLMO")],[343.20,656.80]);
J("J7","Retención de 80 € de un hotel que el banco suelta sin cobrar",[ret("2026-12-08",80,"HOTEL LAUREL","2026-12-14"),compra("D","2026-12-15",10,"PANADERIA TILO")],[310,690]);
J("J8","Compra de 60 € de ayer, todavía pendiente hoy",[compra("D","2026-12-25",60,"LIBRERIA OLMO",{estado:"PDNG"})],[360,640]);
J("J9","Compra de 43,20 € pendiente que se confirma con el mismo identificador y dos días después",(()=>{ const a=ret("2026-12-10",43.20,"LIBRERIA OLMO","2026-12-11"); return [a,compra("D","2026-12-12",43.20,"LIBRERIA OLMO",{id:a.id})]; })(),[343.20,656.80]);

// K. Dos compras iguales de verdad: cuentan las dos.
const cafe=x=>compra("D","2026-12-10",12.50,"CAFE ENEBRO",x);
J("K1","Dos compras de 12,50 € iguales el mismo día, cada una con su identificador",[cafe(),cafe()],[325,675]);
J("K2","Dos compras de 12,50 € iguales el mismo día, sin identificador",[cafe({sinId:true}),cafe({sinId:true})],[325,675]);
J("K3","Dos iguales sin identificador; la segunda aparece al día siguiente",[cafe({sinId:true}),cafe({sinId:true,visto:"2026-12-11"})],[325,675]);
J("K4","Dos iguales con identificador; la segunda aparece al día siguiente",[cafe(),cafe({visto:"2026-12-11"})],[325,675]);
J("K5","Dos iguales: una firme y otra pendiente a la vez, que luego se confirma con otro identificador",[cafe(),cafe({que:"retencion",estado:"PDNG",hasta:"2026-12-10"}),cafe({visto:"2026-12-11"})],[325,675]);
J("K6","Dos iguales de ayer: una firme y otra todavía pendiente hoy",[compra("D","2026-12-25",12.50,"CAFE ENEBRO"),compra("D","2026-12-25",12.50,"CAFE ENEBRO",{estado:"PDNG"})],[325,675]);
J("K7","Cinco Bizum recibidos iguales de 12 € el mismo día, sin identificador ni nombre",[1,2,3,4,5].map(()=>m("D","2026-12-10",-12,"bizumRecibido","BIZUM RECIBIDO",null,{sinId:true})),[300,760]);

// L. Intereses, moneda extranjera y efectivo.
const inte=(c,f,e)=>m(c,f,-e,"interes","LIQUIDACION INTERESES A SU FAVOR",null), irpf=(c,f,e)=>m(c,f,e,"impuesto","RETENCION FISCAL INTERESES 19%",null);
caso("L1","Intereses de 5 € y retención de 0,95 €, un solo banco",UNO,[...cobro("D"),...base(),inte("D","2026-12-20",5),irpf("D","2026-12-20",0.95)],[300.95,704.05]);
caso("L2","Intereses de 5 € y retención de 0,95 €, banco de recibos",DOS,[...cobro("F"),...base(),inte("F","2026-12-20",5),irpf("F","2026-12-20",0.95)],[300,700],[300,705]);
caso("L3","Compra en dólares cobrada en 46,10 € y comisión de cambio de 1,38 € aparte",UNO,[...cobro("D"),...base(),compra("D","2026-12-14",46.10,"BOOKSHOP MAPLE NEW YORK USD 50,00"),m("D","2026-12-14",1.38,"comision","COMISION CAMBIO DIVISA 3%",null)],[347.48,652.52]);
const caj=(f,e,x)=>m("D",f,e,"cajero","DISPOSICION EFECTIVO CAJERO 0182 OF. 4411",null,x);
const enEfectivo=[{fecha:"2026-12-09",eur:35,tienda:"Mercadillo"}];
caso("L4","Saca 100 € del cajero y apunta 35 € pagados en efectivo, con cuenta de efectivo (20 € al empezar)",UNO,[...cobro("D"),...base(),caj("2026-12-08",100)],[335,665],null,{efectivo:20,aMano:enEfectivo,efectivoFinal:85});
caso("L6","Saca 100 € de un cajero de otro banco, con comisión de 2 € aparte («COMISION CAJERO AJENO»)",UNO,[...cobro("D"),...base(),caj("2026-12-08",100),m("D","2026-12-08",2,"comision","COMISION CAJERO AJENO",null)],[302,698],null,{efectivo:20,efectivoFinal:120});
// Cuenta en dólares (el banco la entrega aparte, en su moneda). 1 USD = 0,85 €: 50 USD son 42,50 €.
const USD=Object.assign({U:{banco:"BBVA",ent:"bbva",uso:"diario",inicial:500,nombre:"CUENTA USD",divisa:"USD"}},UNO);
caso("L7","Compra de 50 USD desde una cuenta en dólares del mismo banco (1 USD = 0,85 €)",USD,[...cobro("D"),...base(),compra("U","2026-12-14",50,"BOOKSHOP MAPLE",{enEur:42.50})],[342.50,657.50],null,{fx:0.85});
// R. Los mismos fallos con otra persona, otros bancos, otras cifras y otra fecha, y al lado (con «k») lo que un arreglo podría romper.
{ const HOY3="2026-11-21", TITULAR3="NURIA CAMPO VEGA";
const compra=(cta,f,e,t,x)=>m(cta,f,e,"compra","COMPRA TARJ. 5402XXXXXXXX7788 "+t,t,x);
const nomina=(cta,f)=>m(cta,f,-1730.55,"nomina","NOMINA HILATURAS DEL SUR SA","HILATURAS DEL SUR SA");
// Un solo banco (Unicaja) o dos: ING para gastar y Kutxabank para nómina y recibos.
const UNO3={D:{banco:"Unicaja",ent:"unicaja",uso:"ambos",inicial:4200}};
const DOS3={D:{banco:"ING",ent:"ing",uso:"diario",inicial:1850.40},F:{banco:"Kutxabank",ent:"kutxabank",uso:"recibos",inicial:3100.15}};
const CONJ3=Object.assign({J:{banco:"Bankinter",ent:"bankinter",uso:"recibos",inicial:640,nombre:"CUENTA CONJUNTA"}},DOS3);
const CONJ2=Object.assign({J:{banco:"Openbank",ent:"openbank",uso:"recibos",inicial:512.30,nombre:"CUENTA CONJUNTA"}},UNO3);
// Base de todos: 90,25 + 64,75 = 155,00 € de compras; quedan 845,00 de 1.000. El ciclo abre el 26/10.
const base=()=>[compra("D","2026-11-03",90.25,"MERCADO SAUCE"),compra("D","2026-11-13",64.75,"CALZADOS PINAR")];
const cobro=c=>[nomina(c,"2026-09-25"),nomina(c,"2026-10-26")];
const caso=(id,titulo,cuentas,movs,mes,ciclo,x)=>CASOS.push(Object.assign({id,titulo,cuentas,movs:[...cobro(cuentas.F?"F":"D"),...base(),...movs],e:{mes,ciclo:ciclo||mes},hoy:HOY3,titular:TITULAR3},x||{}));

// 9. Cuenta conjunta
const sale=(f,e,benef,remit)=>m("D",f,e,"traspaso",remit||"TRANSFERENCIA A "+benef,benef), llega=(cta,f,e)=>m(cta,f,-e,"traspaso","TRANSFERENCIA DE "+TITULAR3,TITULAR3);
caso("R9a","Pone 275,50 € en la conjunta de Bankinter («PEDRO SOTO LUNA Y NURIA CAMPO VEGA»)",CONJ3,[sale("2026-11-04",275.50,"PEDRO SOTO LUNA Y NURIA CAMPO VEGA"),llega("J","2026-11-04",275.50)],[155,845]);
caso("R9b","Su única cuenta y la conjunta de Openbank: 310 € del viernes 6 al lunes 9 («NURIA CAMPO VEGA / PEDRO SOTO LUNA»)",CONJ2,[sale("2026-11-06",310,"NURIA CAMPO VEGA / PEDRO SOTO LUNA","TRANSFERENCIA A FAVOR DE NURIA CAMPO VEGA / PEDRO SOTO LUNA"),llega("J","2026-11-09",310)],[155,845]);
caso("R9c","Pone 128 € en la conjunta («NURIA CAMPO VEGA Y OTRO»)",CONJ3,[sale("2026-11-10",128,"NURIA CAMPO VEGA Y OTRO"),llega("J","2026-11-10",128)],[155,845]);
// Buenos de hoy que no se pueden romper: es dinero que sale de verdad.
const paga=(f,e,quien,remit)=>m("D",f,e,"otroGasto",remit||"TRANSFERENCIA A "+quien,quien);
caso("R9k1","Transferencia de 275,50 € a su hermano (mismos apellidos)",DOS3,[paga("2026-11-04",275.50,"MARCO CAMPO VEGA")],[430.50,569.50]);
caso("R9k2","Igual, y ese día le llegan 275,50 € suyos a Kutxabank desde un banco sin conectar",DOS3,[paga("2026-11-04",275.50,"MARCO CAMPO VEGA"),llega("F","2026-11-04",275.50)],[430.50,569.50]);
caso("R9k3","Bizum de 45 € a una prima que comparte apellidos",UNO3,[m("D","2026-11-11",45,"bizumEnviado","BIZUM A LUCIA CAMPO VEGA CENA","LUCIA CAMPO VEGA")],[200,800]);
caso("R9k4","Alquiler de 275,50 € al casero con los dos nombres en el concepto, y ese día le llegan 275,50 € suyos a Kutxabank",DOS3,[paga("2026-11-04",275.50,"INMOBILIARIA FRESNO","ALQUILER NOVIEMBRE NURIA CAMPO VEGA Y PEDRO SOTO LUNA"),llega("F","2026-11-04",275.50)],[430.50,569.50]);
caso("R9k5","Transferencia de 275,50 € a la cuenta de su hermano y su cuñada, y ese día le llegan 275,50 € suyos a Kutxabank",DOS3,[paga("2026-11-04",275.50,"MARCO CAMPO VEGA Y EVA RIO SANZ"),llega("F","2026-11-04",275.50)],[430.50,569.50]);

// 10. Paga extra sin la palabra «nómina»
const extra=(f,e,remit)=>m("D",f,-e,"nominaExtra",remit,"HILATURAS DEL SUR SA");
caso("R10a","«PAGA EXTRAORDINARIA» de 980 € el 12/11, un solo banco",UNO3,[extra("2026-11-12",980,"PAGA EXTRAORDINARIA HILATURAS DEL SUR SA")],[155,845]);
caso("R10b","«ATRASOS CONVENIO» de 412,30 € de la misma empresa el 17/11, un solo banco",UNO3,[extra("2026-11-17",412.30,"ATRASOS CONVENIO 2026")],[155,845]);
caso("R10k1","Le ingresan 90 € por una venta («EXTRA WALLAPOP»): sí da margen",UNO3,[m("D","2026-11-12",-90,"otroIngreso","TRANSFERENCIA DE IRENE MAR SOL EXTRA WALLAPOP","IRENE MAR SOL")],[155,935]);

// 11. Retenciones (PDNG) que cambian de importe o se sueltan
const ret=(f,e,t,hasta,x)=>compra("D",f,e,t,Object.assign({que:"retencion",estado:"PDNG",hasta},x||{}));
caso("R11a","Gasolinera: retienen 75 € el 9 y el 10 cobran 38,65 €",UNO3,[ret("2026-11-09",75,"ESTACION LAS LOMAS","2026-11-09"),compra("D","2026-11-10",38.65,"ESTACION LAS LOMAS")],[193.65,806.35]);
caso("R11b","Gasolinera: retienen 1 € el 16 y el 18 cobran 47,80 €",UNO3,[ret("2026-11-16",1,"ESTACION LAS LOMAS","2026-11-17"),compra("D","2026-11-18",47.80,"ESTACION LAS LOMAS")],[202.80,797.20]);
caso("R11c","Alquiler de coche: retienen 300 € el 5 y los sueltan el 11 sin cobrar",UNO3,[ret("2026-11-05",300,"AUTOS LEVANTE","2026-11-10")],[155,845]);
caso("R11d","Restaurante: 60 € pendientes el 14 y 66 € firmes el 16 (con propina)",UNO3,[ret("2026-11-14",60,"ASADOR EL ROBLE","2026-11-15"),compra("D","2026-11-16",66,"ASADOR EL ROBLE")],[221,779]);
caso("R11e","Dos bancos (ING): hotel retiene 150 € el 17 y cobra 132,10 € el 19",DOS3,[ret("2026-11-17",150,"HOSTAL LA RIBERA","2026-11-18"),compra("D","2026-11-19",132.10,"HOSTAL LA RIBERA")],[287.10,712.90]);
// Buenos de hoy: dos compras distintas de la misma tienda cuentan las dos.
caso("R11k1","Dos compras de la misma tienda el 10: 20 € pendientes y 35 € firmes; los 20 se confirman el 11 con otro identificador",UNO3,[ret("2026-11-10",20,"FERRETERIA NOGAL","2026-11-10"),compra("D","2026-11-10",35,"FERRETERIA NOGAL"),compra("D","2026-11-10",20,"FERRETERIA NOGAL",{visto:"2026-11-11"})],[210,790]);
caso("R11k2","20 € pendientes del 10 al 12 y otra compra firme de 35 € el 11 en la misma tienda; los 20 se confirman el 13",UNO3,[ret("2026-11-10",20,"FERRETERIA NOGAL","2026-11-12"),compra("D","2026-11-11",35,"FERRETERIA NOGAL"),compra("D","2026-11-10",20,"FERRETERIA NOGAL",{visto:"2026-11-13"})],[210,790]);
caso("R11k3","20 € pendientes que el banco deja de enseñar un día y confirma al siguiente con otro identificador",UNO3,[ret("2026-11-10",20,"FERRETERIA NOGAL","2026-11-10"),compra("D","2026-11-11",5,"PANADERIA SOL"),compra("D","2026-11-10",20,"FERRETERIA NOGAL",{visto:"2026-11-12"})],[180,820]);
caso("R11k4","Hoy siguen pendientes 20 € y hay otra compra firme de 35 € de la misma tienda",UNO3,[compra("D","2026-11-20",20,"FERRETERIA NOGAL",{estado:"PDNG"}),compra("D","2026-11-20",35,"FERRETERIA NOGAL")],[210,790]);

// 12. Cajero y sobre de efectivo (45 € al empezar)
const caj=(f,e,remit)=>m("D",f,e,"cajero",remit,null);
caso("R12a","Saca 160 € («REINTEGRO CAJERO 4B») y paga 52,40 € en efectivo",UNO3,[caj("2026-11-05",160,"REINTEGRO CAJERO 4B AV. DEL MAR")],[207.40,792.60],null,{efectivo:45,aMano:[{fecha:"2026-11-07",eur:52.40,tienda:"Rastro"}],efectivoFinal:152.60});
caso("R12b","Saca 90 € («RETIRADA DE EFECTIVO»), ING, sin gastar nada en efectivo",DOS3,[caj("2026-11-10",90,"RETIRADA DE EFECTIVO OF. 2231")],[155,845],null,{efectivo:45,efectivoFinal:135});

// 13. Cuenta en otra moneda: 1 GBP = 1,15 € y 1 JPY = 0,006 €
const GBP=Object.assign({U:{banco:"Revolut",ent:"revolut",uso:"diario",inicial:700,nombre:"CUENTA GBP",divisa:"GBP"}},UNO3), JPY=Object.assign({U:{banco:"Revolut",ent:"revolut",uso:"diario",inicial:90000,nombre:"CUENTA JPY",divisa:"JPY"}},UNO3);
caso("R13a","Compra de 80 libras desde la cuenta en libras de Revolut (92,00 €)",GBP,[compra("U","2026-11-12",80,"BOOKSHOP MAPLE",{enEur:92})],[247,753],null,{cambio:{GBP:1.15}});
caso("R13b","Compra de 6.000 yenes desde la cuenta en yenes de Revolut (36,00 €)",JPY,[compra("U","2026-11-12",6000,"KIOTO CRAFTS",{enEur:36})],[191,809],null,{cambio:{JPY:0.006}});
// La app lee el banco sin saber el cambio (móvil recién abierto, sin red para pedirlo) y, cuando ya lo sabe, el banco no repite lo de antes
// del día 23: su ventana del día a día empieza ocho días antes del mes. El ciclo abre el 10/11, y la compra del 12 sigue siendo de este ciclo.
CASOS.push({id:"K",titulo:"Dos compras desde la cuenta en libras, leídas antes de saber el cambio: 45 (51,75 €) del 12/11 y 10 (11,50 €) del 1/12",hoy:"2026-12-02",titular:TITULAR3,cuentas:GBP,cambio:{GBP:1.15},cambioTarde:true,
  movs:[nomina("D","2026-10-10"),nomina("D","2026-11-10"),compra("D","2026-11-13",64.75,"CALZADOS PINAR"),compra("U","2026-11-12",45,"BOOKSHOP MAPLE",{enEur:51.75}),compra("U","2026-12-01",10,"TEA HOUSE FERN",{enEur:11.50})],e:{mes:[11.50,988.50],ciclo:[128,872]}});

// 14. Comisión del cajero
caso("R14a","Saca 160 € y le cobran 4,50 € («COMISION REINTEGRO CAJERO OTRA ENTIDAD»)",UNO3,[caj("2026-11-05",160,"REINTEGRO CAJERO 4B AV. DEL MAR"),m("D","2026-11-05",4.50,"comision","COMISION REINTEGRO CAJERO OTRA ENTIDAD",null)],[159.50,840.50],null,{efectivo:45,efectivoFinal:205});
caso("R14b","Igual, con 3,75 € y el texto «COMISION DISPOSICION EFECTIVO»",UNO3,[caj("2026-11-05",160,"REINTEGRO CAJERO 4B AV. DEL MAR"),m("D","2026-11-05",3.75,"comision","COMISION DISPOSICION EFECTIVO",null)],[158.75,841.25],null,{efectivo:45,efectivoFinal:205});
}
