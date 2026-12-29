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

check('patrimonio o total de las cuentas: si falta un saldo lo dice, sin cifra; con todo leído, la ayuda (es/en/ca)',()=>{
  const falta=estado();falta.accounts[1]={id:'cx',ent:'caixabank',name:'Otra',value:0,role:'fijos',balanceStale:true};
  for(const [l,frase,...preguntas] of [['es','Falta el saldo de CaixaBank.','¿Cuál es mi patrimonio?','¿Cuánto tengo en total?','¿Cuánto dinero tengo?','¿Cuánto hay en mis cuentas?','¿Cuál es el saldo de mis cuentas?','¿Por qué mi patrimonio es negativo?'],
    ['en','Missing the balance from CaixaBank.',"What's my net worth?",'How much money do I have?','How much do I have in my accounts?'],
    ['ca','Falta el saldo de CaixaBank.','Quin és el meu patrimoni?','Quant tinc en total?','Quants diners hi ha als comptes?']]){
    habla(l);for(const f of preguntas){assert.deepEqual(pide(f,falta),{frase:{s:frase}},f);assert.equal(pide(f),null,f+', con todo leído');}}
  habla('es');
  for(const f of ['¿Cuánto tengo que pagar?','¿Cuánto tengo en Revolut?','¿Cuánto me queda este mes?','¿Cuánto tengo ahorrado?','¿Cuánto he gastado en total?','pon el impuesto de patrimonio en otros'])
    assert.ok(!JSON.stringify(pide(f,falta)||'').includes('Falta el saldo'),f);
});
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
  assert.equal(dice('crea un recibo','as_crear').abrir,'recibo');assert.equal(api.interpreta('new goal',estado(),AHORA).borrador.tipo,'meta');});
check('las preguntas de ayuda siguen siendo de la ayuda',()=>{
  for(const f of ['','hola','¿cómo creo una meta?','¿es seguro conectar el banco?','how do I add a bill','la piscina es cara','por qué va lento','borrar mi cuenta','¿cuánto puedo gastar?','muéstrame el tema oscuro','com puc canviar d\'idioma','no me sale el banco','cambiar idioma'])
    assert.equal(pide(f),null,f);});
check('importes: miles, decimales y ventana de 60 días',()=>{
  const s=estado();s.expenses.push(fila(60,'2026-12-01',1290.41,'GRANDE EJEMPLO'),fila(61,'2026-08-01',77,'VIEJO EJEMPLO'));
  for(const n of ['1.290,41','1,290.41','1290','1.290 €','1290eur']) assert.equal(propone('pon el cargo de '+n+' en ropa',s).args.expenseId,uuid(60),n);
  dice('pon el cargo de 77 en ropa','as_no_cargo',s);assert.equal(propone('pon el cargo del 1/8 en ropa',s).args.expenseId,uuid(61));});
check('importe con signo menos: no propone un cargo que sale, y sin signo sigue igual (es/en/ca)',()=>{
  for(const [l,f] of [['es','el cargo de -25 es la piscina'],['es','el de -25,00 € es la piscina'],['es','el cargo de −25 es la piscina'],['es','el cargo de -€25 es la piscina'],['es','pon el cargo de -60 en ropa'],['es','el cargo de -150 es la cuota del coche'],
    ['en','the -25 charge is the pool'],['ca','el càrrec de -25 és la piscina']]){habla(l);dice(f,'as_no_cargo');}
  habla('es');dice('¿por qué cuenta el cargo de -230,50?','as_no_cargo');dice('el cargo de 25 es la piscina de -25','as_no_recibo');
  // Lo que la app guarda en negativo es lo que entra: con su signo se encuentra, y sin él también.
  for(const f of ['busca el cargo de -1500','busca el cargo de 1500']) assert.equal(pide(f).frase.k,'as_buscar_entra',f);
  // Un guion que separa no es un signo.
  for(const f of ['el cargo de 25 - es la piscina','el cargo - 25 € - es la piscina','el cargo de +25 es la piscina']) assert.equal(propone(f).args.expenseId,uuid(PISCINA),f);});
