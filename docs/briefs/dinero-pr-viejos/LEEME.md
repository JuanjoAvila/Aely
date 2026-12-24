# Los fallos de dinero de los PR viejos

Siete PR viejos (254, 217, 43, 218, 337, 212 y 225) señalan cinco fallos que siguen en beta. Medidos en la 4.26.347 y otra vez en la 4.26.352 (597c2e3c), con el mismo resultado. Todos los nombres, bancos e importes son inventados.

| Fallo | PR | Qué pasa | Gravedad | Dónde se arregla |
|---|---|---|---|---|
| 1 | 254 | Un gasto desaparece al guardar en la nube | Alta: falta dinero gastado y no avisa | Aquí: la prueba y la migración escrita, sin aplicar |
| 2 | 217 | El cajero resta doble, y otros tres casos | Alta: el saldo sale mal | En su propio PR |
| 3 | 43 y 218 | Un móvil borra lo que se decidió en el otro | Media: se pierde una decisión sin avisar | Aquí: solo la prueba |
| 4 | 337 | Una cuota sin día se da por pagada | Media: solo deudas antiguas sin día puesto | En su propio PR |
| 5 | 212 y 225 | App y widget no coinciden el día 45 | Baja: medio día, y casi nunca | En su propio PR |

Las pruebas de esta carpeta **fallan a propósito**. Están fuera de `tests/` y de `e2e/` para que la suite no las lance.

## Fallo 1 (PR 254). Un gasto desaparece

**Ejemplo.** El mismo día se pagan 2,50 € en el mismo café con dos bancos. Son 5,00 €. El móvil que lee los bancos los enseña bien, pero la nube guarda solo uno. Otro móvil, o ese mismo tras reinstalar, recibe 2,50 €.

**Por qué.** La nube reconoce un gasto por usuario, fecha y hora, importe y comercio (`expenses_dedup_idx`), sin mirar el banco. Los gastos del banco llevan todos la misma hora, las 12:00, así que el segundo le parece repetido y lo descarta sin dar error. La app cree que ya está subido (`tableKeys` en `11-app-main.js`) y no lo vuelve a intentar.

**También pasa.** Al importar el histórico se pierde uno en el propio móvil. Con enlaces de banco antiguos, que no guardan la cuenta, se pierde al mezclar.

Prueba: `pruebas/dinero-254.test.mjs`. 6 fallan y 3 controles pasan. Con la migración puesta, 5 de las 6 pasan.

### La migración, escrita y sin aplicar

- `migracion/254-bancos-distintos.sql`
- `migracion/254-bancos-distintos.marcha-atras.sql`

**Qué hace.** Cuando llega un gasto y su hueco lo ocupa otro igual de otro banco, la base de datos lo guarda un segundo después, el mismo día. La app ya hace algo parecido con dos gastos iguales del mismo banco. Si no se sabe de qué banco es, todo queda como hoy.

**Por qué no es el diseño del PR 254.** Aquel añade columnas y obliga a cambiar la app y a retirar después el índice de siempre. Este conserva el índice, así que los móviles sin actualizar siguen funcionando y no hace falta publicar una versión nueva.

**La marcha atrás.** Quita lo añadido y no borra ni mueve ningún gasto. Los que ya se hayan guardado un segundo después se quedan. Desde ese momento, el fallo vuelve para los gastos nuevos.

**Lo que no arregla.** No recupera los gastos ya perdidos: la app cree que están subidos, y eso pide un cambio aparte en la app. Tampoco arregla la mezcla dentro del móvil con enlaces antiguos sin cuenta, que es la prueba que sigue fallando.

**No se puede lanzar sola.** Subir una rama o mezclarla no aplica migraciones. Solo lo hace `supabase.yml`, a mano y con `migraciones=si`, y entonces aplica **todas** las pendientes de `supabase/migrations`. Por eso esta vive fuera de esa carpeta. Para usarla hay que moverla allí con el número que toque. Esto lo dice el repositorio; los ajustes de la propia Supabase no los he podido mirar.

**Probado** en un PostgreSQL 16 desechable, con las migraciones de la tabla de gastos (`pruebas/dinero-254-migracion.test.mjs`, 10 pasan): repetir no duplica, tres móviles a la vez, dos personas distintas, aplicarla dos veces, la marcha atrás y la app de hoy dando varias vueltas con dos móviles. Guardar 2.000 gastos que chocan, con 50.000 ya guardados, tarda menos de un segundo.

**Sin probar.** La base real, que no se ha tocado ni consultado, y móviles de verdad. Antes de aplicarla hay que comprobar que la tabla y el índice reales son los del repositorio.

## Fallo 2 (PR 217). El cajero y otros tres casos

