/* Comprobación de la máquina «rojo»: la página construida es la de la beta, sin el aviso. */
import { test, expect } from "@playwright/test";
import fs from "node:fs";
test("el código probado es el de la beta, sin el aviso", () => {
  const h = fs.readFileSync("public/index.html", "utf8");
  for (const marca of ["mc_sesion", "inicio-sesion-cerrada", "bk-sesion-cerrada"]) {
    const n = h.split(marca).length - 1;
    console.log("COMPROBACION BETA: " + marca + " aparece " + n + " veces en public/index.html (" + h.length + " caracteres)");
    expect(n).toBe(0);
  }
});
