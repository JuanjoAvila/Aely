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
