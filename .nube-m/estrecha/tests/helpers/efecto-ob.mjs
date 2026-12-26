// Desde el 14/12/2026 lo que trae el banco no se sube al acabar `runBankSync`, sino en el efecto que
// corre con el estado ya comprometido. Los arneses que ejecutan `runBankSync` sin React lo lanzan
// detrás con el cuerpo REAL de ese efecto: sin él no subiría nada y sus aserciones pasarían de vacío.
export function cuerpoEfectoOb(src){
  const m=src.replaceAll("\r\n","\n").match(/useEffect\(function\(\)\{\s*(const p=obAckPend\.current;[\s\S]*?)\},\[state\.lastBankSync\]\);/);
  if(!m) throw new Error("no se encuentra el efecto de obAckPend");
  return m[1];
}
export const syncConEfecto=(src)=>"const flushPersist=function(){},obAckSave=function(){};return function(opts){return runBankSync(opts).then(function(){const state=stateRef.current;(function(){"+cuerpoEfectoOb(src)+"})();});};";
