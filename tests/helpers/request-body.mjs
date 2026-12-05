import fs from "node:fs";
import { transformSync } from "esbuild";
// Los arneses que quitan imports también deben cargar el lector real, sin sustituir
// su validación. El cierre evita colisiones con nombres de los helpers bancarios.
const source = fs.readFileSync(new URL("../../supabase/functions/_shared/request_body.ts", import.meta.url), "utf8");
export const requestBodyPrelude = "const readInput = (() => {\n"
  + transformSync(source, { loader: "ts", format: "esm" }).code.replace(/^export /gm, "")
  + "\nreturn readInput; })();\n";

// Igual para el uid de datos de la cartera compartida (_shared/datos.ts, P2/P5): las funciones
// lo importan y el arnés que quita imports necesita el REAL, no un «devuelve el propio». Sin la
// cabecera x-aely-datos responde el uid de quien llama sin preguntar a la BD, como en producción.
const datosSource = fs.readFileSync(new URL("../../supabase/functions/_shared/datos.ts", import.meta.url), "utf8");
export const datosPrelude = "const { CABECERA_DATOS, uidDeDatos, duenoDeIngest, estadoBorrado, cupoLecturaAuto } = (() => {\n"
  + transformSync(datosSource, { loader: "ts", format: "esm" }).code.replace(/^export /gm, "")
  + "\nreturn { CABECERA_DATOS, uidDeDatos, duenoDeIngest, estadoBorrado, cupoLecturaAuto }; })();\n";