check('vigente: si cambia lo que enseñaba la tarjeta, no se escribe',()=>{
  for(const f of ['el cargo de 25 es la piscina','pon el cargo de 60 en ropa','el cargo de 150 es la cuota del coche']){
    const s=estado(),p=propone(f,s);assert.deepEqual(copia(api.vigente(p,s,AHORA)),p,f);
    const i=s.expenses.findIndex(e=>e.id===p.args.expenseId),q=copia(s);q.expenses[i].amount+=1;assert.equal(api.vigente(p,q,AHORA),null,f);
    const z=copia(s);z.expenses.splice(i,1);assert.equal(api.vigente(p,z,AHORA),null,f);}
  const s=estado(),p=propone('pon el cargo de 60 en ropa',s);s.expenses.push(fila(70,'2026-12-06',9,'TIENDA EJEMPLO'));assert.equal(api.vigente(p,s,AHORA),null,'un hermano más ya no es lo que se enseñó');});
check('no tiene con qué escribir ni salir a la red',()=>{
  const src=source('src/lazy/asistente.js').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm,'');
  assert(!/\b(fetch|XMLHttpRequest|cloud|localStorage|sendBeacon|askConfirm|MC_ASIST\.set)\b|(?<!\.)\bset\s*\(/.test(src));});

/* EJECUTOR, con el React de verdad que lleva la app, el 'set' de 11-app-main y el 'setCat' de
   04-tab-gastos. Lo que vigila depende de CUÁNDO corre React cada cambio: con un 'set' de mentira,
   que siempre contesta en el acto, estas pruebas saldrían bien aunque el ejecutor estuviera mal. */
