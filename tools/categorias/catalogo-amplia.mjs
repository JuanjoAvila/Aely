#!/usr/bin/env node
/* AMPLIACIÓN del catálogo de la segunda tanda (28/12/2026). Solo con lo que falló en la mitad de
   TRABAJO del examen (tools/categorias/examen.json, commit 3fb931114). La mitad reservada no se miró.
   Marcas: cadenas o nombres comerciales. Palabras: oficios y tipos de tienda que lo dicen solos.
   Uso: node tools/categorias/catalogo-amplia.mjs   (idempotente: reescribe solo estas claves) */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const file = path.join(root, "supabase/functions/_shared/categorias_catalogo.js");
const MARCAS = {
  "adolfo dominguez": "ropa", "digi spain": "telefonia", "hiper usera": "super",
  "mas y mas": "super", "milanuncios": "compras", "parclick": "parking", "pressto": "hogar",
  "port aventura": "ocio", "iberpistas": "peajes",
};
const PALABRAS = {
  "agencia de viajes": ["viajes", "agencia"], "asesoria": ["autonomo", "asesoria"], "asesoria fiscal": ["autonomo", "asesoria"],
  "bomboneria": ["pan", "bomboneria"], "confiteria": ["pan", "confiteria"], "bronceado": ["belleza", "bronceado"],
  "decoracion": ["hogar", "decoracion"], "dietetica": ["salud", "dietetica"], "electrodomesticos": ["hogar", "electrodomesticos"],
  "danza": ["deporte", "danza"], "fontaneria": ["hogar", "fontaneria"], "fontanero": ["hogar", "fontaneria"],
  "fotocopias": ["compras", "copisteria"], "frutas": ["super", "fruteria"], "verduras": ["super", "fruteria"],
  "frutas y verduras": ["super", "fruteria"], "gruas": ["coche", "grua"], "informatica": ["compras", "informatica"],
  "ludoteca": ["hijos", "ludoteca"], "menaje": ["hogar", "menaje"], "ortopedia": ["salud", "ortopedia"],
  "polleria": ["super", "polleria"], "prensa": ["compras", "prensa"], "psicologa": ["salud", "psicologo"],
  "psicologo": ["salud", "psicologo"], "reparacion moviles": ["telefonia", "moviles"], "tienda de moviles": ["telefonia", "moviles"],
  "sastreria": ["ropa", "sastreria"], "souvenirs": ["regalos", "souvenirs"], "surf shop": ["deporte", "surf"],
  "tejidos": ["compras", "merceria"], "lanas": ["compras", "merceria"], "licores": ["compras", "licoreria"],
  "vinos y licores": ["compras", "licoreria"], "zapatero": ["ropa", "zapateria"],
};
const src = fs.readFileSync(file, "utf8");
const ctx = {}; vm.createContext(ctx); vm.runInContext(src, ctx);
const cat = ctx.FUVY_CATALOGO_CATEGORIAS;
for (const [k, v] of Object.entries(MARCAS)) { cat.marcas[k] = v; if (!cat.tipos[k]) cat.tipos[k] = "lista_propia"; }
for (const [k, v] of Object.entries(PALABRAS)) cat.palabras[k] = v;
const ordena = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
const cabecera = src.slice(0, src.indexOf("(function(g){"));
const cuerpo = "(function(g){\n  g.FUVY_CATALOGO_CATEGORIAS = {\n" +
  ["marcas", "tipos", "palabrasActuales", "palabras"].map((k) => "    " + k + ": " + JSON.stringify(ordena(cat[k]))).join(",\n") +
  "\n  };\n})(typeof globalThis !== \"undefined\" ? globalThis : this);\n";
fs.writeFileSync(file, cabecera + cuerpo);
console.log("marcas", Object.keys(cat.marcas).length, "palabras", Object.keys(cat.palabras).length);
