// Corre un paso de la suite con plazo (12/12/2026, cuelgue-npmtest). Antes run-tests lanzaba cada
// paso con spawnSync SIN timeout: si un test se quedaba esperando (un git que pide credenciales, un
// servidor que no cierra), `npm test` se quedaba mudo para siempre y el único aviso era el vigilante
// de fuera diciendo «log quieto», sin saber qué paso era. Ahora el paso que se pasa de plazo se mata,
// se dice cuál y la suite sigue con el resto (y acaba en rojo, que es lo que es).
import { spawnSync } from "node:child_process";

// beta-sources entero son ~1 h repartida en 4 procesos (13-17 min cada uno en un PC cargado, logs
// de i293-full y s15-npmtest del 12/12): 40 min deja margen de sobra sin esperar una noche entera.
export const PLAZO_PASO_MIN = 40;

export function plazoPasoMs(env = process.env) {
  const v = env.RUN_TESTS_PLAZO_MIN;
  if (v == null || v === "") return PLAZO_PASO_MIN * 60000;
  const n = Number(v);
  // 0 = sin plazo (depurar un paso a mano). Un valor que no es número no puede apagar la guardia.
  if (!Number.isFinite(n) || n < 0) return PLAZO_PASO_MIN * 60000;
  return n === 0 ? 0 : Math.round(n * 60000);
}

export function correPaso(nombre, cmd, { cwd, env = process.env, plazoMs = plazoPasoMs(env), stdio = "inherit" } = {}) {
  // `node` se lanza con el ejecutable directo y sin shell: con shell:true en Windows el timeout
  // mataría el cmd.exe y el node de debajo seguiría vivo, huérfano, con el log abierto.
  const esNode = cmd[0] === "node";
  const r = spawnSync(esNode ? process.execPath : cmd[0], cmd.slice(1), {
    cwd, env, stdio,
    shell: !esNode && process.platform === "win32",
    ...(plazoMs > 0 ? { timeout: plazoMs, killSignal: "SIGKILL" } : {}),
  });
  const colgado = !!(r.error && r.error.code === "ETIMEDOUT");
  if (colgado) console.error(`\nCOLGADO: ${nombre} pasó de ${Math.round(plazoMs / 1000)} s sin acabar; se mata (RUN_TESTS_PLAZO_MIN)`);
  return { status: colgado ? null : r.status, colgado };
}