const trozo=(f,desde,hasta)=>{const s=source('src/modules/'+f),i=s.indexOf(desde),j=s.indexOf(hasta,i);assert(i>=0&&j>i,f+': '+desde);return s.slice(i,j);};
const guion=n=>{const m=source('src/shell.html').match(new RegExp('<script>\\s*/\\* '+n+' \\*/([\\s\\S]*?)</script>'));assert(m,n+' sigue en el shell');return m[1];};
const nada=()=>{},navegador={console,setTimeout,clearTimeout,navigator:{userAgent:'node'},HTMLIFrameElement:class{}};
navegador.window=navegador.self=navegador;navegador.addEventListener=nada;vm.createContext(navegador);
const doc={nodeType:9,nodeName:'#document',addEventListener:nada,activeElement:null,createElement:()=>({setAttribute:nada,style:{}})};doc.ownerDocument=null;navegador.document=doc;
vm.runInContext(guion('React'),navegador);vm.runInContext(guion('ReactDOM'),navegador);
const {React,ReactDOM}=navegador;
c.React.createElement=(type,props,...hijos)=>({type,props,hijos});
vm.runInContext(source('src/lazy/asistente-ejecutor.js'),c,{filename:'src/lazy/asistente-ejecutor.js'});
const A=c.MC_ASIST,nube=[];
c.__nube=(n,e)=>{nube.push([n,copia(e)]);return Promise.resolve(1);};
vm.runInContext("cloud.enabled=function(){return true;};['setExpenseRecibo','setExpenseDeuda','setExpenseCat'].forEach(function(n){cloud[n]=function(e){return __nube(n,e);};});",c);
const hazSet=vm.runInContext('(function(useCallback,setStateRaw){'+trozo('11-app-main.js','  const set=useCallback(','  // En el propio commit')+'return set;})',c);
const hazSetCat=vm.runInContext('(function(set,showToast,withdrawalPending,sourceActionBusy,recognizeWithdrawal){'+trozo('04-tab-gastos.js','  const subeCat=function(','  // Las órdenes de «Pregúntame»')+'return setCat;})',c);
const pausa=ms=>new Promise(ok=>setTimeout(ok,ms));
const hasta=async(fn,que)=>{for(let i=0;i<600;i++){if(fn())return;await pausa(5);}assert.fail('no llega: '+que);};
let raiz=null;
async function app(s=estado()){
  if(raiz) raiz.unmount();
  nube.length=0;const a={dichos:[],tarjetas:[],retiradas:[],propios:[],vistosPorSetCat:[],pendiente:{current:{}},avisos:[]};
  const App=()=>{const [state,poner]=React.useState(s),ref=React.useRef(state);React.useLayoutEffect(()=>{ref.current=state;});
    const set=hazSet(React.useCallback,poner);a.st=ref;a.set=set;return null;};
  const caja={nodeType:1,nodeName:'DIV',tagName:'DIV',namespaceURI:'http://www.w3.org/1999/xhtml',ownerDocument:doc,addEventListener:nada,textContent:'',firstChild:null,lastChild:null};
  raiz=ReactDOM.createRoot(caja);ReactDOM.flushSync(()=>raiz.render(React.createElement(App)));
  A.st=a.st;A.set=a.set;A.traspaso=e=>a.propios.push(e.id);
  // El segundo 'set' de setCat es el acuse de la nube y llega más tarde: ese sí puede ver otro estado.
  let dentro=false;const setCat=hazSetCat(u=>{const suyo=dentro;a.set(v=>{if(suyo)a.vistosPorSetCat.push(v);return u(v);});},m=>a.avisos.push(m),a.pendiente,()=>false,e=>a.retiradas.push(e.id));
  A.setCat=(e,cat)=>{dentro=true;try{setCat(e,cat);}finally{dentro=false;}};
  c.askConfirm=o=>new Promise(ok=>a.tarjetas.push({o:copia(o),ok}));
  a.ui={vivo:()=>true,pinta:r=>a.dichos.push(r)};
  a.ultimo=()=>a.dichos[a.dichos.length-1];
  a.pide=f=>A.api.responde(f,a.ui);
  a.responde=async si=>{const n=a.dichos.length,t=a.tarjetas.pop();assert(t,'sin tarjeta');t.ok(si);await hasta(()=>a.dichos.length>n,'respuesta');await pausa(30);};
  a.fila=n=>a.st.current.expenses.find(e=>e.id===uuid(n));
  a.boton=()=>{const e=a.ultimo().extra;assert(e&&e.props['data-testid']==='asist-deshacer','sin Deshacer');return e;};
  a.deshaz=async()=>{const b=a.boton(),n=a.dichos.length;b.props.onClick();b.props.onClick();await hasta(()=>a.dichos.length>n,'deshecho');await pausa(30);assert.equal(a.dichos.length,n+1,'dos toques, un solo Deshacer');};
  return a;
}
const txt=k=>{const x=vm.runInContext('t('+JSON.stringify(k)+')',c);assert(x&&x!==k,k);return x;};
const checka=async(n,fn)=>{await fn();checks++;console.log('PASS '+n);};
// Lo que sella 'set' en cada edición (marcas para la nube) no es contenido de la cartera.
const difiere=(antes,ahora)=>[...new Set([...Object.keys(antes),...Object.keys(ahora)])].filter(k=>k[0]!=='_'&&JSON.stringify(antes[k])!==JSON.stringify(ahora[k])).sort();
const filasTocadas=(antes,ahora)=>{assert.equal(ahora.expenses.length,antes.expenses.length);return ahora.expenses.filter((e,i)=>JSON.stringify(copia(e))!==JSON.stringify(copia(antes.expenses[i]))).map(e=>e.id);};
const toca=(a,fn)=>a.set(s=>fn(copia(s)));
const cambia=(n,mas)=>s=>{Object.assign(s.expenses.find(e=>e.id===uuid(n)),mas);return s;};
const ORDENES=[['el cargo de 25 es la piscina',PISCINA],['el agua ya llegó, es el de 112',AIGUES],['pon el cargo de 60 en ropa',TIENDA],['el cargo de 150 es la cuota del coche',COCHE]];

await checka('ejecutor: pedir no escribe, y «No» deja el estado y la nube intactos',async()=>{
  for(const [f] of ORDENES){const a=await app(),s=a.st.current;assert.equal(a.pide(f),true);await pausa(20);
    assert.equal(a.tarjetas.length,1,f);assert.equal(a.st.current,s,f);assert.equal(a.tarjetas[0].o.title,txt('as_hago'));
    assert(a.tarjetas[0].o.points.length&&a.tarjetas[0].o.points.every(p=>p.length===2&&p.every(q=>typeof q==='string'&&q&&!/^as_/.test(q))),f);
    await a.responde(false);assert.equal(a.st.current,s,f);assert.deepEqual(nube,[],f);assert.equal(a.ultimo().phrase,txt('as_negacion'));}
  const a=await app();assert.equal(a.pide('hola'),false);assert.equal(a.dichos.length+a.tarjetas.length,0);});
