# Pruebas asociadas a cada beta

Un fichero por versión, `<VERSION>.json`, escrito a mano por quien sube (orden de Juanjo, 22/12/2026).
Sin él, un push a `beta` que cambie la app sale rojo y no se publica.

```json
{
  "que": "Los importes de Gastos ya no se cortan con letra enorme",
  "e2e": ["gastos-cajones", "gastos-concepto"],
  "node": ["gastos-resumen"],
  "deno": false
}
```

- `e2e`: ficheros de `e2e/`, sin `.spec.mjs`. `node`: nombres de `steps` en `scripts/run-tests.mjs`.
  `deno: true` si toca el servidor.
- Solo lo que el cambio puede romper. El paquete fijo de datos y dinero (`PAQUETE_FIJO` en
  `scripts/beta-rapida.mjs`) corre siempre y no hace falta repetirlo.
- Rendimiento y `beta-sources` no se admiten: corren de noche con la suite entera.
- Si de verdad no hay ninguna, listas vacías y `"motivo"` con el porqué.
- Compruébala antes de subir: `npm run beta:lista`.
- `vueltaA` lo escribe `scripts/beta-atras.mjs`; no se pone a mano.
