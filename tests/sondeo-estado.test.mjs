/* SONDEO DE LA REVISIÓN DE app_state (03/12/2026). Con la misma cuenta en dos móviles, el visible
   pregunta cada 45 s solo `updated_at` y, si cambió, relee. Aquí la puerta pura: cuándo NO se mira
   (ante la duda, no) y la espera tras fallos. El recorrido entero: e2e/dos-moviles-convergen.spec.mjs. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadPureLogicFromFile} from '../scripts/load-pure-logic.mjs';

const c=loadPureLogicFromFile();
const listo=()=>({uid:'u1',sesion:'u1',offline:false,sandbox:false,visible:true,leyendo:false,lecturaLista:true,subidaPendiente:false,escribiendo:false});

test('con todo en orden, se mira',()=>{
  assert.equal(c.estadoSondeoToca(listo()),true);
});

test('cada motivo para no mirar, por separado',()=>{
  const casos={
    'sin sesión':{sesion:null},'sesión de otro titular':{sesion:'u2'},'sin titular':{uid:null},
    'sin red':{offline:true},'modo pruebas':{sandbox:true},'oculta':{visible:false},
    'lectura en vuelo':{leyendo:true},'sin lectura válida':{lecturaLista:false},
    'subida esperando el debounce':{subidaPendiente:true},'subida en vuelo':{escribiendo:true},
  };
  for(const [motivo,cambio] of Object.entries(casos))
    assert.equal(c.estadoSondeoToca(Object.assign(listo(),cambio)),false,motivo);
  assert.equal(c.estadoSondeoToca(null),false,'sin datos');
});

test('solo una revisión distinta y real dispara la bajada',()=>{
  assert.equal(c.estadoSondeoCambio('2026-12-03T09:00:00.000Z','2026-12-03T09:00:00.000Z'),false);
  assert.equal(c.estadoSondeoCambio('2026-12-03T09:00:00.000Z','2026-12-03T09:05:00.000Z'),true);
  assert.equal(c.estadoSondeoCambio(null,'2026-12-03T09:05:00.000Z'),true);
  // Sin fila o respuesta rara: no se baja (crear la fila es cosa del arranque).
  assert.equal(c.estadoSondeoCambio('2026-12-03T09:00:00.000Z',null),false);
  assert.equal(c.estadoSondeoCambio('2026-12-03T09:00:00.000Z',''),false);
  assert.equal(c.estadoSondeoCambio(null,null),false);
});

test('la espera: 45 s, se dobla con cada fallo y no pasa de 5 min',()=>{
  assert.equal(c.estadoSondeoEspera(0),45000);
  assert.equal(c.estadoSondeoEspera(1),90000);
  assert.equal(c.estadoSondeoEspera(2),180000);
  assert.equal(c.estadoSondeoEspera(3),300000);
  assert.equal(c.estadoSondeoEspera(50),300000);
  assert.equal(c.estadoSondeoEspera(-1),45000);
  assert.equal(c.estadoSondeoEspera(undefined),45000);
});

/* Riesgo 6 de la relectura (03/12/2026): con la subida BLOQUEADA (`obAbsorbedWriteBlocked`, una
   absorción de banco sin confirmar) el debounce de 11-app-main retorna sin subir y sin dejar nada
   «pendiente», así que la puerta veía vía libre y bajaba encima de un local que no había subido.
   Bloqueada = no se mira: lo local se queda como está hasta que se desbloquee y suba. */
test('con la subida bloqueada no se mira (ni baja encima de lo local ni provoca una subida)',()=>{
  assert.equal(c.estadoSondeoToca(Object.assign(listo(),{subidaBloqueada:true})),false);
  assert.equal(c.estadoSondeoToca(Object.assign(listo(),{subidaBloqueada:false})),true,'desbloqueada vuelve a mirar');
});

test('y si aun así se bajara, la fusión a tres vías conserva lo local que no subió',()=>{
  const copy=x=>JSON.parse(JSON.stringify(x));
  const ini={_savedAt:1000,accounts:[{id:'c1',name:'Nómina',value:1500.25},{id:'c2',name:'Ahorro',value:3200.10}],settings:{lang:'es'}};
  const base=c.estadoSyncBase(copy(ini));
  const local=Object.assign(copy(ini),{_savedAt:5000});local.accounts[0].value=1499.99;   // no subió: bloqueada
  const nube=Object.assign(copy(ini),{_savedAt:3000});nube.accounts[1].value=3300.00;     // el otro móvil
  const f=c.fusionarEstado3(base,local,nube,{});
  assert.equal(f.estado.accounts[0].value,1499.99,'lo local sin subir no se pierde');
  assert.equal(f.estado.accounts[1].value,3300.00,'y lo del otro móvil entra');
});

