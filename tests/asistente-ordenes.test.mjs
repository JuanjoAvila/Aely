import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
/* Asistente de órdenes (#938, fase 1), con datos sintéticos y las funciones reales de la app. Lo que
   no debe pasar: que entender una frase cambie el estado, que una frase dudosa o negada acabe en
   propuesta, o que la tarjeta calle algo de lo que va a cambiar. */
const root=new URL('../',import.meta.url);
const source=f=>fs.readFileSync(new URL(f,root),'utf8').replaceAll('\r\n','\n');
const js=JSON.parse(source('src/build-order.json')).map(f=>source('src/modules/'+f)).join('\n');
const c=loadPureLogic(source('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>js));
const AHORA=Date.parse('2026-12-08T12:00:00+01:00');
c.Date=class extends Date {constructor(...a){super(...(a.length?a:[AHORA]));}static now(){return AHORA;}};
// `reciboDesenlazar` vive en 14-v4-screens, fuera de la lógica pura cargable: se trae del fuente.
const desen=source('src/modules/14-v4-screens.js').match(/\nfunction reciboDesenlazar\([\s\S]*?\n\}\n/);
assert(desen,'reciboDesenlazar sigue en 14-v4-screens.js');
vm.runInContext(desen[0],c);
vm.runInContext(source('src/lazy/asistente.js'),c,{filename:'src/lazy/asistente.js'});
const api=c.MC_ASIST.api;
let checks=0;const check=(n,fn)=>{fn();checks++;console.log('PASS '+n);};
const copia=v=>JSON.parse(JSON.stringify(v));

const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const fila=(n,date,amount,merchant,mas)=>Object.assign({id:uuid(n),extId:'r'+n,date,amount,merchant,obName:merchant,ent:'sabadell',category:'otros',source:'ob',status:'BOOK'},mas);
const PISCINA=1,AIGUES=2,FINANCIERA=3,CAFE1=4,CAFE2=5,TIENDA=6,COCHE=7,SALE=8,ENTRA=9,CAJERO=10,TIENDA_VIEJA=11,NOMINA=12;
const estado=()=>copia({_historyOwner:'duenyo-sintetico',
  accounts:[{id:'sb',ent:'sabadell',name:'Cuenta',value:3000,role:'ambos',spendFrom:true,bankUid:'uid-sb'},{id:'cx',ent:'caixabank',name:'Otra',value:500,role:'fijos',bankUid:'uid-cx'}],
  settings:{expenseBanks:['sabadell'],gTotalMode:'net'},oneoffs:[],flows:[],deleted:[],bankTx:[],investments:[],assets:[],aportaciones:[],obAccounts:[],goals:[],budget:0,
  debts:[{id:'dc',name:'Coche sintetico',monthly:158.53,day:5,balance:3000,account:'sabadell'}],
  fixed:[{id:'p25',name:'MAN. COM. SINTETICA (PISCINA)',amount:25,freq:'mes',day:7,account:'sabadell'},
    {id:'p40',name:'MAN. COM. SINTETICA (PISCINA)',amount:40,freq:'mes',day:20,account:'sabadell'},
    {id:'ag',name:'AIGÜES SINTETIQUES',amount:122.02,freq:'bimestral',months:[2,4,6,8,10,12],day:5,account:'sabadell',category:'agua'}],
  expenses:[fila(PISCINA,'2026-12-07',25,'ADEUDO COMUNIDAD 0001'),
    fila(AIGUES,'2026-11-30',112.67,'ADEUDO RECIBO SEPA 0002',{category:'agua'}),
    fila(FINANCIERA,'2026-12-02',230.5,'FINANCIERA SINTETICA',{category:'compras'}),
    fila(CAFE1,'2026-12-03',3.2,'CAFETERIA EJEMPLO',{category:'bares'}),fila(CAFE2,'2026-12-04',3.9,'CAFETERIA EJEMPLO',{category:'bares'}),
    fila(TIENDA,'2026-12-05',60,'TIENDA EJEMPLO'),fila(TIENDA_VIEJA,'2026-11-05',18,'TIENDA EJEMPLO'),
    fila(COCHE,'2026-12-05',150,'PRESTAMOS EJEMPLO'),
    fila(SALE,'2026-12-01',2700,'ENVIO PROPIO',{obAcc:'uid-sb'}),fila(ENTRA,'2026-12-01',-2700,'ENVIO PROPIO',{ent:'caixabank',category:'traspaso',obAcc:'uid-cx'}),
    fila(CAJERO,'2026-12-06',80,'CAJERO EJEMPLO'),fila(NOMINA,'2026-11-28',-1500,'EMPRESA EJEMPLO',{category:'ingreso'})]});

// Los tres idiomas con sus textos: los nombres de categoría salen del que está puesto.
const habla=l=>vm.runInContext('CURLANG='+JSON.stringify(l),c);
const pide=(frase,s=estado())=>{const antes=JSON.stringify(s),r=api.interpreta(frase,s,AHORA);assert.equal(JSON.stringify(s),antes,'entender no escribe: '+frase);return r==null?null:copia(r);};
const propone=(frase,s)=>{const r=pide(frase,s);assert(r&&r.propuesta,'sin propuesta: '+frase+' → '+JSON.stringify(r));return r.propuesta;};
const dice=(frase,k,s)=>{const r=pide(frase,s);assert(r&&!r.propuesta&&!r.opciones,'no debía proponer: '+frase+' → '+JSON.stringify(r));assert.equal(r.frase.k,k,frase);return r;};
const claves=p=>p.puntos.map(x=>x[0].k);

check('piscina: el cargo de 25 va al homónimo de su importe (es/en/ca)',()=>{
  for(const [l,f] of [['es','El cargo de 25 es la piscina'],['es','el de 25,00 € del 7/12 es la piscina'],['es','enlaza el cargo de 25 con la piscina'],['es','ya ha llegado la piscina de 25'],
    ['en','The 25 charge is the pool'],['en','link the charge of €25 to the pool'],['ca','El càrrec de 25 és la piscina'],['ca',"enllaça el càrrec d'ahir amb la piscina"]]){
    habla(l);const p=propone(f);assert.equal(p.herramienta,'enlazar',f);assert.deepEqual([p.args.expenseId,p.args.fixedId,p.args.modo],[uuid(PISCINA),'p25','enlazar'],f);
    assert.deepEqual(claves(p).slice(0,2),['as_p_cargo','as_p_recibo']);}
  habla('es');});
check('«el cargo de 25 es la piscina de 40»: cargo de 25, recibo de 40',()=>{
  const p=propone('el cargo de 25 es la piscina de 40');assert.deepEqual([p.args.expenseId,p.args.fixedId],[uuid(PISCINA),'p40']);
  dice('el cargo de 25 es la piscina de 33','as_no_recibo');});
check('enlazado al otro homónimo: lo cambia, y enseña de cuál a cuál',()=>{
  const s=estado(),p1=propone('el cargo de 25 es la piscina',s),r1=api.aplicaEnlace(s,p1.args);
  dice('el cargo de 25 es la piscina','as_ya_enlazado',r1.state);
  const p2=propone('el cargo de 25 es la piscina de 40',r1.state);
  assert.deepEqual([p2.args.modo,p2.args.fromId,p2.args.fixedId],['cambiar','p25','p40']);assert(claves(p2).includes('as_p_antes'));
  const r2=api.aplicaEnlace(r1.state,p2.args),pagado=i=>c.fixedPaymentState(r2.state,r2.state.fixed[i],2026,12,8).paid;
  assert.equal(pagado(0),false);assert.equal(pagado(1),true);});
check('la tarjeta dice que el cargo deja de contar, y es verdad',()=>{
  const s=estado(),p=propone('el cargo de 25 es la piscina',s),r=api.aplicaEnlace(s,p.args),x=r.state.expenses.find(e=>e.id===uuid(PISCINA));
  assert.equal(c.expenseCountsBudget(s.expenses[0],s),true);assert.equal(c.expenseCountsBudget(x,r.state),false);
  assert.equal(p.puntos.find(q=>q[0].k==='as_p_gastado')[1].k,'as_p_deja_de_contar');
  r.state.expenses.forEach((e,i)=>{if(e.id!==x.id)assert.deepEqual(copia(e),copia(s.expenses[i]));});});
check('Aigües: «el agua ya llegó, es el de 112» casa con 112,67 cobrado antes (es/en/ca)',()=>{
  for(const [l,f] of [['es','el agua ya llegó, es el de 112'],['es','El recibo del agua es el cargo de 112,67'],['en','the water bill arrived, it is the 112 one'],["ca","l'aigua ja ha arribat, és el de 112"]]){
    habla(l);const s=estado(),p=propone(f,s);assert.deepEqual([p.herramienta,p.args.modo,p.args.expenseId,p.args.fixedId],['enlazar','adelantar',uuid(AIGUES),'ag'],f);
    const r=api.aplicaEnlace(s,p.args);assert.equal(c.fixedPaymentState(r.state,r.state.fixed[2],2026,12,8).paid,true);
    dice(f,'as_ya_enlazado',r.state);}
  habla('es');dice('el agua ya llegó, es el de 112,60','as_no_cargo');});
check('sin decir el cargo solo vale el que lleva el nombre del recibo',()=>{
  dice('este cargo es la piscina','as_que_cargo');
  const s=estado();Object.assign(s.expenses[0],{merchant:'PISCINA MUNICIPAL',obName:'PISCINA MUNICIPAL'});
  assert.equal(propone('este cargo es la piscina',s).args.expenseId,uuid(PISCINA));});
check('un cargo vetado para el recibo no se propone',()=>{
  const s=estado(),x=s.expenses[0];Object.assign(s,copia(c.reciboNoPon(s,c.reciboNoClaves('p25',c.reciboNoIdentidad(x),x.id),true,AHORA)));
  dice('el cargo de 25 es la piscina de 25','as_vetado',s);});
check('financiera: explica por qué cuenta y no toca nada (es/en/ca)',()=>{
  for(const [l,f] of [['es','¿Por qué cuenta el cargo de 230,50?'],['es','por qué cuenta la financiera'],['en','Why does the 230.50 charge count?'],['ca','Per què compta el càrrec de 230,50?']]){
    habla(l);const r=dice(f,'as_porque_cuenta');assert(r.frase.v.cargo.includes('FINANCIERA'),f);assert(r.frase.v.banco);}
  habla('es');dice('¿por qué cuenta este cargo?','as_que_cargo');
  const s=estado();s.expenses[2].possibleDup=true;dice('¿por qué no cuenta el de 230?','as_porque_posible',s);});
check('categoría: antes → después, lo que aprende y los hermanos que cambian',()=>{
  for(const [l,f] of [['es','pon el cargo de 60 en ropa'],['es','el cargo de 60 es ropa y calzado'],['es','cambia Tienda Ejemplo del 5/12 a ropa'],['en','put the 60 charge in clothes'],['ca','posa el càrrec de 60 a roba']]){
    habla(l);const p=propone(f);assert.deepEqual(p.args,{expenseId:uuid(TIENDA),cat:'ropa',antes:'otros',hermanos:[uuid(TIENDA_VIEJA)]},f);
    assert.deepEqual(claves(p),['as_p_cargo','as_p_categoria','as_p_aprende','as_p_tambien']);}
  habla('es');dice('el cargo de 230 es de compras','as_ya_categoria');});
check('«es agua» con recibo y categoría posibles: se pregunta cuál',()=>{
  const s=estado();s.expenses[1].category='otros';const r=pide('el cargo de 112 es agua',s);
  assert.equal(r.frase.k,'as_cual');assert.deepEqual(r.opciones.map(o=>o.respuesta.propuesta.herramienta),['enlazar','recategorizar']);});
check('varios cargos posibles: se eligen, no se adivinan',()=>{
  const r=pide('pon el cargo de 3 en ocio');assert.equal(r.frase.k,'as_cual');assert.deepEqual(r.opciones.map(o=>o.respuesta.propuesta.args.expenseId),[uuid(CAFE2),uuid(CAFE1)]);
  assert.equal(propone('pon el cargo de 3,20 en ocio').args.expenseId,uuid(CAFE1));
  const s=estado();for(let i=0;i<6;i++)s.expenses.push(fila(50+i,'2026-12-02',3.5+i/100,'OTRA '+i));dice('pon el cargo de 3 en ocio','as_demasiados',s);});
check('cuota de una deuda (es/en/ca)',()=>{
  for(const [l,f] of [['es','el cargo de 150 es la cuota del coche'],['en','the 150 charge is the car installment'],['ca','el càrrec de 150 és la quota del cotxe']]){
    habla(l);const p=propone(f);assert.deepEqual([p.herramienta,p.args],['cuota',{expenseId:uuid(COCHE),debtId:'dc'}],f);assert(claves(p).includes('as_p_gastado'),f);}
  habla('es');dice('el cargo de 150 es la cuota de la moto','as_no_destino');
  const s=estado();s.expenses.push(fila(80,'2026-12-04',158.53,'PRESTAMOS EJEMPLO',{category:'deudas',debtId:'dc'}));dice('el cargo de 150 es la cuota del coche','as_cuota_no',s);});
check('traspaso: manda a la tarjeta de la app, y sin pareja no',()=>{
  const s=estado(),x=s.expenses.find(e=>e.id===uuid(SALE));
  if(c.traspasoPropioDerivado(x,s)) dice('el cargo de 2700 es un traspaso','as_ya_traspaso',s);
  else{const p=propone('el cargo de 2.700 es un traspaso',s);assert.deepEqual([p.args.modo,p.tarjetaPropia,p.puntos],['propio',true,[]]);}
  dice('el cargo de 60 es un traspaso entre mis cuentas','as_traspaso_sin_pareja');
  assert.equal(propone('el cargo de 80 es una retirada de efectivo').args.modo,'efectivo');});
check('negaciones (es/en/ca): no toca nada',()=>{
  for(const f of ['el cargo de 25 no es la piscina','no pongas el cargo de 60 en ropa','no enlaces el de 25 con la piscina',"the 25 charge isn't the pool","don't put the 60 charge in clothes",'el càrrec de 25 no és la piscina','el agua no ha llegado'])
    dice(f,'as_negacion');});
check('una palabra sin entender, dos órdenes o un día imposible frenan la orden',()=>{
  assert.equal(dice('el cargo de 25 es la piscina de Ramona','as_no_palabra').frase.v.x,'ramona');
  dice('el cargo de 25 de Ramona es la piscina','as_no_palabra');
  dice('el cargo de 25 es la piscina y el de 60 es ropa','as_una');
  dice('el cargo del 31/2 es la piscina','as_no_fecha');
  dice('el cargo de 999 es la piscina','as_no_cargo');dice('el cargo de 25 es un unicornio','as_no_destino');});
check('repetidos y borrados no son candidatos',()=>{
  const s=estado();s.expenses[0].possibleDup=true;dice('el cargo de 25 es la piscina','as_no_cargo',s);
  const q=estado();q.deleted=[c.keyOfExpense(q.expenses[0])];assert(c.expenseIsTombstoned(q.expenses[0],c.expenseDeletedSet(q)));dice('el cargo de 25 es la piscina','as_no_cargo',q);});
check('buscar: lista y suma literal',()=>{
  const r=pide('¿cuánto he gastado en cafetería ejemplo?');assert.equal(r.frase.k,'as_buscar_sale');assert.equal(r.total,2);assert.equal(r.frase.v.sale,vm.runInContext('eur(7.1)',c));
  assert.equal(pide('busca bares este mes').total,2);assert.equal(pide('busca tienda').total,2);assert.equal(pide('busca tienda el mes pasado').total,1);
  habla('en');assert.equal(pide('show tienda in november').total,1);habla('es');
  assert.equal(pide('busca empresa ejemplo').frase.k,'as_buscar_entra');dice('busca el cargo de 999','as_buscar_nada');
  assert.equal(pide('¿cuánto he gastado este mes?'),null,'esa cifra la da Inicio');});
check('lo que aún no sabe hacer lo dice',()=>{
  for(const f of ['el de 60 me lo prestó mi hijo','el cargo de 230 es la liquidación de la tarjeta','borra el cargo de 25','el cargo de 60 es para la meta']) dice(f,'as_fuera');
  assert.equal(dice('crea un recibo','as_crear').abrir,'recibo');assert.equal(dice('new goal','as_crear').abrir,'meta');});
check('las preguntas de ayuda siguen siendo de la ayuda',()=>{
  for(const f of ['','hola','¿cómo creo una meta?','¿es seguro conectar el banco?','how do I add a bill','la piscina es cara','por qué va lento','borrar mi cuenta','¿cuánto puedo gastar?','muéstrame el tema oscuro','com puc canviar d\'idioma','no me sale el banco','cambiar idioma'])
    assert.equal(pide(f),null,f);});
check('importes: miles, decimales y ventana de 60 días',()=>{
  const s=estado();s.expenses.push(fila(60,'2026-12-01',1290.41,'GRANDE EJEMPLO'),fila(61,'2026-08-01',77,'VIEJO EJEMPLO'));
  for(const n of ['1.290,41','1,290.41','1290','1.290 €','1290eur']) assert.equal(propone('pon el cargo de '+n+' en ropa',s).args.expenseId,uuid(60),n);
  dice('pon el cargo de 77 en ropa','as_no_cargo',s);assert.equal(propone('pon el cargo del 1/8 en ropa',s).args.expenseId,uuid(61));});
check('vigente: si cambia lo que enseñaba la tarjeta, no se escribe',()=>{
  for(const f of ['el cargo de 25 es la piscina','pon el cargo de 60 en ropa','el cargo de 150 es la cuota del coche']){
    const s=estado(),p=propone(f,s);assert.deepEqual(copia(api.vigente(p,s,AHORA)),p,f);
    const i=s.expenses.findIndex(e=>e.id===p.args.expenseId),q=copia(s);q.expenses[i].amount+=1;assert.equal(api.vigente(p,q,AHORA),null,f);
    const z=copia(s);z.expenses.splice(i,1);assert.equal(api.vigente(p,z,AHORA),null,f);}
  const s=estado(),p=propone('pon el cargo de 60 en ropa',s);s.expenses.push(fila(70,'2026-12-06',9,'TIENDA EJEMPLO'));assert.equal(api.vigente(p,s,AHORA),null,'un hermano más ya no es lo que se enseñó');});
check('no tiene con qué escribir ni salir a la red',()=>{
  const src=source('src/lazy/asistente.js').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm,'');
  assert(!/\b(fetch|XMLHttpRequest|cloud|localStorage|sendBeacon|askConfirm|MC_ASIST\.set)\b|(?<!\.)\bset\s*\(/.test(src));});
console.log(checks+' checks OK');
