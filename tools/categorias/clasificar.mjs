#!/usr/bin/env node
/* ADAPTADOR del examen de categorías (pieza de categorías, 28/12/2026).
   Uso: import clasificar from "./tools/categorias/clasificar.mjs"; clasificar("MERCADONA 1234")

   Síncrono: la app y el motor se cargan aquí, con await, antes de exportar. En frío: no hay nada
   enseñado por ningún usuario. Solo el nombre, sin MCC. Devuelve la categoría principal u "otros".
   Llama al motor de verdad de la app: los módulos de src/ tal como los junta el build, más el motor
   nuevo y su catálogo, los mismos ficheros que usa el servidor. */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createLogicSandbox } from "../../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const leer = (p) => fs.readFileSync(path.join(root, p), "utf8");

const orden = JSON.parse(leer("src/build-order.json"));
let js = orden.map((f) => leer("src/modules/" + f)).join("\n");
// Mismo corte que scripts/load-pure-logic.mjs: a partir de ErrorBoundary es interfaz, no lógica.
const corte = js.search(/\nclass ErrorBoundary\b/);
if (corte < 0) throw new Error("No se encontró class ErrorBoundary");
js = js.slice(0, corte);

const sandbox = createLogicSandbox();
vm.createContext(sandbox);
vm.runInContext(js, sandbox, { filename: "src/modules (orden del build)" });
// El catálogo y el motor, como los cargaría el navegador desde categorias-motor.js.
vm.runInContext(leer("supabase/functions/_shared/categorias_catalogo.js"), sandbox, { filename: "categorias_catalogo.js" });
vm.runInContext(leer("supabase/functions/_shared/categorias_motor.js"), sandbox, { filename: "categorias_motor.js" });
if (typeof sandbox.categoryOfNewMerchant !== "function") throw new Error("La app no expone categoryOfNewMerchant");
if (!sandbox.FuvyCategoriasMotor || !sandbox.FuvyCategoriasMotor.listo()) throw new Error("El motor nuevo no se ha cargado");

const PRINCIPALES = new Set(vm.runInContext("CATEGORIES.map(function(c){ return c.id; })", sandbox));

function clasificar(comercio) {
  const nombre = comercio == null ? "" : String(comercio);
  const cat = sandbox.categoryOfNewMerchant(nombre);
  if (cat === "traspaso") return "traspaso";
  return typeof cat === "string" && PRINCIPALES.has(cat) && cat !== "bizum" ? cat : "otros";
}

export default clasificar;
