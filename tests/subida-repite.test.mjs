/* REPETIR UNA SUBIDA QUE FALLÓ (23/12/2026, #1106). Aquí lo puro: cuánto se espera y qué es un NO del
   servidor. El recorrido entero, con la nube y los dos móviles: e2e/subida-limite.spec.mjs. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPureLogicFromFile} from '../scripts/load-pure-logic.mjs';

const c=loadPureLogicFromFile();

test('sin red: 5, 10, 20 s… y nunca más de 5 min',()=>{
  assert.equal([1,2,3,4].map(n=>c.subidaEspera(n,0)).join(),'5000,10000,20000,40000');
  for(const n of [7,8,50,1e6]) assert.equal(c.subidaEspera(n,0),300000,String(n));
});

test('un NO del servidor: tres repeticiones y se deja',()=>{
  assert.equal([1,2,3,4,5].map(n=>c.subidaEspera(n,n)).join(),'5000,10000,20000,0,0');
});

test('qué es un NO y qué es un corte',()=>{
  // supabase-js devuelve el corte de red como un objeto con `code` vacío.
  assert.equal(c.subidaRechazada({code:'',message:'TypeError: Failed to fetch'}),false);
  assert.equal(c.subidaRechazada(new TypeError('Failed to fetch')),false);
  assert.equal(c.subidaRechazada(null),false);
  assert.equal(c.subidaRechazada({code:'42501',message:'permission denied'}),true);
  // Las guardas propias de `pushState`: repetir lo mismo da lo mismo.
  for(const m of ['state_owner','ob_confirmed_owner','ob_confirmed_merge','ob_absorbed_owner'])
    assert.equal(c.subidaRechazada(new Error(m)),true,m);
});
