// i8-ab2: B = el arreglo de verdad (el commit); A = lo mismo con UNA cosa quitada, conservar el objeto cuando la nube trae lo mismo.
// i8-ab1 no valio: la nube sella la CSP con la huella de cada script y el parche la cambiaba, asi que B no ejecutaba nada. Aqui se vuelve a sellar.
import path from "node:path"; import { pathToFileURL } from "node:url";
const { sellarCsp, comprobarCsp } = await import(pathToFileURL(path.join(process.env.RAIZ || process.cwd(), "scripts/csp-sellar.mjs")).href);
const una = (h, a, b) => { const n = h.split(a).length - 1; if (n !== 1) throw new Error("el parche casa " + n + " veces: " + a.slice(0, 60)); return h.replace(a, () => b); };
const F = "function goalSyncKeepEqual(prev,next){";
export const sinConservar = (h) => { const r = sellarCsp(una(h, F, F + "return next;")).html, p = comprobarCsp(r); if (p.length) throw new Error(p.join("; ")); return r; };
