import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {authFragments,authWorld} from './helpers/auth-disposal-fixture.mjs';
import {scopeDependencies,scopeDataDependencies,mutateLogic,mutateData} from '../scripts/beta-source-code.mjs';
import {betaRevision} from '../scripts/beta-revisions.mjs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').replace(/\r\n/g,'\n');
// La conservación de106 se prueba en su fuente exacta; las unidades posteriores tienen guardas propias.
const historyCache=new Map(),history106=f=>{if(!historyCache.has(f))historyCache.set(f,execFileSync('git',['show','d89937ab33fc8997a56133edd027dc66eaef7d81:'+f],{encoding:'utf8',maxBuffer:8e6}));return historyCache.get(f);};
const old=f=>execFileSync('git',['show','ad3a92adb855c47ac8ee3bc8b8d1552418fdda19:'+f],{encoding:'utf8',maxBuffer:8e6});
const core=read('src/modules/00-core.js'),app=read('src/modules/11-app-main.js');
const parts=authFragments(core,app),before=authFragments(old('src/modules/00-core.js'),old('src/modules/11-app-main.js'));
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const session=id=>({user:{id}});
// Ningún callback convertido usa this/arguments/new.target ni devuelve el retorno del consumidor.
for(const p of [before,parts]){
 let callback,removed=0;
 const sub={unsubscribe(){assert.equal(this,sub);removed++;}};
 const client={auth:{onAuthStateChange(cb){callback=cb;return {data:{subscription:sub}};}}};
 const c=new Function('sb','return {'+p.method+'};')(client),calls=[];
 const off=c.onAuth((s,ev)=>{calls.push([s,ev]);return Promise.resolve('ignored');});
 assert.equal(callback.call({syntheticReceiver:true},'INITIAL_SESSION',session('A')),undefined);
 assert.deepEqual(calls,[[session('A'),'INITIAL_SESSION']]);assert.equal(off(),undefined);assert.equal(removed,1);
 const failure=Error('registration');client.auth.onAuthStateChange=()=>{throw failure;};assert.throws(()=>c.onAuth(()=>{}),e=>e===failure);
 const bad={get data(){throw failure;}},lazy=new Function('sb','return {'+p.method+'};')({auth:{onAuthStateChange(){return bad;}}});
 const cleanup=lazy.onAuth(()=>{});assert.throws(()=>cleanup(),e=>e===failure); // lectura de data sigue diferida
}
// mcBootReady REAL es void y contiene todas sus operaciones dentro de try/catch.
const a=core.indexOf('function mcBootReady(){'),b=core.indexOf('/* EJE DE UN GESTO:',a),bootSource=core.slice(a,b);
const bootFor=window=>new Function('window','Event',bootSource+'; return mcBootReady;')(window,Event);
const failure=Error('synthetic boot');
const getter={get __mcBootReady(){throw failure;}},setter={get __mcBootReady(){return false;},set __mcBootReady(v){throw failure;}};
for(const w of [getter,setter,{dispatchEvent(){throw failure;}},{__mcBootReady:true}])assert.equal(bootFor(w)(),undefined);
let emitted=0;const window={dispatchEvent(e){assert.equal(e.type,'mc-boot-ready');emitted++;}},ready=bootFor(window);assert.equal(ready(),undefined);ready();assert.equal(emitted,1);
// Compara trazas y referencias de la representación anterior y la compacta, con sesiones planas SDK.
async function run(p,{offline=false,navThrows=false,disposed=false,result='A',reject=false}={}){
 const w=authWorld(p,{offline});if(navThrows)Object.defineProperty(w.env.navigator,'onLine',{get(){throw failure;}});
 const off=w.mount();if(disposed)off();w.sessions[0][reject?'reject':'resolve'](reject?failure:result===null?null:session(result));await flush();w.idle();w.fireTimers();
 for(const [ev,s]of [['INITIAL_SESSION',session('A')],['TOKEN_REFRESHED',session('A')],['SIGNED_IN',session('B')],['SIGNED_OUT',null],['PASSWORD_RECOVERY',session('B')]])w.event(ev,s,true);
 off();return {trace:w.trace,ref:w.env.sessionRef.current,removed:w.removed,timers:w.timers.size,live:w.live.size};
}
// Desde la 4.26.172 (PR297) desmontar suelta también la sesión de trabajo (`sessionRef`): un vuelo que termina tras el cleanup ya no conserva autoridad para releer ni escribir.
// Es el único cambio a propósito frente a la representación de la 106: la traza, los timers y los transportes siguen idénticos.
for(const cfg of [{},{offline:true},{navThrows:true},{disposed:true},{disposed:true,reject:true},{reject:true},{result:null}])assert.deepEqual(await run(parts,cfg),{...await run(before,cfg),ref:null},JSON.stringify(cfg));
const reader=f=>read(f),scope=JSON.parse(read('scripts/beta-sources.json'))['inc-0710-auth-disposal'],revision=betaRevision('inc-0710-auth-disposal',reader).web;
let fns=0,data=0;for(const f of scopeDependencies(scope,reader)){assert.notEqual(betaRevision('inc-0710-auth-disposal',x=>x===f.file?mutateLogic(read(x),f):read(x)).web,revision,f.name);fns++;}
for(const d of scopeDataDependencies(scope,reader)){assert.notEqual(betaRevision('inc-0710-auth-disposal',x=>x===d.file?mutateData(read(x),d):read(x)).web,revision,d.name);data++;}
// 405: cinco funciones de saldo leido y un dato ENT; se comprueban todos con sus mutantes.
assert.equal(fns,170,'las 41 del saque del cajero que lee el `set` (25/12: saquesAlDia y el saldo que se ve), las siete funciones originales, estadoSinIngestToken (4.26.252, SEG-08: el efecto de auth la llama al salir o cambiar de cuenta), la unión de historial transitiva del escritor, el cierre del emparejado automático (130), el de las compras idénticas (135), el de Metas a tres vías (141) y el de las colas de absorción FIN-17 y la preferencia BOOK/signo de referencia (143: obConfirmedStorageKey, preferBookedExpenses, obBookedPreferenceKey, obPolarity; FIN-19, 4.26.160: expenseDeletionKey, expenseUnknownDeletionMatches, expenseKnownIdentity; 172, PR297: planSyncClear, que el cleanup de la sesión llama, y planSyncEditState, planSyncStore y planSyncRecords, que llaman el set de App y el guardado; 191, PR319: expenseRenameKey, que expenseIsTombstoned llama; 201, PR332: manualBalanceCommit y las cinco que llama, accRole y saldoLoMandaPuenteNativo, que planSyncEditState llama ahora; y el token MANUAL_BALANCE_INTENT; cartera compartida (P2, 03/12): mcDataUid, mcDataUidDe y mcDatosMapa, por los que la nube decide de quién son los datos; mcIsoDe (300), que inicioDeMesMs y madridYmdParts llaman; y las trece de otra cuenta en el mismo móvil (s26d): mcBaseSalida al salir, mcApartarSiAjeno al entrar y las once que esta arrastra; y las tres de la sesión cerrada (347): mcSesionVista, mcSesionMarca y mcSesionDe; y goalSyncKeepEqual (350), con la que la primera lectura deja el objeto de antes en lo que no cambia)');assert.equal(data,58,'los nueve del mismo saldo (25/12), y el token de edición PLAN_EDIT_INTENT (172) más los dos símbolos de la lectura manual (201, PR332) y los tres del uid de datos: MC_DATOS_KEY, MC_DATOS_CLIENTE y MC_UUID_RE (P2); y la copia apartada y lo que no sube: MC_APARTADO_SUFIJO, ESTADO3_FUERA y ESTADO3_AJUSTES_FUERA (s26d); y los dos de la sesión cerrada: _saliendo y _haySesion (347); y la memoria de filas ya convertidas, _expRowLista (350)');
const notes=JSON.parse(history106('src/data/release-notes.json')),oldNotes=JSON.parse(old('src/data/release-notes.json'));
// La unidad106 añade una sola nota y alcance; el histórico102 conserva todos sus datos.
assert.equal(notes[0].v,'4.26.106');assert.deepEqual(notes[0].tandas.map(g=>g.id),['inc-0810-dashboard-recents-memo']);
assert.deepEqual(notes.slice(1),oldNotes);
const reg=JSON.parse(history106('scripts/beta-sources.json')),oldReg=JSON.parse(old('scripts/beta-sources.json'));
const expectedReg=structuredClone(oldReg);
expectedReg['inc-0810-dashboard-recents-memo']=reg['inc-0810-dashboard-recents-memo'];
assert.deepEqual(reg,expectedReg,'solo alcance nuevo de106; todos los alcances y auditorías anteriores intactos');
assert.equal(reg['inc-0810-dashboard-recents-memo'].web.length,19);
assert.equal(reg['inc-0810-dashboard-recents-memo'].unidades,true);
for(const key of ['historial','auditoria','codigosCompatibles','compatibilidadGit'])assert.equal(reg['inc-0810-dashboard-recents-memo'][key],undefined,'sin heredar '+key);
assert.notEqual(betaRevision('inc-0710-auth-disposal',reader).codigo,betaRevision('inc-0710-auth-disposal',old,undefined,JSON.parse(old('scripts/beta-sources.json'))['inc-0710-auth-disposal']).codigo);
console.log('✓ fit102: retornos/receiver/excepciones diferidas, boot real sin throw, trazas equivalentes;7funciones/9datos e histórico de notas/registro intacto salvo unidad106 declarada; identidad102 nueva');

