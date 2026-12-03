# Aely en iPhone y iPad (versión web instalada)

## 1. Instalar
1. Abre **Safari** (no Chrome ni otro navegador: en iPhone solo Safari instala bien la app).
2. Ve a `https://juanjoavila.github.io/Aely/`.
3. Toca el botón **Compartir** (el cuadrado con la flecha hacia arriba, abajo en el centro).
4. Baja y toca **«Añadir a pantalla de inicio»**. Deja el nombre «Aely» y toca **Añadir**.
5. Cierra Safari y abre Aely **desde el icono nuevo** de la pantalla de inicio (no desde Safari).
6. Entra con **tu correo y tu contraseña**. Cada persona usa **su propio correo**: no se comparte una misma cuenta entre dos personas. Que dos correos vean la misma cartera está decidido y diseñado (`CARTERA-COMPARTIDA.md`), pero **todavía no está en la app**: hoy cada correo ve solo lo suyo. Lo que sí funciona ya es el mismo correo en varios aparatos de una misma persona (móvil y iPad): ven lo mismo.

## 2. Qué funciona igual que en Android y qué no
Igual: todas las pantallas (Inicio, Gastos, Plan, Cartera, apuntar un gasto, Perfil), la cuenta en la nube, la lectura de bancos, las actualizaciones (se avisa con «Nueva versión» y se toca para actualizar).

No hay en iPhone:
- Leer avisos de otras apps (bancos, Trade Republic, Wallet) para apuntar solo: iOS no lo permite. Los movimientos llegan por la conexión con el banco, desde un Android que entre con el mismo correo, o a mano.
- Widget, vibración y avisos con la app cerrada.
- Saldo y posiciones de Trade Republic.

El detalle y los sustitutos están en `PLAN.md` (sección 3).

## 3. Si se olvida la contraseña
1. En la pantalla de entrar, pide recuperar la contraseña con tu correo.
2. El enlace del correo se abre en **Safari**, no en la app. Es normal.
3. Cambia la contraseña allí, en Safari.
4. Vuelve a la app (el icono de la pantalla de inicio) y entra con la contraseña nueva.

## 4. Lo que solo se puede comprobar con un iPhone en la mano
Quien lo pruebe, marca sí o no:
- [ ] Arriba (isla o muesca) y abajo (raya de inicio) nada queda tapado ni cortado.
- [ ] Al apuntar un gasto, el teclado no tapa la cantidad ni el botón de guardar.
- [ ] El icono de la pantalla de inicio sale bien (no una captura de la web).
- [ ] Al abrir desde el icono sale la pantalla oscura con el logo, no una pantalla blanca.
- [ ] Al cerrar la app del todo y volver a abrirla, la sesión sigue abierta.
- [ ] El candado con Face ID o huella se activa y abre.
- [ ] Exportar un fichero (copia o informe) deja guardarlo o compartirlo.
- [ ] Tras una actualización, el aviso «Nueva versión» sale una vez y al tocarlo se recarga.

## 5. Límite honesto de las pruebas
Lo probado aquí corre con el motor WebKit de Playwright en Windows, a tamaño de iPhone 14
(`playwright.ios.config.mjs`, `e2e-ios/`). Ese motor es pariente de Safari, pero **no es Safari
de iOS**: no prueba el modo «pantalla de inicio», las zonas seguras reales, el teclado, Face ID
ni la pantalla de arranque. Todo eso queda en la lista de la sección 4.

## 6. iPad
**No está probado en un iPad real.** Lo de abajo sale del mismo motor de pruebas, a tamaño de iPad
de 10,2" (810x1080), en vertical y en horizontal (`MC_IOS_IPAD=1`, ver `docs/TESTING.md`).

Instalar: igual que en iPhone (sección 1), con Safari. En iPad el botón **Compartir** suele estar
arriba, junto a la barra de direcciones, en vez de abajo.

Lo que ya se sabe que se ve mal (3/12/2026), sin arreglar:
- A la izquierda asoma un trozo de Ajustes en todas las pantallas y tapa el principio de cada una
  (fecha, títulos, nombres). Con el iPad tumbado tapa más: de las listas solo se leen los importes.
- El contenido se estira a todo el ancho, mientras que la barra de abajo, Ajustes, el perfil y la
  hoja de apuntar se quedan en una columna estrecha en el centro.
- La pantalla de arranque con el logo solo está preparada en vertical. Abriendo la app con el iPad
  tumbado se verá vacía hasta que cargue.

Quien lo pruebe en un iPad, además de la lista de la sección 4:
- [ ] Lo de arriba se ve igual en el iPad de verdad (o no).
- [ ] Al girar el iPad con la app abierta, nada se queda descolocado.
- [ ] En vertical, al abrir desde el icono sale la pantalla oscura con el logo.
