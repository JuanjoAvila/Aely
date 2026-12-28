/* Los textos de las versiones que puede tener puestas un móvil cuando salga esta: la 4.26.330, la 4.26.343 y la 4.26.394.
   Se cambian al publicar: entonces sobran los de la de antes. */
import { execFileSync } from "node:child_process";

const de = (sha, l) => JSON.parse(execFileSync("git", ["show", sha + ":public/i18n/" + l + ".json"], { cwd: new URL("../", import.meta.url), encoding: "utf8", maxBuffer: 1e7 }));
const de330 = (l) => de("ffed721008921b69897b0c7c2fe115302f948a81", l);
// La 4.26.343 salió de este commit de beta y le sumó los textos de la 4.26.330: los suyos son los dos juntos (medido, los tres
// idiomas). Se lee de aquí y no de ella porque su commit no está en la historia de beta y el CI no lo encontraría.
const de343 = (l) => ({ ...de330(l), ...de("d5642376c613c0f40db8cacec8ab5ef1ea155c10", l) });
const de394 = (l) => de("67f638865a5cbdd5ce646152a7aaae31f884d59b", l);
export const VERSIONES = { "4.26.330": de330, "4.26.343": de343, "4.26.394": de394 };
export const textosDeProd = (l) => ({ ...de330(l), ...de343(l), ...de394(l) });
