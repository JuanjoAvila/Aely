/* SONDEO DE LA REVISIÓN DE app_state (03/12/2026). Con la misma cuenta en dos móviles, el visible
   pregunta cada 45 s solo `updated_at` y, si cambió, relee. Aquí la puerta pura: cuándo NO se mira
   (ante la duda, no) y la espera tras fallos. El recorrido entero: e2e/dos-moviles-convergen.spec.mjs. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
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

test('una revisión anterior a la conocida no baja (respuesta atrasada tras el ACK propio)',()=>{
  assert.equal(c.estadoSondeoCambio('2026-12-03T09:05:00.000Z','2026-12-03T09:00:00.000Z'),false);
  // Formatos de Postgres y empate al ms con texto distinto: ante la duda, distinta = bajar.
  assert.equal(c.estadoSondeoCambio('2026-12-03T09:00:00.000Z','2026-12-03T09:00:00.000123+00:00'),true);
  assert.equal(c.estadoSondeoCambio('2026-12-03T09:00:00+00:00','2026-12-03T10:00:00.5+00:00'),true);
  assert.equal(c.estadoSondeoCambio('no-es-fecha','2026-12-03T09:00:00.000Z'),true);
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
