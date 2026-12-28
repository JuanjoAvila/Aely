#!/usr/bin/env node
/* REPARTO del examen en dos mitades (punto 3). Determinista: dentro de cada tipo (cadena, barrio,
   trampa) se ordena por el hash SHA-256 del nombre y se reparte uno y uno. Así las dos mitades tienen
   la misma proporción de cadenas y de comercio de barrio (diferencia de uno como mucho si es impar).
   Uso: node tools/categorias/examen-reparto.mjs  → escribe tools/categorias/examen.json */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { CADENAS, BARRIO, TRAMPAS } from "./examen-datos.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const filas = [...CADENAS, ...BARRIO, ...TRAMPAS].map((l) => {
  const [nombre, respuesta, tipo, fuente] = l.split("|").map((x) => x.trim());
  return { nombre, respuesta, tipo, fuente };
});
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
for (const tipo of ["cadena", "barrio", "trampa"]) {
  const grupo = filas.filter((f) => f.tipo === tipo).sort((a, b) => hash(a.nombre).localeCompare(hash(b.nombre)));
  grupo.forEach((f, i) => { f.mitad = i % 2 === 0 ? "trabajo" : "reservada"; });
}
filas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
const cuenta = (m, t) => filas.filter((f) => f.mitad === m && (!t || f.tipo === t)).length;
const salida = {
  descripcion: "Examen de categorías de comercios. Repartido antes de tocar el catálogo en la segunda tanda. El catálogo de la primera tanda (fce538e9c) ya existía antes del reparto.",
  reparto: "Por tipo (cadena, barrio, trampa), orden por SHA-256 del nombre, uno y uno: trabajo, reservada.",
  total: filas.length,
  trabajo: { total: cuenta("trabajo"), cadena: cuenta("trabajo", "cadena"), barrio: cuenta("trabajo", "barrio"), trampa: cuenta("trabajo", "trampa") },
  reservada: { total: cuenta("reservada"), cadena: cuenta("reservada", "cadena"), barrio: cuenta("reservada", "barrio"), trampa: cuenta("reservada", "trampa") },
  nombres: filas,
};
fs.writeFileSync(path.join(aqui, "examen.json"), JSON.stringify(salida, null, 1) + "\n");
console.log(JSON.stringify({ total: salida.total, trabajo: salida.trabajo, reservada: salida.reservada }));