1. **El cajero resta doble.** Se sacan 50 € de la cuenta de gasto diario, si la app no conoce su IBAN. El saldo baja 100 €: queda en 900 en vez de 950. Con IBAN, o desde una cuenta de recibos, sale bien.
2. **Efectivo nace mal.** Este mes ya se gastaron 20 € en metálico. Al crear «Efectivo» contando 100 € en la mano, la app enseña 80, porque resta un gasto que ya no estaba en esos 100.
3. **El mes no se cierra.** Si ninguna cuenta es de gasto diario, el sobre sigue en 100 € cuando debería quedar en 80. `reconcileTR` sale antes de tiempo.
4. **No se puede deshacer.** Si una importación del histórico solo crea recibos, no aparece «Deshacer la última importación». Si trae gastos, sí.

**Arreglo posible.** Cuatro cambios pequeños: restar el cajero una sola vez, contar desde que se crea Efectivo, cerrar el mes aunque no haya cuenta diaria, y apuntar también los recibos creados para poder deshacerlos.

## Fallo 3 (PR 43 y 218). Un móvil borra lo del otro

**Con conexión.** En un móvil se dice que un cargo es la cuota de un préstamo. El otro aún no se ha enterado y ahí se toca «Son distintos». El enlace con el préstamo se borra sin avisar, y la cuota vuelve a salir pendiente. Al revés también falla: vuelve la marca de repetido ya quitada, y la cuota sale pendiente.

**Sin conexión.** En un móvil sin conexión se elige el banco A en un gasto apuntado a mano. Después, en el otro móvil, se elige el banco B. Al volver la conexión, el primero pisa con A, aunque B era lo último elegido.

**Por qué.** El banco, la deuda y la marca de repetido van juntos en un mismo texto, `source`. Cada móvil lo reescribe entero con su copia (`expenseSourceForCloud`), aunque esté atrasada.

**Lo que no se puede hacer.** Cambiar el banco de un gasto que viene del banco: la pantalla no deja. Por eso las pruebas no usan ese caso.

**Arreglo posible.** Antes de escribir, leer la nube y cambiar solo la parte tocada. Si dos elecciones chocan, dejar la última o preguntar.

**Sin probar.** Dos móviles de verdad con la nube real: el segundo móvil y la nube son simulados.

Pruebas: `pruebas/dinero-43-218.test.mjs` (4 fallan, 3 controles pasan) y `pruebas/dinero-43-218.spec.mjs`, en la app abierta (2 fallan, 1 control pasa).

## Fallo 4 (PR 337). Una cuota sin día se da por pagada

**Ejemplo.** Cuota de 60 €, sin día de cobro y sin cargo en el banco. Recibos dice que quedan 60 € por pagar. Inicio la da por pagada y el saldo ya ha bajado de 800 a 740. Con día puesto, todo coincide.

**Por qué.** Cuando falta el día, `debtChargeDay` supone que es el 1 y `planChargesMonth` lo deja como desconocido. Lo del día 1 se puso a propósito.

**A quién afecta.** Solo a deudas antiguas guardadas sin día. Al crear una nueva, la app ya le pone uno.

## Fallo 5 (PR 212 y 225). El día 45 del ciclo

**Ejemplo.** La nómina entra a las 12:00 y la siguiente tarda más de 45 días. El día 45, la app mantiene «Mi ciclo» hasta las 12:00, pero el widget y el servidor lo quitan desde las 00:00. El día 46 ya coinciden.

**Por qué.** La app cuenta 45 días desde la hora de la nómina; el widget y el servidor, desde el principio del día.

**La otra parte del 225 parece superada.** Pedía color de aviso con margen cero. Un comentario de `03-tab-dash.js` recoge la decisión posterior de no usarlo ni al pasarse del límite.

## Cómo lanzar las pruebas

Desde la raíz del repositorio, con `npm ci` hecho:

    TZ=Europe/Madrid node --test docs/briefs/dinero-pr-viejos/pruebas/dinero-43-218.test.mjs
    npx playwright test --config docs/briefs/dinero-pr-viejos/pruebas/playwright.config.mjs
    DINERO_PG=/carpeta/del/socket node --test docs/briefs/dinero-pr-viejos/pruebas/dinero-254.test.mjs
    DINERO_PG=/carpeta/del/socket node --test docs/briefs/dinero-pr-viejos/pruebas/dinero-254-migracion.test.mjs

Con `DINERO_MIGRACION=1`, `dinero-254.test.mjs` se lanza con la migración puesta. Las dos del 254 se lanzan de una en una.

Las del 254 necesitan un PostgreSQL 16 vacío y desechable: **borran y crean** en él una base llamada `dinero`. `DINERO_PG` es la carpeta de su socket. Nunca la apuntes a la base real.