// La promoción conserva también los controles107/108/110/113 de main en su fuente exacta,
// y fija el registro actual aprobado117 completo: ningún alcance nuevo entra por copia de HEAD.
{
const mainCache=new Map(),mainRead=f=>{if(!mainCache.has(f))mainCache.set(f,execFileSync('git',['show','4935a3051d54a726670aa0ec4eea00d5486fd1bb:'+f],{encoding:'utf8',maxBuffer:8e6}));return mainCache.get(f);};
const notes=JSON.parse(execFileSync('git',['show','d89937ab33fc8997a56133edd027dc66eaef7d81:src/data/release-notes.json'],{encoding:'utf8',maxBuffer:8e6})),oldNotes=JSON.parse(old('src/data/release-notes.json'));
// La unidad106 añade una sola nota y alcance; el histórico102 conserva todos sus datos.
assert.equal(notes[0].v,'4.26.106');assert.deepEqual(notes[0].tandas.map(g=>g.id),['inc-0810-dashboard-recents-memo']);
assert.deepEqual(notes.slice(1),oldNotes);
const reg=JSON.parse(mainRead('scripts/beta-sources.json')),oldReg=JSON.parse(execFileSync('git',['show','5c8126fff35630cad826b23f1022d68241de6d8a:scripts/beta-sources.json'],{encoding:'utf8',maxBuffer:8e6}));
const expectedReg=structuredClone(oldReg);
for(const id of ['inc-0210-03-gastos-periodo','feature-0310-01-movilidad','inc-0310-gastos-sin-limite'])expectedReg[id].web.push({file:'src/modules/08-motor-bank.js',function:'madridYmdParts'},{file:'src/modules/08-motor-bank.js',data:'_mcMadridYmdFmt'});
// El registro anterior y los tres alcances nuevos se anclan a commits fijos; nunca copiamos expectativas del registro bajo prueba.
const mainReg=JSON.parse(execFileSync('git',['show','2b8d5e3d86eed3271bff82244fb065673f3ccf95:scripts/beta-sources.json'],{encoding:'utf8',maxBuffer:8e6}));
for(const id of ['inc-0710-gastos-mes-madrid','inc-0710-appstate-listener-cleanup','inc-0710-banknotif-cleanup','inc-0710-auth-disposal','inc-0810-dashboard-recents-memo'])expectedReg[id]=mainReg[id];
for(const key of ['inc-0310-01-meta-regla','inc-0310-broker-resultados']){
 const expected=expectedReg[key];
 if(key==='inc-0310-01-meta-regla')expected.web.push(...['reservaRuleSame','editReservaRule'].map(name=>({file:'src/modules/08-motor-bank.js',function:name})));
 if(key==='inc-0310-broker-resultados'){
  const at=expected.web.findIndex(s=>s.file==='src/modules/02-ui-shared.js'&&s.data==='_mcBackStack');assert.ok(at>=0,'ancla histórica del controlador');
  expected.web.splice(at,0,
   ...['_mcBackSlot','_mcBackSame','_mcBackSchedule','_mcBackAdd','_mcBackDrop','_mcBackArm','_mcBackConsume','_mcBackFlush'].map(name=>({file:'src/modules/02-ui-shared.js',function:name})),
   ...['_mcBackHistory','_mcBackPending','_mcBackAt','_mcBackScheduled','_mcBackTurn','_mcBackNext','_mcBackOwner'].map(name=>({file:'src/modules/02-ui-shared.js',data:name})));
 }
}
const liveReg=JSON.parse(read('scripts/beta-sources.json'));
const selected=f=>execFileSync('git',['show','6ff7ea2e3abcf1501e355cfcca13a16c14752755:'+f],{encoding:'utf8',maxBuffer:8e6}),selectedReg=JSON.parse(selected('scripts/beta-sources.json'));
for(const [id,codigo,web]of [
 ['inc-0810-nav-indicator','8b644a448f776abfcc21e55bd8acf8847aad84a9f75a5bdb83b4a25d4cd933d5','dedbc947435fa355ba649412debdd8db9088a0a3ecaa2882fb4b99c6b39b373d'],
 ['inc-0810-metas-editar-regla','d2b3e32be047450e3467da377120e721a8db89d09230d17ea15d54afc32dbe1d','84c832707f16ecbe5099f9dc889bae4ae81bccc7269d1cb49685add3bb16e975'],
 ['inc-0810-backclose-handover','a14e101c0e2ce2e8a778e26df1e342bff2e417e5037c6def254a41696e441aed','05048c3b8ea28237cefc7a17baa5d5c33e2d033e04b2b87efbb429e9d347c089'],
]){
 expectedReg[id]=selectedReg[id];
 // Sólo la edición de regla cambió en beta: su contrato selectivo sigue fijado; las otras identidades vigilan HEAD.
 // La 124 cambia un comentario dentro del tramo de la barra que vigila el indicador (Plan ya no pone `mc-touch-own`):
 // su huella viva se declara de nuevo. Que solo cambia ese comentario lo prueba Catálogo124 de beta-sources.
 // La 129 (limpieza) borra `tabOrderState` y la ancla pasa a `const tabIds = tabOrderOf(state);`: su huella viva se declara de nuevo.

 // La 143 añade `mcSandboxTransition` (banco de pruebas, PR 265) al cierre de lectores de backclose: su huella viva se declara de nuevo.
 // La 140 toca `_mcBackCloseNative`, `_mcBackInitOnce`, `useEdgePageClose` (atrás con teclado abierto, PR 248) y `useSheetSwipe` (el velo baja con la hoja): su huella viva se declara de nuevo; el ancla beta fija de abajo no se toca.
 // La 164 (PR 295) acota a [0,1] el progreso del asentado del track de pestañas (`easeTrack` en App) que vigila el indicador: su huella viva se declara de nuevo.
 // La 172 añade `goInversiones` en App, junto a `goTabTop` y dentro del tramo de pestañas que vigila el indicador («Abrir en Cartera ›» de la fila gris de Inversiones): su huella viva se declara de nuevo.
 // La 175 toca el swipe de App (el asa de ordenar de Gastos pide solo el vertical con data-noswipe="y"), que lee nav-indicator: su huella viva se declara de nuevo; la tanda está aprobada.
 // La 189 toca el enlace «Abrir en Plan ›» de Gastos en App (`onGoPlan` pasa el `debtId`, dentro del tramo de pestañas que vigila el indicador): su huella viva se declara de nuevo; la tanda está aprobada.
 // La 197 toca `onPageScroll` en App (la barra escondida ya no reaparece sola cuando Gastos carga más filas y recoloca el scroll), que lee nav-indicator: su huella viva se declara de nuevo; la tanda está aprobada.
 // La 211 (PR 347) pasa el velo de las hojas a `.v4-sheet-back::before` y amplía la línea de reduced-motion que ancla nav-indicator, y `useSheetSwipe` (runClose) congela la opacidad del velo: la huella viva de nav-indicator se declara de nuevo; la tanda está aprobada.
 // La 214 (vídeo 8/11) hace que el atrás del alta de recibos (`stepBack` de BillsAddWizard) baje la hoja en el primer paso en vez de desmontarla: la huella viva de backclose-handover se declara de nuevo.
 // La 218 (N8) monta la barra de abajo con `BarraFuera` y le pone `botnav-bills` con Tus recibos abierto (va a <body> para verse encima, sin esconderse): la huella viva de nav-indicator se declara de nuevo.
 // La 233 traduce el `aria-label` de la barra de abajo (`t("nav_aria")` en vez de «Navegación» fijo), dentro del tramo de App que vigila el indicador: la huella viva de nav-indicator se declara de nuevo; la tanda está aprobada y ya no está en el panel.
 // La 235 quita del swipe de App el `soloX` del asa de Gastos (`data-noswipe="y"`): el asa se fue y Gastos ordena con pulsación larga, que se queda el dedo desde la propia lista. Lee nav-indicator: su huella viva se declara de nuevo.
 // La ronda E2 quita de App `syncPageTouchAction` y sus llamadas (en `onPageScroll`, `goTabTop` y tras cada commit): la clase `mc-touch-own` no se ponía nunca y leer el scroll forzaba una maquetación por commit. Está en el tramo de pestañas que vigila el indicador: la huella viva de nav-indicator se declara de nuevo.
 // La 273 cambia `.v4-debt-card.v4-foco::after` por `.rpt-row.v4-foco::after` en la línea de reduced-motion que ancla nav-indicator (el borde menta del salto a una deuda colgaba de una clase que ya no se pinta): la huella viva de nav-indicator se declara de nuevo; la tanda está aprobada.
 // La 281 integra los arreglos de iPad (ios/pwa-safari 790acd6c3): en pantalla ancha la app y la barra de abajo van en la columna de 520 px y el gesto de Ajustes mide en px sobre ella, dentro del tramo de App que vigila el indicador: la huella viva de nav-indicator se declara de nuevo.
 // La 287 integra ios/pulido-fluidez (7af352815): en iOS el carrusel asienta con `el.animate`, las franjas `.mc-margen` alimentan el gesto de pestañas y el de Ajustes y la barra oculta va con `translate3d`, dentro del tramo de App y del CSS que vigila el indicador: la huella viva de nav-indicator se declara de nuevo; y como esos tramos llaman a `mcIsIOS`, el alcance suma `mcIsIOS` y `_mcIOS` (se declara otra vez), y como el asiento del carrusel llama a `mcMuelle`, también `mcMuelle`, `_mcMuelleCache` y `_mcLinearOk` (y otra más).
 // ios/movimiento-apple (08/12) da a iOS el muelle de Apple: el asiento del carrusel sale con la velocidad del dedo (`velSuelta`, `mcMuelle`), la barra oculta se funde con `opacity` y Ajustes y el perfil dejan de interpolar sombra y radio, dentro del tramo de App y del CSS que vigila el indicador: la huella viva de nav-indicator se declara de nuevo.
 // La 289 integra ios/barra-safe-area (1c1619800): en iPhone la barra de abajo va pegada al borde, con CSS bajo `html.mc-ios` dentro del tramo que vigila el indicador (Android igual): la huella viva de nav-indicator se declara de nuevo.
 // La tableta a lo ancho (22/12) cambia dos líneas de lo que vigila el indicador: `.botnav-bills` mide `var(--col)` (520 px en móvil, todo el ancho con `mc-ancho`) y el umbral del swipe de App usa `mcAnchoGesto(w)` (en móvil, el mismo `w`): la huella viva de nav-indicator se declara de nuevo.
 // La 321 (23/12) hace que la barra de abajo vuelva en Plan al subir un poco y saca el tutorial a `src/lazy/tour.js`, dentro del tramo de App y del CSS que vigila el indicador: la huella viva de nav-indicator se declara de nuevo.
 // La 344 (23/12) añade `goGastosMovs` en App, junto a `goTabTop` y dentro del tramo de pestañas que vigila el indicador (Gastos se queda en la sección que se dejó y las puertas que vienen a ver movimientos lo dicen): es la única unidad que se mueve; la huella viva de nav-indicator se declara de nuevo.
 // La 347 (24/12) pone Escape en el ordenador justo después del `backButton` de Android, dentro del trozo de App que vigila el relevo del «atrás»: es la única unidad que se mueve; la huella viva de backclose-handover se declara de nuevo.
 // «Conoce Fuvy» con la ardilla (25/12) retira el recorrido viejo y con él la excepción de `.tour-wrap` en el Escape del ordenador, dentro del trozo de App que vigila el relevo del «atrás»: es la única línea que se mueve; la huella viva de backclose-handover se declara de nuevo.
 // La 288 (26/12) pega el carrusel al dedo fuera de iOS (umbral de ~12 px si va de lado, muelle al soltar y un toque lo para), dentro del tramo de gestos de App que vigila el indicador; la barra y la ola no cambian: la huella viva de nav-indicator se declara de nuevo.
 // La 389 (26/12) quita el temblor al pasar de pestaña: el muelle de `asentarTrack` sale de lo último pintado, acelera poco a poco y acaba de píxel en píxel, dentro del tramo de gestos de App que vigila el indicador; la barra y la ola no cambian: la huella viva de nav-indicator se declara de nuevo.
 // La 390 (26/12) hace que Ajustes salga con la velocidad del dedo (`asentarCajon`) y que el carrusel no vuelva a acelerar al soltar, con un muelle común (`muelleDesde`), dentro del tramo de gestos de App que vigila el indicador; la barra y la ola no cambian: la huella viva de nav-indicator se declara de nuevo.
 // La 391 (26/12) hace que el perfil se abra y se cierre pegado al dedo y siga a su velocidad al soltar, dentro del tramo de gestos de App que vigila el indicador; la barra y la ola no cambian: la huella viva de nav-indicator se declara de nuevo.
 // La 392 (26/12) cambia el muelle común (`muelleDesde`) por una frenada: al soltar, la página afloja desde el primer fotograma en vez de ir un tramo a velocidad fija, dentro del tramo de gestos de App que vigila el indicador; la barra y la ola no cambian: la huella viva de nav-indicator se declara de nuevo.
 // La 404 (01/01/2027) deja el arrastre entre páginas al desplazamiento propio de Android (`carrusel-android.js`) y afina el del navegador, dentro del tramo de gestos de App que vigila el indicador; la barra sigue escondida con Ajustes abierto solo en Android y sale con la hoja de recibos: la huella viva de nav-indicator se declara de nuevo.
 const vivo=id==='inc-0810-nav-indicator'?{web:'a7bd6c2e91351cc19ac8cddae26752d00f8e503b1da3f40ed1ddd3dab75e79b5',codigo:'1a11ea61a04bd99c9c6ab87e46e48102fdaed0e9c9f43de0230b87c787190acb'}:id==='inc-0810-backclose-handover'?{web:'cc0102cb44acb0d055a3982a876927c0acb197a4792258f777bd2ace3b2af58e',codigo:'843a271fe6b29cdec1fa3c0dd48176e3735b80960fc5f121f03a260255655e21'}:{web,codigo};
 assert.deepEqual(betaRevision(id,id==='inc-0810-metas-editar-regla'?mainRead:read,undefined,id==='inc-0810-metas-editar-regla'?reg[id]:liveReg[id]),vivo,id+': identidad aprobada, histórica sólo para edición de regla');
 assert.deepEqual(betaRevision(id,selected,undefined,selectedReg[id]),{web,codigo},id+': ancla beta fija aprobada');
 for(const key of ['historial','auditoria','codigosCompatibles','compatibilidadGit'])assert.equal(reg[id][key],undefined,id+': sin aprobación heredada '+key);
}
// Promoción selectiva 113 (10/10): entran Bienes completo y la gráfica de Inicio, y Recientes106 se reancla porque
// Inicio retira su delimitador. Se fijan por huella del descriptor de beta fde8d2d1, que no es ancestro de main y
// por eso no se puede leer con git show en la CI; cualquier otro alcance nuevo sigue rompiendo el deepEqual.
for(const [id,sha]of [
 ['inc-0810-dashboard-recents-memo','a5e117f636ed55239be6e67746db29c93b83abd6121fd97d441d23d716c872a4'],
 ['bienes-completo','e2d7b262bd967d217c05b733b323b6e3b8a35834307835ee5b4f2500494fa487'],
 ['inicio-grafica-vuelve','1ada700abc839b674a069d681a2324c5688c623e9e802964863fee166c1f2e9a'],
]){assert.equal(createHash('sha256').update(JSON.stringify(reg[id])).digest('hex'),sha,id+': descriptor exacto de beta113');expectedReg[id]=reg[id];}
assert.deepEqual(reg,expectedReg,'sólo los alcances nuevos 107/108/110 y los dos de la 113; cierres históricos explícitos y resto del registro intacto');
// Los tres cambios históricos son dependencias de lo aprobado, no tandas adicionales ni reutilización del OK antiguo.
// Desde la121 este cierre se lee de su fuente histórica (`mainRead`, con su registro), no de la viva: la de
// meta-regla vuelve a su identidad de entonces. Lo que la120 (ordinal en `keyOfExpense`) y la121 (guardado partido)
// le mueven a la fuente viva lo declaran Catálogo120 y Catálogo121 de beta-sources, con sus unidades.
for(const [id,codigo,web]of [
 ['inc-0310-01-meta-regla','9d7b6a271c9bd35c5db3639f5b679f6eb7f904c94429aa279a2793e0d89a8981','74a3f1fadd6c79f870bc3fbe27008065f6950e1dab0644be8dfa14475f8300aa'],
 ['inc-0310-broker-resultados','027baca86c47ba94e97a63ef8efe6a28eb7245f5f23dacad8423821cece278a8','8149f3d99d8be6aad6de5811f3aa0f737cd847cd5cc1b5353ecad394ee5c48ce'],
 ['inc-2709-13-fab-contorno','7d83273ce4d3cedc0980a5b89452594bba8d91c0e48211f853ede13e80c0f45b','78fbc4dc2e857c7a7a513ecb9f302feeaaf6f56ed47fb3030f26f3fdfbcd128c'],
]){
 const current=betaRevision(id,mainRead,undefined,reg[id]),previous=betaRevision(id,f=>execFileSync('git',['show','2b8d5e3d86eed3271bff82244fb065673f3ccf95:'+f],{encoding:'utf8',maxBuffer:8e6}),undefined,mainReg[id]);
 assert.deepEqual(current,{web,codigo},id+': cierre compartido revisado exacto');assert.notEqual(current.codigo,previous.codigo,id+': no heredar identidad anterior');
}
assert.equal(reg['inc-0810-dashboard-recents-memo'].web.length,19);
assert.equal(reg['inc-0810-dashboard-recents-memo'].unidades,true);
for(const key of ['historial','auditoria','codigosCompatibles','compatibilidadGit'])assert.equal(reg['inc-0810-dashboard-recents-memo'][key],undefined,'sin heredar '+key);
assert.notEqual(betaRevision('inc-0710-auth-disposal',mainRead,undefined,reg['inc-0710-auth-disposal']).codigo,betaRevision('inc-0710-auth-disposal',old,undefined,JSON.parse(old('scripts/beta-sources.json'))['inc-0710-auth-disposal']).codigo);
console.log('✓ fit102: retornos/receiver/excepciones diferidas, boot real sin throw, trazas equivalentes;7funciones/9datos, notas históricas106 intactas y registro con cierres107/108/110 explícitos; identidad102 nueva');

}
// La 235 (diseño): descriptor nuevo diseno-235 al final; crecen con el cierre de lectores los que leen `textSizeOf`, `accDaily` e
// `isEfectivoEnt`; y se reanclan, declarados en Catálogo235, inc-2909-03-retirada (segmentado de pago), gastos-v5-secciones (sin
// `GX_SECC_ICO`, que ya no existe), gastos-v5-ciclos-metas-inversiones (comentario CSS nuevo), bienes-completo (+ la cabecera con
// «Añadir») e inicio-patrimonio-flujos (+ `mcSinNada`); auditorias-233 deja `gestureAxis`, `GEST_LEAD` y `GEST_MAX` (solo los leía el asa).
// La 236 (16/11): descriptor nuevo remate-236 al final; crecen con el cierre de lectores los que leen el tope de la lectura
// sola del banco (`bankAuto*`, desde `cloud.bankSync`) y las cuotas en céntimos (`cuotasQueQuedan`); nueve reanclas declaradas en
// Catálogo236 (el remate de la 235 devuelve los iconos de sección, quita la tarjeta de origen y pasa la retirada a baldosa, con su
// bloque desde `retiradaEn`; Cartera pierde OrderableSections, `.edit-link` y el `label` de Inversiones).
// Cuarta vuelta: vibracion-r3 crece con el cierre de lectores (la ficha lee el catálogo de categorías).
// La 237 (17/11): descriptores nuevos diseno-237 y dinero-237 al final; crecen con el cierre de lectores los que leen el libro de
// avisos de TR (`recompensaDe`, `recompensasPendientes`… desde el saldo y el patrimonio), el casado de recibos por comercio
// (`fixedPaymentComercioDelRecibo`, `fixedPaymentNoAdeudo`) y la detección nueva de suscripciones; dos reanclas declaradas en
// Catálogo237 (gastos-v5-ciclos-metas-inversiones y auditorias-233 pasan al CSS nuevo de la fila de Gastos).
// La 238 (17/11): descriptor nuevo dinero-238 al final; crecen con el cierre de lectores los que leen quién carga el neto de un
// banco con dos cuentas de recibos (`paidNetDeCuenta`, `cuentaDelNetoDeBanco`, `llevaNetoDeBanco`); sin reanclas.
// La 239 (17/11): descriptor nuevo concepto-239 al final (Apuntar con el concepto a la vista) y dos reanclas declaradas en
// Catálogo239: el numérico de Apuntar pasa al pliegue (`.v4-ficha-kbfold`) en auditorias-233 y diseno-235.
// La 240 (18/11): descriptor nuevo diseno-240 al final (Deudas, Metas, Ajustes y Perfil) y una reancla declarada en Catálogo240:
// gastos-meses-letra-nombres cierra su bloque de la letra al final de los botones, sin la frase «Agranda toda la app.».
// La 241 (18/11): descriptor nuevo teclado-241 al final (Apuntar con el teclado del móvil de verdad), sin reanclas.
// La 240 (ronda recibos, 18/11): lo pendiente de `totals` pasa a la regla del saldo (`fijoCobrado`): se reanclan las dos unidades
// que vigilaban esa línea (recibo-vinculo-saldo, desde `bpMes`, y plan-recibos-t4) e inc-0210-01-plan-cuota crece con el cierre
// de lectores (`cuentaDelNetoDeBanco`, que lee `lecturaDeSusRecibos`).
// La 240 (18/11, saldos): sin descriptor nuevo; crecen con el cierre de lectores los que recorren «¿Te llega?» (`cuentaDelNetoDeBanco`,
// la lectura de la cuenta que carga los recibos) y los que leen la foto de Hogar (`saldoCuentaMostrada` y su cadena), el cierre de
// mes (`gastoDelCierre`) y resolver un posible repetido (`saldoTrasResolverRepetido`); sin reanclas.
// Integración 240-dinero (recibos + saldos): el mismo cierre de lectores sobre las dos, más el cierre con la regla vieja
// (`cierreConReglaVieja`), la marca que sigue al `value` (`conValor`) y el sobre de efectivo (`gastoDelSobre`, `expenseSaleDelSaldo`).
// Revisión de 240-dinero: la marca sigue al `value` también al conservar lo pintado y en el saque (`conValor`, `ponValor`) y el
// redondeo de «son distintos» va a la posición (`compraDeRecompensa`).
// Segunda vuelta: el Deshacer de Plan › Recibos repone con la marca (`reponerBases`), y el puente de TR marca sin hora.
// La 242 (18/11): integra 240-dinero sobre la 241: descriptor nuevo dinero-242 al final, el cierre de lectores de las dos rondas
// sobre el registro de la 241 y dos reanclas declaradas en Catálogo242 (recibo-vinculo-saldo y plan-recibos-t4, lo pendiente de `totals`).
// La 243 (18/11): descriptor nuevo beta-243 al final (actualización con checksum, anti-iframe, Trade Republic que vuelve solo,
// la CSP y la privacidad de la app); sin reanclas y sin que crezca nada más.
// La 244 (19/11): descriptor nuevo beta-244 al final (amortizar desde la ficha, el banco de reserva de Apuntar y el diálogo que no
// se corta) y el cierre de lectores de `apuntarBancoReserva` en los 20 alcances que leen el banco del widget; sin reanclas.
// La 245 (19/11): descriptor nuevo beta-245 al final (Inicio que abre lo que tocas, Bancos desde Ajustes, la vibración fija y el
// informe con vista previa) y lo declarado en Catálogo245: la reancla de beta-243 (`.cx-vuelta{`), la de la raíz de Inicio en seis rondas de
// vibración (gana `v4-inicio`) y la retirada de las unidades del ajustador (`HapticTuner`, `mcHapticTuneSave/Reset/Text`) en cinco; no crece nada más.
// La 246 (19/11): descriptor nuevo beta-246 al final (IBKR y Kraken por conexión: la tarjeta, la hoja, la primera lectura y la
// sync al abrir) y el cierre de lectores de `brkSyncCandidates` (`entOf`, `ENT`) en los dos alcances de la sync de brókers de App, cuya nube vigila además `brokerLinks` y `brokerSync`;
// sin reanclas.
// La 247 (19/11): descriptor nuevo beta-247 al final (Mis bancos por dentro y la ronda E1 de dinero) y el cierre de lectores de lo
// nuevo de E1 y D1 (`debenTitularEn`, `subirGastosEnLotes`/`GASTOS_POR_LOTE`/`renameFalloDeRed`, `invValueEur`/`toEurAmt`/`fxRateOf`/
// `fxTableOf`), con `addExpensesBatch` y `myinvestorStatus` en la nube de quien los lee; sin reanclas.
// La 248 (19/11): descriptor nuevo beta-248 al final (la ronda F y las categorías que aprenden); lo de ia-categorias reaplicado
// (fuera `suggestCategory` de las nubes, la reancla de `aiBusy` a `state:state` y la base del comercio al final de quien la lee) y el
// cierre de lectores de las `hh*` de Hogar en 00; sin miembros de nube nuevos.
// La 249 (21/11): descriptor nuevo beta-249 al final (traspaso propio, fecha final de la deuda a plazos y Recibos); el cierre de lectores del
// traspaso propio (`traspasoPropioDerivado` y lo que lee), del canje de la vuelta del banco y de Sentry diferido en 119 alcances; reanclas de E2
// (`ultimoScrollH`, tres alcances) y de `recibos-zona-pulida` (`.v4-sheet.rp4` con zoom); `beta-248` gana `getIngestToken` en su nube.
// La ronda E2 (21/11) quita `syncPageTouchAction` de App: tres alcances de 11 (inc-0310-01-meta-regla, inc-0810-metas-editar-regla, plan-scroll-lento) reanclan su `from` a `ultimoScrollH`; sin descriptor nuevo.
// La 250 (21/11): sin descriptor nuevo; `plan-recibos-t5` reancla su bloque «debt-descuento» a `18-plan-deudas-metas.js` y 61 alcances crecen con el
// cierre de lectores del aviso de sin conexión (`mcSinRed`, `mcSiRedViva`, `redViva`, `_redVivaAt`, `_redVivaPend`).
// La 254 (24/11): sin descriptor nuevo; 87 alcances (los que ya vigilan `hhRegenerarCodigo`) suman al final el cierre de lectores del código de hogar endurecido (`hhNormalizarCodigo`, `hhCodigoNuevo`, `HH_CODIGO_MIN`).
// La 259 (26/11): cuatro alcances de metas y fichas suman al final `reservaMetaActiva` (la llama `GoalEditSheet`).
// La 255 (24/11): `deudas-metas-hoja-edicion` y `diseno-240` suman al final `accDaily`, que las hojas de añadir de Plan llaman desde `Debts`.
// Apartados de ahorro (26/11): nueve alcances que pintan Inicio o la hoja de presupuesto suman al final `bolsasAplica` y su cierre (`bolsasDeAhorro`, `bolsaInvierte`, `bolsaEnBroker`, `bolsaDe`, `BOLSAS_FIJAS`, `BOLSA_BROKERS`) y `diseno-240` suma `bolsaDe`.
// Caducidad del reparto (26/11): los alcances de los apartados suman al final `vieneVigente`, `bolsasPrevio` y `bolsaCts`; los de la gráfica, `aportacionesEnDia`.
// La 260 (26/11): descriptor nuevo beta-260 al final (ahorro en apartados, con su cierre de lectores y el bloque del guardado); sin reanclas.
// La 261 (26/11): `diseno-240` suma al final `bolsasDeAhorro` y `BOLSAS_FIJAS`, que alcanza tras los arreglos de Plan; sin reanclas.
// La 264 (28/11): descriptor nuevo beta-264 al final (pospuesto fuera de Inicio, tu parte del recibo compartido, Mi ciclo con tope sin negativos y la cuota con céntimos, con su cierre de lectores y el bloque del guardado); los alcances que llegan a la cifra del ciclo suman al final `esIngresoGrandeDeCiclo`, y plan-recibos-qa y recibo-quitar-deshacer la duda de cuota (`cuotaDudaOfrecible`, `confirmarCobrosDeuda`, `cambiarCuotaAlCobro`; el segundo también `marcarCuotaAMano`); sin reanclas.
// La 265 (29/11): descriptor nuevo beta-265 al final (deuda del último mes, Ahorro sin parpadeo, Deudas y Metas, regla B del ciclo) y los 50 alcances que llegan a esIngresoGrandeDeCiclo suman al final ingresoRecurrenteDeCiclo y lo que lee; sin reanclas.
// La 266 (29/11): descriptor nuevo beta-266 al final (Metas: «Lo básico», ahorro al mes de un número y la revisión de dinero; sesión caducada de brókers); beta-260 deja de citar el CSS retirado de las bolsas y 16 alcances suman al final el cierre del ahorro al mes (`ahorroMesCts`, 00) o `numDecSep`; sin reanclas.
// La 267 (29/11): descriptor nuevo beta-267 al final (cada fallo de sync de TR registra tramo y HTTP: TRSync, trLogFailure, trSyncStage, mcLogEvent y su cierre); el resto del registro, intacto.
// La 268 (29/11): sin descriptor nuevo; limpieza-ajustes-perfil, cartera-ordenar-brokers, cartera-moneda, auditorias-233, remate-236, diseno-237 y beta-266 suman al final `invDatosAtMs` (00), la frescura de los datos de inversión que leen los avisos de datos antiguos; sin reanclas.
// La 269 (29/11, rehecha el 30/11 sobre el historial reescrito: los «sha» de auditoría van traducidos como en la beta, de ahí la huella): sin descriptor nuevo; beta-266 deja de citar `mbVeces`, `useMbCuenta` y `MbTarjeta` (retirados de Metas) y suma al final lo nuevo de «Lo básico» (09/18) y su cierre en 00/08; sin reanclas.
// La 270 (30/11): sin descriptor nuevo; los 120 alcances que llegan a `debtPaymentState` suman al final `gemeloBancoDeCuota` (08), la prueba de pago del aviso casado a una cuota cuyo cargo del banco quedó como gemelo; sin reanclas.
// La 271 (01/12): sin descriptor nuevo; beta-260 deja de citar el CSS del campo del ahorro y `ahorroTexto`; beta-266, ese CSS y `MbAnillo`, y suma `LIB_HORIZONTE_MESES`, `libertadEstado`, `mbHito` y `MbNivelLib`; los 123 alcances que ya alcanzaban la cuota cobrada a trozos suman al final sus reglas (08 y el inicio de mes de 01) y, detrás, los 18 que llegan a lo que esconde una cuenta quitada suman `obAccountHidden` (8 de ellos, además, `hideBankAccount` y `removeObAccount`); sin reanclas.
// La 273 (01/12): sin descriptor nuevo y nada se recorta (las funciones sin llamada que citan los descriptores siguen en el código); solo `deuda-ir-suave` reancla la línea de reduced-motion a `.rpt-row.v4-foco::after{`. Con las caídas, los recibos y Metas, los 127 alcances que llegan al redondeo del banco (`fixedPaymentPorImporte`, `fixedPaymentCobroDistinto`, `cuotaTrozoCasa`) suman al final `centimosRedondeo` y `CENTIMOS_REDONDEO` (08). Y los 21 que llegan a la ficha del cargo (`ExpenseDetailSheet`, 04) suman `cuotasEnlazablesAMano` (08), las cuotas que ofrece «Paga un recibo»; dos de ellos (`inc-3009-01-cargos`, `recibos-cargo-unico`), también `catName`, `catOf` y las categorías fijas de 00 que lee su botón.
// La 274 (01/12): sin descriptor nuevo; beta-266 suma `metaTarjeta` (09, las cifras de la meta que comparten Inicio y la ficha de Plan) tras `metaVista`, y beta-247 `centimosRedondeo` y `CENTIMOS_REDONDEO` (08, el pago con varias piezas a mano los usa); sin reanclas.
// La 275 (02/12): sin descriptor nuevo; los siete alcances que vigilan `BankPanel` suman al final `bankLinkSinCuentas` (08, las conexiones cuyas cuentas él quitó de Cartera) y `obAccountHidden` donde faltaba; `plan-recibos-t6` suelta el ancla del alta de `Reconcile`, que sale de Mis bancos.
// La 276 (02/12): sin descriptor nuevo y nada se recorta; los 107 alcances que ya llegan al hogar suman al final lo que lo pinta y lo cuenta: `APORTE_HOGAR_CAT` y `CAT_HOGAR_IN` (00), y del bloque CONVIVENCIA (08) `convivenciaDe`, `CONVIVENCIA_DEF`, `CONV_DIA_RE`, `CONV_YM_RE` y, en los 14 que llegan a la marca del ingest, `aporteHogarMarca/Mes/MesDe/Prueba`, `convDiaKey`, `convYm`, `convYmNum`, `convivenciaEnMes` y `convivenciaImporteEn`; 422 entradas, todas añadidas; sin reanclas.
// La 277 (02/12): sin descriptor nuevo y nada se recorta; `bancos-reconexion-revoca` reancla el aviso de la sync a mano (de `readWarnings.some(` a `if(opts.manual && links.length){` … `// Tramo antiguo (INC-2709-06)`) y su vecino termina en `const bankLabelOf=function(l)`; los alcances que llegan a Mis bancos o a ese aviso suman al final `saldoDeBancoEnlazado`, `horaSaldoDeBanco`, `filasSyncBancos` y `saldoLeidoDelBanco` (08) y su cierre de lectores.
// La 278 (02/12): sin descriptor nuevo ni reanclas; los 26 alcances que llegan a la sync de bancos o al pull de gastos suman al final `bancoSoloDe`, `obSoloDe`, `obSoloMarca`, `obSoloResponses`, `bankIssuesTrasLeer`, `bankUltimaGeneral`, `bankSelloSolo` (08) y `quitaPublicidadNoti`/`borrarGastoNube` (00) donde los leen; `sync-dos-moviles` suma `deleteExpense` al final de sus métodos de `cloud` (lo llama `borrarGastoNube`).
// La 279 (02/12): sin descriptor nuevo ni reanclas; «Para inversiones» suma `accInversion` (01) al final de los 33 alcances que llegan a `apuntarBancoReserva`, `PlanBills` o `Wealth`, y #342 suma a `cuenta-parte-mia` e `inicio-grafica-reservas` el cierre de `traspasoPropioDerivado` (08/00, funciones y datos) que ahora lee la serie del patrimonio.
// La 280 (03/12): sin descriptor nuevo ni reanclas; la pareja y los brókers suman 702 dependencias al final de 112 alcances (las 518 de la pareja, `mcSesionRow`/`SESION_KINDS` de `logSesion` y lo que arrastran; lista exacta fijada por huella en Catálogo280).
// La 281 (04/12): sin descriptor nuevo ni reanclas; 268 dependencias más al final de 122 alcances (#684 arrastra `reconcileObDupes`/`subirRecatObDupes`; el sondeo de estado, `STATE_PEEK_MS`, `mcSandboxTransition`; `cloud.peekStateRevision`/`setExpenseCat` al final de sus miembros); lista exacta en Catálogo280.
// La 282 (05/12): sin descriptor nuevo ni reanclas; 246 dependencias más al final de 63 alcances (#754: los tres usos de cuenta arrastran `accInvierte`/`migraUsosCuentas`, el alias de comercio `comercioVisto`/`comercioCodigo`/`comercioAliasPon`/`COMERCIO_CODIGO_RE` y las recompensas `recompensaActiva`/`cuentaRecompensa`/`posicionesRecompensa`); lista exacta en Catálogo281.
// La 285 (06/12): sin descriptor nuevo ni reanclas; 107 dependencias más al final de 107 alcances (#794: los que llegan a `mobilityCategoryOfNewMerchant` suman `categoriaNuevaDeAlta`, 00); lista exacta en Catálogo284.
// Dos correos (cliente, rama `ios/dos-correos-cliente` sobre la 285, 06/12): sin descriptor nuevo ni reanclas; lo de la rama iOS (p2c/p2d/p6-ack-du) va al final de 132 alcances: el uid de datos (`mcDataUid`, `mcDataUidDe`, `mcDatosMapa`), «de quién son los datos» (`datosMiDueno`, `datosSabido`, `datosDudoso`, `datosUid` de `cloud`), la puerta común y el invariante de la cartera compartida; appstate-listener-cleanup, que pasa a llegar a la nube, suma además `categoriaNuevaDeAlta` y `cloud.logEvent`; lista exacta en «Dos correos sobre la 285» de beta-sources.
// La 287 (07/12): sin descriptor nuevo ni reanclas; f860b mete `cobradoAdelantado` en la víspera y los cuatro alcances que llegan a ella (pro03-aviso-te-llega, inc-0210-01-plan-cuota, recibos-cifra-cuadra y cartera-sin-lagazo) suman al final `08-motor-bank.js` y `cobradoAdelantado`; suma exacta fijada en Catálogo286. Con ios/pulido-vacia, inc-0810-dashboard-recents-memo y recibo-cargo-en-gastos se reanclan a `      recent.length===0` (la lista de recientes pierde dos espacios de sangría). Con ios/pulido-fluidez, cuatro alcances (cartera-sin-lagazo, gastos-lag-ciclos-r3, inc-0810-nav-indicator y recibos-cifra-cuadra) llegan a `mcIsIOS` y suman al final `mcIsIOS` y su caché `_mcIOS` (Catálogo286). Con ios/movimiento-apple (08/12), los cuatro llegan al muelle del carrusel y suman detrás `mcMuelle`, `_mcMuelleCache` y `_mcLinearOk`.
// f991 (#991, 10/12): sin descriptor nuevo ni reanclas; beta-248 y beta-266 suman al final `bolsaMetaDe`, `aportacionMetaCts` y `BOLSA_COLCHON_RE` (00): metaVista, metaRitmoMensual, GoalHoja y mbBolsaEmergencia deducen ahora con ellas a qué meta va cada aportación.
// salida-14 (#826 fila 14, 10/12): sin descriptor nuevo ni reanclas; los 92 alcances que llegan a `cloud` por signIn/signInPassword/signUpPassword/resetPassword suman al final `conCaptcha` y `captchaToken` (00): el captcha de altas viaja dentro de esas llamadas.
// s15 (consentimiento, 12/12): sin descriptor nuevo ni reanclas; `recibos-cifra-cuadra` y `cartera-sin-lagazo` suman al final `mcTelemetriaOff` y `mcSentryEvent` (00): el interruptor de telemetría corta también Sentry y esos dos alcances ya llegan a él.
// La 293 (recorte de idiomas, 12/12): sin descriptor nuevo ni reanclas; quince alcances (de inicio-grafica-vuelve a beta-248) suman al final `loadLangPack` y `LANG_ES_PARCIAL` (01): el castellano sale del bundle a public/i18n/es.json y esos alcances ya llegan a su carga. Ningún descriptor de auth ni de desecho cambia.
// La 297 (perf-entrada, 13/12): sin descriptor nuevo ni reanclas; los 84 alcances que llegan a `insumosSaldoGasto`, `monthBudgetStats` o a los lectores de Metas suman al final `gastosMs` y su caché `_gastosMs` (01): las fechas del histórico se leen una vez por array; lista exacta en «Integra 4.26.297» de beta-sources.
// La 300 (auditoría, 13/12): sin descriptor nuevo ni reanclas; los 146 alcances que llegan a `inicioDeMesMs`, `madridYmdParts` o a la serie del patrimonio suman al final `mcIsoDe` (01), por donde pasa toda fecha de Intl con la que se calcula (ICU 72).
// La 301 (brókers y el 429, 13/12): sin descriptor nuevo ni reanclas; solo `myinvestor-contador-a-cero` suma al final lo que ahora lee la ficha de MyInvestor (`errTxt`, `bankRateLimited`, `mcSinRed`, `_redVivaAt`, `_redVivaPend`); lista exacta en «Integra 4.26.301» de beta-sources.
// s26c (13/12): sin descriptor nuevo ni suma; un alcance reancla el bloque «Pasar a Recibos», que ahora elige la cuenta.
// s26d (otra cuenta en el mismo móvil, 13/12): sin descriptor nuevo ni reanclas; 31 alcances suman al final lo que llaman al entrar, salir o borrar la cuenta (`mcBaseSalida`, `mcBaseVuelve`, `mcApartado`, `mcOlvidaCuenta`… en 00) y de quién es cada sesión de bróker (`brk…` en 06); aquí suma `inc-0710-auth-disposal`. Lista exacta en «Integra s26d» de beta-sources.
// La 303 (hojas que cierran fundiendo, 14/12): sin descriptor nuevo ni suma; `bienes-completo` reancla su bloque de la hoja de `.tabsheet-back`, que ya no existe, a `.tabsheet`. Lista exacta en «Integra hojas-303» de beta-sources.
// La 303 (lo del banco se sube con sus filas ya guardadas, 14/12): sin descriptor nuevo; `inc-2909-03-retirada` sigue el aviso de importados a su sitio nuevo y conserva aparte el tramo de donde salió, y los 24 alcances que llegan a `quitarDelPlan`/`ponerEnPlan` suman al final `subirMarcasRecibo` (08). Lista exacta en «Integra subida-303» de beta-sources.
// La 303 (con varios sobres el gasto en efectivo resta en uno, 14/12): sin descriptor nuevo; 98 alcances suman al final `sobreDelGasto` y `gastoDeCuenta` (00), o la que leen. Nada se recorta; lista exacta y mutantes en «Integra efectivo-303» de beta-sources.
// La 304 (primer día y una subida por acción, 14/12): sin descriptor nuevo; 66 alcances suman al final `unaSubida` (00), `idiomaDelMovil` (01) o las dos, y `gastos-dos-bancos` además la recategorización del pull. Nada se recorta; lista exacta y mutantes en «Integra primer-dia-304» de beta-sources.
// #305 (18/12, banco y aviso del mismo comercio con otro nombre): sin descriptor nuevo ni reanclas; los 14 alcances que llegan a `importObExpenses` suman al final `comercioParecido` (08), con la que ahora casa el cargo del banco con su aviso. Nada se recorta; lista exacta y mutante en «Integra dup-305» de beta-sources.
// #305 sin red (19/12, la cuota, el borrado y el banco cambiados sin red se reintentan al volver): sin descriptor nuevo ni reanclas y nada se recorta; los 52 alcances que leen `refreshExpenseFromCloud` o `delExpense` suman al final `cuotaSinSubir`, `DEUDA_CAT`, `borrados*`, `subirBorrado`, `subirCuota`, `ackCuotaWrite`, `cuotaEnVuelo` y `BORRADOS_PEND_MAX` (00/08), solo añadidos.
// La 311 (cuadre de gastos, 21/12): sin descriptor nuevo y nada se recorta; 136 alcances suman al final 1732 unidades. `expenseCountsBudget` y `expenseBucket` leen ahora `reciboSinMarca` (01), que llega a `recibosSinMarcaDeMes` y `RECIBOS_SIN_MARCA` (08) y con ellas al motor de recibos: quien no lo vigilaba suma su cierre entero, y todo el que llega al motor, sus índices (`fixedPaymentUna`, `fixedPaymentTxs`, `REC_NORM` y sus datos). Además, lo que leen del gastado del periodo (`gastadoDeSumas`, `esDevolucionDeCompra` y `DEVOLUCION_CONCEPTO_RE`, 08), `planChargeChanged` (08) y, en seis alcances del Plan, la cadena de ingresos (`flow*`, `teDeben*`, `deben*`); gastos-v5-movimientos suma `gastosDiaValor` y `gastosEntraSale` (04). Lo único que cambia de fichero es `planChargeChanged`, de 14 a 08, en plan-recibos-v6-t1, -t2 y plan-recibos-t3. Lista exacta y mutantes en «Integra 4.26.311» de beta-sources.
// La 312 (22/12): sin descriptor nuevo. Entra lo que los alcances leen ahora (`cuentaSinLeer`, `mesDelDia`, `deshaceUnGasto`…) y sale solo lo mudado, que se cita en src/lazy/import-banco.js, o lo que ya no está en la fuente (`occAmount`, `oneoffPast`, `bolsasAplica`, `bolsasPrevio`, `histBuildCommit`, el editor de reglas de reserva). Lista exacta en «Integra 4.26.312» de beta-sources.
// La 313 (22/12): sin descriptor nuevo y sin unidades de más ni de menos. Solo cambia la cita de dónde acaba un trozo de src/shell.html en `deuda-ir-suave`: la ardilla entró en la regla del avatar (`.v4-avatar,.ardilla`) y la cita anterior ya no existía; su huella es la misma que en la beta publicada. Lista exacta en «Integra 4.26.313» de beta-sources.
// La 314 (22/12): sin descriptor nuevo. Entra al final de `recibos-cifra-cuadra` y de `cartera-sin-lagazo` lo único que la raíz de la app lee ahora de más, `mcAlPosarse` (lo que espera a que la ardilla de la carga se pose). Lista exacta en «Integra 4.26.314» de beta-sources.
// La 315 (22/12, tableta a lo ancho): sin descriptor nuevo; `inicio-patrimonio-flujos` suma `useAncho` y `mcEsAncho` (02), que Inicio lee ahora; `plan-velo-fundido` reancla el final de su bloque del velo de `.v4-sheet{width:100%;max-width:520px` a `.v4-sheet{width:100%;` (el ancho de la hoja es ahora `var(--col-hoja)`): vigila exactamente el mismo texto.
// La 316 (22/12, efectivo de Trade Republic): sin descriptor nuevo y nada se recorta; 129 alcances suman al final lo que las funciones nuevas les hacen leer (`trEfectivoAt`, `puenteTrEncendido` y, en unos pocos, `sinTrDelBanco`, `lecturaVieja`, `puenteTrSinEfectivo`, `horaSaldoDeBanco`…), 325 unidades.
// La 317 y la 318 (22/12, la despensa), que salen a producción en la 320: sin descriptor nuevo y nada se recorta; 59 alcances suman al final 150 lecturas (`despensaSince`, 08, y las `despensa*` y `esDespensa` que cuelgan de ella, 00, más `planSyncEditToken` en dos), y `feature-0210-01-gasolina-taxi` suma `session` a sus miembros de `cloud`. Lista exacta en «Integra 4.26.319» de beta-sources.
// 4.26.322 (23/12/2026): el registro suma al final lo que ahora lee el saldo con el mes ya cerrado por otro móvil (`ahoraDelSaldo` y las suyas). Nada se quita.
// 4.26.328 (23/12/2026): el registro suma al final `traspasoSeguro` (la 327) en las 86 tandas que la alcanzan, y las de la cola de avisos (`mcAvis*`, `mcMiUid`, `MC_AVISO`) en las suyas. Nada se quita.
// 4.26.331 (23/12/2026): 132 tandas suman al final 557 lecturas: las del recibo apuntado a mano (`reciboDichoAMano`, `fixedPaymentSinCopias`, `sinVetoAMano`…) y, en unas pocas, las del saldo mostrado. El ancla de `fin28-aviso-enlace-manual` deja de incluir el `;` final, porque esa línea ahora sigue con `soloVeto`. Nada más se quita.
// Dividendo reinvertido (23/12/2026): el registro suma al final lo que `reconcileObDupes` y Gastos leen ahora de la pareja (`dividendo*`, `DIVIDENDO_*` y las que cuelgan de ellas). Nada se quita.
// 4.26.333 (23/12/2026): 48 tandas suman al final 127 lecturas: las de lo corregido en un gasto (`versionesDeGasto`, `aplicaVersiones`, `subeVersion`, `ranuraLibre`). Nada se quita.
// 4.26.335 (23/12/2026): 4 tandas suman al final 10 lecturas: la subida al esconder la app y sus reintentos. Nada se quita.
// Registro de la noche (23/12/2026): beta-247 suma al final `cloud.deleteExpense`, que lee desde la 4.26.333 a través de `subeVersion`. Nada se quita.
// La 338 (23/12/2026): el motor de «¿Es la misma nómina?» entra en el alcance de 87 tandas que ya leían Gastos, Inicio, Plan y traspasos: 1.938 dependencias al final (cierre de lectores). Sin descriptor nuevo; nada se quita.
// La 339 (23/12/2026): el tramo de la categoría elegida sigue a su línea, y 108 tandas que ya leían Gastos, Apuntar y Cartera suman al final 1.002 dependencias (buscador y renovar un banco); tres de bancos suman además `cloud.session`, que leen al renovar. Con el freno al cambiar de cartera antes de que salga el permiso, nueve alcances que leen bancos suman al final otras 48. Sin descriptor nuevo; nada se quita.
// La 340 (23/12/2026): el calendario de suscripciones sustituye a la ficha y la tarjeta viejas, que ya no existen: cinco tandas dejan de citarlas y vigilan `src/lazy/calendario-*.js`; `gastos-v5-subs` suma al final `accountIbanKey` y `fixedEstadoMes`. Sin descriptor nuevo.
// La 341 (23/12/2026): el aviso de renovar es de la cartera en la que se intentó: 98 tandas que ya leían los bancos suman al final 371 dependencias (`mcDatosSeguro`, `mcDatosToque`, `bankOtraCartera`, `_bankToque`, `bankRenuevaMia`; cierre de lectores). El límite y el recibo movido no piden ninguna. Sin descriptor nuevo; nada se quita.
// La 344 (24/12/2026): la cuota enlazada a mano viaja en el estado, en la fila de su gasto: 105 tandas que ya leían gastos o deudas suman al final 517 dependencias (`cuotaManoDe` y lo que alcanza, `cuotaFuera`, `cuotaManoQuita`, `DEUDA_CAT`; cierre de lectores). Sin descriptor nuevo.
// La 345 (24/12/2026): marcar una compra como Inversión apunta en la posición lo sumado, y la cuenta que corrige el banco se reconoce al leer: 55 tandas que ya leían gastos o inversiones suman al final 525 dependencias (`apuntaCompra`, `quitaCompra`, `cuentasDeLaNube`, `separaIguales` y lo que alcanzan; cierre de lectores), y la marca de final de `gastos-dos-bancos` sigue a su línea. Sin descriptor nuevo; nada se quita.
// La 347 (24/12/2026): la app sabe si este aparato ha perdido la sesión: 100 tandas que ya leían la nube, los bancos o las salidas suman al final 738 dependencias (`mcSesionVista`, `mcSesionMarca`, `mcSesionCerrada` y lo que alcanzan, y `mcOlvidaCuenta`; cierre de lectores). Sin descriptor nuevo; nada se quita.
// La 349 (24/12/2026): +712 dependencias en 134 alcances por las funciones del dia 1 en hora de España (diaMadrid, flowYm y fixedPayment*); ninguna quitada.
// La 350 (24/12/2026): la lectura de la nube se prepara a ratos y conserva lo que no cambia: 141 tandas que ya leían gastos, deudas o la nube suman al final 739 dependencias (`lecturaARatos` y lo que alcanza, `goalSyncKeepEqual`, `debtFilas`, `RECIBO_VAR_CAT`; cierre de lectores) y dos reanclan la mezcla. Sin alcance nuevo y nada se recorta.
// La 351 (24/12/2026): el chat de la ardilla; solo se suman sus lectores al final.
// La 353 (24/12/2026): los textos más claros cambian 26 anclas de 01-i18n (misma clave, mismo tramo, frase nueva); ni unidades nuevas ni quitadas
// La entrada en Trade Republic (24/12/2026): las tandas que ya llegaban a esas pantallas suman los rótulos nuevos (`trQueFalta`, `bancoAbriendoTxt`): 10 tandas y 12 dependencias. Nada se quita.
// 25/12/2026, los gestos y la apertura: la 4.26.357. Nada se quita.
// 25/12/2026, el aviso del saldo de Trade Republic: la 4.26.358. Nada se quita.
// El peso (24/12/2026): la Ayuda, la proyección y el informe del mes salen del index a su fichero: 6 tandas apuntan a src/lazy donde apuntaban a src/modules (misma función). Sin alcance nuevo ni quitado.
// Actualización cortada (24/12/2026): t() lee `_langViejo` donde leía `_mcMedias`, que ahora es la función de 12-boot: 15 lecturas cambian de nombre. Sin alcance nuevo ni quitado.
// La actualización a medias (24/12/2026): 15 tandas suman 15 dependencias nuevas de los textos y del cargador. Sin alcance nuevo ni quitado.
// La bienvenida que no llegó (25/12/2026): `loadState` llama a `bienvenidaDebida`, que lee `BIENV_PEND`; las cuatro tandas que vigilan `loadState` las suman al final (tres salieron rojas en la nube; `dinero-238` quedaba tapada tras el primer fallo de su trozo). Nada se quita.
// El mes del recibo (24/12/2026): el día del cargo ya no decide solo el mes que paga (`fixedPaymentDia`, `fixedPaymentNoche`, `fixedPaymentPropio`, `fixedMesCargo` y lo que arrastran): 2671 dependencias al final de 132 alcances. Nada se quita.
// Quitar el enlace de un recibo (25/12/2026): lo que arrastran la espera al banco, el día de Madrid y el saldo de antes, al final de cada alcance. Nada se quita.
// La ardilla y los recibos juntos (25/12/2026): la 4.26.363 suma los dos finales de alcance, en ese orden. Nada se quita.
// Los paneles de bróker (25/12/2026): 18 rutas apuntan a src/lazy/brokers.js. Sin alcance nuevo ni quitado.
// Metas en dos móviles (24/12/2026): 108 tandas que ya leían metas suman al final 499 dependencias (`GOAL_AVISOS`, `goalAvisos*`, `goalSync*`, `metaAportes`… y lo que alcanzan; cierre de lectores), y nueve dejan de citar `goalSyncReserveGoalConflict`, que ya no existe. Sin descriptor nuevo; nada más se quita.
// Metas en dos móviles sobre el peso (25/12/2026): 499 lecturas de metas y 128 que pide el cierre al juntarse; se va `goalSyncReserveGoalConflict`, que ya no existe.
// Peso 2 y metas en dos móviles juntos (25/12/2026): la 4.26.367 suma los dos finales de alcance. Nada se quita.
// Cuota sin día (24/12/2026): 6 tandas suman al final 21 lecturas: `llevaNetoDeBanco`, `ahoraDelSaldo` y las que cuelgan de ellas, que ahora lee `applyTrCash`. Nada se quita.
// La cuota sin día sobre la 4.26.367 (25/12/2026): sus 21 lecturas y las que pide el cierre al juntarse. Nada se quita.
// Saldos del cajero y del efectivo (25/12/2026): el cierre de lectores suma 54 al final de sus alcances. Nada se quita.
// Cajero (25/12): borrar o corregir un saque mueve también el sobre (saquesAlDia); el registro solo suma lecturas.
// La cuota sin día junto a los saldos del cajero (25/12/2026): las lecturas de las dos, sin quitar ninguna.
// La cuota sin día con su mes sin cerrar (25/12/2026): dos lecturas más (mkOf y mk), sin quitar ninguna.
// La cuota sin día que paga el cargo enlazado (25/12/2026): se suma cuotaSinDiaProbada y lo que lee. Nada se quita.
// Bizum enviados sobre las metas y el peso 2 (25/12/2026): la 4.26.368 suma los dos finales de alcance. Nada se quita.
// Saldos del cajero y del efectivo sobre la 370 (25/12/2026): el cierre de lectores suma 1.805 al final de sus alcances. Nada se quita.
// 25/12/2026: PR 379 (cuota sin dia) sobre la 4.26.371; solo suma lecturas.
// 26/12: la 377 suma BIENV_PEND (01-i18n) a recibos-cifra-cuadra y cartera-sin-lagazo; lo pide el cierre de lectores.
// 26/12/2026, unir las metas con las de la nube sale a src/lazy/metas-nube.js: 130 lecturas de 13 funciones cambian de ruta (misma función). Sin alcance nuevo ni quitado.
// Y siete tandas suman al final `goalSyncLleva` (00-core), que pide el cierre de lectores tras la mudanza. Nada se quita.
// 26/12: `reciboEsperaAlBanco` ya no existe (soltar un cargo no inventa la espera del banco): las 52 tandas que la citaban dejan de hacerlo. Nada más se quita.
// 26/12: `gastoSinExplicar` y `STATE_PEEK_PRONTO` (un gasto corregido no sale dos veces hasta el sondeo) entran en las 20 tandas que las usan.
// 26/12: `deshaceCargoQueNoCuenta` (lo que el banco devuelve de un cargo que no cuenta tampoco da margen) entra en las 43 tandas que la alcanzan.
// Producción sin el dividendo reinvertido (24/12/2026): salen sus lecturas (`dividendo*`, `DIVIDENDO_*`); se quedan `dividendoFila` y `dividendoMisma`, que son de la nómina. `dichoAlEditar` pasa a `nominaEdita`. Nada más se quita.
// 26/12: `deshaceCargoQueNoCuenta` (lo que el banco devuelve de un cargo que no cuenta tampoco da margen) y `gastoSinExplicar` (un gasto corregido no sale dos veces) entran en las tandas que las alcanzan, también en las nueve del widget que ya venían incompletas.
// 4.26.394 (27/12/2026): las tandas que ya alcanzaban deudas, saldos, bancos y nómina suman al final lo que leen ahora (cuota de una deuda y cuota adelantada, compra en otra moneda, retención soltada, nómina adelantada, suscripción); `bancos-reconexion-revoca` cita la línea del extracto como quedó. Nada se quita.
// Unión 4.26.396 (28/12/2026): ardillas y calendario de la beta con la 394 de producción; registro unido de los dos lados.
// Unión para la beta del 30/12/2026: la 4.26.397 dentro; registro unido de los dos lados, con el importador de brókers citado en src/lazy/brokers.js.
// 4.26.398 (28/12/2026): las tandas que ya alcanzaban la categoría de un gasto suman al final 254 lecturas del motor de comercios (`categoriaMotorNuevo`, `categoriaMotorVale`…). Sin descriptor nuevo ni quitado.
// 4.26.401 (29/12/2026): 83 tandas que ya leían los gastos suman al final 2.288 lecturas del pago de la tarjeta (`pagoDeTarjeta`, `pagosTarjetaCache` y lo que usan). Sin descriptor nuevo ni quitado.
// 4.26.404 (01/01/2027): 93 tandas que ya leían la nómina suman al final las 1.163 lecturas del importe de la próxima (`flowImporteContable`, `flowImporteEn`, `nominaProx*` y lo que usan), que entraron en la 4.26.403 sin apuntarse. Ningún cálculo cambia, sin descriptor nuevo ni quitado.
// 405: cierre de lectores de cinco piezas, 465 unidades al final en 141 alcances; no se quita ni reancla nada.
assert.equal(createHash('sha256').update(JSON.stringify(JSON.parse(read('scripts/beta-sources.json')))).digest('hex'),'c8ce8fd62286dbfcbbb4ed777cbcfbb07447f346fe6074f1fab703e3d671be46','registro131 íntegro: el de la beta 4.26.130 (42049950) más el descriptor nuevo cuenta-parte-mia al final (la parte mía de cada cuenta, su bloque del guardado y su cierre de lectores) y el cierre de lectores que las funciones nuevas exigen a los descriptores de Inicio, de bancos, del emparejado de Trade Republic y de la nómina anticipada; nada se recorta; la 143 suma los descriptores de sus tres tandas y el cierre de lectores de FIN-17, la preferencia BOOK y el signo de referencia; la 144 suma los descriptores de sus tres tandas (vibración, Guardar en Deudas, recibo renombrado) y el cierre de lectores de las pruebas de recibo v2 y del histórico de CaixaBank; la 145 suma los descriptores de la vibración ronda 3 y de Plan por confirmar (PR 281) (rampa, tirón repetido y cursor de la gráfica, y las pruebas de pago de Plan y la ficha); la 146 suma el descriptor de la vuelta sin tirón y las unidades de la memoria de categorías y filas en los alcances que las leen y los vigías de la reserva huérfana del hotfix 142; la 235 suma el descriptor diseno-235, el cierre de lectores de `textSizeOf`, `accDaily` e `isEfectivoEnt` y seis reanclas declaradas en Catálogo235, y su remate deshace dos y reancla otras cuatro; la 236 suma el descriptor remate-236, el cierre de lectores del tope de la lectura sola del banco y de las cuotas en céntimos, y nueve reanclas declaradas en Catálogo236; la 237 suma los descriptores diseno-237 y dinero-237, el cierre de lectores del libro de avisos de TR, del casado de recibos por comercio y de las suscripciones, y dos reanclas declaradas en Catálogo237; la 238 suma el descriptor dinero-238 y el cierre de lectores de quién carga el neto del banco; la 239 suma concepto-239 y dos reanclas del numérico de Apuntar; la 240 suma diseno-240 y la reancla del bloque de la letra; la 241 suma teclado-241; la 242 suma dinero-242 y dos reanclas de lo pendiente; la 243 suma beta-243; la 244 suma beta-244 y el cierre de lectores de `apuntarBancoReserva`; la 245 suma beta-245, dos reanclas (beta-243 y la raíz de Inicio) y la retirada de las unidades del ajustador; la 268 suma invDatosAtMs al final de siete alcances; la 274 suma metaTarjeta (las cifras de la meta que comparten Inicio y Plan) tras metaVista en beta-266; la rama iOS suma al final de inc-0710-auth-disposal el uid de datos (mcDataUid, mcDataUidDe, mcDatosMapa, MC_DATOS_KEY, MC_DATOS_CLIENTE y MC_UUID_RE), porque las escrituras de la nube filtran ahora por el dueño de los datos; la 396 une el registro de la beta con el de la 4.26.394 y suma su cierre de lectores');