// Riesgo 6 (relectura 03/12, verif-p2 medio 1): la regla ya sabía de la subida bloqueada, pero la
// puerta de 11-app-main no se la pasaba y el sondeo bajaba encima de lo local sin subir.
test('la puerta del sondeo de la App le pasa la subida bloqueada',()=>{
  const app=fs.readFileSync(new URL('../src/modules/11-app-main.js',import.meta.url),'utf8');
  const i=app.indexOf('return estadoSondeoToca({');
  assert.ok(i>0);
  assert.match(app.slice(i,app.indexOf('});',i)),/subidaBloqueada:!!obAbsorbedWriteBlocked\.current/);
});

/* EL SONDEO DE LA APP, EN MARCHA (23/12/2026). Al volver a primer plano el SDK estrena objeto de sesión de
   la misma cuenta con la pregunta en el aire. Exigir el mismo objeto tiraba la respuesta, y un cambio que
   solo mueve el estado (el límite, una meta) esperaba 45 s más. En e2e casi no se ve: si además entró un
   gasto, la subida que provoca choca y relee por su cuenta. Aquí se corre el efecto real, sin React. */
function sondeoDeLaApp(){
  const app=fs.readFileSync(new URL('../src/modules/11-app-main.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const marca='useEffect(function(){\n    if(!uid) return;\n    let tmr=null,off=false,fallos=0,mirando=false;';
  const i=app.indexOf(marca),fin=app.indexOf('\n  },[uid]);',i);
  assert.ok(i>0&&fin>i&&app.indexOf(marca,i+1)<0,'el efecto del sondeo, una sola vez');
  const ses=id=>({user:{id}}),bajadas=[],oyentes={};
  let responde;
  const m={ses,bajadas,sesion:{current:ses('u1')},revision:{current:'r1'},preguntas:0,esperas:[],estado:{current:{}},online:{onLine:true},
    vuelve:()=>oyentes.visibilitychange(),
    contesta:async rev=>{responde(rev);for(let n=0;n<8;n++)await Promise.resolve();}};
  const env={uid:'u1',document:{visibilityState:'visible',addEventListener:(k,f)=>{oyentes[k]=f;},removeEventListener(){}},
    window:{},navigator:m.online,stateRef:m.estado,setTimeout:(f,ms)=>{m.esperas.push(ms);return 1;},STATE_PEEK_PRONTO:[1500,3000,6000],clearTimeout(){},mcSandbox:()=>false,mcSandboxTransition:()=>false,
    sessionRef:m.sesion,cloudUpdatedAtRef:m.revision,cloudReadRef:{current:{owner:'u1',ready:true}},
    cloudPullRef:{current:null},cloudPushPendingRef:{current:false},obAbsorbedWriteBlocked:{current:false},
    cloud:{peekStateRevision:()=>{m.preguntas++;return new Promise(r=>{responde=r;});}},
    syncFromCloud:(s,opts)=>{bajadas.push({s,opts});},
    estadoSondeoToca:c.estadoSondeoToca,estadoSondeoCambio:c.estadoSondeoCambio,estadoSondeoEspera:c.estadoSondeoEspera,STATE_PEEK_MS:45000};
  new Function(...Object.keys(env),app.slice(i+'useEffect(function(){'.length,fin))(...Object.values(env));
  return m;
}

test('la sesión se renueva con la pregunta en el aire: lo del otro móvil se baja, con la sesión nueva',async()=>{
  const m=sondeoDeLaApp();
  m.vuelve();assert.equal(m.preguntas,1);
  const nueva=m.sesion.current=m.ses('u1');
  await m.contesta('r2');
  assert.equal(m.bajadas.length,1,'una bajada');
  assert.equal(m.bajadas[0].s,nueva,'con la sesión vigente, no con la retirada');
  assert.equal(m.bajadas[0].opts.sondeo,true);
});

test('con la pregunta en el aire, otra cuenta, ninguna o una subida propia: esa respuesta no baja nada',async()=>{
  const casos={'otra cuenta':m=>{m.sesion.current=m.ses('u2');},'sesión cerrada':m=>{m.sesion.current=null;},
    'subió este móvil':m=>{m.revision.current='r2';}};
  for(const [motivo,cambia] of Object.entries(casos)){
    const m=sondeoDeLaApp();
    m.vuelve();assert.equal(m.preguntas,1,motivo);cambia(m);
    await m.contesta('r2');
    assert.equal(m.bajadas.length,0,motivo);
  }
});

/* Dos importes del mismo gasto (26/12/2026): el otro móvil sube la fila corregida antes que el estado que retira la vieja. Quien lee entre
   medias tiene que volver a mirar enseguida, y solo entonces. El recorrido entero: e2e/dos-moviles-convergen.spec.mjs. */
test('un gasto que la tabla trae con otro importe y sin explicación hay que volver a mirarlo; con ella, no',()=>{
  const id='00000000-0000-4000-8000-00000000b001', fecha='2026-12-26T09:54:45.524Z';
  const e={id,amount:10,date:fecha,merchant:'Panadería',source:'manual'}, nada={cambia:[],gana:[],pierde:[]};
  const fila={id,user_id:'u1',fecha,importe:12,comercio:'Panadería',source:'manual',created_at:fecha};
  const sin=(l,v,r,del)=>!!c.gastoSinExplicar(l,v,r,del||c.expenseDeletedSet({}));
  assert.equal(sin([e],nada,[fila]),true,'otro importe');
  assert.equal(sin([e],nada,[Object.assign({},fila,{importe:10})]),false,'la misma versión');
  assert.equal(sin([e],nada,[Object.assign({},fila,{id:'00000000-0000-4000-8000-00000000b002'})]),false,'otro gasto');
  assert.equal(sin([e],nada,[]),false,'aún no ha subido');
  assert.equal(sin([],nada,[fila]),false,'nada de aquí por casar');
  assert.equal(sin([e],{cambia:[],gana:[],pierde:[e]},[fila]),false,'ya se sabe que vale la de la nube');
  assert.equal(sin([e],{cambia:[{buena:e}],gana:[],pierde:[]},[fila]),false,'ya se sabe que vale la de aquí');
  const vieja=c.expenseFromRow(fila);
  assert.equal(sin([e],nada,[fila],c.expenseDeletedSet({deleted:[c.expenseDeletionKey(vieja)]})),false,'la de la nube está retirada');
});

test('avisado, mira a 1,5, 3 y 6 s y vuelve a los 45; en cuanto se explica, también',async()=>{
  const m=sondeoDeLaApp();
  assert.deepEqual(m.esperas,[45000],'sin avisar, lo de siempre');
  m.estado.sinExplicar(''); assert.deepEqual(m.esperas,[45000],'nada que mirar');
  m.estado.sinExplicar('x');
  for(let n=0;n<3;n++){ m.vuelve(); await m.contesta('r1'); }
  assert.deepEqual(m.esperas,[45000,1500,3000,6000,45000]);
  for(let n=0;n<5;n++) m.estado.sinExplicar('x');
  assert.equal(m.esperas.length,5,'el mismo, en cada lectura: no se repite');
  m.estado.sinExplicar('y'); m.estado.sinExplicar(''); m.vuelve(); await m.contesta('r1');
  assert.deepEqual(m.esperas.slice(5),[1500,45000],'otro sí se mira, y explicado no se insiste');
  assert.equal(m.bajadas.length,0,'la misma revisión no baja nada');
});

test('con la puerta cerrada no se gasta ninguna de las tres miradas ni se pregunta nada',async()=>{
  const m=sondeoDeLaApp();
  m.estado.sinExplicar('x'); m.online.onLine=false;
  for(let n=0;n<4;n++) m.vuelve();
  assert.equal(m.preguntas,0,'sin red no se pregunta'); assert.deepEqual(m.esperas,[45000,1500,6000,6000,6000,6000]);
  m.online.onLine=true; m.vuelve(); await m.contesta('r1'); m.vuelve(); await m.contesta('r1'); m.vuelve(); await m.contesta('r1');
  assert.deepEqual(m.esperas.slice(6),[3000,6000,45000],'y al abrirse siguen las que quedaban');
});