await checka('ejecutor: «Sí» a un recibo toca solo ese cargo y ese recibo, y Deshacer lo devuelve',async()=>{
  for(const [f,n,fijo] of [['el cargo de 25 es la piscina',PISCINA,'p25'],['el agua ya llegó, es el de 112',AIGUES,'ag']]){
    const a=await app(),antes=a.st.current;a.pide(f);await a.responde(true);assert.equal(a.ultimo().phrase,txt('as_hecho'),f);
    const s=a.st.current,i=s.fixed.findIndex(x=>x.id===fijo);assert.deepEqual(filasTocadas(antes,s),[uuid(n)],f);assert.equal(a.fila(n).reciboId,fijo);
    assert.equal(c.fixedPaymentState(s,s.fixed[i],2026,12,8).paid,true);s.fixed.forEach((x,j)=>{if(j!==i)assert.deepEqual(copia(x),copia(antes.fixed[j]));});
    assert(nube.length>0&&nube.every(([m,e])=>m==='setExpenseRecibo'&&e.id===uuid(n)),f);assert.equal(nube[nube.length-1][1].reciboId,fijo);
    const subidas=nube.length;await a.deshaz();assert.equal(a.ultimo().phrase,txt('as_deshecho'),f);
    assert.equal(c.fixedPaymentState(a.st.current,a.st.current.fixed[i],2026,12,8).paid,false,f);assert(!a.fila(n).reciboId,f);
    assert.equal(nube.length,subidas+1,f);assert(!nube[subidas][1].reciboId,f);}});
await checka('ejecutor: Deshacer no pisa un enlace que ya es otro, ni la cartera de otro dueño',async()=>{
  for(const cambio of [s=>Object.assign(s,{_historyOwner:'otro-sintetico'}),s=>api.aplicaEnlace(s,propone('el cargo de 25 es la piscina de 40',s).args).state]){
    const a=await app();a.pide('el cargo de 25 es la piscina');await a.responde(true);const b=a.boton();
    toca(a,cambio);await pausa(30);const s=a.st.current,subidas=nube.length,n=a.dichos.length;b.props.onClick();await hasta(()=>a.dichos.length>n,'respuesta');
    assert.equal(a.ultimo().phrase,txt('as_ha_cambiado'));assert.equal(a.st.current,s);assert.equal(nube.length,subidas);}});
await checka('ejecutor: pasar de un recibo a otro no ofrece Deshacer',async()=>{
  const a=await app();a.pide('el cargo de 25 es la piscina');await a.responde(true);a.pide('el cargo de 25 es la piscina de 40');await a.responde(true);
  assert.equal(a.fila(PISCINA).reciboId,'p40');assert(!a.ultimo().extra);});
await checka('ejecutor: «Sí» a una categoría cambia la fila y los hermanos enseñados, con el setCat de la app',async()=>{
  const a=await app(),antes=a.st.current;a.pide('pon el cargo de 60 en ropa');await a.responde(true);assert.equal(a.ultimo().phrase,txt('as_hecho'));assert(!a.ultimo().extra);
  assert.deepEqual(filasTocadas(antes,a.st.current).sort(),[uuid(TIENDA),uuid(TIENDA_VIEJA)].sort());
  for(const n of [TIENDA,TIENDA_VIEJA]) assert.equal(a.fila(n).category,'ropa');
  assert.deepEqual(difiere(antes,a.st.current),['catOverrides','catRules','expenses']);
  assert.deepEqual(nube.map(x=>[x[0],x[1].id]),[['setExpenseCat',uuid(TIENDA)]]);});
