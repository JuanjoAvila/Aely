#!/usr/bin/env node
/**
 * Extracto España del NSI: solo datos inventados, sin red ni .tgz.
 */
import assert from "node:assert/strict";
import {
  clasificarCodigoZona,
  esCodigoEspana,
  extraerComercios,
  marcaValidaEnEspana,
  serializarExtracto,
} from "../scripts/catalogo-comercios.mjs";

function nsiDe(itemsPorRuta) {
  return { nsi: itemsPorRuta };
}

function item(nombre, locationSet, matchNames) {
  return { displayName: nombre, id: nombre.toLowerCase() + "-t", locationSet, matchNames };
}

const acc = () => ({ zonasDesconocidas: new Set() });

assert.equal(esCodigoEspana("es"), true);
assert.equal(esCodigoEspana("es-ct.geojson"), true);
assert.equal(esCodigoEspana("fr"), false);

assert.equal(clasificarCodigoZona("es"), "iso2");
assert.equal(clasificarCodigoZona("gb-eng"), "iso-sub");
assert.equal(clasificarCodigoZona("001"), "m49");
assert.equal(clasificarCodigoZona("es-b.geojson"), "geojson");
assert.equal(clasificarCodigoZona([-3.7, 40.4, 10]), "coord");
assert.equal(clasificarCodigoZona("q35"), "desconocido");

assert.equal(marcaValidaEnEspana({ include: ["es"] }, acc()), true);
assert.equal(marcaValidaEnEspana({ include: ["001"] }, acc()), true);
assert.equal(marcaValidaEnEspana({ include: ["150"] }, acc()), true);
assert.equal(marcaValidaEnEspana({ include: ["fr"] }, acc()), false);
assert.equal(marcaValidaEnEspana({ include: ["001"], exclude: ["es"] }, acc()), false);
assert.equal(marcaValidaEnEspana({ include: ["q35"] }, acc()), false);

const zonaAcc = acc();
marcaValidaEnEspana({ include: ["q35"], exclude: ["es"] }, zonaAcc);
assert.ok(zonaAcc.zonasDesconocidas.has('"q35"'));

const datos = extraerComercios(
  nsiDe({
    "brands/shop/supermarket": {
      items: [
        item("Pan España", { include: ["es"] }, ["pan espana"]),
        item("Mundo Shop", { include: ["001"] }, []),
        item("Solo Francia", { include: ["fr"] }, []),
        item("Excluyen ES", { include: ["001"], exclude: ["es"] }, []),
        item("Pan España", { include: ["es"] }, []),
        { include: ["es"], id: "x", tags: { shop: "supermarket" } },
      ],
    },
    "brands/shop/bakery": {
      items: [item("", { include: ["es"] }, []), item("Tilín Pan", { include: ["es"] }, ["tilin"])],
    },
    "operators/foo/bar": {
      items: [item("No brand", { include: ["es"] }, [])],
    },
  }),
);

const nombres = datos.marcas.map((m) => m.n + "|" + m.t);
assert.deepEqual(nombres, [
  "Tilín Pan|shop=bakery",
  "Mundo Shop|shop=supermarket",
  "Pan España|shop=supermarket",
]);

const pan = datos.marcas.find((m) => m.n === "Pan España");
assert.deepEqual(pan.o, ["pan espana"]);

assert.equal(datos.marcas.filter((m) => m.n === "Pan España").length, 1);

const fixture = nsiDe({
  "brands/shop/supermarket": {
    items: [
      item("Pan España", { include: ["es"] }, ["pan espana"]),
      item("Mundo Shop", { include: ["001"] }, []),
      item("Solo Francia", { include: ["fr"] }, []),
      item("Pan España", { include: ["es"] }, []),
      { include: ["es"], id: "x", tags: { shop: "supermarket" } },
    ],
  },
  "brands/shop/bakery": {
    items: [item("", { include: ["es"] }, []), item("Tilín Pan", { include: ["es"] }, ["tilin"])],
  },
  "operators/foo/bar": { items: [item("No brand", { include: ["es"] }, [])] },
});
assert.equal(serializarExtracto(extraerComercios(fixture)), serializarExtracto(extraerComercios(fixture)));
assert.equal(serializarExtracto(datos), serializarExtracto(extraerComercios(fixture)));

console.log("catalogo-comercios.test.mjs: ok (" + datos.marcas.length + " marcas inventadas)");