await checka('ejecutor: «Sí» a una cuota marca solo ese cargo',async()=>{
  const a=await app(),antes=a.st.current;a.pide('el cargo de 150 es la cuota del coche');await a.responde(true);assert.equal(a.ultimo().phrase,txt('as_hecho'));assert(!a.ultimo().extra);
  assert.deepEqual(filasTocadas(antes,a.st.current),[uuid(COCHE)]);assert.equal(a.fila(COCHE).debtId,'dc');
  assert.deepEqual(nube.map(x=>[x[0],x[1].id,x[1].debtId]),[['setExpenseDeuda',uuid(COCHE),'dc']]);});
await checka('ejecutor: si algo cambia con la tarjeta abierta, «Sí» no escribe ni sube',async()=>{
  for(const [f,n] of ORDENES) for(const [q,fn] of [['importe',cambia(n,{amount:26})],['categoría',cambia(n,{category:'ocio'})],['borrado',s=>{s.expenses=s.expenses.filter(e=>e.id!==uuid(n));return s;}],['dueño',s=>Object.assign(s,{_historyOwner:'otro-sintetico'})]]){
    const a=await app();a.pide(f);toca(a,fn);await pausa(30);const s=a.st.current;
    await a.responde(true);assert.equal(a.ultimo().phrase,txt('as_ha_cambiado'),f+' · '+q);assert.equal(a.st.current,s,f+' · '+q);assert.deepEqual(nube,[],f+' · '+q);}});
/* La carrera de 'setCat': trae su propio 'set', y la comprobación va en otro justo antes. Se mete el
   cambio en cada hueco posible alrededor del «Sí» y con las tres prioridades de React, y se mira el
   estado que RECIBE el updater de setCat: si en alguno la propuesta ya no valía, escribió sobre otra cosa. */
await checka('ejecutor: ningún cambio se cuela entre la comprobación y lo que escribe setCat',async()=>{
  const micro=n=>async()=>{for(let i=0;i<n;i++)await null;},cuando=[['antes',null],...[0,1,3].map(n=>['micro'+n,micro(n)]),...[0,16].map(n=>['ms'+n,()=>pausa(n)])];
  const como={normal:(a,fn)=>toca(a,fn),sincrono:(a,fn)=>ReactDOM.flushSync(()=>toca(a,fn)),transicion:(a,fn)=>React.startTransition(()=>toca(a,fn))};
  const que={categoria:cambia(TIENDA,{category:'ocio'}),hermano:s=>{s.expenses.push(fila(70,'2026-12-06',9,'TIENDA EJEMPLO'));return s;},duenyo:s=>Object.assign(s,{_historyOwner:'otro-sintetico'}),baja:s=>{s.expenses=s.expenses.filter(e=>e.id!==uuid(TIENDA));return s;}};
  let escritos=0,parados=0;
  for(const [m,esp] of cuando) for(const p in como) for(const q in que){
    const caso=[m,p,q].join(' · '),a=await app(),prop=propone('pon el cargo de 60 en ropa',a.st.current);a.pide('pon el cargo de 60 en ropa');
    const t=a.tarjetas.pop();let puesto;
    if(!esp){como[p](a,que[q]);t.ok(true);}else{t.ok(true);puesto=esp().then(()=>como[p](a,que[q]));}
    await puesto;await hasta(()=>a.dichos.length,caso);await pausa(25);
    for(const s of a.vistosPorSetCat) assert(s._historyOwner==='duenyo-sintetico'&&api.vigente(prop,s,AHORA),'setCat escribió sobre un estado que ya no era el de la tarjeta: '+caso);
    if(a.vistosPorSetCat.length){escritos++;assert.equal(a.ultimo().phrase,txt('as_hecho'),'escribió y dijo que no: '+caso);assert.equal(nube.length,1,caso);}else{parados++;assert.deepEqual(nube,[],caso);assert.equal(a.ultimo().phrase,txt('as_ha_cambiado'),caso);}
    assert.notEqual(a.st.current.expenses.find(e=>e.id===uuid(70))?.category,'ropa',caso);}
  assert(escritos>0&&parados>0,'el banco tiene que dar los dos desenlaces: '+escritos+'/'+parados);});
await checka('ejecutor: si la ficha está ocupada o Gastos no está montado, no dice «Hecho»',async()=>{
  const a=await app(),s=a.st.current;a.pendiente.current[uuid(TIENDA)]=true;a.pide('pon el cargo de 60 en ropa');await a.responde(true);
  assert.equal(a.ultimo().phrase,txt('as_ha_cambiado'));assert.equal(a.st.current,s);assert.deepEqual(nube,[]);
  A.setCat=null;a.pide('pon el cargo de 60 en ropa');assert.equal(a.tarjetas.length,0);assert.equal(a.ultimo().phrase,txt('as_fuera'));});
await checka('ejecutor: con React ocupado sube lo que se escribió, no un cálculo aparte',async()=>{
  const a=await app();a.pide('el cargo de 25 es la piscina');const t=a.tarjetas.pop();
  toca(a,cambia(CAFE1,{note:'nota sintetica'}));t.ok(true);await hasta(()=>a.dichos.length,'respuesta');await pausa(30);
  assert.equal(a.ultimo().phrase,txt('as_hecho'));assert.equal(a.fila(CAFE1).note,'nota sintetica');assert.equal(a.fila(PISCINA).reciboId,'p25');assert.equal(nube[0][1].reciboId,'p25');});
await checka('ejecutor: si React no llega a tiempo, lo que se contestó «no tocado» no se escribe después',async()=>{
  const a=await app(),set=A.set;let tarde;A.set=u=>{tarde=u;};a.pide('el cargo de 25 es la piscina');a.tarjetas.pop().ok(true);await hasta(()=>a.dichos.length,'respuesta');
  assert.equal(a.ultimo().phrase,txt('as_ha_cambiado'));const s=a.st.current;set(tarde);await pausa(30);assert.equal(a.st.current,s);assert.deepEqual(nube,[]);});
await checka('ejecutor: una opción propone, y si ha caducado no abre tarjeta',async()=>{
  const a=await app();a.pide('pon el cargo de 3 en ocio');const bs=a.ultimo().extra.hijos[0];assert.equal(bs.length,2);assert.equal(a.tarjetas.length,0);
  bs[1].props.onClick();assert.equal(a.tarjetas.length,1);await a.responde(true);assert.equal(a.fila(CAFE1).category,'ocio');assert.equal(a.fila(CAFE2).category,'bares');
  toca(a,cambia(CAFE2,{amount:3.95}));await pausa(30);bs[0].props.onClick();assert.equal(a.tarjetas.length,0);assert.equal(a.ultimo().phrase,txt('as_ha_cambiado'));});
await checka('ejecutor: traspaso y efectivo abren la tarjeta de la app y aquí no se escribe nada',async()=>{
  const a=await app(),s=a.st.current,x=a.fila(CAJERO);a.pide('el cargo de 80 es una retirada de efectivo');
  const puede=c.canRecognizeWithdrawal(x,s)&&c.canRecognizeWithdrawal(x);
  assert.deepEqual(a.retiradas,puede?[uuid(CAJERO)]:[]);assert.equal(a.ultimo().phrase,txt(puede?'as_tarjeta':'as_ha_cambiado'));
  const p=pide('el cargo de 2.700 es un traspaso',s);a.pide('el cargo de 2.700 es un traspaso');assert.deepEqual(a.propios,p.propuesta?[uuid(SALE)]:[]);
  await pausa(30);assert.equal(a.tarjetas.length,0);assert.equal(a.st.current,s);assert.deepEqual(nube,[]);assert.equal(a.vistosPorSetCat.length,0);});
await checka('ejecutor: buscar pinta las filas y crear ofrece la pantalla, sin tarjeta',async()=>{
  const a=await app();a.pide('busca tienda');assert.equal(a.ultimo().extra.hijos[0].length,2);a.pide('crea un recibo');assert.equal(a.ultimo().action,'receipts');a.pide('crea una meta');assert(a.ultimo().extra&&a.ultimo().extra.props['data-testid']==='asist-cancelar');a.pide('cancelar');
  assert.equal(a.tarjetas.length,0);assert(a.dichos.every(d=>d.low===false));});
raiz.unmount();
console.log(checks+' checks OK');
